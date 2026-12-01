# ConexoZenvo no Hermes Agent

> Instalar, configurar e testar a skill
> [`conexozenvo-whatsapp`](../../integracoes/hermes/conexozenvo-whatsapp/SKILL.md) no Hermes Agent.
> Conferido contra o Hermes **v0.23.2** instalado em `~/.hermes/hermes-agent` (código e docs do
> próprio Hermes, seção [Fontes](#fontes)). Regras de uso do gateway: [guia](README.md).
>
> Dono: equipe do gateway · 01/12/2026.

## O que a skill faz

Ensina o agente a operar o ConexoZenvo por HTTP com `curl` no terminal: listar sessões, ler
conversas e pendências, verificar números, marcar como lida, mostrar "digitando" e enviar texto ou
arquivo, sempre com `idempotencyKey`, `cold` honesto, parada no HTTP 423 e handoff quando um humano
assume pelo celular. Ela proíbe reiniciar sessões, mexer no guard-rail, cadastrar webhooks e
disparar para listas.

Requisitos: toolset `terminal` ativo (a skill declara `requires_toolsets: [terminal]` e some do
índice sem ele), `curl`, macOS ou Linux, e as variáveis `CONEXOZENVO_API_URL` e
`CONEXOZENVO_API_KEY`. O campo `prerequisites.commands` é só informativo na v0.23.2 (o Hermes não
o verifica).

## 1. Instalar

Escolha **uma** das duas formas. Se as duas existirem, a cópia local vence (precedência do Hermes:
projeto → `~/.hermes/skills/` → `skills.create_dir` → `skills.external_dirs`), e a outra fica
escondida com um aviso no log.

### Forma A — copiar para `~/.hermes/skills/social-media/`

```bash
REPO=~/Projects/conexozenvo   # onde está o checkout do ConexoZenvo
mkdir -p ~/.hermes/skills/social-media
cp -R "$REPO/integracoes/hermes/conexozenvo-whatsapp" ~/.hermes/skills/social-media/
```

Para atualizar, copie de novo depois de um `git pull`. A cópia é sua: o Hermes pode editá-la (por
exemplo, quando o curador ou o agente fazem `skill_manage`).

### Forma B — apontar o diretório externo para o repo

Em `~/.hermes/config.yaml`:

```yaml
skills:
  external_dirs:
    - ~/Projects/conexozenvo/integracoes/hermes
```

- Aponte para `integracoes/hermes`, **não** para a raiz do repo: o Hermes varre a pasta inteira
  atrás de `SKILL.md` e pegaria também as skills do Claude Code em `.claude/skills/`.
- A skill acompanha o repo a cada `git pull`.
- Diretório externo **não é protegido contra escrita**: se o processo do Hermes puder escrever na
  pasta, uma atualização de skill feita pelo agente altera o arquivo no seu checkout. Revise o
  `git status` do repo de vez em quando, ou deixe a pasta só leitura para o usuário do Hermes.
- Caminho inexistente é ignorado sem erro: se a skill não aparecer, confira o caminho.

### Conferir

```bash
hermes skills list | grep conexozenvo
```

Dentro de uma sessão, a skill também aparece como comando `/conexozenvo-whatsapp`.

## 2. Guardar a URL e a chave

O Hermes trata as variáveis de `required_environment_variables` assim: pede o valor com segurança
quando a skill é carregada na **CLI local**, guarda em `~/.hermes/.env`, nunca mostra o valor ao
modelo e repassa a variável ao terminal quando a skill está carregada. Comandos do terminal rodam
com ambiente limpo: só passam as variáveis declaradas pela skill ou listadas em
`terminal.env_passthrough`.

1. **Crie uma chave só para o Hermes** no painel do ConexoZenvo: **API keys** → **+ Nova chave** →
   nome `hermes-<seu-nome>` → deixe marcado **Atendimento / IA (recomendado)** → **Criar**. Copie
   na hora; ela não aparece de novo. Essa chave alcança as rotas das 11 ferramentas da skill e
   poucas leituras vizinhas, e mais nada; nunca use a **Completo** no Hermes (ela é ADMIN). Escopos: [INTEGRACAO §1.1](../INTEGRACAO.md#11-chave-com-permissão--escopos-p-121--d-055-aditivo).
2. **Forma recomendada:** abra o Hermes na CLI local e carregue a skill (`/conexozenvo-whatsapp`).
   Ele pede `CONEXOZENVO_API_URL` (ex.: `https://api.conexozenvo.com`, sem `/api`) e
   `CONEXOZENVO_API_KEY`. Sessões por mensageria (Telegram, Discord…) não coletam segredo na
   conversa; configure pela CLI antes.
3. **Alternativas:**
   - `hermes config set CONEXOZENVO_API_URL https://api.conexozenvo.com` e o mesmo para a chave.
     Nomes em `UPPER_SNAKE` vão para o `.env`. Atenção: o valor fica no histórico do shell. Prefira
     editar `~/.hermes/.env` num editor.
   - Gerenciador de segredos do Hermes (Bitwarden, 1Password ou comando auxiliar), conforme a doc
     de Secrets do Hermes. A variável continua com o nome `CONEXOZENVO_API_KEY`.
4. Um gateway do Hermes já rodando relê o `.env` no começo de cada turno; outros processos pegam a
   chave nova após `/reload` ou reinício.

Nunca coloque a chave no `SKILL.md`, no `config.yaml`, em prompt ou em memória do agente.

## 3. Testar com segurança

O gateway está em produção. Com a chave **Atendimento / IA** o Hermes não consegue parar, deslogar
nem apagar sessão (403), mas envia mensagens de verdade. Teste em degraus:

1. **Fora do Hermes, só leitura** (num terminal seu):

   ```bash
   curl -sS "$CONEXOZENVO_API_URL/api/sessions" -H "X-Api-Key: $CONEXOZENVO_API_KEY"
   ```

   Lista JSON = URL e chave certas. 401 = chave errada ou revogada. Para conferir o limite:
   `curl -sS -o /dev/null -w '%{http_code}\n' "$CONEXOZENVO_API_URL/api/webhooks" -H "X-Api-Key: $CONEXOZENVO_API_KEY"`
   deve dar **403** (se der 200, a chave é Completa: revogue e crie a "Atendimento / IA").

2. **Aprovação manual durante o teste.** Em `~/.hermes/config.yaml`, `approvals.mode: manual`; não
   use `--yolo` nem `/yolo` com esta skill. No modo `smart` (padrão), um LLM auxiliar decide quais
   comandos passam sem pergunta.
3. **Só leitura no Hermes:** peça "liste as sessões do ConexoZenvo" e "qual a saúde da sessão
   `<nome>`". Confira que os comandos usam a função `cz` e que a resposta não mostra a chave.
4. **Um envio controlado:** peça uma mensagem para o **seu próprio número** ou para o chip de teste,
   numa sessão `WORKING`. Confira `HTTP 201` e `"deduped": false`. Peça para repetir o mesmo envio:
   deve voltar `"deduped": true` e nada novo chega no celular.
5. **Confira o rastro:** no painel, **API keys** mostra o último uso da chave do Hermes.

Não teste reinício, logout, QR ou primeiro contato com número de cliente: a skill proíbe, e um erro
derruba o número ou queima a reputação dele.

**Privacidade:** tudo o que o agente lê (conversas, nomes, números) vai para o provedor do modelo
configurado no Hermes. Peça leituras com `limit` pequeno.

**Revogar:** painel → **API keys** → revogar a chave do Hermes. Depois, apague a linha do `.env`.

## 4. Limitações hoje

- **Eventos em tempo real não chegam direto ao Hermes.** O adaptador de webhooks do Hermes aceita a
  assinatura `X-Webhook-Signature-V2` + `X-Webhook-Timestamp` (HMAC-SHA256 com timestamp) ou o
  padrão Standard Webhooks, e recusa com 404 a assinatura só do corpo em `X-Webhook-Signature`. O
  ConexoZenvo assina `x-webhook-signature: sha512=<hex>` só do corpo. Não use
  `secret: "INSECURE_NO_AUTH"` como atalho. Até a [P-120](../PENDENCIAS.md), use leitura sob
  demanda (procedimento "Ver o que está pendente" da skill) ou um intermediário (n8n) que valide a
  assinatura do ConexoZenvo.
- **Sem servidor MCP próprio.** A skill usa `curl`; um servidor MCP com as mesmas ferramentas está
  proposto na [P-118](../PENDENCIAS.md) ([outros-agentes.md](outros-agentes.md#clientes-mcp-hermes-claude-cursor)).
- **A chave não limita a sessão.** A "Atendimento / IA" (P-121) barra ciclo de vida, webhooks,
  proxies, guard-rail, grupos e campanhas, mas alcança todas as sessões e envia para qualquer número
  ([P-123](../PENDENCIAS.md)); o resto do limite é a skill.

## Fontes

Hermes v0.23.2 (`~/.hermes/hermes-agent`):

- Formato do `SKILL.md` (frontmatter, `platforms`, `metadata.hermes`, `required_environment_variables`,
  passthrough ao terminal): `website/docs/developer-guide/creating-skills.md:44-184`.
- Valores guardados em `~/.hermes/.env` e nunca mostrados ao modelo:
  `website/docs/developer-guide/creating-skills.md:168-181` e `:236`; leitura do frontmatter em
  `tools/skills_tool_setup.py:46-80`; captura segura e aviso para sessões de mensageria em
  `tools/skills_tool_setup.py:87-120`.
- Descrição cortada em 60 caracteres no índice: `agent/skill_utils.py:846-865`. Nome válido:
  `tools/skill_manager_tool.py:105-109`. `prerequisites.commands` não verificado:
  `tools/skills_tool.py:525` (`required_commands: []`).
- `skills.external_dirs` (varredura recursiva de `SKILL.md`, precedência, sem proteção de escrita,
  caminho inexistente ignorado): `cli-config.yaml.example:1216-1229`,
  `website/docs/user-guide/features/skills.md:408-446`, `agent/skill_utils.py:340-366` e
  `:878-887`. Skills de projeto só em `.hermes/skills/` e `.agents/skills/`:
  `website/docs/user-guide/features/skills.md:466-473`.
- `hermes config set` grava `UPPER_SNAKE` no `.env`; gateway relê o `.env` a cada turno:
  `website/docs/user-guide/configuration.md:50-54` e `:86`.
- Ambiente limpo no terminal e gerenciadores de segredo: `website/docs/user-guide/secrets/index.md:1-9`
  e `:46-48`.
- Modos de aprovação e YOLO: `website/docs/user-guide/security.md:24-93`.
- Webhooks do Hermes (esquemas aceitos, V1 recusado com 404):
  `website/docs/user-guide/messaging/webhooks.md:82-83` e `:605-611`.
- Toolset `terminal`: `cli-config.yaml.example:1585` e `:1612`.

ConexoZenvo: assinatura do webhook em
`apps/gateway/src/modules/webhooks/infrastructure/webhook-queue.ts:166-177`; escopos da chave em
`apps/gateway/src/modules/iam/domain/api-key-scope.ts:18-114`, aplicados em
`apps/gateway/src/modules/iam/interface/roles.guard.ts:54-67` (P-121, D-055). A função `cz` da skill foi testada
em bash e zsh contra um servidor HTTP local de eco (chave falsa, sem tocar produção) em 01/12/2026.
