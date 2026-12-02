# ConexoZenvo para agentes de IA

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem põe um agente de IA (Hermes, Claude, ChatGPT ou OpenAI, Gemini, n8n AI Agent, clientes
MCP) para operar WhatsApp pelo ConexoZenvo. Responde quais rotas o agente usa, com que chave, e que
regras ele precisa seguir. O gateway está **em produção**: cada chamada de envio sai de um número
real. Este guia é o recorte seguro da API para IA. O contrato completo continua em
[INTEGRACAO.md](../INTEGRACAO.md); em caso de conflito, vale o INTEGRACAO e, acima dele, o código
(seção [Fontes](#fontes)). Números, nomes e ids dos exemplos são fictícios.

**Produção e código.** Este guia descreve a `main`. A produção roda o último deploy documentado
(commit `768fb26`, de 15/09/2026, não verificado ao vivo), anterior às chaves com escopo: até o
próximo deploy manual do gateway, o painel de produção não oferece os presets e toda chave é
Completa (ADMIN). Situação atual em [STATUS.md](../STATUS.md).

Outros documentos desta pasta:

- [ferramentas.json](ferramentas.json) e [ferramentas.md](ferramentas.md): definições de ferramentas
  para function calling (OpenAI, Anthropic, Gemini).
- [hermes.md](hermes.md): instalar e testar a skill do Hermes Agent
  ([SKILL.md](../../integracoes/hermes/conexozenvo-whatsapp/SKILL.md)).
- [outros-agentes.md](outros-agentes.md): Claude Code/Desktop, ChatGPT, n8n AI Agent e MCP.
- [llms.txt](llms.txt): índice no formato llmstxt.org.

## 1 O que é o ConexoZenvo

Gateway de WhatsApp multi-sessão. Cada **sessão** é um número de WhatsApp conectado ao gateway
(engine Baileys ou whatsapp-web.js). A API REST em `/api` envia e lê mensagens, e os **webhooks**
entregam os eventos (mensagem recebida, recibo de leitura, mudança de estado). Uma camada de
proteção, o **guard-rail**, mede a saúde de cada número e bloqueia primeiros contatos quando a
sessão está em risco.

O gateway não é a API oficial da Meta. As diretrizes do WhatsApp citam o uso de clientes não
oficiais e mensagens em massa ou automatizadas que prejudiquem usuários entre os motivos de medidas
contra a conta ("bulk messaging, auto-messaging, auto-dialing, or automation to harm WhatsApp or
our users"; "use unofficial clients"; consequência: "Temporarily or permanently suspending an
account") — [WhatsApp Messaging Guidelines](https://www.whatsapp.com/legal/messaging-guidelines),
atualizada em 23/09/2026, acessada em 01/12/2026. Por isso as regras da [seção 4](#4-regras-que-a-ia-deve-seguir)
não são opcionais.

## 2 Configuração

| Variável              | O que é                                                     | Exemplo                       |
| --------------------- | ----------------------------------------------------------- | ----------------------------- |
| `CONEXOZENVO_API_URL` | Origem do gateway, **sem** `/api` e sem barra no fim        | `https://api.conexozenvo.com` |
| `CONEXOZENVO_API_KEY` | Chave de API (`cz_` + 32 caracteres), header `X-Api-Key`    | guardada como segredo         |
| sessão                | Nome (`vendas-01`) ou ID da sessão, usado no caminho da URL | `vendas-01`                   |

- **Como obter a chave:** um usuário ADMIN entra no painel, abre o card **API keys** (`/api-keys`),
  clica **+ Nova chave**, dá um nome, deixa marcado **Atendimento / IA (recomendado)** e clica
  **Criar**. A chave aparece **uma única vez**; o banco guarda só o hash. Crie **uma chave por
  agente** (ex.: `hermes-atendimento`): a lista mostra as permissões e o último uso e permite
  revogar uma sem derrubar as outras.
- **Use a chave "Atendimento / IA" para o agente** (P-121, D-055; está na `main` e só vale em
  produção depois do próximo deploy do gateway). Ela só
  alcança as rotas das 11 ferramentas (ler sessões, saúde, conversas e contatos, verificar números,
  marcar como lida, "digitando…", enviar texto e mídia) e poucas leituras vizinhas; criar, parar,
  deslogar ou apagar sessão, webhooks, proxies, guard-rail, grupos e campanhas respondem **403**
  para ela. A caixa única (`/api/inbox/*`) também fica de fora: ela exige o escopo `inbox:ler`, que
  esse preset não tem, então o agente lê as pendências sessão por sessão (seção 3.3). Se o preset
  deve ganhar `inbox:ler` é pendência registrada em [PLANO.md](../PLANO.md). O escopo `presenca`
  também aceita `available`/`unavailable`, que mudam a presença **global** da conta
  (online/offline), não só a do chat; a ferramenta `conexozenvo_digitando` expõe
  só `composing`/`recording`/`paused`. Para um agente que só resume conversas, use **Somente
  leitura** (não consulta o WhatsApp). A chave **Completo** (e toda chave criada antes de 01/12/2026)
  tem papel ADMIN: pode tudo o que a API aceita com chave, inclusive apagar sessões e mudar o
  guard-rail; não a entregue a um agente. O escopo não limita a sessão (P-123): o agente alcança
  todas as sessões, e as regras deste guia continuam valendo. Escopos e tabela rota e escopo:
  [INTEGRACAO, seção 1.1](../INTEGRACAO.md).
- **Só do lado servidor.** O CORS do gateway não libera o header `X-Api-Key` para navegadores; a
  chave nunca vai para front-end, app móvel, prompt público ou repositório.
- **Limite:** 600 requisições/min por IP, em todas as rotas menos `/health` (HTTP 429 acima disso,
  com `retry-after`).
- **Sessão pelo nome:** o nome resolve na URL. Se o operador renomear a sessão, o nome antigo
  passa a dar 404 na hora (INTEGRACAO §11.2).
- **Tempo real:** o SSE `GET /api/events/stream` aceita só o login do painel; com chave, os eventos
  chegam por webhook ([seção 3.9](#39-webhooks-e-eventos-recebidos)).

Teste rápido (só leitura):

```bash
curl -sS "$CONEXOZENVO_API_URL/api/sessions" -H "X-Api-Key: $CONEXOZENVO_API_KEY"
```

`GET $CONEXOZENVO_API_URL/health` (fora de `/api`, sem chave) responde 200 quando o gateway está no
ar e 503 quando está `unhealthy`.

### Glossário mínimo

- **Status da sessão:** `STOPPED`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE`, `WORKING`, `FAILED`,
  `DEGRADED`. Só `WORKING` envia.
- **Estado do guard-rail:** `ativa`, `throttled`, `quarentena`, `aquecimento`, `banida`,
  `pausa_manual`.
- **Número (`to`):** dígitos com DDI e DDD, sem `+` (`5511999999999`), ou JID completo
  (`5511999999999@s.whatsapp.net`, `...@c.us`, grupo `...@g.us`). O `chatJid` que chega pode vir
  como `...@lid` quando o número não é conhecido.
- **`chatJid`:** a conversa (contato ou grupo). É o destino da resposta.
- **`keyId`:** id da mensagem no WhatsApp (vem no webhook e no `GET /messages`). É o que
  `/read` aceita. `id` (ULID) é o id interno do gateway.
- **`fromMe` + `source`:** `fromMe: false` = o contato escreveu. `fromMe: true` com
  `source: "api"` = eco de um envio pela API. `fromMe: true` com `source: "phone"` = **um humano
  respondeu pelo celular**.
- **`cold`:** marca o envio como **primeiro contato**. Ver regra 3.

## 3 Rotas essenciais

Todas usam o header `X-Api-Key` (o login do painel também é aceito, mas o agente usa a chave).
`{sessao}` aceita nome ou ID. Erros: [seção 5](#5-erros-e-o-que-fazer). Os `POST` respondem
**201** em caso de sucesso. As respostas abaixo estão resumidas: o formato completo está no
[INTEGRACAO.md](../INTEGRACAO.md).

### 3.1 Listar sessões e status

```bash
curl -sS "$CONEXOZENVO_API_URL/api/sessions?state=ativa,aquecimento" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"
```

```json
[
  {
    "id": "01JC…",
    "name": "vendas-01",
    "engine": "BAILEYS",
    "status": "WORKING",
    "meJid": "5511988887777@s.whatsapp.net",
    "lastError": null,
    "guardrailState": "ativa"
  }
]
```

`?state=` (opcional) filtra pelo estado do guard-rail. Uma sessão: `GET /api/sessions/{sessao}`.

### 3.2 Saúde do guard-rail

```bash
curl -sS "$CONEXOZENVO_API_URL/api/sessions/vendas-01/health" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"
```

```json
{
  "sessionId": "01JC…",
  "state": "ativa",
  "reply_rate": 0.42,
  "amostra": 31,
  "reliable": true,
  "delivery_rate": 0.97,
  "read_rate": 0.61,
  "score": 0.7,
  "cap_base": 40,
  "cap_atual": 40,
  "quarentena_desde": null,
  "cooldown_ate": null,
  "restriction_until": null,
  "ultimos_sinais": [],
  "enforce": false
}
```

Para primeiro contato, exija `state: "ativa"`, `cap_atual > 0` e `restriction_until: null`.
`restriction_until` preenchido = o próprio WhatsApp pausou os envios da sessão até essa data.
Use esta rota para ler saúde. **Não** use `GET /api/guardrail/{sessao}`: ela avalia o guard-rail
e pode aplicar uma transição de estado.

### 3.3 Ler conversas e mensagens

```bash
# conversas da sessão, mais recentes primeiro (limit 1–500, padrão 100)
curl -sS "$CONEXOZENVO_API_URL/api/sessions/vendas-01/messages/conversations?limit=20" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"

# mensagens de uma conversa (chatId obrigatório; limit 1–200, padrão 50)
curl -sS "$CONEXOZENVO_API_URL/api/sessions/vendas-01/messages?chatId=5511999999999&limit=20" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"
```

Conversa: `{ chatJid, name, imgUrl, lastText, lastType, lastFromMe, lastTimestamp }`. Mensagem
(as `limit` mais recentes, em ordem cronológica):

```json
{
  "id": "01JC…",
  "keyId": "3AD5B95A7C36FE832C31",
  "chatJid": "5511999999999@s.whatsapp.net",
  "senderJid": "5511999999999@s.whatsapp.net",
  "fromMe": false,
  "type": "text",
  "text": "Oi, ainda tem horário amanhã?",
  "status": null,
  "isCold": false,
  "source": null,
  "timestamp": "2026-12-01T12:03:11.000Z",
  "mediaUrl": null,
  "reactions": []
}
```

- `chatId` aceita número (o gateway testa com e sem o 9º dígito) ou JID.
- Busca por termo: `GET …/messages/search?q=termo&chatId=…&limit=50` (máx. 200).
- **Pendências:** com a chave "Atendimento / IA", leia por sessão:
  `GET /api/sessions/{sessao}/messages/conversations?limit=50` e considere pendente a conversa 1:1
  (`chatJid` que não termina em `@g.us`, `@broadcast` nem `@newsletter`) com `lastFromMe: false`.
  Essa leitura não conhece a marca "não preciso responder" da triagem. A caixa única
  (`GET /api/inbox/conversations?status=pending&limit=50`, que devolve `{ counts, conversations }`
  de todas as sessões; INTEGRACAO §13) só aceita chave com o escopo `inbox:ler` (entre os presets,
  só o "Somente leitura" tem) ou a chave Completa: com a "Atendimento / IA" ela responde 403.
- **Mídia recebida:** `GET …/messages/{keyId}/media` devolve os bytes (404 se o binário não foi
  guardado; 503 se o armazenamento caiu).

### 3.4 Contatos

```bash
# tem WhatsApp? (1 a 50 números por chamada)
curl -sS -X POST "$CONEXOZENVO_API_URL/api/sessions/vendas-01/contacts/check" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY" -H "Content-Type: application/json" \
  -d '{"numbers":["5511999999999"]}'
# → [{"number":"5511999999999","exists":true,"jid":"5511999999999@s.whatsapp.net"}]

# diretório acumulado pelo gateway (search opcional; limit até 1000)
curl -sS "$CONEXOZENVO_API_URL/api/sessions/vendas-01/contacts/directory?search=maria&limit=20" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"
# → [{"waId","jid","lid","phone","pushName","name","verifiedName","imgUrl","status","source","updatedAt"}]
```

`check` exige a sessão conectada. O diretório é o índice interno do gateway, não a agenda do
celular.

### 3.5 Marcar como lida

```bash
curl -sS -X POST "$CONEXOZENVO_API_URL/api/sessions/vendas-01/messages/3AD5B95A7C36FE832C31/read" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY"
# → {"ok":true}
```

Use o `keyId` (o id interno não serve aqui). Mensagem desconhecida → 404.

### 3.6 Presença digitando

```bash
curl -sS -X POST "$CONEXOZENVO_API_URL/api/sessions/vendas-01/presence" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY" -H "Content-Type: application/json" \
  -d '{"to":"5511999999999","type":"composing"}'
# → {"ok":true}
```

`type`: `composing` (digitando), `recording` (gravando áudio), `paused`, e os globais `available`
e `unavailable`. Com a sessão fora de `WORKING`, `presence` e `read` respondem 500 hoje (P-122).

### 3.7 Enviar texto

```bash
curl -sS -X POST "$CONEXOZENVO_API_URL/api/sessions/vendas-01/messages/text" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY" -H "Content-Type: application/json" \
  -d '{"to":"5511999999999","text":"Tem sim, às 14h. Posso reservar?","cold":false,"idempotencyKey":"5511999999999@s.whatsapp.net-3AD5B95A7C36FE832C31-reply"}'
# → {"id":"3EB0…","to":"5511999999999@s.whatsapp.net","deduped":false}
```

- `text`: 1 a 4096 caracteres. `mentions` (opcional): até 50 números ou JIDs a marcar com @.
- `deduped: true` = essa `idempotencyKey` já foi enviada antes; **nada saiu de novo**.

### 3.8 Enviar mídia

Por URL (o gateway baixa e envia):

```bash
curl -sS -X POST "$CONEXOZENVO_API_URL/api/sessions/vendas-01/messages/media-url" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY" -H "Content-Type: application/json" \
  -d '{"to":"5511999999999","url":"https://exemplo.com/cardapio.pdf","type":"document","fileName":"cardapio.pdf","caption":"Segue o cardápio","cold":false,"idempotencyKey":"5511999999999-cardapio-2026-12-01"}'
# → {"id":"3EB0…","to":"5511999999999@s.whatsapp.net","deduped":false}
```

- `type` (opcional): `image`, `video`, `audio`, `document`, `sticker`; sem ele, o gateway deduz
  pelo mimetype.
- A `url` precisa ser http/https **pública**, sem credenciais na URL. Endereço privado, loopback ou
  de metadados → 400 `URL de mídia recusada`. Teto padrão de 64 MB.
- Upload de arquivo: `POST …/messages/media` em `multipart/form-data`, 1 arquivo no campo `file` e
  os campos `to`, `type`, `caption`, `fileName`, `ptt`, `cold`, `idempotencyKey` como texto
  (INTEGRACAO §2).

### 3.9 Webhooks e eventos recebidos

O cadastro é tarefa do **operador** (rota ADMIN), não do agente:

```bash
curl -sS -X POST "$CONEXOZENVO_API_URL/api/webhooks" \
  -H "X-Api-Key: $CONEXOZENVO_API_KEY" -H "Content-Type: application/json" \
  -d '{"url":"https://seu-servidor/webhook/whatsapp","events":["message","message.ack","send.blocked","session.status"],"secret":"<segredo de 8 a 128 caracteres>"}'
```

Campos opcionais: `sessionId` (ID ou nome; ausente = todas as sessões), `headers`, `maxAttempts`
(1–20, padrão 5). `events: ["*"]` assina tudo. **Nunca** crie dois webhooks com `message` para a
mesma URL (cada mensagem chegaria em dobro e a IA responderia duas vezes).

**Envelope** (POST JSON):

```json
{
  "id": "01JC…",
  "timestamp": 1796126592000,
  "event": "message",
  "sessionId": "01JC…",
  "session": "vendas-01",
  "engine": "baileys",
  "payload": {
    "keyId": "3AD5B95A7C36FE832C31",
    "chatJid": "5511999999999@s.whatsapp.net",
    "senderJid": "5511999999999@s.whatsapp.net",
    "fromMe": false,
    "type": "text",
    "text": "Oi, ainda tem horário amanhã?",
    "timestamp": 1796126591,
    "source": null
  }
}
```

O `timestamp` do envelope é a publicação pelo gateway, em **milissegundos**; o
`payload.timestamp` é o horário do WhatsApp, em **segundos**.

Eventos que importam para um agente:

| Evento           | Payload-chave                                                      | O que fazer                                                         |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `message`        | `fromMe`, `source`, `chatJid`, `keyId`, `type`, `text`, mídia      | responder só `fromMe: false`; `source: "phone"` = humano assumiu    |
| `message.ack`    | `{ keyId, chatJid, fromMe, status: sent\|delivered\|read\|error }` | acompanhar entrega; nunca responder                                 |
| `send.blocked`   | `{ state, motivo, restriction_until? }`                            | parar envios da sessão e avisar o operador                          |
| `session.status` | `{ status, meJid?, mePushName?, error?, lastErrorDetails? }`       | só chega quando o estado muda; sessão fora de `WORKING` = não envie |

Catálogo completo (reação, `session.quarantined`, `session.restricted`, `webhook.test`…):
INTEGRACAO §3.

**Verificar a assinatura.** Com `secret`, cada entrega traz
`x-webhook-signature: sha512=<hex>`, o HMAC-SHA512 do corpo **bruto** (os bytes recebidos, antes de
qualquer parse) com o `secret`:

```js
// Node
import { createHmac, timingSafeEqual } from 'node:crypto';

export function assinaturaValida(corpoBruto, header, secret) {
  if (typeof header !== 'string' || !header.startsWith('sha512=')) return false;
  const recebido = Buffer.from(header.slice(7), 'utf8');
  const esperado = Buffer.from(
    createHmac('sha512', secret).update(corpoBruto).digest('hex'),
    'utf8',
  );
  return (
    recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
  );
}
```

```python
# Python
import hashlib
import hmac


def assinatura_valida(corpo_bruto: bytes, header: str | None, secret: str) -> bool:
    if not header or not header.startswith("sha512="):
        return False
    esperado = hmac.new(secret.encode(), corpo_bruto, hashlib.sha512).hexdigest()
    return hmac.compare_digest(header[7:], esperado)
```

Entrega: timeout de 10 s, até `maxAttempts` tentativas com espera exponencial (base 2 s), redirect
não é seguido. Esgotou → o evento vai para a dead-letter (`GET /api/webhooks/dead-letters`,
reentrega em `POST /api/webhooks/dead-letters/redeliver`). Responda 2xx rápido e processe depois.

## 4 Regras que a IA deve seguir

1. **Só envie com a sessão `WORKING`.** Confira o `status` antes; fora disso, não envie e avise o
   operador.
2. **`idempotencyKey` em todo envio.** Uma chave por mensagem lógica, repetida igual em qualquer
   nova tentativa. Resposta a uma mensagem recebida: `<chatJid>-<keyId>-reply`. Envio pedido pelo
   operador: `op-<AAAAMMDD>-<destino>-<assunto>`. `deduped: true` = já foi; não reenvie. Sem a
   chave, um retry manda a mensagem duas vezes.
3. **`cold` honesto.** `cold: false` ao responder quem escreveu ou quem já conversa com a sessão.
   `cold: true` só no **primeiro contato** com quem nunca escreveu para essa sessão, e só quando o
   operador pediu e há permissão da pessoa (o INTEGRACAO define `cold: true` como "1º contato
   permissionado"). Nunca mande `cold: false` para escapar da trava: o envio sai sem proteção e
   distorce a taxa de resposta que protege o número.
4. **HTTP 423 `SESSION_QUARANTINED` = pare.** Não repita, não troque `cold` para `false`, não
   mude de sessão por conta própria. Informe ao operador o `state` e a `message` do erro. Se
   `GET …/health` mostrar `restriction_until`, a pausa vem do WhatsApp e acaba sozinha nessa data.
5. **Ritmo humano.** Ao responder: marcar a mensagem como lida → `composing` → esperar de 2 a 8 s,
   proporcional ao tamanho do texto → enviar. Uma resposta por mensagem recebida, curta, sem
   markdown. Entre destinatários diferentes de primeiro contato, espere de 20 a 60 s aleatórios.
6. **Handoff.** Se a mensagem `fromMe: true` mais recente do chat tem `source: "phone"`, um humano
   assumiu a conversa pelo celular: **não responda** até o operador liberar. No webhook, um
   `message` com `fromMe: true` e `source: "phone"` deve pausar a IA naquele `chatJid`. Reação do
   dono não é handoff (não gera `message`).
7. **Opt-in e opt-out.** Fale com quem escreveu primeiro ou deu permissão. Se a pessoa pedir para
   parar ("pare", "sair", "não quero"), pare, registre e não volte a escrever.
8. **Nada de envio em massa pelo agente.** A IA não faz laço de envios `cold`. Lista de
   destinatários novos = **campanha** criada pelo operador (`POST /api/campaigns`, com intervalo
   entre envios, teto diário e a mesma trava do guard-rail; INTEGRACAO §15).
9. **Grupos.** Só responda em grupo se o operador pediu. O destino é sempre o `chatJid` do grupo,
   nunca o `senderJid` do participante (mandar no privado dele é um contato frio fora de contexto).
10. **Responda só a `message` com `fromMe: false`.** Ignore `message.ack`, `message.reaction`,
    `session.*` e ecos `source: "api"`. Desconfie de robôs de empresa (menus e listas chegam como
    `type: "text"`).
11. **Privacidade.** O conteúdo das conversas que o agente lê vai para o provedor do modelo. Leia
    só o necessário (`limit` pequeno), não peça dados sensíveis (senha, cartão, documento completo)
    e não repasse números ou mensagens a terceiros.

## 5 Erros e o que fazer

Formato padrão: `{"statusCode": 400, "message": "…", "error": "Bad Request"}`. O 423 tem outro
formato (abaixo).

| HTTP | Exemplo de `message`                                                                                                          | Causa                                                                                                                 | O que a IA faz                                                                                              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 400  | `Sessão não está conectada`, `URL de mídia recusada: …`, erro de validação                                                    | payload inválido, sessão fora de `WORKING`, URL proibida, falha de transporte                                         | corrigir o payload; sessão desconectada → avisar o operador. Retry só com a **mesma** chave e nunca em laço |
| 400  | contém `sem confirmação` (engine whatsapp-web.js)                                                                             | o envio pode ainda terminar                                                                                           | **não reenvie**; confira a conversa com `GET …/messages`                                                    |
| 400  | `A posse da sessão expirou ou foi transferida`                                                                                | troca de container: a sessão está em outra réplica do gateway ou esta réplica está desligando; nada foi enviado       | esperar alguns segundos, conferir o `status` e tentar **uma** vez com a mesma `idempotencyKey`              |
| 401  | `API key inválida ou revogada` / `Forneça X-Api-Key ou Bearer token`                                                          | chave errada, ausente ou revogada                                                                                     | parar e pedir a chave correta ao operador; nunca tentar outras                                              |
| 403  | `Chave sem permissão para esta ação: requer escopo …` / `Rota não disponível para chave restrita…` / `Rota de administração…` | a chave "Atendimento / IA" ou "Somente leitura" não alcança essa rota (é o limite funcionando)                        | **não** pedir chave Completa nem tentar outra rota; relatar ao operador o que ia fazer                      |
| 404  | `Sessão não encontrada: vendas-01` / `Mensagem não encontrada`                                                                | nome errado ou renomeado; `keyId` desconhecido; mídia não guardada                                                    | listar sessões e confirmar com o operador; não adivinhar                                                    |
| 409  | `envio com esta idempotencyKey em andamento…`                                                                                 | o mesmo envio ainda está saindo                                                                                       | esperar alguns segundos e tentar **uma** vez com a mesma chave                                              |
| 409  | `idempotencyKey já usada nesta sessão com outro destinatário/conteúdo…`                                                       | chave reutilizada para outra mensagem                                                                                 | se é mesmo outra mensagem, gerar chave nova; se não, a original já foi                                      |
| 423  | `{"code":"SESSION_QUARANTINED","state":"quarentena","message":"…"}`                                                           | quarentena, banida, pausa manual ou restrição do WhatsApp                                                             | **parar**; relatar `state` e `message`; não insistir (regra 4)                                              |
| 429  | `Rate limit exceeded, retry in …`                                                                                             | mais de 600 req/min do mesmo IP                                                                                       | esperar o `retry-after` e reduzir o ritmo                                                                   |
| 500  | `Internal server error`                                                                                                       | erro inesperado; hoje também `presence` e `read` com a sessão desconectada ou em outra réplica ([P-122](../PLANO.md)) | não repetir; conferir o `status` da sessão                                                                  |
| 501  | mensagem da engine                                                                                                            | operação que a engine da sessão não tem (ex.: backfill no Baileys)                                                    | não usar nessa sessão                                                                                       |
| 503  | `Armazenamento de mídia indisponível no momento — tente novamente.`                                                           | download de mídia com o armazenamento fora                                                                            | tentar mais tarde                                                                                           |

## 6 Nunca faça

- **Reiniciar, parar, deslogar, gerar QR ou apagar sessão** (`/start`, `/stop`, `/restart`,
  `/logout`, `/new-qr`, `/pairing-code`, `DELETE`): com a chave "Atendimento / IA" essas rotas dão
  403 e ficam com o operador, no painel. Agente com chave Completo também não as chama sem ordem
  explícita do operador, e nunca em rajada: com o número real conectado, o WhatsApp derruba ou
  desloga a sessão.
- **Spam:** mensagem repetida, lista de números, laço de primeiro contato, conversa com quem pediu
  para parar.
- **Ignorar o 423** ou contorná-lo (trocar `cold`, trocar de sessão, repetir).
- **Mexer no guard-rail** (`/quarantine`, `/warmup`, `/activate`, `/pause`,
  `PATCH /api/guardrail/config`, `PATCH …/config`): decisões do operador.
- **Expor a API key:** imprimir a variável, colar em chat, log, ticket, front-end ou commit. Se
  vazou, o operador revoga em **API keys** e cria outra.
- **Cadastrar webhook** na URL de um Trigger do n8n (o nó apaga o webhook original no próximo
  salvar; INTEGRACAO §3.2).
- **Responder no privado** de um participante de grupo ou a reações e recibos.

## 7 Receitas

### Receita 1 responder a quem escreveu

1. Chegou `message` com `fromMe: false` (webhook) ou o operador pediu para responder um chat.
2. `GET /api/sessions/{sessao}`: exige `status: "WORKING"`.
3. `GET …/messages?chatId=<chatJid>&limit=20`: contexto. Se a mensagem `fromMe: true` mais recente
   tem `source: "phone"`, pare (handoff).
4. Mídia (`type` `audio`, `image` ou `document`): `GET …/messages/<keyId>/media` para transcrever ou
   ler; 404 → diga ao contato que não conseguiu abrir e peça em texto.
5. `POST …/messages/<keyId>/read` → `POST …/presence {"to":"<chatJid>","type":"composing"}` →
   esperar de 2 a 8 s.
6. `POST …/messages/text` com `to: <chatJid>`, `cold: false`,
   `idempotencyKey: "<chatJid>-<keyId>-reply"`.
7. 423 → parar e avisar; 409 → esperar e tentar uma vez com a mesma chave.

### Receita 2 ver o que está pendente e resumir

1. `GET /api/sessions` e, para cada sessão, `GET /api/sessions/{sessao}/messages/conversations?limit=50`:
   pendente é a conversa 1:1 com `lastFromMe: false` (seção 3.3). Com uma chave que tenha
   `inbox:ler`, `GET /api/inbox/conversations?status=pending&limit=50` faz o mesmo para todas as
   sessões de uma vez e já desconta a triagem.
2. Para cada conversa relevante: `GET /api/sessions/{sessao}/messages?chatId=<chatJid>&limit=10`.
3. Resuma por sessão e contato, sem copiar dados sensíveis. Não responda nada sem o operador pedir.

### Receita 3 enviar a pedido do operador para quem já conversa

1. Confirme sessão, destino e texto com o operador.
2. `GET …/messages?chatId=<numero>&limit=5`: há mensagem recebida desse contato? Se não houver,
   é primeiro contato → Receita 4.
3. Sessão `WORKING` → `composing` → espera → `POST …/messages/text` (ou `…/media-url`) com
   `cold: false` e `idempotencyKey: "op-<AAAAMMDD>-<numero>-<assunto>"`.
4. Informe o `id` devolvido. `deduped: true` = já tinha sido enviado.

### Receita 4 primeiro contato autorizado de um número

1. O operador pediu o contato e confirmou a permissão da pessoa. Uma lista de números não é um
   primeiro contato: é campanha (regra 8).
2. `GET …/health`: exige `state: "ativa"`, `cap_atual > 0` e `restriction_until: null`.
3. `POST …/contacts/check {"numbers":["<numero>"]}`: `exists: false` → pare e avise.
4. `POST …/messages/text` com `to: <jid devolvido>`, `cold: true`,
   `idempotencyKey: "first-<numero>-<AAAAMMDD>"`.
5. 423 → pare; o número não deve ser contatado agora por essa sessão.

### Receita 5 diagnosticar sem piorar quando não está enviando

1. `GET /api/sessions/{sessao}`: `status` diferente de `WORKING` → relate `status`, `lastError` e
   `lastErrorDetails` ao operador. **Não** reinicie: reconectar é decisão do operador (painel ou
   link de conexão).
2. `GET …/health`: `state` em `quarentena`, `banida` ou `pausa_manual` bloqueia primeiro contato;
   `restriction_until` preenchido bloqueia todos os envios até a data.
3. 429 → espere o `retry-after`. 401 → chave inválida ou revogada.
4. Entregue ao operador um resumo com o que viu e a próxima ação sugerida. Não faça nada além de
   leituras.

## Fontes

Código da `main` no commit `2516b5b`, conferido em 02/12/2026. Caminhos a partir de
`apps/gateway/src/`:

- Prefixo `/api`, `/health` e `/metrics` fora dele, CORS sem `X-Api-Key`: `main.ts`.
- `X-Api-Key` ou login do painel: `ApiKeyAuthGuard` em `modules/iam/interface/api-key-auth.guard.ts`.
  Escopos e presets: `API_KEY_SCOPES`, `API_KEY_PRESETS` e `decideApiKeyAccess` em
  `modules/iam/domain/api-key-scope.ts` (vazio = ADMIN; com escopo = OPERATOR só em rota com
  `@RequiresScope`), aplicados por `RolesGuard` em `modules/iam/interface/roles.guard.ts`. Tabela
  rota e escopo executável: `modules/iam/interface/api-key-scope-routes.spec.ts`. Chave `cz_`
  mostrada uma vez, banco só com o hash: `ApiKeyService` em
  `modules/iam/application/api-key.service.ts`. Criação e revogação só pelo painel (JWT, ADMIN):
  `ApiKeysController` em `modules/iam/interface/api-keys.controller.ts`.
- Limite de requisições: `bootstrap/rate-limit.ts`.
- Sessão por nome ou ID: `SessionRefPipe` em `modules/sessions/interface/session-ref.pipe.ts`.
- Sessões, saúde, presença e ciclo de vida: `modules/sessions/interface/sessions.controller.ts`
  (schema de presença em `modules/sessions/interface/dto.ts`). Status: `packages/contracts/src/index.ts`.
- Campos da saúde: `modules/guardrail/guardrail.service.ts`; `cap_atual`: `SessionConfigService` em
  `modules/sessions/application/session-config.service.ts`.
- `GET /api/guardrail/{id}` avalia: `GuardrailController` em `modules/guardrail/guardrail.controller.ts`.
- Mensagens (schemas, conversas, mensagens, busca, mídia, leitura, texto, upload, mídia por URL,
  idempotência e trava do cold): `modules/messaging/interface/messages.controller.ts`. Ordem
  cronológica: `modules/messaging/infrastructure/prisma-message.repository.ts`. `chatId` com e sem
  9º dígito: `candidateJids` em `modules/messaging/application/chat-jids.ts`.
- 409 de idempotência: `SendIntentService` em `modules/messaging/application/send-intent.service.ts`.
  423: `SessionQuarantinedException` em `modules/guardrail/session-quarantined.exception.ts`;
  estados que barram cold e restrição do WhatsApp: `modules/guardrail/guardrail.service.ts`. Sessão
  fora de `WORKING` e posse perdida (`LeaseLostError`, em
  `modules/sessions/application/session-lease.error.ts`):
  `modules/sessions/application/session-manager.service.ts`. Conversão do erro de envio em 400:
  `sendWithIntent` em `modules/messaging/interface/messages.controller.ts`.
- Caixa única e o escopo `inbox:ler`: `InboxController` em
  `modules/messaging/interface/inbox.controller.ts`; filtro 1:1 em `PrismaInboxRepository`
  (`modules/messaging/infrastructure/prisma-inbox.repository.ts`). Preset sem `inbox:ler`:
  `API_KEY_PRESETS` em `modules/iam/domain/api-key-scope.ts`, provado no e2e
  `apps/gateway/test/api-key-scopes.e2e-spec.ts`.
- Contatos: `ContactsController` em `modules/contacts/interface/contacts.controller.ts`.
- Webhooks: `createWebhookSchema` em `modules/webhooks/interface/dto.ts`; rotas ADMIN em
  `modules/webhooks/interface/webhooks.controller.ts`; filtro por evento e sessão em
  `WebhookDispatcher` (`modules/webhooks/application/webhook-dispatcher.service.ts`); assinatura,
  timeout, redirect e tentativas em `WebhookQueue`
  (`modules/webhooks/infrastructure/webhook-queue.ts`). Envelope em ms:
  `modules/sessions/application/session-manager.service.ts`; payload em segundos:
  `modules/sessions/application/engine.port.ts`; ACK: `packages/contracts/src/index.ts`.
- SSE só com o login do painel: `modules/events/interface/sse-auth.guard.ts`.
- Campanha: `modules/campaigns/interface/campaigns.controller.ts`.
- Erros 4xx no formato do Nest: `LoggingExceptionFilter` em `bootstrap/logging-exception.filter.ts`.

Documentos: [INTEGRACAO.md](../INTEGRACAO.md) (seções 1 a 5, 7 e 11 a 15);
[WhatsApp Messaging Guidelines](https://www.whatsapp.com/legal/messaging-guidelines) (acesso em
01/12/2026); HMAC: Node `crypto.createHmac` e `crypto.timingSafeEqual`
(<https://nodejs.org/docs/latest-v26.x/api/crypto.html>) e Python `hmac.compare_digest`
(<https://docs.python.org/3/library/hmac.html>).
