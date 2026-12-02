# Integração com a API do ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem integra o gateway por HTTP: o node n8n, um cliente próprio ou um agente de IA. Responde
quais rotas existem, quem pode chamar cada uma, que campos mandar, que respostas e erros esperar e
que eventos chegam por webhook.

## Visão geral

- **Base:** `https://api.conexozenvo.com` (o mesmo servidor também responde em
  `https://api.conexozenvo.cloud`). Todas as rotas ficam sob `/api`, menos `GET /health` e
  `GET /metrics`. O código não fixa domínio.
- **Produção e código:** este documento descreve a `main` no commit `2516b5b`. A produção roda o
  último deploy documentado (commit `768fb26`, de 15/09/2026, não verificado ao vivo); o que entrou
  na `main` depois só vale em produção após o próximo deploy manual. Situação atual em
  [STATUS.md](STATUS.md#produção-e-código).
- **Não existe homologação.** Qualquer teste contra a base acima fala com números reais.
- **Node n8n:** `n8n-nodes-conexozenvo-gateway`, publicado no npm, consome este contrato. A versão
  publicada não é verificável neste repositório.
- **Agentes de IA:** recorte seguro, regras e ferramentas de function calling em
  [ia/README.md](ia/README.md).
- **Códigos citados:** `D-xxx` são decisões em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md);
  `P-xxx` e `B-xxx` são pendências em [PLANO.md](PLANO.md).
- **Tipos TypeScript:** o pacote `packages/contracts` (`@whatsapp-gateway/contracts` 0.1.0) é
  privado e incompleto em relação à API (P-040). Diferenças conhecidas: `EventEnvelope` não tem
  `sessionId` e declara `session` e `engine` anuláveis (a API sempre manda os três preenchidos);
  `SendTextResponse` não tem `deduped`; `SendTextRequest` não tem `cold` nem `idempotencyKey`;
  `WEBHOOK_EVENTS` lista `*` e 6 eventos, mas o catálogo real é o da seção 3. O pacote declara também
  `SendTextRequest.mentions`, `SendReactionRequest` e `UpdateSessionRequest`. O node n8n publicado
  não depende desse pacote. Em caso de diferença, vale este documento.
- **Exemplos:** números, nomes, ids e chaves dos exemplos são fictícios.

## 1 Autenticação

| Credencial               | Como enviar                                       | Onde vale                                                                                                                                                 |
| ------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chave de API `cz_…`      | header `X-Api-Key`                                | rotas marcadas como "chave" neste documento (a maior parte de `/api`)                                                                                     |
| Login do painel (JWT)    | `Authorization: Bearer <token>` ou cookie `token` | as mesmas rotas da chave e também as de uso do painel (seção 17)                                                                                          |
| JWT do painel no SSE     | cookie `token` ou `?token=` na query              | só `GET /api/events/stream`                                                                                                                               |
| Token do link de conexão | `Authorization: Bearer <token>`                   | só `/api/public/connect` e `/api/public/connect/new-qr` (seção 11.6)                                                                                      |
| `METRICS_TOKEN`          | `Authorization: Bearer <token>` ou `?token=`      | só `GET /metrics`                                                                                                                                         |
| Nenhuma                  | não se aplica                                     | `GET /health`, `GET /api/branding`, `POST /api/auth/login`, `POST /api/auth/refresh` e `POST /api/auth/logout` (os dois últimos leem o cookie de refresh) |

Como cada guard decide (`apps/gateway/src/modules/iam/interface/`):

- **Rotas "chave"** (`ApiKeyAuthGuard`): se o header `X-Api-Key` veio, só ele conta; chave
  desconhecida ou revogada responde 401 `API key inválida ou revogada`, sem tentar o JWT. Sem o
  header, aceita o JWT por `Authorization: Bearer` ou pelo cookie `token`; JWT inválido responde 401
  `Token inválido`; nenhum dos dois responde 401 `Forneça X-Api-Key ou Bearer token`.
- **Rotas de uso do painel** (`JwtAuthGuard`): ignoram `X-Api-Key`. Uma chamada só com a chave
  responde 401 `Token ausente`. São `/api/auth/me`, `/api/api-keys`, `/api/users`, `/api/license`,
  `/api/audit`, `PUT /api/branding` e `/api/sessions/{sessao}/connect-link`.
- **Tempo real por SSE** (`SseAuthGuard`): `GET /api/events/stream` aceita só o JWT do painel, pelo
  cookie `token` ou por `?token=`. `X-Api-Key` e o header `Authorization` não servem. Quem integra com
  chave recebe eventos por webhook (seção 3).
- **Cookie e CSRF:** POST, PUT, PATCH e DELETE autenticados pelo cookie do painel passam por uma
  verificação: se vier `Origin`, ele precisa estar em `CORS_ORIGIN`; sem `Origin`, o
  `Sec-Fetch-Site` precisa ser `same-origin` ou `none`; fora disso, 403. Requisição sem nenhum dos
  dois headers (cliente que não é navegador) passa. A mesma verificação vale para
  `POST /api/auth/refresh` e `POST /api/auth/logout`. Chamadas com `X-Api-Key` ou `Bearer` não
  passam por ela.
- **CORS:** o navegador só pode enviar os headers `Content-Type` e `Authorization`. `X-Api-Key` não
  é liberado: a chave é para uso do lado do servidor.

**Chave de API.** Um usuário ADMIN cria no painel, card **API keys**. Formato `cz_` seguido de 32
caracteres. A chave aparece uma única vez; o banco guarda só o hash e o prefixo (11 primeiros
caracteres). A variável de ambiente `API_KEY` do gateway não é lida em tempo de execução: as chaves
válidas são só as geridas por `/api/api-keys`.

**Papéis.** `VIEWER` < `OPERATOR` < `ADMIN` < `OWNER`. Sem indicação contrária, rotas `GET`
exigem `VIEWER` e rotas `POST`, `PUT`, `PATCH` e `DELETE` exigem `OPERATOR`. Papel insuficiente
responde 403 `Acesso negado: requer papel <papel> ou superior`. A chave Completa equivale a ADMIN; a
chave com escopo segue a seção 1.1.

**Sessão na URL.** Nas rotas `/api/sessions/{sessao}/…` o valor pode ser o ID ou o nome da sessão:
o gateway procura primeiro pelo ID e depois pelo nome; sem resultado, 404
`Sessão não encontrada: <valor>`. Também aceitam nome ou ID: `GET /api/guardrail/{sessao}`,
`/api/observability/reply-rate/{sessao}`, `/api/observability/new-recipients/{sessao}` e
`/api/sessions/{sessao}/proxy`. Exceções que aceitam **só o ID**: `GET
/api/observability/timeline/{sessionId}` (com o nome devolve lista vazia, sem erro) e o campo
`sessionId` do corpo de `POST /api/campaigns`. Nome de sessão: 1 a 64 caracteres de
`[a-zA-Z0-9_-]`.

### 1.1 Chaves com escopo

Ao criar a chave, o painel oferece três presets (P-121, D-055). Os escopos entraram na `main` em
01/12/2026 e aguardam deploy: até lá, a produção trata toda chave como Completa.

| Preset no painel                   | `preset` na API      | Escopos gravados                                                                                                                    | Para quê                                                                                           |
| ---------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Atendimento / IA (recomendado)     | `atendimento-ia`     | `sessoes:ler` `saude:ler` `mensagens:ler` `mensagens:enviar` `mensagens:marcar-lida` `presenca` `contatos:ler` `contatos:verificar` | agente de IA ou atendimento; cobre as 11 ferramentas de [ia/ferramentas.json](ia/ferramentas.json) |
| Somente leitura                    | `somente-leitura`    | `sessoes:ler` `saude:ler` `mensagens:ler` `contatos:ler` `inbox:ler`                                                                | painéis e relatórios; não envia, não altera e não consulta o WhatsApp                              |
| Completo (acesso total, como hoje) | `completo` ou omitir | nenhum (`[]`)                                                                                                                       | integração de confiança, como o node n8n                                                           |

**Regra.** Chave sem escopo equivale a ADMIN em toda rota "chave". Isso vale para toda chave criada
antes de 01/12/2026 e para a criada pela API só com `name`. Chave com escopo equivale a OPERATOR
apenas nas rotas da tabela abaixo cujo escopo ela tem. Qualquer outra rota responde 403, antes de
validar o corpo e de resolver a sessão, com uma destas mensagens:

- `Chave sem permissão para esta ação: requer escopo <escopo>`: a rota está na tabela, mas a chave
  não tem o escopo;
- `Rota não disponível para chave restrita: nenhum escopo libera esta ação; use o painel ou uma chave Completa`:
  a rota não está na tabela (exemplos: start, stop, restart, logout, QR, localização, enquete,
  reação, encaminhar, grupos, canais, campanhas, bloquear ou salvar contato, perfil, config de envio,
  overrides do guard-rail, inventário, triagem da caixa única, `GET /api/guardrail/{sessao}`);
- `Rota de administração não disponível para chave restrita (requer papel ADMIN); use o painel ou uma chave Completa`:
  criar, renomear ou apagar sessão, webhooks, proxies, `PATCH /api/guardrail/config`.

O escopo não limita a sessão: uma chave restrita alcança todas as sessões (P-123). O escopo não
muda depois de criado; para trocar, crie outra chave e revogue a antiga. `mensagens:enviar` inclui
o primeiro contato (`cold: true`), e o guard-rail (423) vale igual. Webhook não tem escopo de
propósito: quem cadastra webhook recebe o conteúdo de todas as mensagens numa URL qualquer.

**Tabela rota e escopo.** Fonte executável:
`apps/gateway/src/modules/iam/interface/api-key-scope-routes.spec.ts`. Uma rota que ganha ou perde
escopo quebra esse teste até a tabela ser atualizada.

