# Natal Del Rio 2026 — guia rápido

Uma página só (`index.html`). Cada pessoa escaneia o QR code, digita nome e sobrenome e já vê a origem do sobrenome. Se quiser, põe uma **foto de perfil**: ela vira a bola dela na árvore da TV e aparece no cartão. Daí manda foto, recado, palavra para a nuvem, responde a **retrospectiva** (o que foi bom, o que manter, o que mudar) e joga o **Quiz de Natal** (10 perguntas fáceis, para criança e avô). Tudo aparece na TV na hora. O cartão pronto vai para o Instagram e o WhatsApp, já com uma **frase de inspiração** feita para a pessoa (renovar votos, confiança, esperança, gratidão ou união), a partir do significado do nome, do sobrenome e do que ela fez na festa. O cartão pode ser **para alguém** (vovó, tio, um amigo) e pode trazer o **“Feliz Natal” na língua da família**. Na TV e no celular, um **Papai Noel animado** comemora cada pessoa que chega, com **sininhos**.

**Tempo total de preparo:** cerca de 30 minutos, uma vez.

---

## 0. Ver antes de montar (2 min)

Abra `index.html` no notebook (dois cliques). Ela abre em **modo demonstração**: nada sai do aparelho.

- Versão do celular: o próprio `index.html`
- Versão da TV: acrescente `?modo=tv&demo=1` no fim do endereço → tecla **K** → **Carregar exemplos**

Os exemplos usam nomes fictícios.

---

## 1. Banco da festa (Supabase grátis, 10 min)

O banco leva fotos e recados dos celulares até a TV.

1. Crie uma conta em supabase.com.
2. Crie um **projeto novo** só para a festa. Não use projeto de trabalho. Região: São Paulo.
   - ⏳ **Projeto grátis parado por cerca de 1 semana é pausado** (o Supabase avisa por e-mail antes). Crie o projeto **no máximo 3 dias antes** da festa e, depois de pronto, use a página (ensaio) para gerar atividade. Se pausar: botão **Restore project** no painel.
3. Abra **SQL Editor → New query**. Cole **todo** o arquivo `supabase-natal.sql` e clique em **Run**.
4. No resultado aparecem dois códigos. Guarde os dois:
   - `codigo_da_sala` → vai no QR code
   - `pin_de_moderacao` → só para você, no notebook
5. Copie duas coisas do painel:
   - **Project URL** (`https://xxxx.supabase.co`): botão **Connect** ou **Project Settings → API**.
   - a chave **publishable** (`sb_publishable_…`): **Project Settings → API Keys**, aba **Publishable and secret API keys**. Se o projeto só tiver a chave **anon public** (aba *Legacy*), ela também serve, mas o QR fica mais denso.

> ⚠️ **Nunca** use a chave `secret` ou `service_role`. Ela dá acesso total ao banco.

Pode rodar o SQL de novo sem medo: ele não apaga nada e mantém o mesmo código e PIN.

> 🔄 **Já criou o projeto com uma versão anterior (1.0 a 1.2)?** Rode o `supabase-natal.sql` **de novo** (cole tudo no SQL Editor → Run).
> - Sem isso, a v1.0 recusa as respostas da Retrospectiva e a v1.1 e a v1.2 não guardam a **foto de perfil** (a pessoa entra do mesmo jeito, só sem a foto, e a página avisa).
> - Foi testado: a atualização mantém sala, PIN, pessoas e tudo o que já foi enviado.

---

## 2. Publicar a página (5 min, grátis)

A página precisa de um endereço `https://`. Ela não tem nenhuma chave dentro: a configuração vai só no QR code.

**Opção A — Netlify Drop (mais simples)**
1. Crie uma pasta com **só** o `index.html`.
2. Acesse app.netlify.com/drop e arraste a pasta.
3. Copie o endereço gerado (`https://algum-nome.netlify.app`).
4. ⚠️ **Entre ou crie uma conta Netlify e "reivindique" o site** (botão de claim/sign up que aparece na tela). Site solto, sem conta, pode ser apagado em cerca de 1 hora.
5. Para atualizar depois: no painel do site, **Deploys** → arraste a pasta de novo (o endereço não muda).

**Opção B — Cloudflare Pages**: Workers & Pages → Create → Pages → Upload assets → envie a mesma pasta.

Quem abrir o endereço **sem** o QR cai no modo demonstração e não vê nada da festa.

---

## 3. Notebook na TV (5 min)

1. Ligue o notebook na TV pelo HDMI e na tomada.
2. Desligue a suspensão da tela do notebook.
3. No Chrome ou no Edge, abra `https://SEU-ENDERECO/?modo=tv`.
4. Preencha a configuração: Project URL, chave publishable e código da sala. O endereço da página já vem preenchido.
5. Clique em **Testar e salvar**. Depois, em **Começar a festa na TV**. A tela cheia liga sozinha.

