# ConexoZenvo em outros agentes

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem quer ligar o ConexoZenvo a Claude Code, Claude Desktop, ChatGPT, n8n AI Agent ou clientes
MCP. Responde qual caminho existe hoje em cada um e o que ainda não existe. As regras de uso são as
mesmas para todos: [guia, seção 4](README.md). Hermes: [hermes.md](hermes.md).

| Onde           | Caminho hoje                                              | Falta                         |
| -------------- | --------------------------------------------------------- | ----------------------------- |
| Claude Code    | skill `conexozenvo-whatsapp` (mesmo `SKILL.md` do Hermes) | nada                          |
| Claude Desktop | aba Code: as mesmas skills do Claude Code                 | nada                          |
| API OpenAI     | function calling com [ferramentas.json](ferramentas.json) | nada                          |
| API Anthropic  | function calling com [ferramentas.json](ferramentas.json) | nada                          |
| API Gemini     | function calling com [ferramentas.json](ferramentas.json) | nada                          |
| ChatGPT (GPT)  | **ainda não**: Actions exigem OpenAPI                     | especificação OpenAPI (P-119) |
| n8n AI Agent   | node `n8n-nodes-conexozenvo-gateway` como Tool            | nada                          |
| Clientes MCP   | **ainda não**                                             | servidor MCP (P-118)          |

## Claude Code e Claude Desktop

As skills do Claude Code seguem o padrão aberto Agent Skills: uma pasta com `SKILL.md` (frontmatter
YAML + instruções). O `SKILL.md` do Hermes serve:

```bash
REPO=<caminho-do-checkout-do-conexozenvo>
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
- **Workflows n8n:** para o Claude gerar workflows com o node do ConexoZenvo existe a skill
  `conexozenvo-n8n-node`, mantida pelo dono fora deste repositório (campos do node, Trigger, uso
  como Tool e as mesmas regras). Ela não é distribuída aqui.

## Function calling por API

Use [ferramentas.json](ferramentas.json): 11 ferramentas que mapeiam rotas reais, com o `cold`
fixado pelo executor. Conversão para cada provedor e um executor mínimo em
[ferramentas.md](ferramentas.md). Cole as regras do [guia, seção 4](README.md) no prompt de
sistema.

## ChatGPT com Actions

Um GPT com Actions precisa de um **esquema OpenAPI** que descreva a API. O ConexoZenvo **ainda não
publica** uma especificação OpenAPI; a proposta é a P-119, em [PLANO.md](../PLANO.md). Enquanto
isso:

- não escreva um OpenAPI à mão a partir deste guia para colocar em produção (sairia do contrato sem
  teste e entregaria uma chave a um GPT de terceiros);
- para automação com modelos da OpenAI, use a API com function calling
  ([ferramentas.md, seção 3](ferramentas.md)).

## n8n AI Agent

O caminho no n8n é o community node **`n8n-nodes-conexozenvo-gateway`**, publicado no npm, que
trata `cold`, `idempotencyKey` e o 423 (opção **Continue on Quarantine**) e declara `usableAsTool`,
então pode ser Tool do AI Agent. O código do node não está neste repositório; confira esses pontos
na versão instalada:

- uma Tool por operação, com `resource`, `operation`, sessão e `cold` **fixos** no node; só o
  conteúdo (destino, texto) vem do modelo via `$fromAI(...)`;
- o prompt de sistema e os padrões de workflow ficam na skill `conexozenvo-n8n-node`, fora deste
  repositório;
- o Trigger do node entrega os eventos; a reação só chega como `message.reaction` (INTEGRACAO §3.2
  explica como receber com `*` e um Switch). A versão do node publicada no npm não é verificável
  neste repositório: confira na sua instância se o Trigger lista esse evento.

Confira na sua instância se community nodes aparecem na lista de Tools do AI Agent.

## Clientes MCP

Hoje **não existe** servidor MCP do ConexoZenvo. Hermes, Claude Code, Claude Desktop e Cursor falam
MCP, mas até lá use a skill (Hermes, Claude Code) ou o function calling (APIs). O servidor MCP
próprio é a proposta P-118, descrita em [PLANO.md](../PLANO.md).

## Fontes

- Claude Code: skills seguem o padrão Agent Skills, local `~/.claude/skills/<nome>/SKILL.md`,
  frontmatter `name` e `description` (<https://code.claude.com/docs/en/skills>); `env` no
  `settings.json` e Desktop compartilhando skills e MCP com a CLI: documentação oficial do Claude
  Code (<https://code.claude.com/docs>), consultada em 01/12/2026.
- GPT Actions exigem esquema OpenAPI; autenticação por API key ou OAuth:
  <https://developers.openai.com/api/docs/actions/getting-started> (acesso em 01/12/2026).
- n8n: `usableAsTool` na descrição do node
  (<https://docs.n8n.io/integrations/creating-nodes/build/declarative-style-node/>); reação e
  Trigger: [INTEGRACAO.md](../INTEGRACAO.md) §3.2.
