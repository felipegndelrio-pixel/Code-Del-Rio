# Keepalive do Supabase de produção (plano Free)

Versão 1, 06/12/2026, branch `wip/keepalive` (base `v2.6.0-rc4` = `456d8b6`). **Nada disto está ativo**: o workflow só agenda a partir do branch padrão, e o `/api/health` só existe depois de um deploy. Sem deploy, sem ativação na `main` até a revisão.

**Rótulos:** FATO (verificado no código ou em fonte lida) · DADO DO USUÁRIO · INFERÊNCIA · A VALIDAR.

## 1. Conclusão
- **Escolha:** GitHub Actions (agenda diária) chamando `GET /api/health` (Pages Function nova, só leitura). Sem segredo no GitHub: só uma **variável** de repositório com a URL pública.
- **Alerta:** o job fica vermelho e o GitHub manda e-mail (§5). **A VALIDAR** no painel do fundador (fonte do GitHub não lida, §6).
- **O que NÃO está provado:** que uma consulta via API REST conta como "atividade" para o Supabase (§4). Só se prova esperando **8 dias ou mais** sem pausa; o critério de 3 dias não basta para isso.

## 2. Opções comparadas
| Opção | Prós | Contras | Veredito |
|---|---|---|---|
| **GitHub Actions + `/api/health`** | Sem infra nova na Cloudflare; alerta por e-mail nativo; credenciais do banco continuam só na Cloudflare; testável localmente | Agenda só no branch padrão; GitHub pode desativar agendados (§6); depende do site estar no ar | **Escolhida** |
| Cloudflare Worker + Cron Trigger | Roda na mesma conta do site | Cron é recurso de **Worker**, não de Pages Functions (FATO, §3); exige projeto Worker novo, deploy e o segredo do banco repetido nele (ou chamar o `/api/health` do mesmo jeito); alerta de falha precisaria ser montado à parte | Não agora |
| Serviço externo de monitor/cron (terceiro) | Independente do GitHub | Terceiro novo com conta e URL; política de privacidade e alerta diferentes; custo/limites não avaliados | Só como 2ª camada (§6) |