| Tecla | O que faz |
|---|---|
| ← → | troca de cena |
| P | pausa as cenas |
| M | moderação (pede o PIN) |
| S | liga/desliga o som (sininhos) |
| − / + | diminui/aumenta a imagem, se a TV cortar as bordas (0 volta ao normal) |
| N | o Papai Noel passa de trenó agora |
| F | tela cheia |
| K | configuração |
| C | testa a celebração da meia-noite |
| H | ajuda |

À meia-noite do dia 25, a TV faz a contagem, solta confete, toca "Noite Feliz" em sinos e o Papai Noel comemora.

**Som:** os sininhos são gerados pela própria página (não há arquivo de áudio). O navegador só libera o som depois de um clique: é para isso que existe o botão **Começar a festa na TV**.

**A TV cortou as bordas?** Algumas TVs "comem" a beirada da imagem. Aperte **−** até tudo aparecer. A escolha fica salva nesse notebook. A página se ajusta sozinha a qualquer resolução (testada de 960×540 a 3840×2160).

### Como a TV funciona ao vivo

- **A árvore fica sempre na tela** (à esquerda), com uma bola por pessoa e o **nome** embaixo. Quem pôs foto de perfil tem a **foto dentro da bola** (anel dourado para os Del Rio); quem não pôs fica com o enfeite escolhido (emoji). Quem entra ganha o enfeite na hora, com o nome em destaque por alguns segundos.
- **Papai Noel animado** no canto de baixo, à esquerda. A cada pessoa que entra, ele vibra, toca os sininhos e o balão diz "Ana chegou!". Se várias entram juntas, vira um aviso só ("Caio, Bia e mais 2 chegaram!").
- **Presentes embaixo da árvore:** começam com 3 e ganham mais um a cada 2 envios, até 12. Cheio, um presente pula a cada envio novo.
- **Trenó:** de tempos em tempos (ou com a tecla **N**), o Papai Noel cruza o céu da TV com guizos.
- **O QR e os contadores** (pessoas, fotos, recados, palavras) ficam sempre à direita. O QR ganhou um gorro de Papai Noel ao lado, sem cobrir o código (leitura testada).
- **No meio, as cenas se alternam:** fotos, nuvem de palavras, recados, retrospectiva, nomes, quiz, raízes e curiosidades da Espanha.
- **Tudo que chega pula para a tela:** palavra nova → cena da nuvem, com a palavra destacada; resposta da retrospectiva → cena da retrospectiva; foto, recado, memória e pessoa nova → aviso grande no meio; quiz → placar.
- A TV consulta o banco a cada **2 segundos**; os celulares, a cada 5.
- **Capacidade da árvore:** testada com até 30 pessoas, todas com o nome na tela. Quanto mais gente, menor a letra. Acima de cerca de 30 a 35 (depende do tamanho dos nomes), ficam na árvore as pessoas mais recentes e o contador mostra o total. Os nomes repetidos ganham a inicial do sobrenome (ex.: "Pedro S.").

---

## 4. QR code nas mesas

No notebook **já configurado**: tecla **H → Imprimir QR para a mesa**. São 4 cartões por folha A4.

Imprima desse notebook: o QR carrega a configuração da festa.

---

## 5. Ensaio no dia 24 (10 min, obrigatório)

Faça com **um iPhone e um Android**:

- [ ] Escanear o QR da TV e o QR impresso
- [ ] Entrar com nome e sobrenome e ver a origem
- [ ] Entrar **com foto de perfil** e ver a foto dentro da bola da árvore (e outra pessoa **sem foto**, com o emoji)
- [ ] Ver a foto de perfil no cartão antes de compartilhar
- [ ] No cartão, tocar nos 5 temas da frase de inspiração e em **Outra frase**; conferir se o nome da pessoa aparece com o significado certo
- [ ] Tocar em **Copiar legenda** e colar no WhatsApp: deve vir a frase + a legenda da festa
- [ ] Mandar uma foto e um recado e ver os dois na TV
- [ ] Mandar uma palavra e ver na nuvem da TV (ela aparece em poucos segundos)
- [ ] Responder a retrospectiva nas 3 categorias e ver na TV
- [ ] Ver o enfeite com o nome de quem entrou aparecer na árvore
- [ ] Compartilhar o cartão no Instagram Stories
- [ ] Compartilhar o cartão no Status do WhatsApp
- [ ] Ocultar um envio na TV (tecla **M** + PIN)
- [ ] Ver o Papai Noel vibrar na TV e o balão "Fulano chegou!" quando alguém entra; ouvir os sininhos
- [ ] No celular, tocar no Papai Noel do topo (ele vibra)
- [ ] No cartão, testar **Para alguém** e o **“Feliz Natal” na língua da sua família** (ligar e desligar)
- [ ] Ver se a TV mostra as bordas inteiras (se cortar: tecla **−**)