| Escopo                  | Rotas (`{s}` = sessão por nome ou ID, salvo nota)                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sessoes:ler`           | `GET /api/sessions` · `GET /api/sessions/{s}` · `GET /api/sessions/{s}/config`                                                                                                                                                                  |
| `saude:ler`             | `GET /api/sessions/{s}/health` · `GET /api/guardrail/config` · `GET /api/observability/summary` · `GET /api/observability/timeline/{sessionId}` (só ID) · `GET /api/observability/reply-rate/{s}` · `GET /api/observability/new-recipients/{s}` |
| `mensagens:ler`         | `GET /api/sessions/{s}/messages` · `GET …/messages/conversations` · `GET …/messages/search` · `GET …/messages/{msgId}/media`                                                                                                                    |
| `mensagens:enviar`      | `POST /api/sessions/{s}/messages/text` · `POST …/messages/media` · `POST …/messages/media-url`                                                                                                                                                  |
| `mensagens:marcar-lida` | `POST /api/sessions/{s}/messages/{msgId}/read`                                                                                                                                                                                                  |
| `presenca`              | `POST /api/sessions/{s}/presence`; `composing`, `recording` e `paused` valem para o chat; `available` e `unavailable` mudam a presença global da conta                                                                                          |
| `contatos:ler`          | `GET /api/sessions/{s}/contacts/directory` (diretório guardado no banco)                                                                                                                                                                        |
| `contatos:verificar`    | `POST /api/sessions/{s}/contacts/check` · `GET …/contacts/check-quota` · `GET …/contacts/{jid}/profile-picture` (consultam o WhatsApp ao vivo e servem para enumerar números)                                                                   |
| `inbox:ler`             | `GET /api/inbox/conversations` · `GET /api/inbox/messages`                                                                                                                                                                                      |

**Criar pela API** (só com o login do painel, papel ADMIN; seção 17): `POST /api/api-keys` com
`{"name":"agente-ia","preset":"atendimento-ia"}` ou `{"name":"agente-ia","scopes":["mensagens:ler","mensagens:enviar"]}`
devolve 201 `{id, name, prefix, key, scopes}`; a `key` aparece só nessa resposta. `name` tem de 1 a
60 caracteres. Só `{"name":"…"}` cria a chave Completa. Respondem 400: `preset` e `scopes` juntos;
`scopes: []` (para acesso total, omita os dois ou use `"preset":"completo"`); escopo fora do
catálogo; `preset` desconhecido. Escopo repetido é gravado uma vez, na ordem do catálogo.
`GET /api/api-keys` devolve `{id, name, prefix, scopes, lastUsedAt, revokedAt, createdAt}` de cada
chave (`scopes: []` = Completa). Tipos: `ApiKeyScope`, `ApiKeyPreset` e `API_KEY_PRESETS` em
`packages/contracts`.

### 1.2 Limite de requisições

| Balde                             | Teto por IP                                            | Observação                                                                    |
| --------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Global                            | 600/min (`RATE_LIMIT_MAX`; `0` desliga todos os tetos) | vale para todas as rotas, menos `GET /health`; inclui `GET /metrics`          |
| `POST /api/auth/login`            | 10/min                                                 | contador próprio: o tráfego da API não consome o do login, e o inverso também |
| `GET /api/public/connect`         | 120/min                                                | balde próprio                                                                 |
| `POST /api/public/connect/new-qr` | 10/min                                                 | balde próprio                                                                 |

Acima do teto: 429 `{"statusCode":429,"message":"Rate limit exceeded, retry in …"}`, sem `code`,
com os headers `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` (segundos) e
`retry-after`. A janela é fixa, de 1 minuto, contada da primeira requisição. O teto vale para
qualquer grafia do caminho (forma absoluta ou `%xx`). O 429 de negócio do link de conexão
(`CONNECT_LINK_NEW_QR_COOLDOWN`, seção 11.6) é outro: traz `code` e `retryAfterSeconds`. O CORS
responde `Access-Control-Max-Age: 600`.

## 2 Enviar mensagem

Todas as rotas de envio são "chave", papel OPERATOR, e exigem a sessão `WORKING`. Sucesso: 201.

```
POST /api/sessions/{sessao}/messages/text
{ "to": "5511999999999", "text": "olá", "cold": true, "idempotencyKey": "lead-42-msg-1" }
→ 201 { "id": "<keyId>", "to": "5511999999999@s.whatsapp.net", "deduped": false }
```

| Campo            | Regra                                                                 |
| ---------------- | --------------------------------------------------------------------- |
| `to`             | 5 a 40 caracteres: número com DDI e DDD ou JID                        |
| `text`           | 1 a 4096 caracteres                                                   |
| `cold`           | opcional; `true` marca primeiro contato permissionado                 |
| `idempotencyKey` | opcional, 1 a 200 caracteres                                          |
| `mentions`       | opcional, até 50 números ou JIDs a marcar com @ (texto e `media-url`) |

- **`cold: true`** marca o primeiro contato permissionado. A IA, ao responder, manda `cold: false`.
  Um envio `cold: true` numa sessão bloqueada responde 423 (seção 5).
- **`idempotencyKey`:** reenviar com a mesma chave não duplica; devolve o resultado anterior com
  `deduped: true`. Use sempre em nova tentativa. A intenção é reservada antes do envio, então a
  garantia vale também sob concorrência. Dois casos respondem 409: a mesma chave chegou com outro
  destinatário ou conteúdo (use uma chave nova); um envio com essa chave ainda está em andamento
  (aguarde e tente de novo). Falha de transporte (400) libera a chave para nova tentativa com o mesmo
  payload. A reserva fica guardada por `RETENTION_INTENTS_DAYS` (padrão 90 dias).
- **Sessão fora de `WORKING`:** 400 `Sessão não iniciada` ou `Sessão não está conectada`.
- **whatsapp-web.js:** o arquivo pode ter até 24 MB; acima disso a rota responde 400 sem chamar o
  WhatsApp Web (o teto geral de upload e de URL continua valendo para o Baileys). O envio espera até
  120 s. Um 400 com "sem confirmação" significa que o envio ainda pode terminar: não reenvie às
  cegas; com `idempotencyKey`, a reserva fica pendente até o resultado real. Confira a conversa antes
  de tentar de novo.
- **`mentions`:** funciona nas duas engines; cada número ou JID é convertido para o formato da
  engine. Exemplo: `{ "to": "5511999999999", "text": "olá @fulano", "mentions": ["5511888888888"] }`.

**Mídia por URL.** `POST /api/sessions/{sessao}/messages/media-url` com `to`, `url`, `type`
(`image`, `video`, `audio`, `document` ou `sticker`; ausente, o gateway deduz pelo mimetype),
`caption` (até 4096), `fileName` (até 255), `mimetype` (até 120), `mentions`, `cold` e
`idempotencyKey`. Resposta igual à do texto. Política de saída: a `url` precisa ser `http` ou
`https` pública, sem credenciais embutidas. São recusados com 400 `URL de mídia recusada` o destino
que resolve para rede privada, loopback ou metadados, o IPv6 que embute um IPv4 privado (NAT64,
6to4, Teredo, `::ffff:`), as faixas de documentação (`192.0.2.0/24`, `198.51.100.0/24`,
`203.0.113.0/24`, `2001:db8::/32`) e todo IPv6 fora de `2000::/3`. Redirects são revalidados. O
download tem teto `MEDIA_MAX_BYTES` (padrão 64 MB) e 20 s de timeout. Host interno legítimo entra em
`EGRESS_ALLOW_HOSTS`. A mesma política vale para webhook, campanha e fotos por URL.

**Mídia por upload.** `POST /api/sessions/{sessao}/messages/media` em `multipart/form-data`: um
arquivo no campo `file` e os campos de texto `to` (obrigatório), `type`, `caption`, `fileName`,
`ptt`, `cold` e `idempotencyKey` (`"true"` liga `cold` e `ptt`). Teto de 100 MB por arquivo. Os
campos valem em qualquer ordem, antes ou depois do arquivo. O nome enviado ao WhatsApp é o nome de
arquivo da parte `file`; o campo `fileName` só é usado quando essa parte chega sem nome. `type` fora
da lista da mídia por URL é ignorado, e o gateway deduz o tipo pelo mimetype. Erros: dois ou mais arquivos (413
`reach files limit`, nada é enviado), arquivo acima do teto ou mais de 1000 partes respondem 413;
campo com nome reservado (`toString`, `__proto__`) responde 400; parte de texto
declarada `application/json` com JSON inválido responde 406; sem arquivo ou sem `to` responde 400.

**Localização.** `POST /api/sessions/{sessao}/messages/location` com `to`, `latitude` (−90 a 90),
`longitude` (−180 a 180), `name` (até 255, opcional), `address` (até 500, opcional), `cold` e
`idempotencyKey`. Funciona nas duas engines.

**Enquete.** `POST /api/sessions/{sessao}/messages/poll` com `to`, `name` (1 a 255), `options` (2 a
12 opções de 1 a 100 caracteres), `multi` (múltipla escolha), `cold` e `idempotencyKey`. O envio
funciona nas duas engines. No Baileys, o voto do contato chega como mensagem `poll_vote` sem texto
(seção 3.2); no whatsapp-web.js, o voto não gera evento. Em nenhuma das duas a API expõe a opção
votada: ela só aparece no aplicativo.

**Reação.** `POST /api/sessions/{sessao}/messages/{msgId}/reaction` com `{ "emoji": "<um emoji>" }`
(até 20 caracteres); `emoji: ""` remove a reação. `msgId` é o keyId do WhatsApp. 404 se a mensagem
não for conhecida. Funciona nas duas engines.

### Encaminhar

`POST /api/sessions/{sessao}/messages/{msgId}/forward` com
`{ "to": ["5511999999999", "5511888888888"], "cold": false, "idempotencyKey": "fwd-lead-42" }`
(`cold` e `idempotencyKey` opcionais) encaminha como o WhatsApp Web: a cópia chega com o selo
"Encaminhada", a mídia é a mesma da original e não leva citação nem menções. `msgId` é o id interno
(`GET /messages`) ou o keyId (webhook) de uma mensagem desta sessão; de outra sessão, 404. Funciona
nas duas engines.

- **Limites:** 1 a 5 destinos por pedido, sem repetir (o mesmo número com e sem o 9º dígito conta
  como repetido: 400). Se a original já tem `forwardingScore` 5 ou mais, só 1 destino (400
  `FORWARD_LIMIT`). Um destino por vez, com 1 a 3 s entre os envios. Destinos aceitos: número, JID de
  contato (`@s.whatsapp.net` ou `@c.us`), grupo (`@g.us`) e `@lid`; canal (`@newsletter`) e lista ou
  status (`@broadcast`) respondem 400.
- **Cold:** destino sem conversa na sessão (nenhuma mensagem recebida desse contato ou grupo, no
  número exato; a variante com ou sem o 9º dígito não conta, porque pode ser outra pessoa) vira cold
  à força: passa pela trava do guard-rail e conta como primeiro contato no reply-rate. A cópia vai
  sempre para o número que você mandou. `cold: true` marca todos como cold; `cold: false` não tira o
  cold de quem não tem conversa (diferente de `/text`, onde o cold é só o que o cliente diz). Sessão
  bloqueada com algum destino cold responde 423 `SESSION_QUARANTINED` no pedido inteiro e nada é
  enviado, nem para quem tem conversa (separe os destinos se quiser mandar só para esses). Isso vale
  também na repetição de um pedido que já saiu em parte: o 423 traz `results`, os já enviados
  aparecem com `ok: true` e `deduped: true`, e repetir com a mesma chave não os reenvia.
- **Resposta 201:** `{ "results": [ { "target", "to", "ok", "id", "deduped", "cold", "idempotencyKey", "isForwarded"?, "forwardingScore"?, "confirmed"?, "status"?, "code"?, "error"? } ] }`,
  uma posição por destino, na ordem de `to` (`target` é o destino como veio; `id` é o keyId da
  cópia; `to` é o JID usado). Selo: original de terceiro sai com `isForwarded: true` e
  `forwardingScore` da original mais 1; original nossa sai sem selo se nunca foi encaminhada, ou com
  o mesmo contador se já era. `isForwarded` e `forwardingScore` não vêm em item `deduped` nem com
  `confirmed: false`. No whatsapp-web.js, `confirmed: false` com `id: null` significa que o WhatsApp
  Web encaminhou mas o id da cópia não chegou a tempo (a cópia ainda entra no webhook e no
  `GET /messages` se o eco chegar depois): não reenvie. Algum destino ok responde 201, e os que
  falharam trazem `ok: false`, `status` e `error`; nenhum ok responde o status comum (409, 400) ou
  400 `FORWARD_FAILED`, com `results` no corpo.
- **Recusas sem `results`** (antes de olhar os destinos): 400 de validação ou destino, 400
  `FORWARD_UNSUPPORTED` pelo tipo gravado, `FORWARD_LIMIT` pelo contador gravado, 404 e o 409 da chave
  do pedido. **Com `results`** (cada item com `status`, `code` e `error`): apagada ou editada, tipo
  vivo ou visualização única (`FORWARD_UNSUPPORTED`), original indisponível
  (`FORWARD_SOURCE_UNAVAILABLE`), contador vivo 5 ou mais (`FORWARD_LIMIT`), sessão não conectada
  (`FORWARD_FAILED`) e o 423, que traz `state` (`quarentena`, `banida` ou `pausa_manual`) e não traz
  `statusCode`.
- **Idempotência:** a chave vale para o pedido. Repetir a mesma mensagem com os mesmos destinos, em
  qualquer ordem, devolve `deduped: true` sem reenviar e retoma só os destinos que falharam; a mesma
  chave com outra mensagem ou outro conjunto de destinos responde 409. Cada destino usa a chave
  derivada `<idempotencyKey>:<destino>` (exemplo: `fwd-lead-42:5511999999999`), que vem em
  `results[i].idempotencyKey` e no webhook `message` da cópia. Não reutilize a chave derivada em
  outra rota (passa de 200 caracteres: 400). A repetição de um pedido que já saiu continua `deduped`
  mesmo que o contato apague ou edite a original depois.
- **`FORWARD_UNSUPPORTED`:** apagada, editada (P-069), visualização única, temporária expirada,
  enquete, evento, convite de grupo, localização em tempo real, respostas de botão ou lista,
  mensagens de empresa, voto, `other` e, no Baileys, figurinha animada (no whatsapp-web.js ela
  passa).
  **`FORWARD_SOURCE_UNAVAILABLE`:** no Baileys, o gateway guarda a original completa por
  `RETENTION_MESSAGE_RAW_DAYS` (padrão 7 dias); sem ela, só texto é encaminhado (mídia, localização
  e contato antigos, não). No whatsapp-web.js,
  a mensagem precisa estar no WhatsApp Web da sessão. Nesses casos, encaminhe pelo celular. Sem a
  original, o gateway só conhece `type` e `text` da linha: resposta de botão ou lista e mensagem de
  empresa (gravadas como `text`) saem como texto simples, com o selo e sem os botões. As marcas de
  apagada e editada (`revokedAt` e `editedAt`) só são gravadas pelo Baileys, a partir da migration
  `20260926052719_encaminhar_marcas_apagada_editada`, posterior ao último deploy documentado: um
  texto que o contato apagou ou editou antes disso não tem a marca e ainda é encaminhado.
- **Webhook da cópia:** evento `message` com `fromMe: true`, `source: "api"` (não é handoff),
  `isForwarded` e `forwardingScore` da cópia, `isCold` efetivo e a chave derivada. O chat de destino
  vai para "respondida" na caixa única (seção 13).

## 3 Webhooks

O webhook é o canal de eventos para quem integra com chave. Cadastro (papel ADMIN; a gestão completa
está na seção 3.3):

```
POST /api/webhooks
{ "url": "https://seu-n8n.exemplo.com/webhook/...", "events": ["*"], "secret": "<segredo de 8 a 128 caracteres>" }
```

Cada entrega é um POST JSON com o envelope `{ id, timestamp, event, sessionId, session, payload, engine }`:

| Campo       | Conteúdo                                                        |
| ----------- | --------------------------------------------------------------- |
| `id`        | ULID do evento                                                  |
| `timestamp` | publicação pelo gateway, em milissegundos                       |
| `event`     | nome do evento (catálogo abaixo)                                |
| `sessionId` | ID da sessão                                                    |
| `session`   | nome da sessão                                                  |
| `payload`   | dados do evento; o campo interno `raw` das mensagens é removido |
| `engine`    | `baileys` ou `wwebjs`                                           |

O `payload.timestamp` de mensagens, ACKs e reações é o horário do WhatsApp, em segundos.

**Assinatura.** Com `secret`, cada entrega traz `x-webhook-signature: sha512=<hex>`, o
HMAC-SHA512 do corpo JSON bruto com o `secret`. Exemplos de verificação em Node e Python em
[ia/README.md](ia/README.md).

**Entrega.** Timeout de 10 s; qualquer 2xx é sucesso; redirect não é seguido (a assinatura não vaza
para outro host). Falha gera nova tentativa até `maxAttempts`, com espera exponencial de base 2 s.
Esgotou, ou o destino passou a resolver para rede proibida: o evento vai para a dead-letter (seção 6).
Os `headers` customizados não sobrescrevem `content-type`, `content-length`, `host`,
`transfer-encoding`, `connection` nem `x-webhook-signature`. Um evento é entregue uma vez por webhook
mesmo com várias réplicas do gateway.

**Filtro.** O webhook recebe o evento quando o `sessionId` dele é nulo (todas as sessões) ou igual
ao ID ou ao nome da sessão, e quando `events` contém `*` ou o nome do evento.

**Política de saída.** A `url` segue a mesma política da mídia por URL (seção 2): destino privado,
loopback ou de metadados é recusado no cadastro com 400 `URL do webhook recusada: …` e, se o DNS
mudar depois, na entrega (o evento vai direto para a dead-letter, com o motivo). Host que ainda não
resolve no DNS pode ser cadastrado; a entrega revalida. n8n na mesma rede Docker: o operador libera
o host em `EGRESS_ALLOW_HOSTS`.

Catálogo de eventos emitidos:

| Evento                                                                                               | Quando                                                                                                                                                                                 | Payload                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `message`                                                                                            | mensagem recebida ou eco de envio                                                                                                                                                      | `keyId, chatJid, senderJid, fromMe, type, text, timestamp`, e opcionais `isCold`, `idempotencyKey`, `source` (`api`, `phone` ou null), `mediaType`, `mimetype`, `fileName`, `fileSize`, `mediaKey`, `mediaUrl`, `isForwarded`, `forwardingScore` (seção 3.2) |
| `message.ack`                                                                                        | entrega, leitura ou erro                                                                                                                                                               | `{ keyId, chatJid, fromMe, status, timestamp }` com `status` `sent`, `delivered`, `read` ou `error`; case por `sessionId` + `keyId`                                                                                                                          |
| `message.reaction`                                                                                   | o contato ou você reagiu                                                                                                                                                               | `{ keyId (mensagem-alvo), chatJid, senderJid (quem reagiu), emoji ('' = removida), fromMe, timestamp }`; é o único canal da reação                                                                                                                           |
| `session.status`                                                                                     | o estado da sessão mudou                                                                                                                                                               | `{ status, meJid?, mePushName?, error?, lastErrorDetails? }`; `lastErrorDetails: { code, reason }` traz o código e o motivo brutos da desconexão no Baileys                                                                                                  |
| `session.client_too_old`                                                                             | o WhatsApp recusou o protocolo (405, Baileys)                                                                                                                                          | `{ code: 405, reason }`; a sessão fica `FAILED` na hora, sem as cinco tentativas de reconexão                                                                                                                                                                |
| `session.recovered`, `session.throttled`, `session.quarantined`, `session.warming`, `session.banned` | o guard-rail mudou o estado da sessão para `ativa`, `throttled`, `quarentena`, `aquecimento` ou `banida`; `session.banned` não sai hoje, porque nenhum código leva a sessão a `banida` | `{ state, motivo, quarentena_desde, cooldown_ate, reply_rate, amostra, cap_novo }`; `cap_novo` é sempre `null`                                                                                                                                               |
| `signal.463`, `signal.restriction`                                                                   | sinal duro do WhatsApp; hoje só sai `signal.463` (`reachoutTimeLock` e `message-capping` não geram evento `signal.*`, e nenhum código produz `restriction`)                            | `{ signal }`                                                                                                                                                                                                                                                 |
| `session.restricted`                                                                                 | pausa nativa de envio no Baileys                                                                                                                                                       | `{ signal, pausedUntil, timeEnforcementEnds, source, enforcementType }`; `signal` é `463`, `reachoutTimeLock` ou `message-capping`; datas ISO UTC                                                                                                            |
| `send.blocked`                                                                                       | o guard-rail barrou um envio                                                                                                                                                           | `{ state, motivo }` ou, na pausa nativa, `{ state: "quarentena", motivo, restriction_until }`                                                                                                                                                                |
| `webhook.test`                                                                                       | `POST /api/webhooks/{id}/test`                                                                                                                                                         | `{ message: "Teste do WhatsApp Gateway" }`; `engine` fixo `baileys`; `sessionId` e `session` valem `global` no webhook global e, no webhook de uma sessão, repetem o `sessionId` do cadastro (ID ou nome, como foi cadastrado)                               |

O cadastro aceita qualquer texto em `events`; só os nomes acima são emitidos. `pausa_manual` não
emite evento. Não existe evento de bloqueio ou denúncia: o WhatsApp não expõe essa informação.

- **Handoff:** `message` com `fromMe: true` e `source: "phone"` significa que um humano respondeu
  pelo celular: pause a IA naquele chat. Reação pelo celular não gera `message` e não é handoff.
  `message.reaction` não tem `source`: reação pela API e pelo celular chegam iguais (`fromMe: true`).
- **`session.status` sem repetição:** só é entregue quando o estado muda (mesmo `status` e mesmo
  `error` consecutivos não saem de novo). Uma reconexão transitória que volta a `WORKING` não gera
  evento. Trate a transição, não a contagem: não conte quantos `WORKING` chegaram para inferir
  reconexões (use `message.ack` ou a linha do tempo da seção 4.2). `lastErrorDetails` pode mudar no
  cadastro da sessão sem novo `session.status` e não entra na comparação de repetição.
- **`session.restricted`:** `source: "temporary"` indica prazo provisório: a notificação
  `reachoutTimeLock` do Baileys pode trazer um prazo do servidor ou um criado pela biblioteca como
  agora mais 60 s, e o evento não informa qual. O gateway conserva um prazo válido dessa
  notificação, mesmo acima de 60 s, mas publica `timeEnforcementEnds: null` até a resposta direta de
  `fetchAccountReachoutTimelock()`, a única que publica `source: "timeEnforcementEnds"`. A espera por
  essa consulta tem teto de 3 s, sem cancelar a consulta: uma resposta tardia ainda confirma o prazo
  se a consulta e a conexão continuarem as mesmas. `source: "cycle_end_timestamp"` é o prazo do
  capping, não o prazo confirmado; um ciclo mais curto não encurta uma pausa `temporary` já gravada.
  Uma sessão pode gerar um alerta provisório e depois outro confirmado, e a própria consulta pode
  produzir mais um alerta provisório: trate mudança de `source` ou `pausedUntil` como atualização da
  mesma restrição e agrupe por `sessionId`, `source` e `pausedUntil`.

### 3.1 Mídia recebida

Mensagens de mídia chegam com `mediaType`, `mimetype` e `fileSize` e, quando o binário foi
armazenado, também `mediaKey` e `mediaUrl` (URL S3 pré-assinada, validade `MEDIA_URL_TTL`, padrão
3600 s). Para obter os bytes sem depender do S3 público nem da validade, baixe pelo gateway:

```
GET /api/sessions/{sessao}/messages/{msgId}/media
Header: X-Api-Key: <chave>          (ou o login do painel)
→ 200  Content-Type = mimetype original; corpo = bytes da mídia
→ 404  motivo (mensagem sem mídia, binário não armazenado ou expirado)
→ 503  "Armazenamento de mídia indisponível no momento" (S3 fora; tente de novo)
```

- `{msgId}` aceita o keyId do WhatsApp (o do webhook) ou o `id` interno (ULID) do `GET /messages`.
- **Nome do arquivo:** `Content-Disposition: inline; filename="<nome>"` quando o `fileName` cabe no
  Latin-1 e não tem `%`, `\`, `;` nem `=`. Nos outros casos sai o par
  `filename="<nome ASCII, com o resto trocado por _>"; filename*=UTF-8''<nome percent-encoded>`
  (RFC 5987). No n8n, nome fora do Latin-1 com apóstrofo chega cortado no apóstrofo; o nome exato
  está sempre no `fileName` do `GET /messages`. Se o `mimetype` da mensagem não cabe num header, vale
  o tipo do objeto no S3 ou `application/octet-stream`.
- **Pré-requisito:** o gateway só guarda o binário com o S3 configurado (variáveis `S3_*`; ver
  [MANUTENCAO.md](MANUTENCAO.md)). Sem S3, a mensagem chega só com metadados e o download responde 404.
- **whatsapp-web.js:** mídia recebida em grupo sai só com metadados, sem `mediaKey` (o download
  responde 404), salvo `WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA=true` no gateway. Mídia 1:1 baixa em blocos
  de 2 MB, com teto de 24 MB e fila por sessão.
- **Baileys:** a mídia recebida tem até 90 s para baixar, incluindo uma tentativa de reupload de até
  20 s quando a CDN responde 404 ou 410; o reupload depende de outro aparelho ainda ter a mídia, e os
  90 s não incluem a gravação no S3. Foto, áudio, documento, vídeo e vídeo redondo seguem o mesmo
  contrato. O download usa o proxy HTTP ou HTTPS da sessão; com proxy SOCKS, o download automático
  não foi validado e a mensagem sai só com metadados. O mesmo vale se o download, o reupload ou a
  gravação falharem; nesses casos o download pelo gateway responde 404. Teste a presença de
  `mediaKey` antes de baixar.
- Fluxo n8n típico: webhook `message` com `mediaType=audio`, depois HTTP Request
  `GET …/messages/{{$json.payload.keyId}}/media` com resposta em arquivo, depois transcrição.

### 3.2 Conteúdo das mensagens

O evento `message` e o `GET /messages` trazem o conteúdo como o WhatsApp Web mostra, com o mesmo
texto nas duas engines:

| `type`                                       | Quando                                                                              | `text`                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `text`                                       | texto, resposta de botão, lista ou fluxo, mensagem de empresa (menu, lista, modelo) | o texto                                                                |
| `image` `video` `audio` `document` `sticker` | mídia (vídeo redondo = `video`; figurinha animada = `sticker`)                      | a legenda ou null; bytes pela seção 3.1                                |
| `location`                                   | localização fixa ou em tempo real                                                   | `Nome — Endereço` e uma linha com `https://maps.google.com/?q=lat,lng` |
| `contact`                                    | cartão de contato (um ou vários)                                                    | `Nome — telefone(s)`, um contato por linha                             |
| `poll`                                       | enquete                                                                             | a pergunta e uma opção por linha (`• opção`)                           |
| `event`                                      | evento                                                                              | nome e descrição                                                       |
| `group_invite`                               | convite de grupo                                                                    | nome do grupo e legenda                                                |
| `poll_vote`                                  | o contato votou numa enquete (Baileys)                                              | null (o voto é cifrado); conta no reply-rate                           |
| `other`                                      | tipo sem cartão próprio (produto, pedido, pagamento) ou desconhecido                | resumo legível quando houver, senão null                               |

