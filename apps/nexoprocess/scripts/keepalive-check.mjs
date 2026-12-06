// Chama GET <origem>/api/health e falha (saída 1) se não vier 200 com {"ok":true}. Usado por .github/workflows/keepalive.yml.
// Uso: KEEPALIVE_URL=https://dominio node apps/nexoprocess/scripts/keepalive-check.mjs   (KEEPALIVE_FORCE_FAIL=1 força a falha: teste do alerta)
// Não usa segredo nenhum. Imprime só tentativa, HTTP e veredito; nunca o corpo da resposta. Saída 0 = banco respondeu; 1 = falhou; 2 = uso incorreto.
import { pathToFileURL } from 'node:url';

const TIMEOUT_MS = 15_000;

/** Aceita só https://host (sem usuário, caminho, query ou porta). Devolve a URL de saúde ou null. */
export function healthUrl(raw) {
  let parsed;
  try {
    parsed = new URL(String(raw ?? '').trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== '')) return null;
  return `${parsed.origin}/api/health`;
}

export async function keepalive({ url, attempts = 3, waitMs = 20_000, forceFail = false, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log } = {}) {
  if (forceFail) {
    log('FALHA FORÇADA (teste do alerta): nenhuma chamada foi feita.');
    return 1;
  }
  const target = healthUrl(url);
  if (!target) {
    log('ERRO: KEEPALIVE_URL ausente ou inválida (esperado https://dominio, sem caminho).');
    return 2;
  }
  for (let i = 1; i <= attempts; i++) {
    let verdict;
    try {
      const r = await fetchImpl(target, { method: 'GET', redirect: 'manual', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = await r.json().catch(() => null);
      if (r.status === 200 && body && body.ok === true) {
        log(`OK (tentativa ${i}/${attempts}): HTTP 200, banco respondeu.`);
        return 0;
      }
      verdict = `HTTP ${r.status}${r.status === 200 ? ' com corpo inesperado' : ''}`;
    } catch (e) {
      verdict = `sem resposta (${e instanceof Error ? e.name : 'erro'})`;
    }
    log(`FALHOU (tentativa ${i}/${attempts}): ${verdict}.`);
    if (i < attempts) await sleep(waitMs);
  }
  log('FALHOU: o banco não respondeu em todas as tentativas. O job fica vermelho (alerta por e-mail do GitHub).');
  return 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exit(await keepalive({ url: process.env.KEEPALIVE_URL, forceFail: process.env.KEEPALIVE_FORCE_FAIL === '1' }));
}