Se o menu de compartilhar não mostrar o Instagram, use **Baixar imagem** e poste pela galeria. No iPhone antigo, a imagem abre numa tela: toque e segure → **Salvar nas Fotos**.

Se tiver um **iPhone ou Android antigo** na família, inclua-o no ensaio.

---

## Celulares antigos e novos

A página foi feita para funcionar do iPhone 6 ao mais recente e de Androids de 2016 em diante.

| Aparelho | Meta | Situação |
|---|---|---|
| iPhone | iOS 12.2 em diante (iPhone 5s, 6 e mais novos) até o mais recente | Meta. Ver "Não verificado" abaixo. |
| Android | 7.0 em diante (Chrome 70+), Samsung Internet, Chrome atual | Meta. Testado no motor Chromium 70. |
| Mais antigo que isso | Android 6 ou iOS 11 e abaixo | Deve abrir, com visual simplificado. Não garantido. |

**Smart TV sem notebook:** o caminho recomendado continua sendo o notebook no HDMI. O navegador da própria TV deve abrir a página se o motor dele for Chromium 55 ou mais novo (em geral, Samsung de 2018 em diante e LG de 2020 em diante). **Isso não foi testado em TV real:** teste antes do dia 24. Em TV mais antiga, a página mostra um aviso pedindo o notebook no HDMI.

**O que a página faz sozinha nos aparelhos antigos**

- **Foto de câmera girada:** celular antigo desenha a foto deitada. A página lê a orientação da foto e endireita antes de enviar.
- **Salvar o cartão no iPhone:** o iPhone antigo não baixa arquivo pelo botão. A página abre a imagem e mostra: *toque e segure → Salvar nas Fotos*. O mesmo vale dentro do navegador do Instagram ou do Facebook.
- **Espaçamentos:** quando o navegador não conhece `gap` em flexbox (Safari antes do 14.1, Chrome antes do 84), a página liga um plano B com margens. A diferença de layout medida é de poucos pixels. Para ver esse plano B num computador: `?sg=1` no fim do endereço.
- **Neve:** em celular lento a página reduz a neve e depois desliga.
- **Emojis novos:** Androids até a versão 6 podem mostrar quadradinhos em alguns emojis (🤶 🦌 🥇 🥈 🥉 🥂). O texto continua legível.

**O que foi verificado (em computador, sem aparelho físico)**

- Motor real Chromium 70 (o de um Android 7): página abre, entra, nuvem, retrospectiva e quiz completos, sem erro. Os 8 casos de rotação de foto saem em pé.
- Larguras de 320 a 600 px sem corte nem rolagem lateral.
- Celular com processador 6× mais lento (simulado): sem erro, a entrada na festa leva 2 a 3 s.
- Salvar imagem em iPhone, Instagram embutido e Android: fluxo correto.
- v1.5: Papai Noel, presentes, trenó, balão de chegada, cartão "Para alguém" e saudação na língua da família testados também no motor Chromium 70, sem erro. O QR com gorro foi lido por um leitor de QR na TV e no cartão impresso.

**Não verificado: confira no ensaio do dia 24**

- iPhone físico com iOS 12 a 14 (o Safari antigo não roda neste ambiente de teste).
- Android físico antigo, Samsung Internet e câmera real girada.
- O tempo de carga em Wi-Fi fraco da casa.

---

## 6. Depois da festa (privacidade)

1. No notebook, abra `?modo=album` → **Baixar todas as fotos**.
2. Guarde as fotos e mande para a família.
3. Apague o projeto no Supabase: **Project Settings → General → Delete project**. Assim nomes, recados e fotos saem da internet.

---

## Segurança: o que está protegido e o que não está

| Item | Situação |
|---|---|
| Ler o banco direto | Bloqueado. Só funcionam as funções da festa. |
| Postar sem o QR | Bloqueado. Exige o código da sala. |
| Ocultar envios | Só com o PIN. Errar o PIN custa 1 segundo por tentativa. |
| Excesso de envios | Limite de 6 envios a cada 20 s e 200 por pessoa. Máximo de 300 pessoas. Respostas da retrospectiva: até 200 caracteres. |
| Palavrões | Filtro simples no celular. A moderação na TV resolve o resto. |
| Fotos | Ficam num link público com nome aleatório. Quem tiver o link consegue ver. |
| Foto de perfil | Opcional. Mesmas regras das fotos (link público com nome aleatório, apagada junto com o projeto). Quadrada, 384 px, rosto reconhecível. Tecla **M → Tirar a foto** remove só a foto de alguém, sem tirar a pessoa. Crianças: quem decide é o adulto responsável. |
| Foto do QR nas redes | **Não publique.** Quem tiver o QR consegue postar na TV. |

