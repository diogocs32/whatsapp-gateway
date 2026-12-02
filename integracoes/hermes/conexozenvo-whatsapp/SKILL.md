---
name: conexozenvo-whatsapp
description: 'WhatsApp pelo gateway ConexoZenvo: ler, responder, anti-ban.'
version: 1.1.3
author: ConexoZenvo
license: Proprietary
platforms: [linux, macos]
metadata:
  hermes:
    tags: [WhatsApp, ConexoZenvo, Mensagens, Atendimento, Gateway, HTTP]
    related_skills: []
    requires_toolsets: [terminal]
prerequisites:
  commands: [curl]
required_environment_variables:
  - name: CONEXOZENVO_API_URL
    prompt: 'URL do gateway ConexoZenvo, sem /api (ex.: https://api.conexozenvo.com)'
    help: 'Origem da API do ConexoZenvo. Não é segredo, mas precisa chegar ao terminal.'
    required_for: 'todas as chamadas'
  - name: CONEXOZENVO_API_KEY
    prompt: 'Chave de API do ConexoZenvo (começa com cz_)'
    help: 'Painel do ConexoZenvo > API keys > + Nova chave > marque "Atendimento / IA (recomendado)". A chave aparece uma vez.'
    required_for: 'autenticação (header X-Api-Key)'
---

# ConexoZenvo para operar WhatsApp por HTTP

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para o agente que opera números de WhatsApp do ConexoZenvo a pedido de um operador. Responde quais
chamadas fazer, em que ordem e o que nunca fazer. O ConexoZenvo é um gateway de WhatsApp **em produção**: cada envio sai de um número real, e um
número que manda spam pode ser suspenso pelo WhatsApp. Esta skill ensina a ler conversas e
responder pela API REST do gateway com `curl`, seguindo as regras de proteção do número.

Esta skill não é o canal WhatsApp do próprio Hermes. Ela opera números conectados ao ConexoZenvo.

## Quando usar

- O operador pede para ver sessões, conversas, mensagens pendentes ou contatos do WhatsApp.
- O operador pede para responder alguém ou enviar uma mensagem/arquivo por um número do
  ConexoZenvo.
- O operador pergunta por que um número não está enviando.

Não use para: reiniciar, parar, deslogar, conectar ou apagar sessões; mudar o guard-rail;
cadastrar webhooks; disparar para listas. Isso é do operador, no painel.

## Configuração

Duas variáveis, declaradas no frontmatter (o Hermes pede e guarda os valores na primeira carga
pela CLI e os repassa ao terminal):

- `CONEXOZENVO_API_URL`: origem, sem `/api` e sem barra no fim.
- `CONEXOZENVO_API_KEY`: chave `cz_…` com a permissão **Atendimento / IA** (criada no painel). Ela
  alcança as rotas desta skill, menos a caixa única (`GET /api/inbox/conversations` exige o escopo
  `inbox:ler`, que esse preset não tem), e poucas leituras vizinhas; ciclo de vida, guard-rail,
  webhooks, grupos e campanhas dão 403.
  Nunca peça ao operador uma chave **Completo** (ela é ADMIN). Enquanto a produção não recebe o
  deploy com escopos, toda chave é Completa: as regras abaixo são o único limite, então siga todas.

**Nunca** imprima, ecoe, copie para a resposta ou registre o valor da chave. Use sempre a função
abaixo, que entrega o header ao `curl` por stdin (o valor não aparece na linha de comando nem na
lista de processos). O terminal pode não guardar funções entre chamadas: **inclua a definição de
`cz` em todo comando**.

```bash
cz() {
  local metodo="$1" caminho="$2" corpo="${3-}"
  if [ -n "$corpo" ]; then
    printf 'header = "X-Api-Key: %s"\n' "$CONEXOZENVO_API_KEY" |
      curl -sS -K - -X "$metodo" "$CONEXOZENVO_API_URL$caminho" \
        -H 'Content-Type: application/json' --data-binary "$corpo" \
        -w '\nHTTP %{http_code}\n'
  else
    printf 'header = "X-Api-Key: %s"\n' "$CONEXOZENVO_API_KEY" |
      curl -sS -K - -X "$metodo" "$CONEXOZENVO_API_URL$caminho" \
        -w '\nHTTP %{http_code}\n'
  fi
}
```