- **Reação não é `message`.** Ela sai só como `message.reaction`, é gravada e aparece em
  `reactions[]` da mensagem-alvo no `GET /messages` (seção 12). Webhook que assina só `["message"]`
  não recebe reação.
- **Não viram `message`:** reação (inclusive cifrada), voto nosso, resposta a evento, fixar ou
  manter, pedido de telefone, menção em status, álbum-mãe (cada foto chega como mensagem própria),
  editada ou apagada (P-069), notificações de sistema e ligação (`call_log`, whatsapp-web.js).
- **Selo "Encaminhada":** `isForwarded` (boolean) e `forwardingScore` (null quando não é
  encaminhada). Nos ecos de envio pela API (`source: "api"`) os dois não vêm, exceto no eco do
  encaminhar. "Encaminhada com frequência" no WhatsApp corresponde a `forwardingScore >= 5`.
- **Ecos de localização e enquete enviadas pela API:** trazem o mesmo texto da tabela acima. Para
  comparar com o que foi enviado, use a primeira linha da enquete e as coordenadas do link da
  localização.
- **`senderJid` em grupo:** numa mensagem recebida em grupo (`chatJid` termina em `@g.us`),
  `senderJid` é o participante que escreveu: telefone quando conhecido (`@s.whatsapp.net` no Baileys,
  `@c.us` no whatsapp-web.js) ou `@lid` quando o WhatsApp não revela o número. Linhas antigas do banco
  podem trazer o JID do grupo; as importadas pelo `/sync` do whatsapp-web.js trazem o autor cru, às
  vezes `@lid`, então a mesma pessoa pode aparecer com `@lid` nas linhas antigas e com telefone nas
  novas. No whatsapp-web.js o `@lid` só vira telefone pelo cache da sessão; o gateway não consulta o
  WhatsApp para descobrir o número. Não mudam: conversa 1:1, mensagens nossas e grupo sem
  participante na chave. Em `message.reaction`, `senderJid` é quem reagiu (em grupo, o participante)
  e o `chatJid` vem no mesmo formato do das mensagens.
