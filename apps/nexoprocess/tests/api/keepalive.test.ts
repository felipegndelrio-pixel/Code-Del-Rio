// /api/health (consulta mínima de leitura, sem dados na resposta), o script do keepalive e o workflow (sem segredo, sem escrita).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { handleHealth, HEALTH_MIN_INTERVAL_MS } from '../../api/_lib/handlers';
import { allowlistStore, memoryStore, storeFromEnv, supabaseStore } from '../../api/_lib/store';
import { healthUrl, keepalive } from '../../scripts/keepalive-check.mjs';

const get = (method = 'GET') => new Request('https://x.test/api/health', { method });
const KEY = 'service-role-key-de-teste-0123456789';

describe('supabaseStore.ping', () => {
  it('faz UM GET de leitura em nexo_licenses (1 linha, só a coluna status), com a chave do servidor; não escreve', async () => {
    const calls: { url: string; method: string; auth: string | null }[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), auth: (init.headers as Record<string, string>).Authorization });
      return new Response('[{"status":"active"}]', { status: 200 });
    }) as unknown as typeof fetch;
    await supabaseStore('https://p.supabase.co/', KEY, f).ping!();
    expect(calls).toEqual([{ url: 'https://p.supabase.co/rest/v1/nexo_licenses?select=status&limit=1', method: 'GET', auth: `Bearer ${KEY}` }]);
  });
  it('HTTP de erro lança só com o status (sem corpo, sem chave)', async () => {
    const f = (async () => new Response(`erro com ${KEY}`, { status: 401 })) as unknown as typeof fetch;
    await expect(supabaseStore('https://p.supabase.co', KEY, f).ping!()).rejects.toThrow(/^Supabase ping: HTTP 401$/);
  });
});

describe('handleHealth', () => {
  const okStore = () => ({ ...memoryStore(), ping: vi.fn(async () => {}) });
  it('banco respondeu → 200 {"ok":true}, sem nenhum outro campo, no-store', async () => {
    const s = okStore();
    const r = await handleHealth(get(), s, { state: { lastOkAt: 0 } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(s.ping).toHaveBeenCalledTimes(1);
  });
  it('banco falhou → 503 {"ok":false}; a resposta não traz causa, chave nem URL; a falha NÃO é guardada em cache', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = { ...memoryStore(), ping: vi.fn(async () => { throw new Error(`Supabase ping: HTTP 503 ${KEY}`); }) };
    const state = { lastOkAt: 0 };
    for (let i = 0; i < 2; i++) {
      const r = await handleHealth(get(), s, { state });
      expect(r.status).toBe(503);
      expect(await r.text()).toBe('{"ok":false}');
    }
    expect(s.ping).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });
  it('sem Supabase (allowlist, memória sem ping ou nenhum) → 503', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const st of [allowlistStore('a@b.com'), memoryStore(), null]) expect((await handleHealth(get(), st, { state: { lastOkAt: 0 } })).status).toBe(503);
    expect(storeFromEnv({ LICENSE_ALLOWLIST: 'a@b.com' })?.ping).toBeUndefined();
    err.mockRestore();
  });
  it('limite: dentro de 30 s só uma consulta ao banco; passada a janela, consulta de novo', async () => {
    const s = okStore();
    let t = 1_000_000;
    const state = { lastOkAt: 0 };
    for (let i = 0; i < 5; i++) expect((await handleHealth(get(), s, { now: () => t + i, state })).status).toBe(200);
    expect(s.ping).toHaveBeenCalledTimes(1);
    t += HEALTH_MIN_INTERVAL_MS + 10;
    await handleHealth(get(), s, { now: () => t, state });
    expect(s.ping).toHaveBeenCalledTimes(2);
  });
  it('só GET e HEAD; POST → 405 sem tocar no banco', async () => {
    const s = okStore();
    expect((await handleHealth(get('POST'), s, { state: { lastOkAt: 0 } })).status).toBe(405);
    expect((await handleHealth(get('HEAD'), s, { state: { lastOkAt: 0 } })).status).toBe(200);
    expect(s.ping).toHaveBeenCalledTimes(1);
  });
});