## 3. Fontes (o que foi lido)
- **FATO** (https://developers.cloudflare.com/workers/configuration/cron-triggers/, lida em 06/12/2026): "Cron Triggers allow users to map a cron expression to a Worker using a scheduled() handler"; execução em UTC; propagação pode levar até 15 minutos. A página não menciona Pages.
- **FATO** (https://developers.cloudflare.com/pages/functions/, lida em 06/12/2026): a página não lista Cron Triggers para Pages Functions e recomenda "Cloudflare Workers with Workers Static Assets" para apps que precisam de Cron Triggers. Que Pages **nunca** possa ter cron: **não declarado**.
- **NÃO LIDAS** (a rede desta sessão não resolve `supabase.com` nem `docs.github.com`: `getaddrinfo ENOTFOUND`): documentação do Supabase (pausa, backups) e do GitHub (agendamento, notificações). Tudo o que depende delas está marcado **A VALIDAR** abaixo. Não completei por memória.

## 4. O que conta como "atividade" para a pausa do Free
- **DADO DO USUÁRIO (revisor/fundador):** o projeto de produção foi pausado automaticamente após 7 dias sem atividade; foi reativado e está Healthy.
- **A VALIDAR:** a regra oficial (período, o que conta como atividade, aviso por e-mail antes da pausa, prazo para restaurar). Fonte a ler: documentação do Supabase sobre o plano Free e pausa de projetos (a URL exata não foi confirmada; procurar "pause" e "inactivity" em supabase.com/docs).
- **INFERÊNCIA (não prova):** uma consulta SQL real, vinda pela API REST com a chave de serviço, é atividade de banco. Por isso o `/api/health` faz um `SELECT` de verdade em `nexo_licenses` em vez de só responder 200.
- **Como provar:** deixar a rotina rodar **8 dias ou mais** (um dia além do prazo de 7) e conferir no painel que não houve pausa nem aviso. Se o Supabase mostrar aviso de pausa mesmo com a rotina verde, a inferência caiu: trocar a consulta (por exemplo, uma função SQL) ou usar outra forma de atividade, e reavaliar.

## 5. Como funciona e como o alerta chega
- **Endpoint** `GET|HEAD /api/health` (`functions/api/health.ts`, lógica em `handleHealth`): chama `store.ping()`, que faz **um** `GET /rest/v1/nexo_licenses?select=status&limit=1` com a chave de serviço que já existe no servidor. Só leitura, a coluna lida é só `status`, e **nada** do resultado vai na resposta.
- **Resposta:** `200 {"ok":true}` ou `503 {"ok":false}`. Nunca traz dado, nome de variável, URL do banco nem a causa (a causa vai só para o log da função, sem chave). Outro método → 405. Sem Supabase configurado → 503.
- **Proteção contra carga:** a rota é pública, então há no máximo 1 consulta ao banco a cada 30 s por instância; chamadas dentro da janela respondem 200 sem consultar. Falha nunca fica em cache.
- **Workflow autossuficiente** `.github/workflows/keepalive.yml`: `cron: '17 9 * * *'` (09:17 UTC), `permissions: {}`, **sem checkout, sem setup-node e sem script do repositório** (só este arquivo precisa estar no branch padrão), sem `secrets.*`. Um passo de bash: valida `KEEPALIVE_URL` contra `^https://[a-z0-9.-]+$`; `curl --max-time 15 --proto '=https'` a `<URL>/api/health`; até 3 tentativas com 20 s de espera; passa só com HTTP 200 e corpo **exatamente** `{"ok":true}`; nunca imprime o corpo. Disparo manual com a opção `force_fail` (teste do alerta).
- **`scripts/keepalive-check.mjs`** (opcional): contraparte em Node da mesma lógica, mantida só para uso local e testes; **o workflow não depende dele**.
- **Como o fundador recebe o alerta (A VALIDAR no painel dele):** falha do job → e-mail de workflow falhado do GitHub, enviado a quem o GitHub considera dono do agendamento (**INFERÊNCIA:** quem editou a linha do `cron` por último; garantir que seja a conta do fundador) e só se as notificações de **Actions** estiverem ligadas para e-mail nas configurações pessoais dele. Isto é a **primeira coisa a conferir no teste de falha**.
- **Lacuna do alerta:** se o workflow for desativado ou não rodar, **não há job vermelho** e portanto não há e-mail. Mitigação em §6.

## 6. Ressalvas conhecidas
| # | Ressalva | Fonte / estado |
|---|---|---|
| 1 | Agendamento só roda a partir do **branch padrão**. O branch padrão deste repositório é `claude/plataforma-gestao-projetos-vni4py` (lido em 06/12/2026 pela API do GitHub), **não** `main`. O arquivo precisa estar nele | FATO (branch padrão); regra do GitHub **A VALIDAR** (docs.github.com não lida) |
| 2 | O GitHub pode **desativar workflows agendados** em repositório **público** sem atividade por 60 dias. O repositório é público (FATO, API do GitHub) | **A VALIDAR** (fonte não lida; é o exemplo do revisor) |
| 3 | Execuções agendadas podem **atrasar** ou ser puladas em horário de pico | **A VALIDAR** |
| 4 | Falso alarme se o site (Cloudflare Pages) estiver fora: o job vermelho vale também como alerta de site fora | FATO (desenho) |
| 5 | Repositório público: o log do job é público. O script imprime só tentativa e HTTP, nunca corpo nem URL de banco; a URL do **site** (`KEEPALIVE_URL`) é pública de qualquer forma | FATO (código) |
| 6 | Atividade ≠ garantia: se a regra do Supabase não contar este tipo de consulta, o projeto pausa mesmo com o job verde | **A VALIDAR** (§4) |
| 7 | Quem recebe o e-mail depende de quem editou o `cron` e das notificações dele | **A VALIDAR** (§5) |
- **OPCIONAL (não implementado): monitor externo gratuito** que chame `https://<domínio>/api/health` e avise por e-mail se vier algo diferente de 200 (por exemplo UptimeRobot; plano gratuito, limites e privacidade **A VALIDAR**, fonte não lida). É uma segunda via de alerta e **cobre o caso de o workflow ser desativado** (ressalva 2) ou não rodar (ressalva 3), que o job vermelho não cobre. Alternativa sem terceiro: lembrete semanal para o fundador abrir a aba **Actions** e ver o último run verde.

## 7. Passos EXATOS do fundador (sem valores; nada foi feito)
1. **Revisão** do revisor sobre o SHA e o diff desta branch (antes de qualquer coisa).
2. **Deploy** de uma versão que contenha `/api/health` (fluxo normal de release; este commit não faz deploy). Depois, no navegador ou terminal: `GET https://<domínio>/api/health` deve responder `{"ok":true}`.
3. **Levar `.github/workflows/keepalive.yml` ao branch padrão** (hoje `claude/plataforma-gestao-projetos-vni4py`) conforme a revisão do revisor. **É o único arquivo necessário lá** (autossuficiente). Antes disso nada agenda.
4. GitHub > repositório > **Settings > Secrets and variables > Actions > aba Variables > New repository variable**: nome `KEEPALIVE_URL`, valor `https://<domínio de produção>` (sem barra no fim, sem caminho). É **variável**, não secret.
5. GitHub > **Settings > Actions > General**: Actions habilitado para o repositório.
6. GitHub > seu perfil > **Settings > Notifications**: seção **Actions**, notificações por **e-mail** ligadas (de preferência só falhas). **A VALIDAR** o nome exato dos controles na tela dele.
7. **Teste do alerta:** aba Actions > "Supabase keepalive" > **Run workflow** com `force_fail` marcado. Esperado: job vermelho e e-mail em poucos minutos.
8. **Teste normal:** **Run workflow** sem `force_fail`. Esperado: verde ("OK (tentativa 1/3): HTTP 200").
9. **Aceite:** rodadas agendadas verdes por 3 dias seguidos (critério pedido) e, para provar a inferência da §4, por **8 dias ou mais** sem pausa no painel do Supabase.

## 8. Proposta (NÃO implementada): export periódico das compras e licenças
**Situação (DADO DO USUÁRIO):** o painel mostra "No backups". **A VALIDAR** (doc do Supabase não lida): se o Free tem algum backup e o que o plano pago oferece.
- **Alcance:** as 6 tabelas `nexo_licenses`, `nexo_purchases`, `nexo_purchase_events`, `nexo_refunded_transactions`, `nexo_reconciliation_blocks`, `nexo_webhook_rejections` (FATO: nomes em `api/_lib/schema*.sql`). Contêm **e-mails de compradores**: dado pessoal (LGPD); tratar como tal.
- **Onde roda (recomendado): no PC do fundador**, agendado (Agendador de Tarefas do Windows), com `pg_dump` apenas das 6 tabelas. A senha do banco fica só no gerenciador de senhas e na sessão do comando, **nunca** em repositório, GitHub Secrets ou log.
- **Por que não no GitHub Actions:** exigiria a senha do banco como secret do GitHub (superfície nova) e, em repositório público, artefatos baixáveis por qualquer conta (**A VALIDAR**). Se um dia for usado, só com criptografia por chave pública antes de qualquer upload.
- **Criptografia:** cifrar antes de sair da máquina com **chave pública** (por exemplo `age`): o PC guarda só a pública; a **privada** fica offline (gerenciador de senhas e cópia impressa). Assim, o arquivo em nuvem é inútil sem a privada.
- **Destino:** pasta local mais uma cópia em armazenamento do próprio fundador (nuvem pessoal) **só do arquivo cifrado**.
- **Retenção:** 7 diários, 4 semanais, 12 mensais (ajustável); apagar o resto. Registrar a retenção na política de privacidade se ela citar backups (**A VALIDAR** com o texto legal).
- **Papel de leitura (pré-requisito, exige migração: tarefa separada):** um papel de banco só com `SELECT` nessas 6 tabelas para o export, em vez da senha de administrador. Não faz parte desta entrega (schema intocado).
- **Teste de restauração:** trimestral, em banco descartável, nunca em produção.
- **Frequência sugerida:** semanal (volume pequeno); diária se as vendas crescerem.
- **Não confundir:** o export protege contra perda de dados; **não** substitui o keepalive.

## 9. Impacto de uma pausa, pelo código (somente leitura; nada foi consultado em produção)
**Premissa (INFERÊNCIA):** com o projeto pausado, qualquer chamada ao Supabase falha (erro de rede ou HTTP de erro). Todo o código abaixo trata **as duas** formas como falha (`try/catch` e `!r.ok`). O comportamento exato do projeto pausado: **A VALIDAR** (doc do Supabase não lida).

| Fluxo | O que acontece com o banco fora (FATO, código) | Efeito para o cliente |
|---|---|---|
| Entrada já ativada, token válido | `LicenseGate` valida o token **no aparelho** (assinatura e `exp`), sem rede (`src/license/LicenseGate.tsx`, `config.ts`) | Continua entrando, até o `exp` do token (30 dias, `LICENSE_TTL_DAYS`) |
| **Renovação "de hora em hora" da Gumroad** | Roda no cliente: ao abrir/voltar à página, se o token tem mais de 1 h (`refreshAfterSec: 3600`). **Não é um job agendado.** No servidor, token com menos de 24 h (`GUMROAD_REVERIFY_AFTER_SEC`) volta **igual, sem tocar no banco** (`gumroad.ts` linha ~260). Com 24 h ou mais, consulta a Gumroad e **grava** no Supabase (`applyDecision`) | Dentro de 24 h do token: renova normal. Depois disso a gravação falha → **502** `falha_armazenamento` |
| **Cliente perde o acesso quando a renovação falha?** | **Não.** O cliente só encerra o acesso com **404 ou 401** (`nao_encontrado`); 502, 503, rede fora e 422 **mantêm o token** (`config.ts`, comentário "D1"). `LicenseGate` só limpa o token nesse caso | Sem logout por causa da pausa. O limite é o `exp` do token: **FATO** que quem renovou nas últimas 24 h tem ~29 dias de folga; uma pausa mais longa que o tempo restante do token derruba o acesso quando o `exp` passar |
| Entrada por e-mail (Hotmart, PT) e 1ª ativação (Gumroad/Paddle) | `lookup`/gravação falham → 502/503 (`handlers.ts`, `gumroad.ts`, `paddle.ts`) | **Comprador novo não consegue ativar** durante a pausa; mensagem "tente de novo em instantes" |
| **Webhook da Hotmart** | Falha de leitura/gravação → **500** `falha_armazenamento`, com o comentário no código "para a Hotmart reenviar" (`handleWebhook`) | A compra **não é registrada**. **Se a Hotmart reenvia, quantas vezes e por quanto tempo: A VALIDAR** (não está no código nem nos docs do repositório; fonte oficial da Hotmart não lida). Sem reenvio, a compra se perde: conceder à mão (`OPERACAO_EN.md`) |
| Webhook da Paddle e Ping da Gumroad | Falha → 503 (reenvio) | **Paddle live:** até 60 tentativas em ~2 dias (FATO em `PADDLE_ENTITLEMENT.md` §3, fonte da Paddle); esgotadas, dá para reenviar (*replay*). **Gumroad Ping:** política de reenvio **A VALIDAR** |
| **Reembolso durante a pausa** | A revogação também falha (500/503) | Até o reenvio pegar, o cliente reembolsado **mantém acesso** (não fecha por falha). Pausas longas pedem conferir reembolsos no painel de cada plataforma |

**Resposta direta:** sim, as renovações da Gumroad que passam de 24 h **falham** (502) com o banco pausado, mas **o cliente não perde acesso** por isso; o risco real é (a) compradores novos não ativarem, (b) webhooks da Hotmart/Gumroad possivelmente perdidos (reenvio A VALIDAR) e (c) acesso expirar se a pausa passar de ~29 dias.

## 10. O que foi e o que não foi verificado
- **Verificado:** testes automatizados de `ping`, `handleHealth`, do script Node e do **bash real do workflow** (executado com `curl` e `sleep` simulados, sem rede) em `tests/api/keepalive.test.ts`; typecheck, lint e a suíte completa (saída bruta no relatório).
- **Não verificado:** nenhuma chamada a produção, ao Supabase, ao GitHub Actions ou à Cloudflare; o workflow não rodou (não pode antes do branch padrão); o alerta por e-mail não foi testado; toda regra do Supabase e do GitHub marcada **A VALIDAR**; comportamento real do projeto pausado.