- **Fila offline do Baileys:** mensagens de terceiros recebidas durante queda, reconexão ou deploy
  chegam pelo mesmo evento `message`, com o `payload.timestamp` original. Só entram mensagens com até
  48 h (tolerância de 5 min para relógio adiantado), uma vez por `sessionId` + `keyId`. Ecos de envio
  da API ou do celular, status e canais nessa fila não viram `message`. Para não responder a uma
  entrada antiga, compare `payload.timestamp` com o `timestamp` do envelope.

**O que conferir nos fluxos n8n.** Estes comportamentos entraram na `main` depois do último deploy
documentado (Visão geral); confira antes do próximo deploy:

1. Fluxo que tratava reação como "lead respondeu" para de disparar se o webhook assina só
   `["message"]`. Para voltar a receber: no Trigger do node n8n, troque **Events** para **All Events
   (`*`)** e salve; logo depois do Trigger, ponha um Switch por `{{$json.event}}` (`message` segue a
   lógica atual, `message.reaction` vai para um ramo próprio, o resto, como `message.ack`,
   `session.*` e `webhook.test`, é descartado). Sem o Switch, um `message.ack` de mensagem recebida
   (`fromMe: false`) chegaria na IA. Alternativa: um nó Webhook do n8n separado,
   com URL própria, cadastrado por `POST /api/webhooks` com `["message.reaction"]`.
2. Nunca cadastre webhook, pela API ou pelo painel, na URL de um Trigger (`…/webhook/<id>/webhook`):
   o nó adota o webhook pela URL e, no próximo salvar, apaga o original, e o fluxo para de receber
   `message` sem aviso. Não crie um segundo webhook com `message` para a mesma
   URL: cada mensagem chegaria em dobro e a IA responderia duas vezes. O painel não edita eventos:
   remova e recrie.
3. Filtros que descartam `type === "other"` ou `text == null` ficam inofensivos.
4. A IA de atendimento deixa de ser acionada por reação; localização, contato, enquete, evento e
   convite passam a chegar com texto. No Baileys, menus, listas e modelos de robôs de empresa chegam
   como `text`: filtre por remetente ou `type` se não quiser a IA conversando com robôs.
5. Handoff: reação, voto e fixar feitos pelo dono no celular não pausam a IA (só texto ou mídia com
   `source: "phone"` pausam).
6. Quem lia `message.reaction.senderJid` recebia `""` em conversa 1:1 e, em grupo, o autor da
   mensagem-alvo; agora é quem reagiu.
7. Sessões whatsapp-web.js: filtros `type === "text"` param de pegar enquete, evento, localização e
   contato; mídia sem arquivo chega como `image`, `video` etc., com `mediaType` e sem `mediaKey`
   (antes vinha `text` com a miniatura em base64).
8. Fluxos com `["*"]` deixam de receber a reação em dobro (`message` mais `message.reaction`):
   remova o dedup feito para isso.
9. Reação do contato conta como resposta no reply-rate (seção 4).
10. Para responder num grupo, mande sempre para `payload.chatJid`. Usar `senderJid` como destino
    manda no privado do participante, como contato frio, fora do contexto e com risco para a conta.
    Detecte grupo por `chatJid.endsWith('@g.us')`, nunca por `senderJid`.

### 3.3 Cadastro e gestão de webhooks

Todas as rotas são "chave", papel ADMIN.

| Método e caminho                  | Para que serve                                      | Resposta                                                                       |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| `GET /api/webhooks`               | lista os webhooks                                   | `[{ id, sessionId, url, events, hasSecret, enabled, maxAttempts, createdAt }]` |
| `POST /api/webhooks`              | cadastra                                            | o item criado, no mesmo formato                                                |
| `POST /api/webhooks/{id}/enable`  | liga                                                | `{ ok: true }`                                                                 |
| `POST /api/webhooks/{id}/disable` | desliga sem apagar                                  | `{ ok: true }`                                                                 |
| `DELETE /api/webhooks/{id}`       | apaga                                               | `{ ok: true }`                                                                 |
| `POST /api/webhooks/{id}/test`    | enfileira um `webhook.test` com uma única tentativa | `{ ok: true }`                                                                 |

Campos do cadastro: `url` (obrigatória), `events` (lista com ao menos 1 nome; `*` assina tudo),
`sessionId` (ID ou nome; ausente ou nulo = todas as sessões), `secret` (8 a 128 caracteres),
`headers` (objeto de texto), `enabled` (padrão `true`) e `maxAttempts` (1 a 20, padrão 5). O
`secret` nunca volta nas respostas: `hasSecret` diz se existe. `id` inexistente responde 404
`Webhook não encontrado`.

## 4 Saúde e reply-rate

```
GET /api/sessions/{sessao}/health
→ { sessionId, state, reply_rate, amostra, reliable, delivery_rate, read_rate, score, cap_base, cap_atual, quarentena_desde, cooldown_ate, restriction_until, ultimos_sinais, enforce }
GET /api/observability/reply-rate/{sessao}?window=7   # ou 30; sem window devolve as duas janelas
GET /api/sessions?state=ativa,aquecimento             # filtra a listagem pelo estado do guard-rail
```

Todas são "chave", papel VIEWER, escopo `saude:ler` (a listagem usa `sessoes:ler`).

- `reply_rate` exclui cold-sends com menos de 72 h. Amostra mínima (`nmin`) padrão 20, ajustável
  (seção 5).
- Resposta é mensagem ou reação do contato em até 72 h do cold. O voto em enquete conta como
  mensagem `poll_vote`. Não contam: fixar ou manter, resposta a evento, pedido de telefone, ligação,
  menção em status e notificações de sistema.
- Cada resultado do reply-rate traz `ambiguousMature`: cold maduros sem resposta confirmada que têm
  reação de atribuição inconclusiva. `responded` conta só respostas comprovadas; `sample`
  (`coldMature`) e o denominador não mudam por causa dela. `reliable` exige
  amostra maior ou igual a `nmin` e `ambiguousMature` igual a 0. Com ambiguidade relevante, o
  guard-rail mantém o estado atual. A regra completa do cálculo está no [FSD.md](FSD.md).
- Recibo que chega antes da mensagem é guardado e aplicado depois, então `delivery_rate` e
  `read_rate` contam também ACKs recuperados. Não há evento novo nem mudança no payload de
  `message.ack`.

### 4.1 Novos destinatários em 30 dias

`GET /api/observability/new-recipients/{sessao}` (nome ou ID) devolve
`{ sessionId, windowDays: 30, newRecipients, responded, withoutResponse, unresolvedLidRecipients, computedAt, windowStartedAt, basis: "first-observed-outbound", coverage: "retained-history" }`.
Conta destinos individuais cujo primeiro envio retido ocorreu nos últimos 30 dias, sem mensagem
recebida antes, e quantos responderam depois (mensagem ou reação). Exclui conversa consigo mesmo,
grupos e canais. Não depende de `isCold` e não altera o guard-rail nem os envios. JIDs de telefone
(`@c.us`, `@s.whatsapp.net`) contam como a mesma pessoa; um `@lid` só se une a um telefone por
vínculo único gravado no diretório da mesma sessão, sem consultar o WhatsApp nem deduzir o 9º
dígito. Mensagem recebida no mesmo segundo do primeiro envio conta como resposta (a precisão do
WhatsApp é de segundos e não prova a ordem). A retenção do banco limita o que é "novo".

### 4.2 Resumo do processo e linha do tempo