describe('keepalive-check (script do workflow)', () => {
  const res = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const run = (opts: Parameters<typeof keepalive>[0]) => {
    const out: string[] = [];
    return keepalive({ waitMs: 0, sleep: async () => {}, log: (s: string) => out.push(s), ...opts }).then((code: number) => ({ code, out }));
  };
  it('healthUrl: só https://host (sem caminho, usuário, porta, query)', () => {
    expect(healthUrl('https://app.exemplo.com')).toBe('https://app.exemplo.com/api/health');
    expect(healthUrl(' https://app.exemplo.com/ ')).toBe('https://app.exemplo.com/api/health');
    for (const bad of ['', undefined, 'http://a.com', 'https://u:p@a.com', 'https://a.com/x', 'https://a.com?x=1', 'https://a.com:8443', 'a.com']) expect(healthUrl(bad as string), String(bad)).toBeNull();
  });
  it('200 + ok:true → 0, na 1ª tentativa; chama só /api/health por GET', async () => {
    const f = vi.fn(res(200, { ok: true }));
    const { code } = await run({ url: 'https://a.com', fetchImpl: f });
    expect(code).toBe(0);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe('https://a.com/api/health');
  });
  it('503 / corpo inesperado / rede fora → tenta 3 vezes e sai 1 (job vermelho)', async () => {
    for (const f of [res(503, { ok: false }), res(200, { ok: false }), res(200, { ok: 'true' }), (async () => { throw new Error('boom'); }) as unknown as typeof fetch]) {
      const spy = vi.fn(f);
      const { code, out } = await run({ url: 'https://a.com', fetchImpl: spy });
      expect(code).toBe(1);
      expect(spy).toHaveBeenCalledTimes(3);
      expect(out.join('\n')).toContain('FALHOU');
    }
  });
  it('recupera na 2ª tentativa → 0', async () => {
    let n = 0;
    const f = (async () => (++n < 2 ? new Response('{}', { status: 502 }) : new Response('{"ok":true}', { status: 200 }))) as unknown as typeof fetch;
    expect((await run({ url: 'https://a.com', fetchImpl: f })).code).toBe(0);
  });
  it('URL ausente/inválida → 2; falha forçada → 1 sem chamar a rede; o corpo da resposta nunca é impresso', async () => {
    const f = vi.fn(res(200, { ok: true, segredo: KEY }));
    expect((await run({ url: undefined, fetchImpl: f })).code).toBe(2);
    expect((await run({ url: 'https://a.com', forceFail: true, fetchImpl: f })).code).toBe(1);
    expect(f).not.toHaveBeenCalled();
    const bad = await run({ url: 'https://a.com', fetchImpl: res(500, { erro: KEY }) });
    expect(bad.out.join('\n')).not.toContain(KEY);
  });
});

