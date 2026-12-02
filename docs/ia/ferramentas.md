# Ferramentas para function calling

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem liga um modelo da OpenAI, da Anthropic ou do Gemini ao ConexoZenvo por function calling.
Responde como usar [ferramentas.json](ferramentas.json) em cada provedor e como escrever o executor
que chama o gateway. As regras de uso (cold, idempotência, 423, handoff) estão no
[guia, seção 4](README.md) e também nas `description` de cada ferramenta, que são o que o modelo
lê.

## 1 O formato neutro

Cada item de `ferramentas[]` tem:

| Campo          | Para que serve                                                                             |
| -------------- | ------------------------------------------------------------------------------------------ |
| `name`         | nome da ferramenta, `snake_case`, até 64 caracteres (cabe nos limites dos três provedores) |
| `description`  | o que faz, quando usar e o que fazer em cada erro                                          |
| `input_schema` | JSON Schema dos argumentos que o **modelo** preenche                                       |
| `http`         | rota real: `method`, `path`, `path_params`, `query_params`, `body_params` e `body_fixed`   |
| `source`       | arquivo e método do handler no controller do gateway, na data de `conferido_em`            |

`body_fixed` é o que o **executor** sempre manda e o modelo nunca escolhe. Hoje ele fixa o `cold`:
`conexozenvo_responder_texto` e `conexozenvo_enviar_midia_url` mandam `cold: false`, e
`conexozenvo_primeiro_contato_texto` manda `cold: true`. O modelo escolhe a **intenção**
(responder ou abrir conversa), nunca a flag. Mescle `body_fixed` **por último** para que nenhum
argumento do modelo o sobrescreva.

As 11 ferramentas (o campo `http.escopo` de cada uma diz o escopo de chave de API que libera a rota,
P-121; a tabela rota e escopo está no [INTEGRACAO, seção 1.1](../INTEGRACAO.md); todas cabem no
preset **Atendimento / IA**, provado no e2e `apps/gateway/test/api-key-scopes.e2e-spec.ts`):

| Ferramenta                           | Rota                                                             |
| ------------------------------------ | ---------------------------------------------------------------- |
| `conexozenvo_listar_sessoes`         | `GET /api/sessions`                                              |
| `conexozenvo_saude_sessao`           | `GET /api/sessions/{sessao}/health`                              |
| `conexozenvo_listar_conversas`       | `GET /api/sessions/{sessao}/messages/conversations`              |
| `conexozenvo_listar_mensagens`       | `GET /api/sessions/{sessao}/messages`                            |
| `conexozenvo_verificar_numeros`      | `POST /api/sessions/{sessao}/contacts/check`                     |
| `conexozenvo_buscar_contato`         | `GET /api/sessions/{sessao}/contacts/directory`                  |
| `conexozenvo_marcar_lida`            | `POST /api/sessions/{sessao}/messages/{msgId}/read`              |
| `conexozenvo_digitando`              | `POST /api/sessions/{sessao}/presence`                           |
| `conexozenvo_responder_texto`        | `POST /api/sessions/{sessao}/messages/text` (`cold: false`)      |
| `conexozenvo_primeiro_contato_texto` | `POST /api/sessions/{sessao}/messages/text` (`cold: true`)       |
| `conexozenvo_enviar_midia_url`       | `POST /api/sessions/{sessao}/messages/media-url` (`cold: false`) |

**Chave do executor:** crie no painel uma chave **Atendimento / IA** (recomendada) só para o agente.
Ela recebe 403 em ciclo de vida de sessão, webhooks, proxies, guard-rail, grupos e campanhas, então
uma ferramenta inventada ou um prompt injetado não apaga sessão nem cadastra webhook. Para o
"Só leitura" abaixo, a chave **Somente leitura** basta (ela não tem `contatos:verificar`: tire
`conexozenvo_verificar_numeros`). Nenhuma ferramenta usa a caixa única (`/api/inbox/*`), que a
chave "Atendimento / IA" não alcança. Escopos e regra: [INTEGRACAO, seção 1.1](../INTEGRACAO.md).
Até o próximo deploy do gateway, a produção não tem escopos e toda chave é Completa
([guia](README.md)).

### Quais expor a cada agente

- **Atendimento automático** (responde quem escreve): todas, **menos**
  `conexozenvo_primeiro_contato_texto`. Fixe a sessão no executor e tire `sessao` do schema, para
  o modelo não escolher o número.
- **Assistente do operador** (Hermes, Claude Code): todas. O primeiro contato continua exigindo
  pedido explícito do operador (está na `description`).
- **Só leitura** (resumos, relatórios): as seis primeiras.

### O que ficou de fora de propósito

Ciclo de vida da sessão (start/stop/restart/logout/QR/apagar), guard-rail (quarentena, ativar,
config), webhooks, campanhas, grupos e perfil. São ações do operador, com risco para o número ou
para a operação; uma chamada errada de um modelo derruba sessão ou muda a proteção. Se precisar,
chame essas rotas fora do modelo (painel ou script revisado).

## 2 Executor mínimo em Node 22 ou mais novo

O modelo só devolve `name` e argumentos; quem chama o gateway é o seu código. Exemplo:

```js
import { readFileSync } from 'node:fs';

const { ferramentas } = JSON.parse(
  readFileSync('docs/ia/ferramentas.json', 'utf8'),
);
const porNome = new Map(ferramentas.map((f) => [f.name, f]));

export async function executar(nome, args) {
  const f = porNome.get(nome);
  if (!f) return { erro: `ferramenta desconhecida: ${nome}` };
  const { method, path, path_params, query_params, body_params, body_fixed } =
    f.http;

  let caminho = path;
  for (const p of path_params) {
    caminho = caminho.replace(
      `{${p}}`,
      encodeURIComponent(String(args[p] ?? '')),
    );
  }
  const url = new URL(process.env.CONEXOZENVO_API_URL + caminho);
  for (const q of query_params) {
    if (args[q] !== undefined) url.searchParams.set(q, String(args[q]));
  }

  const init = {
    method,
    headers: { 'X-Api-Key': process.env.CONEXOZENVO_API_KEY },
  };
  if (method !== 'GET') {
    const corpo = {};
    for (const b of body_params) if (args[b] !== undefined) corpo[b] = args[b];
    Object.assign(corpo, body_fixed); // por último: o modelo não troca o cold
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(corpo);
  }

  const res = await fetch(url, init);
  const texto = await res.text();
  let corpo;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = texto;
  }
  // Devolva o status ao modelo: as descriptions dizem o que fazer com 409, 423 e 429.
  return { status: res.status, ok: res.ok, corpo };
}
```

Nunca devolva ao modelo os headers da requisição (a chave está neles) e não registre `init` em log.

## 3 OpenAI

**Chat Completions:** `tools[]` com o objeto `function`:

```js
const tools = ferramentas.map((f) => ({
  type: 'function',
  function: {
    name: f.name,
    description: f.description,
    parameters: f.input_schema,
  },
}));
// client.chat.completions.create({ model, messages, tools })
// resposta: choices[0].message.tool_calls[i].function.{name, arguments (string JSON)}
```

**Responses API:** a mesma definição sem o objeto `function` aninhado:

```js
const tools = ferramentas.map((f) => ({
  type: 'function',
  name: f.name,
  description: f.description,
  parameters: f.input_schema,
}));
```

`strict: true` exige `additionalProperties: false` em todo objeto e **todos** os campos em
`required` (os opcionais viram `["tipo", "null"]`); o schema daqui deixa os opcionais fora de
`required`. Use sem `strict` ou converta antes. O ChatGPT (GPT com Actions) é outro caminho e
precisa de OpenAPI: ver [outros-agentes.md, seção ChatGPT com Actions](outros-agentes.md).

## 4 Anthropic e Claude

```js
const tools = ferramentas.map((f) => ({
  name: f.name,
  description: f.description,
  input_schema: f.input_schema,
}));
// client.messages.create({ model, max_tokens, tools, messages })
// resposta: blocos content[i] com type "tool_use" ({id, name, input});
// devolva o resultado num bloco "tool_result" com o mesmo tool_use_id.
```

O nome precisa casar com `^[a-zA-Z0-9_-]{1,128}$` (os daqui casam).

## 5 Gemini

Na API `generateContent`, as declarações ficam em `tools[].function_declarations`. Use
`parametersJsonSchema`, que aceita JSON Schema; o campo `parameters` segue o subconjunto do OpenAPI
3.0.3 e pode recusar palavras-chave do schema (os dois são mutuamente exclusivos):

```js
const tools = [
  {
    function_declarations: ferramentas.map((f) => ({
      name: f.name,
      description: f.description,
      parametersJsonSchema: f.input_schema,
    })),
  },
];
// POST https://generativelanguage.googleapis.com/v1beta/models/<modelo>:generateContent
// corpo: { contents, tools }
```

Nome da função: letras, números, `_`, `:`, `.` e `-`, até 128 caracteres.

## 6 Conferir o arquivo

```bash
node -e "const f=JSON.parse(require('fs').readFileSync('docs/ia/ferramentas.json','utf8')).ferramentas; console.log(f.length, f.map(x=>x.name).join(' '))"
```

Mudou rota, campo ou limite no gateway? Atualize `ferramentas.json` no mesmo PR (o `source` diz
onde conferir).

## Fontes

- Rotas, limites e campos: ver `source` de cada ferramenta e a seção Fontes do [guia](README.md).
  `cold` e trava do guard-rail: `apps/gateway/src/modules/messaging/interface/messages.controller.ts`.
- OpenAI Chat Completions, `tools[].function` (`name` até 64 caracteres, `parameters`, `strict`):
  <https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create>;
  Responses API e regras do `strict`: <https://developers.openai.com/api/docs/guides/function-calling>
  (acesso em 01/12/2026).
- Anthropic, `tools[]` com `name`, `description`, `input_schema` e o regex do nome:
  <https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools> (acesso em
  01/12/2026).
- Gemini, `FunctionDeclaration` (`parameters` OpenAPI 3.0.3, `parametersJsonSchema`, regra do
  nome) e `function_declarations` no `generateContent`: <https://ai.google.dev/api/generate-content>
  (acesso em 01/12/2026).