| Rota                                                   | Resposta                                                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/observability/summary`                       | `{ uptimeSeconds, rssBytes, heapUsedBytes, heapUsedPct, heapLimitBytes, memoryUsedPct, containerLimitBytes, sessions, messages: { out, in } }` |
| `GET /api/observability/timeline/{sessionId}?limit=50` | eventos da sessão, mais recentes primeiro: `[{ id, type, status, detail, at }]`; `limit` de 1 a 200, padrão 50; aceita só o ID da sessão       |

As duas são "chave", papel VIEWER, escopo `saude:ler`.

### 4.3 Métricas Prometheus

`GET /metrics` fica fora de `/api` e exige `METRICS_TOKEN` por `Authorization: Bearer <token>` ou
`?token=<token>`. Sem a variável configurada no gateway, ou com token errado, responde 401. Entre as
métricas está `wa_disconnects_total{engine,code}`: o total de `connection.update` com `close` desde
o boot do processo, incluindo o 515 do pareamento; `code` cobre 401, 403, 405, 408, 411, 428, 440,
500, 503 e 515, e usa `other` para código ausente ou desconhecido. O valor zera quando o processo
reinicia; para alertas, use `rate()` no Prometheus.

## 5 Guard-rail

Estados: `ativa`, `throttled`, `quarentena`, `aquecimento`, `banida`, `pausa_manual`.

- **Trava de primeiro contato:** um envio `cold: true` numa sessão em `quarentena`, `banida` ou
  `pausa_manual` responde 423 `SESSION_QUARANTINED` (`{ code, state, message }`, sem `statusCode`).
  Sem restrição nativa, `cold: false` passa por esses estados. Trate o 423 ramificando e
  reenfileirando o lead.
- **Restrição nativa do Baileys:** `463`, `reachoutTimeLock` ativo ou `message-capping.update` com
  `capping_status=CAPPED` pausam todos os envios de mensagem da sessão (inclusive `cold: false`,
  mídia, localização, enquete, reação, encaminhamento e campanha) com o mesmo 423 e
  `state: "quarentena"`. O estado do guard-rail não vira `banida` nem quarentena de 48 h por `463`.
  O prazo efetivo é `restriction_until` em `GET /api/sessions/{sessao}/health`; ao vencer, o próximo
  envio passa sem `/activate`, restart ou `/resume` da campanha. O prazo confirmado por
  `fetchAccountReachoutTimelock()` prevalece sobre o do capping. Essa consulta espera no máximo 3 s e
  roda com intervalo mínimo de 30 s; enquanto ela falha ou não responde, o prazo da notificação
  continua provisório (seção 3). Sem prazo válido, o fallback é de 60 s. O vencimento local de um
  prazo provisório não confirma que a restrição acabou no WhatsApp. Assine `session.restricted` ou
  `*` para receber o alerta.
- **Quarentena e cooldown:** uma sessão em quarentena só volta a `ativa` depois de `cooldown_ate`. A
  quarentena aplicada por override manual só sai por outro override (`activate` ou `warmup`). `401`
  (logout) da engine não vira `banida`. Hoje nenhum código produz os sinais `ban` ou `restriction`: a restrição nativa chega como `463`, `reachoutTimeLock` ou `message-capping` e só pausa os envios até o prazo (item anterior). Por isso a passagem automática para `banida` não acontece, e `signal.restriction` e `session.banned` não saem hoje. Se esses sinais passarem a existir, só mudarão o estado com `GUARDRAIL_ENFORCE=true`; em observação, ficarão só em `ultimos_sinais` do `/health`.
- **Modo observação:** com `GUARDRAIL_ENFORCE=false` (padrão), a avaliação automática mede mas não
  aplica quarentena. O override manual continua bloqueando. A pausa nativa vale nos dois modos.
- **Avaliar:** `GET /api/guardrail/{sessao}` (papel VIEWER, sem escopo) devolve
  `{ sessionId, enforce, currentState, targetState, applied, replyRate, sample, reliable, fleetMedian, baseline, reason }`.
  `currentState` é o estado lido antes da tentativa e `targetState` o alvo calculado. Com o enforce
  ligado, a chamada pode aplicar a transição: `applied: true` significa que esta chamada ganhou a
  escrita e mudou o estado; avaliação antiga ou repetida, derrota para uma chamada concorrente ou
  escrita que só renova dados devolvem `false`. `applied` não comprova a entrega do webhook. Para só
  ler a saúde, use `GET /api/sessions/{sessao}/health`.
- **Override manual:** `POST /api/sessions/{sessao}/quarantine`, `/warmup`, `/activate` ou `/pause`
  (papel OPERATOR) devolvem `{ state, reason }`.
- **Limiares sem redeploy:** `GET /api/guardrail/config` (VIEWER, escopo `saude:ler`) e
  `PATCH /api/guardrail/config` (ADMIN) com `{ nmin, throttleMult, quarantineMult, targetReplyRate, cooldownHours }`,
  todos opcionais; `targetReplyRate` até 1.
- **Campanhas:** seguem a mesma trava (seção 15).
- **Observador de não-entrega do whatsapp-web.js:** desligado por padrão (`UNDELIVERED_SWEEP_MIN=0`).
  Ligado pelo operador, só registra no log envios cold sem confirmação em vários chats. Não muda o
  estado do guard-rail, não emite `signal.restriction` nem `session.banned` e não altera respostas
  da API. O integrador não precisa configurar nada.

## 6 Dead-letter

```
GET  /api/webhooks/dead-letters              # até 200 eventos pendentes, mais recentes primeiro
POST /api/webhooks/dead-letters/redeliver    # reentrega até 100 por chamada → { redelivered, skipped }
```

Papel ADMIN. Cada item tem `{ id, webhookId, url, body, error, attempts, failedAt, redeliveredAt }`.
A reentrega usa a configuração atual do webhook (URL, secret, headers, `maxAttempts`) e pula webhooks
apagados ou desligados (`skipped`). Duas chamadas simultâneas não reentregam o mesmo evento.

## 7 Configuração e perfil da sessão

```
GET/PATCH /api/sessions/{sessao}/config      # config de envio da sessão
POST /api/sessions/{sessao}/presence         # { to, type: composing|recording|paused|available|unavailable } → { ok: true }
POST /api/sessions/{sessao}/messages/{msgId}/read   # confirma leitura → { ok: true }
POST /api/sessions/{sessao}/profile/status   # { status } recado da conta, até 139 caracteres → { ok: true }
POST /api/sessions/{sessao}/profile/name     # { name } nome de exibição, 1 a 25 caracteres → { ok: true }
POST /api/sessions/{sessao}/profile/photo    # { url } foto de perfil; o gateway baixa a imagem, até 10 MB → { ok: true }
```

- **Config:** `GET` (escopo `sessoes:ler`) e `PATCH` (OPERATOR, patch parcial) devolvem
  `{ capBase, warmupCurve, regiaoDdd, modo, janelaInicio, janelaFim, timezone, device, wwebjsWebVersion, cap_base, cap_atual }`.
  Campos aceitos: `capBase` (0 a 10000), `warmupCurve` (até 30 inteiros), `regiaoDdd` (até 3
  caracteres ou null), `modo` (`cold_ok`, `inbound_only` ou `manual_first`), `janelaInicio` e
  `janelaFim` (0 a 23), `timezone`, `device` (objeto) e `wwebjsWebVersion`.
- **`cap_atual`** deriva do estado: `quarentena`, `banida` e `pausa_manual` = 0; `throttled` ≈ 50%
  do base; `aquecimento` = primeiro valor da curva; `ativa` = `capBase`.
- **`wwebjsWebVersion`** (só sessões whatsapp-web.js): versão do catálogo do WhatsApp Web, `auto`
  (build mais nova do catálogo), `live` (sem pin) ou `null` (volta à `WWEBJS_WEB_VERSION` global).
  Só a próxima inicialização da sessão usa a mudança: não reinicie uma conta conectada para testar.
  A versão efetiva aparece no log do gateway depois que a sessão fica pronta.
- **`read`** aceita só o keyId. **`presence`**: `available` e `unavailable` mudam a presença global
  da conta. Com a sessão fora de `WORKING`, `presence` e `read` respondem 500 hoje (P-122).
- **Foto de perfil e de grupo:** a URL segue a política de saída da seção 2 (só `http` ou `https`;
  destino privado responde 400 `URL da imagem recusada: …`); até 3 redirects revalidados; acima de
  10 MB responde 400 `imagem acima de 10 MB`.

## 8 Fluxo recomendado de adoção

1. Integre envio (`cold` e `idempotencyKey`) e webhooks (`source`, `isCold`, `message.ack`).
2. Rode em observação (`GUARDRAIL_ENFORCE=false`) medindo reply-rate e `/health` por alguns dias.
3. Quando a mediana da frota estabilizar, o operador liga o enforce e ajusta os limiares por
   `PATCH /api/guardrail/config`.
4. No n8n, trate o 423 (reenfileirar) e os eventos `session.*` e `send.blocked` (notificar ou
   realocar).

## 9 Grupos

Todas as rotas são "chave", sem escopo (chave restrita recebe 403); `GET` exige VIEWER e `POST`
exige OPERATOR. Funcionam nas duas engines.

### Ler membros como leads

```
GET /api/sessions/{sessao}/groups                       # lista os grupos (id, subject, size)
GET /api/sessions/{sessao}/groups/{groupId}             # grupo e participantes (phone, name, role)
GET /api/sessions/{sessao}/groups/{groupId}/leads       # só leads com número
GET …/groups/{groupId}/leads?all=true                   # inclui membros sem número (all=1 também)
```

- `/leads` devolve `{ groupId, subject, total, withNumber, withoutNumber, leads: [{ phone, name, role }] }`.
  Por padrão lista só quem tem número; `all=true` inclui os anônimos com `phone: null`. O nome é o
  da agenda, senão o pushname, senão `null`.
- No whatsapp-web.js a resolução de nome e número é mais completa e feita em lote (agenda e LID para
  telefone em blocos de 50). No Baileys, os nomes vêm do diretório de contatos da sessão: quanto mais
  a sessão sincroniza, mais resolve. Os leads resolvidos ficam no diretório.

### 9.1 Administração de grupo

```
POST /api/sessions/{sessao}/groups                     { "subject": "Time", "participants": ["5511..."] }
POST …/groups/{groupId}/participants   { "action": "add|remove|promote|demote", "participants": ["5511..."] }
POST …/groups/{groupId}/leave                          # sair do grupo
POST …/groups/{groupId}/subject                        { "subject": "Novo nome" }
POST …/groups/{groupId}/description                    { "description": "..." }   # até 2000
GET  …/groups/{groupId}/invite                         # { code, url }
POST …/groups/{groupId}/invite/revoke                  # revoga e devolve o novo { code, url }
```

`subject` tem de 1 a 100 caracteres; `participants` exige ao menos um. Alterar participantes,
dados, convite, moderação e configuração exige que a conta da sessão seja admin do grupo; a recusa
do WhatsApp volta como 400 com a mensagem da engine.

### 9.2 Moderação e configuração de grupo

```
GET  …/groups/{groupId}/membership-requests            # fila de entrada: [{ id, phone, requestedAt }]
POST …/groups/{groupId}/membership-requests   { "action": "approve|reject", "participants"?: ["5511..."] }
POST …/groups/{groupId}/settings              { "announce"?: true, "restrict"?: false }
POST …/groups/{groupId}/photo                 { "url": "https://exemplo.com/foto.jpg" }
```

- Sem `participants`, a moderação age sobre toda a fila, com pausa de 250 a 500 ms entre pedidos.
- `announce: true` = só admins enviam; `restrict: true` = só admins editam os dados do grupo.
- `photo`: o gateway baixa a imagem (até 10 MB) com as regras de URL da seção 7.
- Rotas de ação respondem `{ "ok": true }`.

## 10 Contatos

Agenda da conta do WhatsApp. Exigem a sessão `WORKING`. Rotas "chave", OPERATOR, sem escopo.

```
POST /api/sessions/{sessao}/contacts/save     { "number": "5511999999999", "firstName": "João", "lastName": "Silva", "syncToPhone": true }
POST /api/sessions/{sessao}/contacts/remove   { "number": "5511999999999" }
POST /api/sessions/{sessao}/contacts/block    { "jid": "5511999999999", "action": "block" }   # ou "unblock"
```

- `number` são dígitos com país e DDD; `save` e `remove` também aceitam `jid`.
- `firstName` é obrigatório no `save`; `lastName` é opcional.
- `syncToPhone` (padrão `false`) propaga o contato também para a agenda do aparelho.
- Resposta: `{ "ok": true }`. Funciona nas duas engines.
- Não confundir com o diretório (`GET …/contacts/directory`), que é o índice acumulado pelo gateway.

### 10.1 Diretório e verificação de números

| Rota                                                                             | Escopo               | Resposta                                                                                                      |
| -------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /api/sessions/{sessao}/contacts/directory?search=&limit=&offset=`           | `contatos:ler`       | contatos do diretório; `limit` de 1 a 1000, padrão 1000                                                       |
| `POST /api/sessions/{sessao}/contacts/check` com `{ "numbers": [...] }` (1 a 50) | `contatos:verificar` | `[{ number, exists, jid }]`                                                                                   |
| `GET /api/sessions/{sessao}/contacts/check-quota`                                | `contatos:verificar` | `{ enabled, mode: "observe", limit, windowSeconds, available, used, remaining, exceeded, retryAfterSeconds }` |
| `GET /api/sessions/{sessao}/contacts/{jid}/profile-picture`                      | `contatos:verificar` | `{ jid, url }`                                                                                                |

A cota de `check` é só informativa: `CONTACT_CHECK_MAX_PER_WINDOW=0` (padrão) desliga; valor
positivo observa, por sessão, números distintos dentro de `CONTACT_CHECK_WINDOW_SECONDS` (padrão
86400). Cada lote conta os números distintos depois da normalização; repetir o número em outro lote
conta de novo. A janela começa no primeiro lote, e a leitura não renova o prazo. Não bloqueia, não
gera 423 nem 429 e não é chamada pelo envio. Com o Redis fora, o POST continua respondendo e a
leitura devolve `available: false` com contagens nulas.

## 11 Sessões

Uma sessão é um número de WhatsApp conectado ao gateway, na engine `BAILEYS` ou `WWEBJS`.

### 11.1 Criar sessão

```
POST /api/sessions     # papel ADMIN
{ "name": "vendas-02", "engine": "BAILEYS", "mode": "qr", "autostart": true, "proxyId": "<id de um proxy livre>" }
```

| Campo              | Regra                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `name`             | obrigatório; 1 a 64 caracteres de `[a-zA-Z0-9_-]`; único; não pode coincidir com o ID de outra sessão |
| `engine`           | `BAILEYS` (padrão) ou `WWEBJS`                                                                        |
| `mode`             | `qr` (padrão) ou `pairing`                                                                            |
| `phoneNumber`      | 8 a 20 caracteres; obrigatório no modo `pairing`                                                      |
| `autostart`        | padrão `true`; decide se o gateway liga a sessão no boot                                              |
| `proxyId`          | opcional; proxy livre de `GET /api/proxies/available` (D-008)                                         |
| `allowSharedProxy` | opcional; `true` aceita um `proxyId` já usado por outra sessão (D-051)                                |

- Resposta 201: a sessão (formato da seção 11.2). A criação já inicia a sessão, mesmo com
  `autostart: false`.
- Erros: 400 de validação, `phoneNumber` ausente no modo `pairing` ou proxy inexistente,
  desabilitado, `DEAD` ou em uso (sem `allowSharedProxy`); nesse caso a sessão não é criada. 409
  `Já existe uma sessão com esse nome`, `Esse nome coincide com o id de outra sessão; escolha outro`
  ou `Limite de N sessão(ões) atingido…` (licença).
- Com `proxyId`, a sessão nasce com atribuição `SINGLE` e estratégia `STICKY` àquele proxy, e ele
  some de `/proxies/available`.

### 11.2 Consultar e renomear sessões

| Rota                                                         | Papel e escopo        | Resposta                                                                                             |
| ------------------------------------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /api/sessions?state=`                                   | VIEWER, `sessoes:ler` | lista de sessões com `guardrailState`; `state` filtra por estado do guard-rail, separado por vírgula |
| `GET /api/sessions/{sessao}`                                 | VIEWER, `sessoes:ler` | uma sessão, sem `guardrailState`                                                                     |
| `PATCH /api/sessions/{sessao}` com `{ "name": "vendas-03" }` | ADMIN                 | a sessão renomeada                                                                                   |

Formato da sessão: `{ id, name, engine, status, meJid, mePushName, lastMeJid, phoneNumber, autostart, lastError, lastErrorDetails, createdAt, updatedAt }`.
`status` é `STOPPED`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE`, `WORKING`, `FAILED` ou `DEGRADED`;
só `WORKING` envia. `lastMeJid` guarda o último número que esteve conectado (o `meJid` volta a
`null` quando o celular desconecta). `lastErrorDetails` é `{ code, reason }` ou `null` (seção 11.4).

**Renomear** (D-053): mesma regra de nome da criação. Mandar o nome atual devolve 200 sem alterar.
O `id` não muda e a sessão não reinicia; credenciais, proxy, mensagens, guard-rail, campanhas e links
de conexão ficam, e os eventos passam a sair com `session` igual ao nome novo. O nome antigo deixa de
resolver na hora (404), o mesmo efeito de apagar e recriar, sem perder a conexão: quem integra pelo
nome (node n8n, workflows) precisa atualizar a referência; quem usa o `id` não percebe. Erros: 400 de
formato, 404 de sessão, 409 com o nome em uso por outra sessão ou igual ao ID de outra sessão.

### 11.3 Ciclo de vida e QR

Os `POST` exigem OPERATOR, o `GET …/qr` exige VIEWER e o `DELETE` exige ADMIN. Chave restrita
recebe 403 em todas.