A última linha da saída é `HTTP <código>`. Para corpo JSON com aspas, acentos ou apóstrofos, use
heredoc com delimitador entre aspas (o shell não mexe no texto):

```bash
cz POST /api/sessions/vendas-01/messages/text "$(cat <<'JSON'
{"to":"5511999999999@s.whatsapp.net","text":"Tem sim, às 14h. Posso reservar?","cold":false,"idempotencyKey":"5511999999999@s.whatsapp.net-3AD5B95A7C36FE832C31-reply"}
JSON
)"
```

## Referência rápida

`{sessao}` = nome ou ID da sessão. Todos os `POST` de sucesso respondem 201. Números, nomes de
sessão e ids dos exemplos são fictícios.

| Ação                                                    | Comando                                                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Listar sessões                                          | `cz GET /api/sessions` (`?state=ativa,aquecimento` filtra pelo guard-rail)                                          |
| Uma sessão                                              | `cz GET /api/sessions/{sessao}`                                                                                     |
| Saúde (guard-rail)                                      | `cz GET /api/sessions/{sessao}/health`                                                                              |
| Conversas da sessão                                     | `cz GET "/api/sessions/{sessao}/messages/conversations?limit=20"`                                                   |
| Mensagens de um chat                                    | `cz GET "/api/sessions/{sessao}/messages?chatId=5511999999999&limit=20"`                                            |
| Buscar texto                                            | `cz GET "/api/sessions/{sessao}/messages/search?q=boleto&limit=20"`                                                 |
| Pendentes da sessão                                     | `cz GET "/api/sessions/{sessao}/messages/conversations?limit=50"` (pendente = conversa 1:1 com `lastFromMe: false`) |
| Pendentes de todas (só com chave que tenha `inbox:ler`) | `cz GET "/api/inbox/conversations?status=pending&limit=50"`                                                         |
| Tem WhatsApp?                                           | `cz POST /api/sessions/{sessao}/contacts/check '{"numbers":["5511999999999"]}'`                                     |
| Diretório de contatos                                   | `cz GET "/api/sessions/{sessao}/contacts/directory?search=maria&limit=20"`                                          |
| Marcar como lida                                        | `cz POST /api/sessions/{sessao}/messages/{keyId}/read`                                                              |
| Digitando                                               | `cz POST /api/sessions/{sessao}/presence '{"to":"<chatJid>","type":"composing"}'`                                   |
| Enviar texto                                            | `cz POST /api/sessions/{sessao}/messages/text '<json>'`                                                             |
| Enviar arquivo por URL                                  | `cz POST /api/sessions/{sessao}/messages/media-url '<json>'`                                                        |

Campos úteis:

- Sessão: `status` (`WORKING` = conectada; `STOPPED`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE`,
  `FAILED`, `DEGRADED`), `guardrailState`, `lastError`.
- Saúde: `state` (`ativa`, `throttled`, `quarentena`, `aquecimento`, `banida`, `pausa_manual`),
  `cap_atual`, `cooldown_ate`, `restriction_until`.
- Mensagem: `keyId`, `chatJid`, `fromMe`, `source` (`api` = enviada pela API; `phone` = um humano
  respondeu pelo celular), `type`, `text`, `timestamp`.
- Envio de texto: `{"to","text","cold","idempotencyKey","mentions"?}` → `{"id","to","deduped"}`.
- Mídia por URL: `{"to","url","type"?,"caption"?,"fileName"?,"mimetype"?,"cold","idempotencyKey"}`;
  `type` ∈ `image`, `video`, `audio`, `document`, `sticker`; URL pública http/https.

## Regras obrigatórias

1. **Só envie com `status: "WORKING"`.** Fora disso, não envie e avise o operador.
2. **`idempotencyKey` em todo envio**, igual em qualquer nova tentativa. Resposta:
   `<chatJid>-<keyId>-reply`. Pedido do operador: `op-<AAAAMMDD>-<destino>-<assunto>`. Primeiro
   contato: `first-<numero>-<AAAAMMDD>`. `"deduped": true` = já tinha saído; não reenvie.
3. **`cold` honesto.** `false` para quem já conversa com a sessão (há mensagem recebida dele no
   chat). `true` só para primeiro contato que o operador pediu, com permissão da pessoa. Nunca
   mande `false` para escapar da trava.
4. **HTTP 423 (`"code":"SESSION_QUARANTINED"`) = pare.** Não repita, não troque o `cold`, não troque
   de sessão por conta própria. Relate ao operador o `state` e a `message`.
5. **Ritmo humano ao responder:** marcar lida → `composing` → esperar 2 a 8 s (`sleep`,
   proporcional ao texto) → enviar. Uma resposta curta por mensagem recebida, sem markdown.
6. **Handoff:** se a mensagem `fromMe: true` mais recente do chat tem `source: "phone"`, um humano
   assumiu. Não responda nesse chat até o operador liberar.
7. **Sem envio em massa:** um primeiro contato por pedido, nunca em laço. Lista de números =
   campanha que o operador cria no painel.
8. **Grupos:** só responda se o operador pediu; destino = `chatJid` do grupo (`…@g.us`), nunca o
   participante.
9. **Opt-out:** se a pessoa pediu para parar, não escreva mais e avise o operador.
10. **Privacidade:** leia só o necessário (`limit` pequeno); não peça senha, cartão ou documento
    completo; não repasse números nem conversas a terceiros.
11. **Confirme antes de enviar** quando o pedido do operador for ambíguo (sessão, destino ou texto).

## Procedimentos

### Responder a uma conversa

1. `cz GET /api/sessions/{sessao}` → `status` precisa ser `WORKING`.
2. `cz GET "/api/sessions/{sessao}/messages?chatId=<chatJid>&limit=20"` → leia o contexto; aplique
   a regra 6 (handoff). Pegue o `keyId` da última mensagem recebida (`fromMe: false`).
3. `cz POST /api/sessions/{sessao}/messages/<keyId>/read`
4. `cz POST /api/sessions/{sessao}/presence '{"to":"<chatJid>","type":"composing"}'` e `sleep 4`
   (2 a 8 s).
5. Envie com `cold: false` e `idempotencyKey: "<chatJid>-<keyId>-reply"` (heredoc acima).
6. Confira `HTTP 201` e o `id`. Reporte ao operador o que foi enviado.

### Enviar a pedido do operador

1. Confirme sessão, destino e texto.
2. `cz GET "/api/sessions/{sessao}/messages?chatId=<numero>&limit=5"`: sem nenhuma mensagem
   recebida dessa pessoa → é primeiro contato (próximo procedimento).
3. `composing` → `sleep` → envio com `cold: false` e `idempotencyKey: "op-<AAAAMMDD>-<numero>-<assunto>"`.

### Primeiro contato de um número a pedido explícito

1. `cz GET /api/sessions/{sessao}/health` → exija `state: "ativa"`, `cap_atual > 0` e
   `restriction_until: null`. Senão, pare e explique.
2. `cz POST /api/sessions/{sessao}/contacts/check '{"numbers":["<numero>"]}'` → `exists: false` =
   pare.
3. Envie para o `jid` devolvido com `cold: true` e `idempotencyKey: "first-<numero>-<AAAAMMDD>"`.
4. 423 → pare; não tente pela via de resposta.

### Ver o que está pendente

1. `cz GET /api/sessions` e, para cada sessão, `cz GET "/api/sessions/{sessao}/messages/conversations?limit=50"`:
   pendente é a conversa 1:1 (`chatJid` que não termina em `@g.us`, `@broadcast` nem
   `@newsletter`) com `lastFromMe: false`. Essa leitura não conhece a marca "não preciso responder"
   da triagem. Se a chave tiver `inbox:ler`,
   `cz GET "/api/inbox/conversations?status=pending&limit=50"` devolve tudo de uma vez; 403
   `requer escopo inbox:ler` = use a leitura por sessão.
2. Para detalhar, `cz GET "/api/sessions/{sessao}/messages?chatId=<chatJid>&limit=10"`.
3. Resuma. Não responda nada sem o operador pedir.

### Quando não está enviando

Só leituras: `cz GET /api/sessions/{sessao}` (status, `lastError`, `lastErrorDetails`) e
`cz GET /api/sessions/{sessao}/health` (`state`, `restriction_until`). Relate e sugira a ação ao
operador. **Não** reinicie, pare, deslogue nem gere QR.

## Erros

| HTTP                                                   | O que significa                                                                         | O que fazer                                                                                |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 400                                                    | payload inválido, sessão desconectada, URL de mídia recusada                            | corrigir; sessão desconectada → avisar. Nunca repetir em laço                              |
| 400 com "A posse da sessão expirou ou foi transferida" | troca de container: a sessão está em outra réplica do gateway; nada foi enviado         | esperar alguns segundos, conferir o status e tentar uma vez com a mesma chave              |
| 400 com "sem confirmação"                              | o envio ainda pode terminar (engine whatsapp-web.js)                                    | não reenviar; conferir a conversa                                                          |
| 401                                                    | chave ausente, errada ou revogada                                                       | parar e avisar o operador                                                                  |
| 403                                                    | a chave não tem permissão para essa rota ("requer escopo …", "chave restrita")          | parar e avisar o operador; não pedir chave Completa nem tentar outra rota                  |
| 404                                                    | sessão (nome errado ou renomeada) ou mensagem não encontrada                            | listar sessões e confirmar; não adivinhar                                                  |
| 409                                                    | envio com a mesma chave em andamento ou chave reusada com outro conteúdo                | esperar e tentar uma vez com a mesma chave; chave reusada para outra mensagem = chave nova |
| 423                                                    | `SESSION_QUARANTINED`: quarentena, banida, pausa manual ou pausa do WhatsApp            | parar (regra 4)                                                                            |
| 429                                                    | mais de 600 req/min                                                                     | esperar o `retry-after`                                                                    |
| 500                                                    | erro inesperado; também `presence`/`read` com a sessão desconectada ou em outra réplica | não repetir; conferir o status da sessão                                                   |
| 501                                                    | operação que a engine da sessão não tem                                                 | não usar                                                                                   |

## Nunca

- Ciclo de vida da sessão (`/start`, `/stop`, `/restart`, `/logout`, `/new-qr`, `/pairing-code` e
  `DELETE` de sessão): fica fora do alcance da chave "Atendimento / IA" (403) e é feito pelo
  operador, no painel. Não tente, nem a pedido do operador: diga a ele qual botão usar no painel.
- Chamar `/quarantine`, `/warmup`, `/activate`, `/pause`, `PATCH /api/guardrail/config`,
  `PATCH …/config` ou `GET /api/guardrail/{sessao}` (este último avalia e pode mudar o estado; para
  ler saúde use `/health`).
- Cadastrar ou apagar webhooks.
- Mostrar, ecoar ou salvar o valor de `CONEXOZENVO_API_KEY`.
- Mandar a mesma mensagem para vários números, ou insistir com quem não respondeu.

## Verificação

- Leitura funciona: `cz GET /api/sessions` termina com `HTTP 200` e uma lista JSON.
- Envio funcionou: `HTTP 201` com `"deduped": false` e um `id`. Repetir o mesmo comando devolve
  `"deduped": true` sem mandar outra mensagem.
- O texto aparece em `cz GET "/api/sessions/{sessao}/messages?chatId=<chatJid>&limit=3"` com
  `fromMe: true` e `source: "api"`.

Contrato completo da API: `docs/INTEGRACAO.md` do repositório do ConexoZenvo. Guia para agentes:
`docs/ia/README.md`.