---

## Sobre o conteúdo

- **Sobrenomes:** dicionário próprio com 348 verbetes (427 grafias). Os textos seguem a etimologia tradicional.
- **Nomes:** dicionário com 161 verbetes (400 grafias).
- Quando o sobrenome não está no dicionário, a página mostra uma **pista** pelo formato (ex.: "-ez" espanhol). Isso é **hipótese**, e a página avisa.
- O texto "Del Rio" explica a origem do **sobrenome**. Não é a genealogia da família. A história do ramo da família quem conta é a família, pelo botão **Contar uma memória**.
- Para incluir um sobrenome, abra o `index.html` num editor de texto, procure `SOBRENOMES_TXT` e acrescente uma linha neste formato:
  `sobrenome|código do país|tradução curta|texto|marcas`
  - Marcas: `a` = de água, `n` = de Natal, `d` = origem debatida.
- **Frases de inspiração do cartão:** não vêm de internet nem de inteligência artificial. São 137 modelos escritos para a festa (5 temas), preenchidos no próprio celular com o significado do nome e do sobrenome (dos dicionários acima) e com o que a pessoa fez na festa (palavra da nuvem, respostas da retrospectiva, recado, foto, quiz). Quando a origem do nome ou do sobrenome é **debatida**, a frase diz “segundo a tradição…”. Para mudar ou acrescentar frases, procure `FRASES` no `index.html`.
- **Cartão “Para alguém”:** a pessoa escreve o nome de quem vai receber (ex.: "vovó Carmen") e, se quiser, o sobrenome. A frase passa a falar com essa pessoa, com o significado do nome dela (37 modelos próprios, `FRASES_PARA`). O cartão mostra "Para vovó Carmen" e é assinado por quem enviou.
- **“Feliz Natal” na língua da família (só no cartão):** 44 línguas. Liga sozinho **só** quando o sobrenome está no dicionário da festa (ex.: Rossi → "Buon Natale!"). Quando há apenas uma pista pelo formato do sobrenome, a página sugere a língua, mas deixa **desligado**. Sobrenome desconhecido: a pessoa escolhe a língua na lista ou deixa sem. Dá para desligar a qualquer momento. A TV e o título continuam só Del Rio ("¡Feliz Navidad!").
- **Traduções do “Feliz Natal”:** a validar com quem fala cada língua antes da festa. Em hebraico, "Chag Sameach!" quer dizer "boas festas" (é o cumprimento usual).

---

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "O código da festa não confere" | Confira o código da sala na tecla K |
| O celular abriu em modo demonstração | A pessoa abriu o link sem o QR. Peça para escanear o QR. |
| A foto não chega na TV | Teste o Wi-Fi da casa. A foto é reduzida no celular antes do envio. |
| A TV parou de atualizar | Confira a internet do notebook. Ela volta sozinha. |
| A retrospectiva dá erro ao enviar | Você criou o banco com a v1.0. Rode o `supabase-natal.sql` de novo. |
| A nuvem aparece "apagada" | É o exemplo (palavras cinza-escuras). Some assim que alguém manda a primeira palavra. |
| A foto de perfil não aparece (a pessoa entrou, mas a foto não foi) | O banco está na versão antiga. Rode o `supabase-natal.sql` de novo (seção 1). |
| A frase do cartão não fala do meu nome | O nome ou sobrenome não está no dicionário da festa (152 nomes e 346 sobrenomes). Vem uma frase geral de inspiração; a pessoa pode editar o texto à mão. |
| A foto sai deitada | Atualize a página e mande de novo. Se repetir, avise: é a rotação da câmera daquele aparelho. |
| O botão de baixar não baixa (iPhone) | É o esperado. Toque e segure na imagem que abriu e escolha **Salvar nas Fotos**. |
| O QR não lê de longe | Aproxime o celular ou use o QR impresso |
| A TV corta as bordas da imagem | Aperte **−** até tudo aparecer (**+** aumenta, **0** volta ao normal). Fica salvo nesse notebook. |
| Não sai som na TV | Clique em **Começar a festa na TV** (o navegador só libera o som depois de um clique). Confira a tecla **S** e o volume do notebook e da TV. |
| O cartão saiu com a língua errada | No cartão, troque a língua na lista ou desmarque **“Feliz Natal” na língua da sua família**. |

Versão 1.5.1 · Natal 2026