| Rota                                                                                | Efeito                                                          | Resposta                                                           |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `POST /api/sessions/{sessao}/start`                                                 | liga a sessão                                                   | `{ ok: true }`                                                     |
| `POST /api/sessions/{sessao}/stop`                                                  | para a sessão e revoga o link de conexão ativo                  | `{ ok: true }`                                                     |
| `POST /api/sessions/{sessao}/restart`                                               | reinicia reaproveitando as credenciais                          | `{ ok: true }`                                                     |
| `POST /api/sessions/{sessao}/logout`                                                | desconecta a conta e revoga o link de conexão ativo             | `{ ok: true }`                                                     |
| `DELETE /api/sessions/{sessao}`                                                     | apaga a sessão e os links de conexão                            | `{ ok: true }`                                                     |
| `GET /api/sessions/{sessao}/qr`                                                     | QR atual                                                        | `{ status, qr, pairingCode? }`; `pairingCode` só em `PAIRING_CODE` |
| `POST /api/sessions/{sessao}/new-qr`                                                | descarta as credenciais e reinicia; o QR novo sai no `GET …/qr` | `{ ok: true }`                                                     |
| `POST /api/sessions/{sessao}/pairing-code` com `{ "phoneNumber": "5511988887777" }` | pede código de pareamento                                       | `{ code }`                                                         |

- Operações da mesma sessão (start, stop, restart, logout, new-qr, pairing, apagar) rodam uma de cada
  vez: a seguinte espera a anterior terminar.
- Durante uma troca de container, só a réplica que detém a sessão aceita start, QR e envio. Na
  outra réplica, ou na que está desligando, as operações de ciclo de vida respondem 409
  `Operação em andamento na sessão` e os envios respondem 400
  `A posse da sessão expirou ou foi transferida`: aguarde e consulte o status antes de repetir.
- `pairing-code`: sessão `WORKING` ou já pareada responde 409 antes de pedir o código. Uma sessão
  recém-iniciada espera até 10 s pelo primeiro sinal; o pedido tem teto de 45 s. `phoneNumber` fora
  de 8 a 20 caracteres responde 400 `phoneNumber inválido`; toda falha ao pedir o código responde
  409 com o motivo.
- Não reinicie em rajada uma sessão com número real conectado: o WhatsApp derruba ou desloga a conta.

### 11.4 Diagnóstico de desconexão

`lastError` é texto ou `null`; `lastErrorDetails` traz `code` (o `output.statusCode` do Baileys) e
`reason` (até 500 caracteres). Os dois voltam a `null` quando a sessão volta a `WORKING`; o detalhe
pode mudar sem novo `session.status`.

| Código Baileys                                                  | O que o gateway faz                                                                                                                                            |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401                                                             | logout: limpa as credenciais e fica `STOPPED`; exige novo QR                                                                                                   |
| 403 (`forbidden`), 411 (`multideviceMismatch`)                  | fica `FAILED`; exige intervenção                                                                                                                               |
| 405                                                             | fica `FAILED` e emite `session.client_too_old` (fora da tentativa silenciosa do 440); exige atualizar a versão do protocolo                                    |
| 408, 428, 500, 503                                              | backoff por cinco tentativas; 408, 428 e 503 seguem tentando a cada 5 min; o 500 guarda o motivo bruto em `lastErrorDetails.reason`                            |
| 408 com `reason` exatamente `QR refs attempts ended`, sem login | encerra em `STOPPED`, limpa o QR, publica `session.status` e conserva as credenciais; conecte de novo para retomar                                             |
| 440 (`connectionReplaced`)                                      | espera 60 s e tenta uma reconexão silenciosa; se falhar, encerra as tentativas localmente sem gravar estado terminal, sem limpar credenciais e sem publicar QR |
| 515 (`restartRequired`, inclusive depois do pareamento)         | reconecta após 1 s sem gastar as tentativas; mais de três seguidos sem conectar deixam a sessão `DEGRADED`                                                     |

- O caso do 408 com `QR refs attempts ended` só se aplica quando a sessão não está `WORKING` e as
  credenciais são as iniciais, sem login; qualquer sinal de login, código de pareamento ou
  credencial inconclusiva mantém o backoff. Uma sessão `STOPPED` não volta sozinha no boot.
- Um segundo `close` antes dos 60 s do 440 não adia nem duplica a espera. Nesse intervalo a sessão
  local não aceita envio.
- A pausa nativa de envio (seção 5) é independente desses estados.

### 11.5 Proxy da sessão

```
GET /api/sessions/{sessao}/proxy    # ADMIN → { sessionId, mode, rangeStart, rangeEnd, strategy, currentProxyId }
PUT /api/sessions/{sessao}/proxy    # ADMIN, mesmo formato na resposta
{ "mode": "SINGLE", "proxyId": "<id>", "strategy": "STICKY", "allowSharedProxy": false }
```

- `mode`: `NONE`, `SINGLE` (exige `proxyId`), `RANGE` (exige `rangeStart` ≤ `rangeEnd`, posições do
  pool) ou `GLOBAL_ROUND_ROBIN`. `strategy`: `STICKY` (padrão), `ROUND_ROBIN`, `LEAST_LATENCY` ou
  `RANDOM`. Sem atribuição, o `GET` devolve `mode: "NONE"`.
- `{sessao}` aceita nome ou ID; por compatibilidade, referência inexistente ainda é aceita.
- No `SINGLE`, proxy inexistente, desabilitado, `DEAD` ou em uso por outra sessão viva responde 400
  sem alterar a atribuição; `allowSharedProxy: true` libera só o caso "em uso". Repetir o próprio
  proxy é permitido. `PUT` `SINGLE` simultâneos para o mesmo proxy são atendidos um de cada vez;
  `RANGE` e `GLOBAL_ROUND_ROBIN` podem dividir o pool.
- O `PUT` não reinicia a sessão nem troca a conexão aberta: vale para as próximas conexões. Uma
  escolha de proxy que já estava em andamento pode terminar com a configuração anterior. Regras de
  afinidade e falha na seção 16.

### 11.6 Link público de conexão por QR

O operador gera um link temporário para outra pessoa conectar a sessão lendo o QR em outra tela
(computador ou outro celular), por exemplo quando a sessão caiu e o celular está com a pessoa em
outro lugar. Só sessões `BAILEYS` (P-092). Criar, consultar e revogar exigem o login do painel; `X-Api-Key`
recebe 401 (P-093). Decisão: D-037.

```
POST   /api/sessions/{sessao}/connect-link   # { "ttlMinutes": 1440, "expectedPhone": "5511988887777" } (OPERATOR)
GET    /api/sessions/{sessao}/connect-link   # o link mais recente, sem token (VIEWER)
DELETE /api/sessions/{sessao}/connect-link   # revoga o link ativo → { "ok": true, "revoked": 1 } (OPERATOR)
GET    /api/public/connect                   # Authorization: Bearer <token>; estado da página pública
POST   /api/public/connect/new-qr            # Authorization: Bearer <token>; pede QR, sem corpo
```

- **`ttlMinutes`** opcional, 10 a 4320 (72 h), padrão 1440. **`expectedPhone`** opcional: DDI, DDD e
  número, 10 a 15 dígitos (máscara ignorada). Número brasileiro sem o 55 responde 400
  `expectedPhone sem DDI`, porque nunca casaria com o número conectado. Se o QR for lido por outro
  número, o gateway desfaz a conexão (desvincula o aparelho, limpa as credenciais, sessão `STOPPED`
  com `lastError` "Conectado com número diferente do esperado…", webhook `session.status`) e revoga
  o link. O 9º dígito brasileiro é tolerado. Sem `expectedPhone`, qualquer número que ler o QR é
  aceito. Janela residual: o `session.status` `WORKING` do número errado e 1 a 2 s de mensagens dele
  podem chegar antes.
- **Resposta do POST (201):** `{ link: ConnectLinkDto, token, path }`. O `token` (43 caracteres)
  aparece só aqui; o banco guarda o hash. `path` = `/conectar#<token>`: prefixe com a origem do painel.
  O token vai no fragmento e não chega a log de servidor nem a `Referer`.
- **Um link ativo por sessão:** criar outro revoga o anterior (`REPLACED`); `stop` e `logout` revogam
  (`SESSION_STOPPED`); apagar a sessão apaga os links. Token vencido ou revogado perde o acesso, mas
  não para a engine na hora: o ciclo de QR sem login termina em `STOPPED` quando o QR se esgota
  (seção 11.4), e um link ainda ativo pode pedir outro ciclo dentro da cota. O operador continua
  podendo parar a sessão.
- **Erros do POST:** 400 de campos; 409 `CONNECT_LINK_ENGINE_UNSUPPORTED` (whatsapp-web.js),
  `CONNECT_LINK_SESSION_WORKING` (já conectada) ou `CONNECT_LINK_SESSION_PAIRED` (tem login salvo:
  use Reiniciar, ou gere um novo QR antes para conectar do zero). O link nunca apaga um login salvo
  nem derruba uma conta conectada.
- **`ConnectLinkDto`:** `id, sessionId, state` (`ACTIVE`, `CONNECTED` até 15 min após conectar,
  `USED`, `REVOKED`, `EXPIRED`), `createdAt, expiresAt, createdBy, expectedPhone, lastSeenAt` (no
  máximo uma gravação por minuto), `newQrCount, newQrMax, consumedAt, revokedAt, revokedReason`
  (`MANUAL`, `REPLACED`, `SESSION_STOPPED`, `WRONG_NUMBER`).

Rotas públicas (página `/conectar` do painel; `Cache-Control: no-store`; tetos na seção 1.2):

| Resposta de `GET /api/public/connect`                                                                | Quando                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200 `{state:"ACTIVE", phase, qr, expiresAt, expectedPhoneHint, newQr}`                               | link válido; `phase` é `QR` (QR válido agora; `qr` é data URL PNG), `PREPARING` (gerando, renovando ou finalizando uma leitura), `IDLE` (sem QR; pode pedir um), `PAIRING` (código de pareamento em andamento) ou `UNAVAILABLE` (precisa do operador: falha ou login salvo) |
| 200 `{state:"CONNECTED", connectedAt}`                                                               | conectou pelo link há até 15 min                                                                                                                                                                                                                                            |
| 404 `CONNECT_LINK_NOT_FOUND`                                                                         | token ausente, malformado ou desconhecido                                                                                                                                                                                                                                   |
| 410 `CONNECT_LINK_USED`, `CONNECT_LINK_REVOKED`, `CONNECT_LINK_EXPIRED`, `CONNECT_LINK_WRONG_NUMBER` | usado há mais de 15 min, revogado, vencido ou lido por outro número                                                                                                                                                                                                         |

- `newQr = { available, remaining, max, retryAfterSeconds }`; `available` só na fase `IDLE` e com
  cota. `expectedPhoneHint` são os 2 últimos dígitos do número esperado ou `null`. A fase usa o estado
  vivo da engine; o `GET /api/sessions/{sessao}/qr` autenticado não usa (P-094).
- `POST /api/public/connect/new-qr` responde 200 `{ ok: true, newQr }` e gera um QR novo só na fase
  `IDLE` (sessão parada e sem login salvo), com o mesmo efeito do "Gerar novo QR" do painel. Até 5
  por link, com 30 s entre pedidos; a regra fica no banco e vale entre réplicas. Erros: 409
  `CONNECT_LINK_NEW_QR_UNAVAILABLE` (a fase não permite; não gasta cota), `CONNECT_LINK_NEW_QR_LIMIT`
  (tentativas acabaram), `CONNECT_LINK_BUSY` (outra operação na sessão em andamento; aqui o pedido
  não espera na fila); 429 `CONNECT_LINK_NEW_QR_COOLDOWN` com `retryAfterSeconds`; 503
  `CONNECT_LINK_NEW_QR_FAILED`; 404 e 410 como no GET. Com o link já usado, inclusive nos 15 min em
  que o GET ainda responde `CONNECTED`, o POST responde 410 `CONNECT_LINK_USED`. O 503 e o 409
  `CONNECT_LINK_BUSY` depois da reserva gastam uma das 5 tentativas.
- Corpo de erro: `{ statusCode, error, code, message }`, com mensagem fixa que nunca ecoa o token. O
  POST público entra na auditoria (`wa_audit_logs`) com ator `link:<id> (de <quem criou>)`.

### 11.7 Inventário pessoal e Business

`GET /api/sessions/account-inventory/snapshot` (chave, VIEWER, sem escopo) devolve
`{ sessions: [{ sessionId, name, engine, accountType, platform, source }], totals: { PERSONAL, BUSINESS, UNKNOWN } }`.
No Baileys, `creds.platform` `smba` ou `smbi` vira `BUSINESS`, `android` ou `iphone` vira `PERSONAL`,
e o resto vira `UNKNOWN`. Sessões whatsapp-web.js ficam `UNKNOWN` (P-101). A consulta não lê chaves
nem credenciais completas.

## 12 Mensagens por sessão

Servidas do banco do gateway (o que já chegou ao vivo ou foi importado), independente da engine.
Rotas "chave", VIEWER, escopo `mensagens:ler`.

```
GET /api/sessions/{sessao}/messages/conversations?limit=100   # conversas, mais recentes primeiro (limit 1 a 500)
GET /api/sessions/{sessao}/messages?chatId=5511...&limit=50   # mensagens de uma conversa (chatId obrigatório; limit 1 a 200)
GET /api/sessions/{sessao}/messages/search?q=termo            # busca (opcionais chatId e limit, 1 a 200, padrão 50)
```

