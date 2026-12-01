# ConexoZenvo em outros agentes

> Como ligar o ConexoZenvo em Claude Code/Claude Desktop, ChatGPT, n8n AI Agent e clientes MCP. As
> regras de uso são as mesmas para todos: [guia](README.md#4-regras-que-a-ia-deve-seguir). Hermes:
> [hermes.md](hermes.md).
>
> Dono: equipe do gateway · 01/12/2026.

| Onde           | Caminho hoje                                              | Falta                         |
| -------------- | --------------------------------------------------------- | ----------------------------- |
| Claude Code    | skill `conexozenvo-whatsapp` (mesmo `SKILL.md` do Hermes) | —                             |
| Claude Desktop | aba Code: as mesmas skills do Claude Code                 | —                             |
| API OpenAI     | function calling com [ferramentas.json](ferramentas.json) | —                             |
| API Anthropic  | function calling com [ferramentas.json](ferramentas.json) | —                             |
| API Gemini     | function calling com [ferramentas.json](ferramentas.json) | —                             |
| ChatGPT (GPT)  | **ainda não**: Actions exigem OpenAPI                     | especificação OpenAPI (P-119) |
| n8n AI Agent   | node `n8n-nodes-conexozenvo-gateway` como Tool            | —                             |
| Clientes MCP   | **ainda não**                                             | servidor MCP (P-118)          |

## Claude Code e Claude Desktop

As skills do Claude Code seguem o padrão aberto Agent Skills: uma pasta com `SKILL.md` (frontmatter
YAML + instruções). O `SKILL.md` do Hermes serve:

```bash
REPO=~/Projects/conexozenvo
mkdir -p ~/.claude/skills/conexozenvo-whatsapp
cp "$REPO/integracoes/hermes/conexozenvo-whatsapp/SKILL.md" ~/.claude/skills/conexozenvo-whatsapp/
```

- O Claude Code lê `name` e `description` do frontmatter. Os campos próprios do Hermes
  (`metadata.hermes`, `required_environment_variables`, `platforms`…) não constam da tabela de
  frontmatter do Claude Code. Se a skill não aparecer em `/skills`, deixe só `name` e
  `description` na cópia.
- **Variáveis:** o Claude Code não pede o segredo como o Hermes. Exporte `CONEXOZENVO_API_URL` e
  `CONEXOZENVO_API_KEY` no ambiente em que o Claude Code é aberto, de preferência lidas de um cofre
  (Keychain, 1Password CLI) no perfil do shell. O `env` do `settings.json` também funciona, mas
  grava o valor em texto puro num arquivo de configuração: não use para a chave, e nunca no
  `.claude/settings.json` de um projeto versionado.
- **Claude Desktop:** a aba Code usa o mesmo motor da CLI e compartilha skills, MCP e configuração;
  a skill instalada acima aparece lá também.
- **Workflows n8n:** para o Claude gerar workflows com o node do ConexoZenvo, já existe a skill
  `conexozenvo-n8n-node` na máquina do dono (`~/.claude/skills/conexozenvo-n8n-node/`, fora deste
  repo). Ela cobre o node 0.4.1: campos exatos, Trigger, uso como Tool e as mesmas regras.

## OpenAI, Anthropic e Gemini por API

Use [ferramentas.json](ferramentas.json): 11 ferramentas que mapeiam rotas reais, com o `cold`
fixado pelo executor. Conversão para cada provedor e um executor mínimo em
[ferramentas.md](ferramentas.md). Cole as regras do [guia](README.md#4-regras-que-a-ia-deve-seguir)
no prompt de sistema.

## ChatGPT (GPT com Actions)

Um GPT com Actions precisa de um **esquema OpenAPI** que descreva a API. O ConexoZenvo **ainda não
publica** uma especificação OpenAPI; ela está registrada como [P-119](../PENDENCIAS.md). Enquanto
isso:

- não escreva um OpenAPI à mão a partir deste guia para colocar em produção (sairia do contrato sem
  teste e entregaria uma chave a um GPT de terceiros);
- para automação com modelos da OpenAI, use a API com function calling
  ([ferramentas.md](ferramentas.md#3-openai)).

Quando a P-119 sair, a Action usará autenticação por API key (header `X-Api-Key`) com uma chave
**Atendimento / IA** (P-121 — o gateway devolve 403 nas rotas de administração), e o esquema deve
expor só as rotas das ferramentas.

## n8n AI Agent

O caminho no n8n é o community node **`n8n-nodes-conexozenvo-gateway`**, que já trata `cold`,
`idempotencyKey` e o 423 (opção **Continue on Quarantine**). Os nodes declaram `usableAsTool`, então
podem ser Tools do AI Agent:

- uma Tool por operação, com `resource`, `operation`, sessão e `cold` **fixos** no node; só o
  conteúdo (destino, texto) vem do modelo via `$fromAI(...)`;
- o prompt de sistema e os padrões de workflow estão na skill `conexozenvo-n8n-node`
  (`n8n-agent-system-prompt.md` e `reference/workflows.md`), na máquina do dono;
- o Trigger 0.4.1 entrega os eventos; desde a E22 a reação só chega como `message.reaction`, que o
  Trigger 0.4.1 não lista (INTEGRACAO §3.2 explica como receber com `*` e um Switch).

Confira na sua instância se community nodes aparecem na lista de Tools do AI Agent.

## Clientes MCP (Hermes, Claude, Cursor)

Hoje **não existe** servidor MCP do ConexoZenvo. Hermes, Claude Code/Desktop e Cursor falam MCP, mas
até lá use a skill (Hermes, Claude Code) ou o function calling (APIs).

**Proposta (P-118, próxima etapa de código, não implementada):** um servidor MCP próprio, em pacote
separado do gateway, que:

1. expõe como `tools` as mesmas 11 ferramentas de [ferramentas.json](ferramentas.json), com o mesmo
   `body_fixed` (o modelo não escolhe `cold`) e sem rotas de administração;
2. guarda `CONEXOZENVO_API_KEY` no próprio processo, de modo que o cliente MCP e o modelo nunca a
   veem;
3. começa pelo transporte **stdio** (processo local do usuário, sem porta aberta); o transporte
   Streamable HTTP vem depois, com autenticação e validação do header `Origin`, que a especificação
   MCP exige;
4. trata 409/423/429 como a seção 5 do [guia](README.md#5-erros-e-o-que-fazer) e devolve o
   status ao modelo;
5. tem testes que provam o `body_fixed` e a ausência de rotas de ciclo de vida.

Como ficaria a configuração (ilustração do que a P-118 entregaria; **não funciona hoje**):

```yaml
# Hermes — ~/.hermes/config.yaml
mcp_servers:
  conexozenvo:
    command: npx
    args: ['-y', '<pacote-do-servidor-mcp>']
    env:
      CONEXOZENVO_API_URL: 'https://api.conexozenvo.com'
      CONEXOZENVO_API_KEY: '${CONEXOZENVO_API_KEY}'
```

No Claude Code, servidores MCP entram com `claude mcp add` (stdio ou `--transport http` com
`--header`); no Cursor, pela configuração de MCP do próprio Cursor.

## Fontes

- Claude Code: skills seguem o padrão Agent Skills, local `~/.claude/skills/<nome>/SKILL.md`,
  frontmatter `name`/`description` (<https://code.claude.com/docs/en/skills>, espelho
  `~/dioggo-agents/agentes/docs/claude-code/latest/build/skills.md:33`, `:104` e `:207-208`); `env`
  no `settings.json` (`configuration/settings.md:202`); Desktop compartilha skills e MCP com a CLI
  (`getting-started/desktop-quickstart.md:136`); `claude mcp add` (`build/mcp.md:80-107`).
- GPT Actions exigem esquema OpenAPI; autenticação por API key ou OAuth:
  <https://developers.openai.com/api/docs/actions/getting-started> (acesso em 01/12/2026).
- n8n: `usableAsTool` na descrição do node
  (<https://docs.n8n.io/integrations/creating-nodes/build/declarative-style-node/>, espelho
  `~/dioggo-agents/agentes/docs/n8n/latest/integrations/creating-nodes/build/declarative-style-node.md:132`);
  node e regras: skill `~/.claude/skills/conexozenvo-n8n-node/SKILL.md`; reação e Trigger:
  [INTEGRACAO.md](../INTEGRACAO.md) §3.2.
- MCP: transportes stdio e Streamable HTTP, validação de `Origin` obrigatória
  (`~/dioggo-agents/agentes/docs/mcp/latest/docs/specification/2025-11-25/basic/transports.mdx:30-33`
  e `:94-97`); `mcp_servers` do Hermes (`~/.hermes/hermes-agent/cli-config.yaml.example:1635-1702`).