describe('workflow keepalive.yml (autossuficiente: bash inline, sem checkout nem script do repositório)', () => {
  const y = readFileSync(new URL('../../../../.github/workflows/keepalive.yml', import.meta.url), 'utf8');
  const run = y.slice(y.indexOf('run: |\n') + 'run: |\n'.length).split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n');

  it('agenda 1x/dia, tem disparo manual com teste de falha, permissão nenhuma e nenhum secret', () => {
    expect(y).toMatch(/schedule:\s*\n\s*- cron: '\d+ \d+ \* \* \*'/);
    expect(y).toContain('workflow_dispatch');
    expect(y).toContain('force_fail');
    expect(y).toMatch(/^permissions: \{\}$/m);
    expect(y).not.toMatch(/secrets\./);
    expect(y).toContain('vars.KEEPALIVE_URL');
    expect(y).not.toMatch(/SUPABASE_|SERVICE_ROLE|LICENSE_PRIVATE|Authorization/i);
  });
  it('só um arquivo no branch padrão: sem checkout, sem setup-node, sem `uses:`, sem referência a script do repositório; sem deploy nem escrita', () => {
    const code = y.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
    expect(code).not.toMatch(/\buses:|checkout|setup-node|node |\.mjs|apps\/nexoprocess/);
    expect(code).not.toMatch(/wrangler|git push|contents: write|--request (POST|PUT|DELETE)|-X (POST|PUT|DELETE)/);
  });

  // Executa o bash REAL do workflow com `curl` e `sleep` simulados (nenhuma rede).
  const exec = (env: Record<string, string>, curl: { code: string; body: string; exit?: number }) => {
    const d = mkdtempSync(join(tmpdir(), 'keepalive-'));
    const calls = join(d, 'calls.log');
    writeFileSync(calls, '');
    writeFileSync(join(d, 'curl'), `#!/bin/bash\nargs=("$@")\nout=""\nfor ((i=0;i<\${#args[@]};i++)); do [ "\${args[i]}" = "--output" ] && out="\${args[i+1]}"; done\necho "$*" >> "${calls}"\nprintf '%s' '${curl.body}' > "$out"\nprintf '%s' '${curl.code}'\nexit ${curl.exit ?? 0}\n`, { mode: 0o755 });
    writeFileSync(join(d, 'sleep'), `#!/bin/bash\necho "sleep $1" >> "${calls}"\n`, { mode: 0o755 });
    const r = spawnSync('bash', ['-c', run], { env: { PATH: `${d}:/usr/bin:/bin`, KEEPALIVE_FORCE_FAIL: '0', ...env }, encoding: 'utf8' });
    const log = readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean);
    return { code: r.status, out: `${r.stdout}${r.stderr}`, curls: log.filter((l) => !l.startsWith('sleep')), sleeps: log.filter((l) => l.startsWith('sleep')) };
  };
  const URL_OK = { KEEPALIVE_URL: 'https://app.exemplo.com' };

  it('200 + corpo exatamente {"ok":true} → sai 0 na 1ª tentativa; 1 chamada GET só a /api/health, https, timeout 15 s', () => {
    const r = exec(URL_OK, { code: '200', body: '{"ok":true}' });
    expect(r.code).toBe(0);
    expect(r.curls).toHaveLength(1);
    expect(r.curls[0]).toContain('https://app.exemplo.com/api/health');
    expect(r.curls[0]).toContain('--max-time 15');
    expect(r.curls[0]).toContain("--proto =https");
    expect(r.out).toContain('OK (tentativa 1/3)');
  });
  it('503, 200 com corpo diferente ou rede fora (curl falha) → 3 tentativas com espera de 20 s e sai 1; o corpo nunca é impresso', () => {
    for (const c of [{ code: '503', body: '{"ok":false}' }, { code: '200', body: '{"ok":false,"segredo":"XYZ-SEGREDO"}' }, { code: '200', body: '{"ok":true} ' }, { code: '200', body: '{"ok":true,"x":1}' }, { code: '000', body: '', exit: 28 }]) {
      const r = exec(URL_OK, c);
      expect(r.code, JSON.stringify(c)).toBe(1);
      expect(r.curls, JSON.stringify(c)).toHaveLength(3);
      expect(r.sleeps).toEqual(['sleep 20', 'sleep 20']);
      expect(r.out).toContain('FALHOU');
      expect(r.out).not.toContain('XYZ-SEGREDO');
    }
  });
  it('URL ausente ou fora de ^https://[a-z0-9.-]+$ → sai 2 sem chamar a rede', () => {
    for (const u of ['', 'http://a.com', 'https://a.com/', 'https://a.com/x', 'https://u:p@a.com', 'https://a.com:8443', 'https://A.com', 'a.com', 'https://a.com?x=1', 'https://a.com; echo oi']) {
      const r = exec({ KEEPALIVE_URL: u }, { code: '200', body: '{"ok":true}' });
      expect(r.code, JSON.stringify(u)).toBe(2);
      expect(r.curls, JSON.stringify(u)).toHaveLength(0);
    }
  });
  it('force_fail → sai 1 sem chamar a rede (teste do alerta)', () => {
    const r = exec({ ...URL_OK, KEEPALIVE_FORCE_FAIL: '1' }, { code: '200', body: '{"ok":true}' });
    expect(r.code).toBe(1);
    expect(r.curls).toHaveLength(0);
    expect(r.out).toContain('FALHA FORÇADA');
  });
});