- **Conversa:** `{ chatJid, name, imgUrl, lastText, lastType, lastFromMe, lastTimestamp }`.
- **Mensagem:** `{ id, keyId, sessionId, chatJid, senderJid, senderName, fromMe, type, text, status, isCold, source, timestamp, mediaType, mimetype, fileName, fileSize, mediaUrl, isForwarded, forwardingScore, reactions }`.
  Vêm as `limit` mais recentes, em ordem cronológica. `chatId` sem `@` é testado com e sem o 9º
  dígito e com os sufixos `@s.whatsapp.net` e `@c.us`.
- **`status`** preserva o maior recibo (`sent` < `delivered` < `read` < `error`), inclusive quando o
  recibo chegou antes da mensagem e o gateway reiniciou depois. Um recibo guardado à espera da
  mensagem é aplicado uma vez só, e não a uma linha futura com a mesma chave. Numa mensagem recebida,
  `read` significa lida no celular do operador.
- **`reactions`:** `[{ emoji, senderJid, fromMe, timestamp }]`, reações vivas, uma por pessoa, em ordem
  de horário; `[]` quando não há. Reações gravadas antes dessa mudança seguem como `other`.
- **`senderName`:** nome de quem mandou uma mensagem recebida em grupo (agenda, senão pushName),
  procurado no diretório da sessão pelo `senderJid` e, quando é telefone, também pelos dígitos;
  `null` fora de grupo, em mensagem nossa, em linha antiga ou com remetente desconhecido. Uma consulta
  por página; se o diretório falhar, a lista vem sem nomes, sem erro. Só aqui e na busca; não vai no
  webhook.
- **Busca:** procura `q` no texto, sem diferenciar maiúsculas, da mais recente, e devolve o mesmo
  formato do `GET /messages`. Alcança o que está persistido, inclusive o histórico importado: rode a
  importação antes para incluir conversas anteriores à conexão.

**Importar histórico (só whatsapp-web.js).** `POST /api/sessions/{sessao}/messages/sync` (OPERATOR,
sem escopo) com `{ "chatId"?: "5511...", "limit"?: 50, "maxChats"?: 50 }` (`limit` 1 a 500, `maxChats`
1 a 200). Sem `chatId`, importa os `maxChats` chats mais recentes (padrão 50), com `limit` mensagens
cada (padrão 50); com `chatId`, só aquela conversa. Resposta `{ chats, fetched, imported }`
(`imported` = quantas eram novas); repetir é seguro, porque deduplica por mensagem. Cada chat é lido
em sequência no navegador da sessão, então muitos chats levam alguns segundos. No Baileys responde 501. Exige a sessão `WORKING`. A mídia histórica não é baixada: `GET …/media` responde 404 para ela.

**Gestão de chat (só whatsapp-web.js).** `POST /api/sessions/{sessao}/messages/{chatId}/flag`
(OPERATOR) com `{ "flag": "archive|pin|mute|unread", "enabled": true }` (arquivar, fixar,
silenciar, marcar não lida; `false` desfaz). Em `unread`, `enabled: false` marca a conversa como
lida. Resposta `{ "ok": true }`; repetir é seguro. Exige a sessão `WORKING`. No Baileys responde 501.

## 13 Caixa única de triagem

Visão agregada de todas as sessões, para triagem humana. Servida do banco, independente da engine.

```
GET  /api/inbox/conversations?sessions=a,b&status=pending&limit=200   # inbox:ler
GET  /api/inbox/messages?limit=100&sessions=a,b                       # inbox:ler; fluxo cronológico
POST /api/inbox/sessions/{sessao}/triage                              # OPERATOR, sem escopo
{ "chatJid": "5511999999999@s.whatsapp.net", "state": "ignored|pending", "keyId"?: "..." }
```

Semáforo (`status` de cada conversa), derivado das mensagens:

| `status`   | Cor no painel | Quando                                                                               |
| ---------- | ------------- | ------------------------------------------------------------------------------------ |
| `pending`  | vermelho      | a última mensagem é do contato                                                       |
| `answered` | verde         | a última mensagem é nossa, inclusive respondida pelo celular (`lastSource: "phone"`) |
| `ignored`  | amarelo       | marcada à mão como "não preciso responder" (`POST …/triage`)                         |

- Mensagem nova de entrada devolve a conversa para `pending`. O amarelo fica ancorado na entrada que
  estava por último.
- **`GET /conversations`** responde `{ counts: { pending, answered, ignored, total }, conversations }`.
  `counts` é calculado antes do filtro de `status` e sobre as `limit` conversas mais recentes.
  `status` fora de `pending`, `answered` e `ignored` responde 400. `sessions` aceita nome ou ID (até
  50, separados por vírgula). Cada conversa traz `sessionId`, `sessionName`, `engine`, `chatJid`, `name`, `phone`,
  `imgUrl`, a prévia da última mensagem, `lastSource`, `lastInboundKeyId` e `pendingInbound`. `limit`
  de 1 a 500, padrão 200.
- **`GET /messages`:** `limit` de 1 a 300, padrão 100. Aqui `status` é o ACK da mensagem enviada
  (`sent`, `delivered`, `read`, `error` ou null), e não a triagem de `GET /conversations`. Mostre
  tique só em `fromMe: true`; numa entrada, `read` significa lida no celular do operador. Em grupo o
  Baileys não grava ACK. Traz também `isForwarded` e `forwardingScore`.
- **`POST …/triage`** com `keyId` = a entrada que o operador viu. Se chegou mensagem mais nova, nada é
  gravado e a resposta volta `status: "pending"`. `state: "pending"` desmarca. `{sessao}` aceita nome
  ou ID.
- Ficam fora: grupo (`@g.us`), lista ou status (`@broadcast`) e canal (`@newsletter`).
- Histórico: só o que passou pelo gateway; para conversas anteriores, rode antes a importação da
  seção 12 (só whatsapp-web.js).
- **Tempo real:** o painel usa o SSE `GET /api/events/stream` (`?session=` nome ou ID filtra), que
  aceita só o login do painel (seção 1). Quem integra com chave recebe os mesmos eventos por webhook:
  `message` para conversas, `message.ack` para tiques e `message.reaction` para reações. Case pelo
  `sessionId` do envelope mais o `keyId`; nunca pelo `chatJid`, que pode trocar de `@lid` para
  telefone, e nunca só pelo `keyId`: no Baileys, duas sessões do gateway conversando entre si veem o
  mesmo id.
- Reação não mexe no semáforo. A cópia encaminhada põe o chat de destino em `answered`; o chat de
  origem não muda.
- **Responder:** pela rota por sessão (`POST /api/sessions/{sessao}/messages/text`). Esta seção só
  lê e marca a triagem.

## 14 Canais

Canais (newsletter) do WhatsApp. Rotas "chave", sem escopo; `GET` exige VIEWER e `POST` exige
OPERATOR. Exigem a sessão `WORKING`. Erro da engine responde 400 com a mensagem original; operação
que a engine não tem responde 501.

| Rota                                                                              | Para que serve                                         | Resposta                                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------- |
| `POST /api/sessions/{sessao}/channels` com `{ "name": "…", "description"?: "…" }` | cria um canal (`name` 1 a 100, `description` até 2000) | `{ id, name, description, subscribers }` |
| `GET /api/sessions/{sessao}/channels/{jid}`                                       | dados de um canal                                      | `{ id, name, description, subscribers }` |
| `POST /api/sessions/{sessao}/channels/{jid}/follow`                               | segue o canal                                          | `{ ok: true }`                           |
| `POST /api/sessions/{sessao}/channels/{jid}/unfollow`                             | deixa de seguir                                        | `{ ok: true }`                           |

`subscribers` pode vir `null` (o whatsapp-web.js não expõe a contagem).

## 15 Campanhas

Disparo para uma lista de destinatários com intervalo aleatório entre envios. Rotas "chave", sem
escopo; `GET` exige VIEWER e as demais exigem OPERATOR.

| Rota                                 | Para que serve                                  | Resposta                                  |
| ------------------------------------ | ----------------------------------------------- | ----------------------------------------- |
| `GET /api/campaigns?sessionId=`      | lista até 200 campanhas, mais recentes primeiro | lista de campanhas                        |
| `POST /api/campaigns`                | cria                                            | a campanha                                |
| `GET /api/campaigns/{id}`            | uma campanha                                    | a campanha; 404 `Campanha não encontrada` |
| `GET /api/campaigns/{id}/recipients` | destinatários (até 500)                         | `[{ id, to, status, error, sentAt }]`     |
| `POST /api/campaigns/{id}/start`     | inicia                                          | `{ ok: true }`                            |
| `POST /api/campaigns/{id}/pause`     | pausa                                           | `{ ok: true }`                            |
| `POST /api/campaigns/{id}/resume`    | retoma uma pausada                              | `{ ok: true }`                            |
| `POST /api/campaigns/{id}/cancel`    | cancela os pendentes                            | `{ ok: true }`                            |
| `DELETE /api/campaigns/{id}`         | apaga                                           | `{ ok: true }`                            |

Campos de `POST /api/campaigns`:

| Campo                               | Regra                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `sessionId`                         | obrigatório; ID da sessão (o nome não é resolvido)                     |
| `name`                              | 1 a 120 caracteres                                                     |
| `messageType`                       | `text` (padrão), `image`, `video`, `audio` ou `document`               |
| `text`                              | até 4096; obrigatório quando `messageType` é `text`                    |
| `mediaUrl`, `mediaMime`, `fileName` | URL obrigatória para mídia; `mediaMime` até 120; `fileName` até 255    |
| `recipients`                        | 1 a 100000 números (5 a 40 caracteres); repetidos são gravados uma vez |
| `minDelaySec`, `maxDelaySec`        | 1 a 3600; padrões 8 e 25; `maxDelaySec` ≥ `minDelaySec`                |
| `dailyCap`                          | opcional; teto de envios por dia local (fuso da config da sessão)      |
| `typingPreview`                     | padrão `true`: mostra "digitando" antes                                |
| `firstContact`                      | padrão `true` (ver abaixo)                                             |
| `scheduledAt`                       | data ISO opcional para começar                                         |
| `autostart`                         | padrão `false`; `true` inicia logo após criar                          |

Formato da campanha: `{ id, sessionId, name, messageType, text, mediaUrl, status, total, sentCount, failedCount, minDelaySec, maxDelaySec, dailyCap, typingPreview, firstContact, scheduledAt, startedAt, finishedAt, createdAt }`.
`status` é `DRAFT`, `RUNNING`, `PAUSED`, `DONE` ou `CANCELLED`; destinatário é `PENDING`, `SENT`,
`FAILED` ou `CANCELLED`. Erros de regra (por exemplo iniciar campanha `DONE` ou `CANCELLED`) respondem
400 com a mensagem. Em `start`, `pause`, `resume` e `cancel`, campanha inexistente também responde
400 `Campanha não encontrada`; no `DELETE`, responde 400 com a mensagem de erro do banco; só o `GET`
responde 404. `start` numa campanha
`RUNNING` e `resume` numa que não está `PAUSED` não fazem nada e respondem `{ ok: true }`.

- **`firstContact: true`:** a campanha passa pela mesma trava de primeiro contato (seção 5). Com a
  sessão em `quarentena` ou `pausa_manual`, a campanha é pausada, não falha por destinatário. Os
  envios saem com `cold: true` (contam no reply-rate) e com `idempotencyKey` determinística por
  destinatário, então uma nova tentativa da fila não duplica. `firstContact: false` é para contatos
  que já conversam com a sessão, sem a trava.
- **Restrição nativa:** as duas modalidades reagendam o envio sem mudar a campanha para `PAUSED` e
  retomam após o prazo. Se o sinal chega depois da reserva, o destinatário é liberado e reagendado.
- **Pausar e retomar:** `pause` encerra os envios pendentes; `resume` reagenda os destinatários
  `PENDING` com espaçamento. Sessão sem `WORKING`, troca de réplica ou desligamento preserva o
  destinatário `PENDING` e tenta de novo, sem marcar `FAILED`. Teto diário consumido e pausa manual
  do guard-rail exigem `resume` manual.
- **Ritmo da fila:** a fila só começa a enviar depois que o gateway religa as sessões no boot, e
  inicia no máximo um envio a cada 8 s somando todas as campanhas e réplicas; o intervalo de cada
  campanha continua sendo `minDelaySec` a `maxDelaySec`.

## 16 Proxies

Pool de proxies de saída das sessões. Rotas "chave", papel ADMIN. O node n8n não usa estas rotas
(P-003).

