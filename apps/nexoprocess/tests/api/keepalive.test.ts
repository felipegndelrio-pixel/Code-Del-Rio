// /api/health (consulta mínima de leitura, sem dados na resposta), o script do keepalive e o workflow (sem segredo, sem escrita).
import { readFileSync } from 'node:fs';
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

describe('workflow keepalive.yml', () => {
  const y = readFileSync(new URL('../../../../.github/workflows/keepalive.yml', import.meta.url), 'utf8');
  it('agenda 1x/dia, tem disparo manual com teste de falha, permissão mínima e nenhum secret', () => {
    expect(y).toMatch(/schedule:\s*\n\s*- cron: '\d+ \d+ \* \* \*'/);
    expect(y).toContain('workflow_dispatch');
    expect(y).toContain('force_fail');
    expect(y).toMatch(/permissions:\s*\n\s*contents: read/);
    expect(y).not.toMatch(/secrets\./);
    expect(y).toContain('vars.KEEPALIVE_URL');
    expect(y).not.toMatch(/SUPABASE_|SERVICE_ROLE|LICENSE_PRIVATE|Authorization/i);
  });
  it('actions fixadas por SHA (como o nexo-g3) e sem deploy, escrita ou push', () => {
    for (const m of y.matchAll(/uses: (\S+)/g)) expect(m[1], m[1]).toMatch(/@[0-9a-f]{40}$/);
    expect(y).not.toMatch(/wrangler|git push|contents: write|curl .*-X (POST|PUT|DELETE)/);
  });
});
