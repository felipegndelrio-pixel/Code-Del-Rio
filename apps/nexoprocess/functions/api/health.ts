// Cloudflare Pages Function: GET /api/health → 200 {"ok":true} | 503 {"ok":false}.
// Consulta mínima e SOMENTE LEITURA ao Supabase com as credenciais que o servidor já tem (nenhum segredo novo). Gera atividade real no
// banco (plano Free pausa por inatividade). Chamada 1x/dia por .github/workflows/keepalive.yml. Não devolve dado nenhum.
import { handleHealth } from '../../api/_lib/handlers.js';
import { storeFromEnv, type Env } from '../../api/_lib/store.js';

export const onRequest = ({ request, env }: { request: Request; env: Env }): Promise<Response> => handleHealth(request, storeFromEnv(env));