| Rota                                                   | Para que serve                                            | Resposta                                                                |
| ------------------------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `GET /api/proxies`                                     | lista o pool com o uso                                    | `[{ ...proxy, sessionCount, sessions: [{ id, name }] }]`                |
| `GET /api/proxies/available`                           | proxies livres: habilitados, não `DEAD` e sem sessão viva | lista de proxies                                                        |
| `GET /api/proxies/suggestion?sessionName=`             | proxy que a sessão apagada com esse nome usava            | `{ suggestion: ProxySuggestionDto \| null }`                            |
| `GET /api/proxies/webshare/status`                     | integração Webshare configurada                           | `{ configured }`                                                        |
| `POST /api/proxies`                                    | cadastra um proxy                                         | o proxy                                                                 |
| `POST /api/proxies/bulk`                               | importa várias linhas                                     | `{ created, failed, errors }`                                           |
| `POST /api/proxies/bulk-delete` com `{ "ids": [...] }` | apaga em lote (responde 200)                              | `{ deleted, notFound }`                                                 |
| `POST /api/proxies/test-all`                           | testa todos (8 em paralelo)                               | `[{ id, status, latencyMs, exitIp, reason }]`                           |
| `POST /api/proxies/webshare/sync`                      | sincroniza com a conta Webshare                           | `{ configured, created, updated, total }`                               |
| `POST /api/proxies/{id}/test`                          | testa um                                                  | `{ id, status, latencyMs, exitIp, reason }`; 404 `Proxy não encontrado` |
| `POST /api/proxies/{id}/enable`                        | habilita                                                  | `{ ok: true }`                                                          |
| `POST /api/proxies/{id}/disable`                       | desabilita                                                | `{ ok: true }`                                                          |
| `DELETE /api/proxies/{id}`                             | apaga                                                     | `{ ok: true }`                                                          |

- **Proxy:** `{ id, position, label, protocol, host, port, hasAuth, source, country, exitIp, latencyMs, status, enabled }`.
  A senha nunca volta. `status` do teste é `ALIVE` ou `DEAD`; `reason` explica o `DEAD` (por exemplo
  `PROXY_AUTH`, credencial recusada).
- **Cadastro:** `protocol` `HTTP` (padrão), `HTTPS`, `SOCKS4` ou `SOCKS5`; `host` 1 a 255; `port` 1 a
  65535; `label` até 120; `username` e `password` até 255, e `username` sem `password` responde 400.
- **Importação em lote:** `{ "text": "...", "protocol": "HTTP" }`, uma linha por proxy no formato
  `host:port`, `host:port:user:pass` ou `user:pass@host:port`; linhas vazias e iniciadas por `#` são
  ignoradas.
- **Uso:** `sessionCount` e `sessions` (ordenadas por nome) contam as sessões vivas que saem pelo
  proxy, pelo `currentProxyId` de atribuição com modo diferente de `NONE` (afinidade atual, inclusive
  em `RANGE` e `GLOBAL_ROUND_ROBIN`). Sessão apagada não conta. É a mesma régua de
  `/proxies/available`.
- **Exclusão:** `ids` com 1 a 1000 itens de `[0-9A-Za-z_-]{1,64}`; repetidos contam uma vez;
  inexistentes voltam em `notFound` (200 mesmo com `deleted: 0`). Lista vazia, ausente, que não é
  lista, com id fora do formato ou com mais de 1000 itens responde 400. Não há trava de uso, nem no
  lote nem no `DELETE`: sessão `SINGLE` presa a um proxy apagado fica `FAILED` ao conectar até receber
  outro; `RANGE` e `GLOBAL_ROUND_ROBIN` escolhem outro na próxima conexão.
- **Compartilhar** (`allowSharedProxy`, D-051): no `SINGLE`, aceita um proxy já usado por outra
  sessão, e as duas saem pelo mesmo IP. Ausente ou `false` mantém a exclusividade (400
  `Proxy já está em uso por outra sessão`); valor que não é booleano responde 400. Nunca libera proxy
  inexistente, desabilitado ou `DEAD`. Repetir o próprio `SINGLE` não precisa do campo, nem depois
  que outra sessão entrou no proxy. Custo: contas no mesmo IP ficam correlacionáveis pelo WhatsApp, e
  um proxy `DEAD` derruba a próxima conexão de todas as sessões `SINGLE` que o dividem. A
  recomendação operacional continua um IP por sessão (B-001).

**Sugestão ao recriar** (D-038). Ao apagar uma sessão com proxy `SINGLE`, o gateway guarda o nome da
sessão e a data na atribuição; a resposta do `DELETE` não muda. Os modos `NONE`, `RANGE` e
`GLOBAL_ROUND_ROBIN` não guardam nada. A sugestão casa o nome sem diferenciar maiúsculas (prefere a
mesma caixa; entre iguais, a exclusão mais recente); sem memória, `{ "suggestion": null }`.
`ProxySuggestionDto` tem `proxy` (`null` só se o proxy foi apagado do pool), `fromSession` (o nome
como foi apagada), `releasedAt`, `available` (a régua de `/proxies/available`), `reason` (`IN_USE`,
`DEAD`, `DISABLED` ou `REMOVED`; `IN_USE` tem prioridade, mesmo com o proxy `DEAD` ou desabilitado) e
`inUseBySession` (só com `IN_USE`). A rota não confere se já existe sessão viva com o mesmo nome;
nesse caso o proxy aparece como `IN_USE` pela própria sessão. É só sugestão: `POST /api/sessions`
continua validando o `proxyId`. Um `PUT` na atribuição de uma sessão apagada apaga a memória.
`sessionName` ausente ou fora de `[a-zA-Z0-9_-]{1,64}` responde 400.

**Afinidade e falha** (D-041):

- Cada reconexão mantém `currentProxyId` enquanto ele está habilitado, não `DEAD` e dentro do modo
  ou da faixa; `ALIVE` e `UNTESTED` são elegíveis. As estratégias só escolhem quando falta um proxy
  elegível: aumentar o pool ou aparecer um proxy mais rápido não troca uma conta saudável.
- `SINGLE` ausente, apagado, desabilitado ou `DEAD`, `RANGE` inválido ou pool sem candidato deixam a
  sessão `FAILED` com `lastError` explícito antes de conectar. Não há saída direta como fallback,
  mesmo com `WA_REQUIRE_PROXY=false`; erro de banco, Redis ou posse da sessão também não libera a
  rede direta.
- Só `NONE` (ou nenhuma atribuição) permite saída direta, e `WA_REQUIRE_PROXY=true` bloqueia também
  esse caso.
- Um proxy só vira `DEAD` por falha em uso com assinatura específica de autenticação ou túnel; DNS,
  timeout ou conexão reiniciada genéricos não bastam. Corrigir e testar um `SINGLE` `DEAD` e pedir
  nova tentativa é ação do operador.

## 17 Rotas do painel e rotas fora do prefixo

Rotas de uso do painel: aceitam só o login do painel (JWT), exceto as públicas indicadas.
`X-Api-Key` recebe 401.

| Rota                                                                                          | Quem chama                          | Para que serve                                                                          |
| --------------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `POST /api/auth/login` com `{ username, password }`                                           | pública (10/min por IP)             | login; devolve `{ token, user }` e grava os cookies `token` e `refresh_token`           |
| `POST /api/auth/refresh`                                                                      | cookie `refresh_token`              | renova o acesso; devolve `{ token, user }`                                              |
| `POST /api/auth/logout`                                                                       | cookie `refresh_token`              | encerra a sessão do painel; `{ ok: true }`                                              |
| `GET /api/auth/me`                                                                            | JWT                                 | `{ id, username, role }`                                                                |
| `GET`, `POST /api/api-keys` e `DELETE /api/api-keys/{id}`                                     | JWT, ADMIN                          | listar, criar e revogar chaves (seção 1.1)                                              |
| `GET /api/audit?limit=&offset=`                                                               | JWT, ADMIN                          | registro de auditoria                                                                   |
| `GET`, `POST`, `DELETE /api/license`                                                          | JWT, OWNER                          | licença da instalação (limite de sessões)                                               |
| `GET`, `POST /api/users`, `PATCH`, `DELETE /api/users/{id}` e `POST /api/users/{id}/password` | JWT, OWNER                          | usuários do painel                                                                      |
| `GET /api/branding`                                                                           | pública                             | marca exibida na tela de login                                                          |
| `PUT /api/branding`                                                                           | JWT, OWNER                          | altera a marca                                                                          |
| `POST`, `GET`, `DELETE /api/sessions/{sessao}/connect-link`                                   | JWT                                 | link de conexão (seção 11.6)                                                            |
| `GET /api/events/stream?session=`                                                             | JWT por cookie `token` ou `?token=` | eventos em tempo real (SSE) para o painel; mesmo envelope do webhook, sem o campo `raw` |

O cookie `token` é o acesso (validade `JWT_ACCESS_TTL`, padrão 900 s); `refresh_token` tem path
`/api/auth`. Detalhes de usuários, papéis e sessão do painel em [MANUTENCAO.md](MANUTENCAO.md).

Fora de `/api`:

| Rota           | Autenticação                           | Resposta                                                                                                                                                                                                           |
| -------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`  | nenhuma; fora do limite de requisições | 200 `{ status: "ok" \| "degraded", uptimeSeconds, checks: { database, redis, storage, heapUsedPct, memoryUsedPct, rssBytes }, version, timestamp }`; 503 com `status: "unhealthy"` quando banco e Redis estão fora |
| `GET /metrics` | `METRICS_TOKEN` (seção 4.3)            | texto no formato Prometheus                                                                                                                                                                                        |

## 18 Erros

Formato padrão: `{ "statusCode": 400, "error": "Bad Request", "message": "…" }`. Erros de plugin
(por exemplo 413 do multipart) vêm como `{ statusCode, message }`. JSON inválido no corpo responde
400; corpo vazio é tratado como ausente.

Status de sucesso: `POST` responde 201, exceto `POST /api/proxies/bulk-delete` e
`POST /api/public/connect/new-qr`, que respondem 200.

| HTTP | Quando                                                                                                                                                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | validação; sessão fora de `WORKING` nos envios (`Sessão não iniciada`, `Sessão não está conectada`); envio na réplica que não detém a sessão (`A posse da sessão expirou ou foi transferida`); URL recusada; erro da engine em perfil, grupos, contatos e canais |
| 401  | credencial ausente, inválida ou revogada (seção 1)                                                                                                                                                                                                               |
| 403  | papel insuficiente, escopo da chave (seção 1.1) ou CSRF do cookie                                                                                                                                                                                                |
| 404  | sessão, mensagem, webhook, campanha ou proxy não encontrados                                                                                                                                                                                                     |
| 405  | `HEAD` nas rotas públicas do link de conexão                                                                                                                                                                                                                     |
| 409  | idempotência (seção 2), `Operação em andamento na sessão` (ciclo de vida com a sessão em outra réplica ou réplica desligando; seção 11.3), nome de sessão em uso, limite da licença, `pairing-code`, códigos `CONNECT_LINK_*`                                    |
| 406  | parte de texto do multipart declarada `application/json` com JSON inválido                                                                                                                                                                                       |
| 410  | link de conexão usado, revogado, vencido ou lido por outro número                                                                                                                                                                                                |
| 413  | upload acima do teto, com mais de um arquivo ou com mais de 1000 partes                                                                                                                                                                                          |
| 423  | `SESSION_QUARANTINED` (seção 5)                                                                                                                                                                                                                                  |
| 429  | limite de requisições (seção 1.2) ou `CONNECT_LINK_NEW_QR_COOLDOWN`                                                                                                                                                                                              |
| 500  | erro inesperado; hoje também `presence` e `read` com a sessão fora de `WORKING` ou em outra réplica (P-122)                                                                                                                                                      |
| 501  | operação que a engine da sessão não tem (por exemplo importação de histórico e gestão de chat no Baileys)                                                                                                                                                        |
| 503  | armazenamento de mídia fora; `CONNECT_LINK_NEW_QR_FAILED`                                                                                                                                                                                                        |

Códigos próprios no campo `code`:

| `code`                                                                                                                                                                                | HTTP         | Onde                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| `SESSION_QUARANTINED`                                                                                                                                                                 | 423          | envio bloqueado pelo guard-rail; corpo `{ code, state, message }` (no encaminhar, também `results`) |
| `FORWARD_UNSUPPORTED`                                                                                                                                                                 | 400          | encaminhar: tipo não encaminhável                                                                   |
| `FORWARD_LIMIT`                                                                                                                                                                       | 400          | encaminhar: limite de destinos                                                                      |
| `FORWARD_SOURCE_UNAVAILABLE`                                                                                                                                                          | 400 por item | encaminhar: original indisponível                                                                   |
| `FORWARD_FAILED`                                                                                                                                                                      | 400          | encaminhar: nenhum destino saiu                                                                     |
| `CONNECT_LINK_NOT_FOUND`                                                                                                                                                              | 404          | link de conexão                                                                                     |
| `CONNECT_LINK_USED`, `CONNECT_LINK_REVOKED`, `CONNECT_LINK_EXPIRED`, `CONNECT_LINK_WRONG_NUMBER`                                                                                      | 410          | link de conexão                                                                                     |
| `CONNECT_LINK_SESSION_WORKING`, `CONNECT_LINK_SESSION_PAIRED`, `CONNECT_LINK_ENGINE_UNSUPPORTED`, `CONNECT_LINK_NEW_QR_UNAVAILABLE`, `CONNECT_LINK_NEW_QR_LIMIT`, `CONNECT_LINK_BUSY` | 409          | link de conexão                                                                                     |
| `CONNECT_LINK_NEW_QR_COOLDOWN`                                                                                                                                                        | 429          | link de conexão; traz `retryAfterSeconds`                                                           |
| `CONNECT_LINK_NEW_QR_FAILED`                                                                                                                                                          | 503          | link de conexão                                                                                     |
