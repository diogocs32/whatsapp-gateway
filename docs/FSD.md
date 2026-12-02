# Especificação funcional do ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Este documento serve a quem mantém o sistema e à IA que altera o código. Ele responde: como o ConexoZenvo funciona hoje, em detalhe, módulo por módulo, tabela por tabela e tela por tela. Descreve só o que o código faz no commit indicado. O que falta construir mora em [PLANO.md](PLANO.md).

## Como usar este documento

Caminhos de código que começam por `modules/`, `infra/`, `shared-kernel/` ou `bootstrap/`, e os arquivos `main.ts` e `app.module.ts`, são relativos a `apps/gateway/src/`. Caminhos que começam por `routes/`, `lib/` ou `components/`, e o arquivo `App.tsx`, são relativos a `apps/dashboard/src/`. O schema do banco fica em `apps/gateway/prisma/schema.prisma`. Cada regra cita o arquivo e o símbolo onde vive, sem número de linha.

Os códigos `D-xxx` apontam para a decisão registrada em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md). Os códigos `P-xxx` apontam para uma pendência em [PLANO.md](PLANO.md).

Este documento não repete o que tem outro dono:

| Assunto                                                                   | Onde mora                                    |
| ------------------------------------------------------------------------- | -------------------------------------------- |
| Rotas, payloads, códigos de erro e tabela rota para escopo                | [INTEGRACAO.md](INTEGRACAO.md)               |
| Comandos, variáveis de ambiente, deploy e pastas                          | [MANUTENCAO.md](MANUTENCAO.md)               |
| Por que cada tecnologia foi escolhida                                     | [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md) |
| Cores, tipografia, componentes e estados visuais do painel                | [DESIGN.md](DESIGN.md)                       |
| Objetivo do produto, públicos e regras de negócio em linguagem de produto | [PRD.md](PRD.md)                             |
| Fases pendentes e ordem de construção                                     | [PLANO.md](PLANO.md)                         |
| Situação de produção e o que depende do dono                              | [STATUS.md](STATUS.md)                       |
| Incidentes e lições                                                       | [ERROS.md](ERROS.md)                         |

## Visão do sistema

O ConexoZenvo é um gateway de WhatsApp. Ele mantém contas de WhatsApp conectadas por motores não oficiais e oferece uma API HTTP e um painel web para enviar e receber mensagens, operar as contas e integrar automações. O principal consumidor da API é o node n8n `n8n-nodes-conexozenvo-gateway`, publicado no npm (versão não verificada neste repositório). Agentes de IA também usam a API, com chave de escopo restrito (ver `docs/ia/`).

| Bloco     | Pasta                | O que é                                                                                                                         | Pacote                              |
| --------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Gateway   | `apps/gateway`       | API HTTP em NestJS sobre Fastify. Mantém as sessões de WhatsApp, as filas, o banco e a entrega de eventos                       | `@whatsapp-gateway/gateway` 0.1.0   |
| Painel    | `apps/dashboard`     | Aplicação React de página única, servida por nginx. Fala com o gateway por HTTP e por SSE                                       | `@whatsapp-gateway/dashboard` 0.1.0 |
| Contratos | `packages/contracts` | Tipos TypeScript compartilhados em um arquivo (`src/index.ts`). O painel importa tipos e constantes; o gateway importa só tipos | `@whatsapp-gateway/contracts` 0.1.0 |

Os três pacotes são privados (`"private": true` no `package.json` de cada um).

```mermaid
graph LR
  n8n[node n8n e agentes de IA] -- X-Api-Key --> gw[Gateway]
  painel[Painel] -- cookie de login e SSE --> gw
  publico[Página pública conectar] -- token do link --> gw
  gw -- webhook assinado --> n8n
  gw --> pg[(PostgreSQL)]
  gw --> redis[(Redis)]
  gw --> s3[(S3 de mídia)]
  gw -- Baileys ou whatsapp-web.js --> wa[WhatsApp]
```

Contexto de uso:

1. Uma instalação atende um cliente. O schema não tem tabela de organização nem de cliente; a licença limita usuários e sessões da instalação inteira (`modules/iam/domain/license.ts`, `LicenseClaims`).
2. O sistema roda em produção, com deploy manual e sem ambiente de homologação. Ambientes, endereços e deploy estão em [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes). O estado de produção está em [STATUS.md](STATUS.md#produção-e-código).
3. A stack e as versões exatas estão em [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes). Os motivos estão em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md).

## Escopo funcional

| Área              | O que o sistema faz                                                                                                                      | Módulos do gateway                | Tela do painel                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------- |
| Sessões           | Criar contas de WhatsApp, conectar por QR, código de pareamento ou link público; iniciar, parar, reiniciar, deslogar, renomear e excluir | `sessions`                        | Sessões, Conectar WhatsApp                                          |
| Envio             | Texto, mídia por upload ou URL, localização, enquete, reação, encaminhamento, presença e perfil da conta                                 | `messaging`, `sessions`           | Inbox (texto, mídia e encaminhar), Atendimento (texto e encaminhar) |
| Recebimento       | Guardar mensagens, reações e confirmações de entrega; repassar por webhook e SSE                                                         | `messaging`, `webhooks`, `events` | Inbox, Atendimento, Event Monitor                                   |
| Triagem           | Caixa única de todas as sessões com semáforo de resposta                                                                                 | `messaging`                       | Atendimento                                                         |
| Webhooks          | Cadastro de destinos, entrega assinada, novas tentativas, dead-letter e reentrega                                                        | `webhooks`                        | Webhooks                                                            |
| Campanhas         | Disparo em massa com espaçamento, teto diário e agendamento                                                                              | `campaigns`                       | Campanhas                                                           |
| Guard-rail        | Saúde da conta, quarentena, bloqueio de primeiro contato e respeito à restrição do WhatsApp                                              | `guardrail`, `observability`      | sem tela; só API                                                    |
| Proxies           | Pool de proxies, teste de saúde, sincronização Webshare e atribuição por sessão                                                          | `proxies`                         | Proxies                                                             |
| Grupos            | Listar, criar, gerir participantes, convites, configurações e extrair leads                                                              | `groups`                          | Grupos                                                              |
| Contatos e canais | Verificar números, diretório, foto, bloquear, salvar, remover; criar e seguir canais                                                     | `contacts`, `channels`            | Contatos                                                            |
| Observabilidade   | Saúde do processo, métricas Prometheus, linha do tempo, reply-rate, retenção                                                             | `health`, `observability`         | Painel inicial, Logs & saúde                                        |
| Acesso            | Login, usuários, chaves de API, licença, marca e auditoria                                                                               | `iam`                             | Login, Usuários, API keys, Licença, Marca, Auditoria                |

## Fora de escopo

O sistema não tem, no código de referência:

1. API oficial do WhatsApp (Cloud API). O enum `Engine` só tem `BAILEYS` e `WWEBJS` (`apps/gateway/prisma/schema.prisma`, `Engine`).
2. Multiempresa. Não há tabela de organização.
3. Exportação de relatório (CSV, PDF ou planilha).
4. Recuperação de senha por e-mail. O OWNER redefine a senha de outro usuário pelo painel (`modules/iam/interface/users.controller.ts`, `resetPassword`).
5. Lixeira e restauração. Excluir sessão, usuário, webhook, proxy ou campanha apaga a linha (ver [Exclusões](#exclusões)).
6. Histórico anterior ao pareamento no motor Baileys: a conexão abre com `syncFullHistory: false` (`modules/sessions/infrastructure/baileys/baileys.engine.ts`, `BaileysEngine.connect`).

O que foi decidido não fazer, e o que está planejado, mora em [PLANO.md](PLANO.md#fora-do-plano).

## Perfis e permissões

### Papéis do painel

| Papel      | Nível | Quem é                       | O que pode                                                                                                                                  |
| ---------- | ----- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `VIEWER`   | 1     | Quem só acompanha            | Ler tudo que tem rota de leitura comum                                                                                                      |
| `OPERATOR` | 2     | Quem opera as contas         | O do VIEWER, mais operar sessões, enviar, triar, gerir grupos, contatos e campanhas, aplicar override do guard-rail e criar link de conexão |
| `ADMIN`    | 3     | Quem administra a integração | O do OPERATOR, mais criar, renomear e excluir sessões, webhooks, proxies, chaves de API, auditoria e configuração global do guard-rail      |
| `OWNER`    | 4     | Dono da instalação           | Tudo, mais usuários, licença e marca                                                                                                        |

Regras:

1. A hierarquia é `VIEWER` < `OPERATOR` < `ADMIN` < `OWNER`; um papel vale para tudo que exige papel igual ou menor (`modules/iam/domain/role.ts`, `ROLE_RANK`, `roleMeets`).
2. Sem `@MinRole` na rota, `GET`, `HEAD` e `OPTIONS` exigem `VIEWER`, e os demais verbos exigem `OPERATOR` (`modules/iam/interface/roles.guard.ts`, `RolesGuard`).
3. `@MinRole` pode ficar na classe ou no método; o do método prevalece (`modules/iam/interface/roles.decorator.ts`, `MinRole`).
4. O primeiro boot sem usuários cria um `OWNER` com o login e a senha das variáveis de ambiente do painel (`modules/iam/infrastructure/admin-seeder.ts`, `AdminSeeder`).
5. O sistema não deixa rebaixar nem remover o último `OWNER`; responde 403 (`modules/iam/application/user.service.ts`, `update` e `remove`).
6. Mudar o papel de um usuário, redefinir a senha ou remover o usuário revoga todas as famílias de refresh dele; o próximo refresh exige novo login (`modules/iam/application/user.service.ts`, `revokeAllForUser`).
7. Criar usuário respeita o limite de assentos da licença; acima dele responde 409 (`modules/iam/application/user.service.ts`, `create`).
8. Usuário: `username` com 1 a 64 caracteres de `[a-zA-Z0-9_.-]`, único; `name` com 1 a 120; senha nova com 8 a 128 caracteres (`modules/iam/interface/users.controller.ts`, `createSchema`, `passwordField`).

### Chaves de API

| Tipo de chave                                   | Vale como  | Onde passa                                                                  |
| ----------------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| Sem escopo (preset `completo`, ou chave antiga) | `ADMIN`    | Toda rota protegida por `ApiKeyAuthGuard`                                   |
| Com escopo                                      | `OPERATOR` | Só rota com `@RequiresScope` contido na chave e papel mínimo até `OPERATOR` |

| Escopo                  | Libera                                                                    |
| ----------------------- | ------------------------------------------------------------------------- |
| `sessoes:ler`           | Ler sessões e a configuração de envio                                     |
| `saude:ler`             | Saúde da sessão, configuração do guard-rail e leituras de observabilidade |
| `mensagens:ler`         | Conversas, mensagens, busca e mídia de uma sessão                         |
| `mensagens:enviar`      | Enviar texto e mídia (upload ou URL)                                      |
| `mensagens:marcar-lida` | Marcar mensagem como lida                                                 |
| `presenca`              | Enviar presença ("digitando")                                             |
| `contatos:ler`          | Diretório de contatos                                                     |
| `contatos:verificar`    | Verificar números, cota de verificação e foto de perfil                   |
| `inbox:ler`             | Caixa única de todas as sessões                                           |

| Preset            | Escopos                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| `atendimento-ia`  | Os oito primeiros da tabela acima, sem `inbox:ler`                       |
| `somente-leitura` | `sessoes:ler`, `saude:ler`, `mensagens:ler`, `contatos:ler`, `inbox:ler` |
| `completo`        | Nenhum escopo: chave sem restrição                                       |

Regras:

1. O catálogo de escopos e os presets vivem em `modules/iam/domain/api-key-scope.ts` (`API_KEY_SCOPES`, `API_KEY_PRESETS`) e são espelhados em `packages/contracts/src/index.ts`.
2. Chave com escopo recebe 403 em rota sem escopo declarado, em rota de `ADMIN` ou `OWNER` e em rota cujo escopo ela não tem (`modules/iam/domain/api-key-scope.ts`, `decideApiKeyAccess`; `modules/iam/interface/roles.guard.ts`).
3. `@RequiresScope` só vale no método, nunca na classe (`modules/iam/interface/roles.decorator.ts`, `RequiresScope`).
4. Só as 24 rotas da tabela de escopos aceitam chave com escopo. Ficam de fora, entre outras: localização, enquete, reação, encaminhar, QR, ciclo de vida da sessão, grupos, canais, campanhas, webhooks e proxies. Essas aceitam só chave completa ou login do painel.
5. Rotas que usam só `JwtAuthGuard` recusam qualquer chave com 401: chaves de API, usuários, licença, edição da marca, auditoria, link de conexão e `GET /api/auth/me`. O SSE usa outro guard, o `SseAuthGuard`, e também responde 401 a quem só manda `X-Api-Key` (ver [Módulo events](#módulo-events)).
6. A tabela exata rota para escopo está em [INTEGRACAO.md](INTEGRACAO.md) e é travada pelo teste `modules/iam/interface/api-key-scope-routes.spec.ts`.

### Acesso pelo link de conexão

Uma pessoa sem login no painel pode conectar uma sessão pela página pública `/conectar`, com o token do link no fragmento `#` da URL. O token só dá acesso a `GET /api/public/connect` e `POST /api/public/connect/new-qr` daquela sessão. Regras em [Link público de conexão](#link-público-de-conexão).

### Matriz de acesso

| Ação                                                                                                                                             | VIEWER | OPERATOR | ADMIN | OWNER | Chave com escopo        | Chave sem escopo |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | -------- | ----- | ----- | ----------------------- | ---------------- |
| Ler sessões, configuração de envio, mensagens, caixa única, diretório de contatos, saúde da sessão, configuração do guard-rail e observabilidade | sim    | sim      | sim   | sim   | só com o escopo da rota | sim              |
| Ler grupos, canais, campanhas, avaliação do guard-rail (`GET /api/guardrail/:sessionId`), QR e inventário de contas                              | sim    | sim      | sim   | sim   | não                     | sim              |
| Iniciar, parar, reiniciar, deslogar, novo QR, código de pareamento, configuração de envio                                                        | não    | sim      | sim   | sim   | não                     | sim              |
| Enviar mensagem, marcar lida, presença, verificar contatos                                                                                       | não    | sim      | sim   | sim   | com o escopo            | sim              |
| Localização, enquete, reação, encaminhar, perfil da conta                                                                                        | não    | sim      | sim   | sim   | não                     | sim              |
| Triar conversa na caixa única                                                                                                                    | não    | sim      | sim   | sim   | não                     | sim              |
| Override do guard-rail (quarentena, aquecimento, ativar, pausar)                                                                                 | não    | sim      | sim   | sim   | não                     | sim              |
| Grupos, contatos (bloquear, salvar, remover), canais, campanhas                                                                                  | não    | sim      | sim   | sim   | não                     | sim              |
| Criar, renomear e excluir sessão                                                                                                                 | não    | não      | sim   | sim   | não                     | sim              |
| Webhooks e proxies                                                                                                                               | não    | não      | sim   | sim   | não                     | sim              |
| Configuração global do guard-rail                                                                                                                | não    | não      | sim   | sim   | não                     | sim              |
| Chaves de API e auditoria                                                                                                                        | não    | não      | sim   | sim   | não                     | não              |
| Usuários, licença e edição da marca                                                                                                              | não    | não      | não   | sim   | não                     | não              |
| Criar e revogar link de conexão                                                                                                                  | não    | sim      | sim   | sim   | não                     | não              |
| Ver o link de conexão atual                                                                                                                      | sim    | sim      | sim   | sim   | não                     | não              |
| Receber eventos ao vivo (SSE)                                                                                                                    | sim    | sim      | sim   | sim   | não                     | não              |

## Glossário

| Termo                        | Significado                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sessão                       | Uma conta de WhatsApp conectada ao gateway. Linha em `wa_sessions`, com `id` (ULID) e `name` único                                                     |
| Motor (engine)               | Biblioteca que fala com o WhatsApp: `BAILEYS` (Baileys, por WebSocket) ou `WWEBJS` (whatsapp-web.js, por navegador Chromium)                           |
| JID                          | Identificador do WhatsApp, como `<número>@s.whatsapp.net` (contato), `@g.us` (grupo), `@newsletter` (canal), `@lid`                                    |
| LID                          | Identificador anônimo da Meta que esconde o telefone. Os motores aprendem o par LID e telefone e juntam as mensagens                                   |
| PN                           | Phone number: o JID tradicional com o número de telefone                                                                                               |
| Contato frio (cold)          | Envio de primeiro contato, sem conversa anterior. Marcado com `cold: true` no envio e gravado em `wa_messages.isCold`                                  |
| Primeiro contato da campanha | Campanha com `firstContact: true`: cada envio conta como frio e passa pelo bloqueio de frio                                                            |
| `source`                     | Origem de uma mensagem enviada pela conta: `api` (saiu pelo gateway) ou `phone` (saiu do celular ou de outro aparelho); nulo em mensagem recebida      |
| idempotencyKey               | Chave do cliente que impede envio duplicado na mesma sessão                                                                                            |
| Intenção de envio            | Reserva durável da idempotencyKey antes do envio, em `wa_send_intents`                                                                                 |
| ACK                          | Confirmação de entrega: `sent`, `delivered`, `read` ou `error`                                                                                         |
| Reply-rate                   | Taxa de resposta dos contatos frios maduros (mais de 72 h) em uma janela de 7 ou 30 dias                                                               |
| Amostra e Nmin               | Amostra é o número de contatos frios maduros; Nmin é a amostra mínima para haver veredito (padrão 20)                                                  |
| Mediana da frota             | Mediana do reply-rate de 7 dias das sessões com amostra confiável, usada como base do guard-rail                                                       |
| Guard-rail                   | Conjunto de regras anti-banimento G1 a G8 (ver [Guard-rail](#guard-rail))                                                                              |
| Estado de saúde              | Estado do guard-rail da sessão: `ativa`, `throttled`, `aquecimento`, `quarentena`, `banida`, `pausa_manual`                                            |
| Quarentena                   | Estado de saúde que bloqueia envio frio com HTTP 423                                                                                                   |
| Aquecimento                  | Estado de saúde de sessão com amostra menor que Nmin, ainda sem veredito                                                                               |
| Throttled                    | Estado de saúde de reply-rate baixo, abaixo da base vezes o multiplicador de throttle                                                                  |
| Cooldown                     | Prazo mínimo de permanência em quarentena (padrão 48 h)                                                                                                |
| Restrição nativa             | Prazo em que o próprio WhatsApp limita a conta (sinal 463, `reachoutTimeLock` ou `message-capping`); bloqueia os envios de mensagem até vencer         |
| Override manual              | Troca de estado de saúde decidida por uma pessoa pela API                                                                                              |
| Envelope                     | Formato comum de todo evento: `id`, `timestamp`, `event`, `sessionId`, `session`, `payload`, `engine`                                                  |
| Dead-letter                  | Entrega de webhook que esgotou as tentativas ou teve o destino bloqueado pela política de egress; fica em `webhook_dead_letters` para reentrega manual |
| Fan-out                      | Repasse de eventos entre réplicas do gateway pelo canal Redis `wa:events`                                                                              |
| Lease                        | Posse de uma sessão por um processo, com prazo no relógio do PostgreSQL, para que só um processo conecte a conta                                       |
| Reidratação                  | Religar no boot as sessões que estavam ativas                                                                                                          |
| Canal                        | Canal (newsletter) do WhatsApp, módulo `channels`. Não confundir com motor                                                                             |
| Lead                         | Participante de grupo com número de telefone resolvido                                                                                                 |
| Semáforo                     | Cor da conversa na caixa única: vermelho (precisa responder), verde (respondida), amarelo (não preciso responder)                                      |
| Link de conexão              | Link público, de uso único, que deixa uma pessoa de fora ler o QR de uma sessão                                                                        |
| Assento (seat)               | Vaga de usuário do painel dentro do limite da licença                                                                                                  |
| Modo comunidade              | Licença ausente, inválida ou expirada; valem os limites das variáveis de ambiente                                                                      |
| Marca (white-label)          | Nome, cor, logo e favicon do produto mostrados no painel                                                                                               |

## Arquitetura do gateway

O gateway é um monólito modular. Cada pasta de `modules/` é um módulo NestJS com responsabilidade própria. Todo evento de WhatsApp sai do motor da sessão, passa pelo `SessionManager` e é publicado em um barramento em memória; os assinantes gravam no banco, entregam webhooks e alimentam o SSE.

### Camadas globais

| Camada               | Exporta                                                              | Arquivo                                 |
| -------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| `SharedKernelModule` | `EventBus`, relógio `CLOCK`                                          | `shared-kernel/shared-kernel.module.ts` |
| `PrismaModule`       | `PrismaService` (PostgreSQL pelo adapter `pg`)                       | `infra/prisma/prisma.module.ts`         |
| `RedisModule`        | `RedisService`; registra também o `EventFanout`, que não é exportado | `infra/redis/redis.module.ts`           |
| `StorageModule`      | `MediaStorage` (S3)                                                  | `infra/storage/storage.module.ts`       |
| `DirectoryModule`    | `ContactDirectory`, que escreve `wa_contacts`                        | `infra/directory/directory.module.ts`   |

O `AppModule` registra os módulos nesta ordem: Health, Observability, Iam, Sessions, Messaging, Events, Webhooks, Proxies, Groups, Contacts, Channels, Campaigns, Guardrail (`app.module.ts`, `AppModule`).

### Barramento de eventos

1. O `EventBus` é um `EventEmitter` em memória, sem persistência (`shared-kernel/event-bus/event-bus.ts`, `EventBus`).
2. O tópico `wa.event` recebe os eventos de motor (publicados por `SessionManager.handleEngineEvent`) e os eventos do guard-rail (publicados por `GuardrailService.emit`).
3. Assinam `wa.event`: `MessagePersister`, `ReactionPersister`, `SessionEventLogger`, `ConnectLinkService`, `WebhookDispatcher`, `EventsController` (SSE) e `EventFanout`.
4. O `EventFanout` publica cada evento no canal Redis `wa:events`, sem o campo `raw`. As outras réplicas recebem no tópico `wa.event.remote`, que só `WebhookDispatcher` e `EventsController` assinam (`infra/redis/event-fanout.ts`, `EventFanout`).
5. O fan-out fica desligado com `NODE_ENV=test` ou `EVENT_FANOUT=off` (`infra/redis/event-fanout.ts`).

### Fronteiras entre módulos

O CI roda o dependency-cruiser com estas regras (`.dependency-cruiser.cjs`):

1. `sem-ciclos`: nenhuma dependência circular entre arquivos.
2. `modulo-nao-importa-internals-alheios`: um módulo não importa `domain/` nem `infrastructure/` de outro módulo. `application/`, `interface/` e arquivos da raiz do módulo podem ser importados.
3. `shared-kernel-independente`: `shared-kernel/` não importa `modules/`.
4. `infra-nao-importa-modulos`: `infra/` não importa `modules/`.
5. `src-nao-importa-testes`: `src/` não importa `test/`.

Escrita em tabela de outro módulo acontece em três casos, todos intencionais: os dois motores atualizam `wa_messages` e `wa_message_reactions` ao juntar LID e telefone, e o Baileys também marca `revokedAt` e `editedAt` em `wa_messages`; o `RetentionService` (observability) apaga linhas antigas de tabelas de outros módulos; o `ContactDirectory` (infra) é o único escritor de `wa_contacts`.

## Módulos do gateway

São 13 módulos em `apps/gateway/src/modules/`. `guardrail`, `health` e `observability` têm os arquivos na raiz do módulo; os demais usam subpastas entre `application/`, `domain/`, `infrastructure/` e `interface/`. Só `iam`, `messaging`, `proxies`, `sessions` e `webhooks` têm as quatro; `campaigns` não tem `domain/`, `contacts` tem só `application/` e `interface/`, e `channels`, `events` e `groups` têm só `interface/`.

### Módulo health

| Item                | Valor                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------- |
| Responsabilidade    | Responder se o processo está saudável                                                   |
| Expõe               | `GET /health`, fora do prefixo `/api`, sem autenticação e fora do limite de requisições |
| Tabelas que escreve | nenhuma                                                                                 |
| Usa                 | PostgreSQL, Redis, S3 e a memória do processo                                           |

Regras em [Saúde e métricas](#saúde-e-métricas).

### Módulo observability

| Item                | Valor                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Responsabilidade    | Métricas Prometheus, resumo para o painel, linha do tempo de eventos da sessão, reply-rate, novas relações, retenção de dados                                                  |
| Expõe               | `GET /metrics`, rotas `/api/observability/*`; o único provider exportado é o `ReplyRateService`, usado pelo guard-rail; `SessionEventLogger` e `RetentionService` são internos |
| Tabelas que escreve | `wa_session_events`, `session_metrics`; apaga linhas antigas de outras tabelas na retenção                                                                                     |
| Usa                 | `iam`, Redis (cache dos contadores), `EventBus`                                                                                                                                |

Regras em [Saúde e métricas](#saúde-e-métricas), [Leituras de observabilidade](#leituras-de-observabilidade) e [Retenção de dados](#retenção-de-dados).

### Módulo iam

| Item                | Valor                                                                                                                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Login e sessão do painel, usuários, chaves de API com escopo, papéis, licença, marca, auditoria, limpeza de refresh tokens, criação do primeiro OWNER                                                                                          |
| Expõe               | `JwtAuthGuard`, `ApiKeyAuthGuard`, `RolesGuard`, `@MinRole`, `@RequiresScope`, `ApiKeyService`, `LicenseService`, `AuditInterceptor` global; rotas `/api/auth/*`, `/api/users`, `/api/api-keys`, `/api/license`, `/api/branding`, `/api/audit` |
| Tabelas que escreve | `users`, `refresh_tokens`, `wa_api_keys`, `wa_licenses`, `wa_branding`, `wa_audit_logs`                                                                                                                                                        |
| Usa                 | nenhum outro módulo                                                                                                                                                                                                                            |

Regras em [Perfis e permissões](#perfis-e-permissões), [Autenticação](#autenticação), [Licença e marca](#licença-e-marca) e [Auditoria](#auditoria).

### Módulo sessions

| Item                | Valor                                                                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Responsabilidade    | Ciclo de vida das sessões, os dois motores, configuração de envio por sessão, link público de conexão, posse entre processos, inventário das contas                                                                                                                                        |
| Expõe               | `SessionManager`, `SessionConfigService`, `SessionRefPipe`; rotas `/api/sessions/*` (inclusive os overrides do guard-rail em `/api/sessions/:id/{quarantine,warmup,activate,pause}`), `/api/sessions/:id/connect-link`, `/api/public/connect*`, `/api/sessions/account-inventory/snapshot` |
| Tabelas que escreve | `wa_sessions`, `wa_auth_keys`, `session_config`, `wa_connect_links`; os motores também atualizam `wa_messages` e `wa_message_reactions`                                                                                                                                                    |
| Usa                 | `iam`, `proxies` (escolha do proxy na conexão, atribuição na criação, carimbo na exclusão), `guardrail` (sinais nativos, trava de envio e override manual), `MediaStorage`, `ContactDirectory`; lê `wa_session_events`                                                                     |

Regras em [Ciclo de vida da sessão](#ciclo-de-vida-da-sessão) e [Motores de WhatsApp](#motores-de-whatsapp).

### Módulo messaging

| Item                | Valor                                                                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Envio (texto, mídia, localização, enquete, reação, encaminhar), intenção de envio durável, persistência de mensagens, reações e ACK, caixa única de triagem, sincronização de histórico |
| Expõe               | Rotas `/api/sessions/:id/messages/*` e `/api/inbox/*`; não exporta provider (`MessagePersister`, `ReactionPersister` e `ForwardService` são internos)                                   |
| Tabelas que escreve | `wa_messages`, `wa_send_intents`, `wa_pending_message_acks`, `wa_message_reactions`, `wa_conversation_triage`                                                                           |
| Usa                 | `iam`, `sessions`, `guardrail`, `MediaStorage`, `ContactDirectory` (só leitura de nomes)                                                                                                |

Regras em [Envio de mensagens](#envio-de-mensagens), [Recebimento de mensagens](#recebimento-de-mensagens) e [Caixa única e triagem](#caixa-única-e-triagem).

### Módulo events

| Item                | Valor                                                      |
| ------------------- | ---------------------------------------------------------- |
| Responsabilidade    | Entregar os eventos ao vivo ao painel por SSE              |
| Expõe               | `GET /api/events/stream`                                   |
| Tabelas que escreve | nenhuma                                                    |
| Usa                 | `iam`, `EventBus` (tópicos `wa.event` e `wa.event.remote`) |

Regras:

1. O SSE só aceita o JWT do painel, pelo cookie `token` ou por `?token=` na query; não aceita `X-Api-Key` nem o cabeçalho `Authorization` (`modules/events/interface/sse-auth.guard.ts`, `SseAuthGuard`).
2. `?session=` filtra por nome ou ID da sessão (`modules/events/interface/events.controller.ts`, `EventsController.stream`).
3. O campo `raw` de eventos `message` é removido antes de sair (`modules/events/interface/events.controller.ts`).
4. O SSE não guarda nem reenvia eventos perdidos: quem reconecta precisa reler pelo HTTP.

### Módulo webhooks

| Item                | Valor                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------- |
| Responsabilidade    | Cadastro de webhooks, fila BullMQ `webhooks`, assinatura HMAC, dead-letter e reentrega |
| Expõe               | Rotas `/api/webhooks/*`, todas exigindo `ADMIN`                                        |
| Tabelas que escreve | `webhooks`, `webhook_dead_letters`                                                     |
| Usa                 | `iam`, `EventBus`, Redis                                                               |

Regras em [Webhooks](#webhooks).

### Módulo proxies

| Item                | Valor                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Pool de proxies, teste de saúde, novo teste periódico, sincronização com a Webshare, atribuição por sessão  |
| Expõe               | `ProxyResolver`, `ProxyService`; rotas `/api/proxies/*` e `/api/sessions/:id/proxy`, todas exigindo `ADMIN` |
| Tabelas que escreve | `proxies`, `session_proxy_assignments`                                                                      |
| Usa                 | `iam`, Redis (cursores de rodízio); lê `wa_sessions`                                                        |

Regras em [Proxies](#proxies).

### Módulo groups

| Item                | Valor                               |
| ------------------- | ----------------------------------- |
| Responsabilidade    | Grupos da conta e extração de leads |
| Expõe               | Rotas `/api/sessions/:id/groups/*`  |
| Tabelas que escreve | nenhuma                             |
| Usa                 | `iam`, `sessions`                   |

Regras em [Grupos](#grupos).

### Módulo contacts

| Item                | Valor                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Verificação de números, diretório de contatos, foto de perfil, bloquear, salvar e remover contato, cota observada de verificação |
| Expõe               | Rotas `/api/sessions/:id/contacts/*`                                                                                             |
| Tabelas que escreve | nenhuma (quem escreve `wa_contacts` é o `ContactDirectory`, em `infra/directory`)                                                |
| Usa                 | `iam`, `sessions`, Redis (cota de verificação), `ContactDirectory` (leitura do diretório)                                        |

Regras em [Contatos e canais](#contatos-e-canais).

### Módulo channels

| Item                | Valor                                                                                |
| ------------------- | ------------------------------------------------------------------------------------ |
| Responsabilidade    | Canais (newsletter) do WhatsApp: criar, consultar por JID, seguir e deixar de seguir |
| Expõe               | Rotas `/api/sessions/:id/channels/*`                                                 |
| Tabelas que escreve | nenhuma                                                                              |
| Usa                 | `iam`, `sessions`                                                                    |

Regras em [Contatos e canais](#contatos-e-canais).

### Módulo campaigns

| Item                | Valor                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Campanhas de disparo em massa e a fila BullMQ `campaigns`                                                                                 |
| Expõe               | Rotas `/api/campaigns/*`                                                                                                                  |
| Tabelas que escreve | `campaigns`, `campaign_recipients`                                                                                                        |
| Usa                 | `iam`, `sessions` (envia direto pelo `SessionManager`, sem passar por `messaging`), `guardrail`, Redis (fila BullMQ e espaçamento global) |

Regras em [Campanhas](#campanhas).

### Módulo guardrail

| Item                | Valor                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Responsabilidade    | Máquina de estados de saúde, bloqueios de envio, configuração global, observador de não entrega do whatsapp-web.js           |
| Expõe               | `GuardrailService` (inclui `setManualState`, chamado pelas rotas de override do módulo `sessions`); rotas `/api/guardrail/*` |
| Tabelas que escreve | `session_guardrail`, `guardrail_config`                                                                                      |
| Usa                 | `iam`, `observability` (`ReplyRateService`), `EventBus`; lê `session_metrics`, `wa_messages` e `wa_sessions`                 |

Regras em [Guard-rail](#guard-rail).

## Modelo de dados

Banco PostgreSQL acessado pelo Prisma, com o client gerado em `apps/gateway/src/generated/prisma`. A estrutura muda só por migration nova; as 35 migrations ficam em `apps/gateway/prisma/migrations` e rodam no boot do container. Comandos e cuidados em [MANUTENCAO.md](MANUTENCAO.md#banco-de-dados-e-persistência).

### Enumerações

| Enum                      | Valores                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `Role`                    | `OWNER`, `ADMIN`, `OPERATOR`, `VIEWER`                                                 |
| `Engine`                  | `BAILEYS`, `WWEBJS`                                                                    |
| `SessionStatus`           | `STOPPED`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE`, `WORKING`, `FAILED`, `DEGRADED` |
| `GuardrailState`          | `ativa`, `throttled`, `quarentena`, `aquecimento`, `banida`, `pausa_manual`            |
| `ProxyProtocol`           | `HTTP`, `HTTPS`, `SOCKS4`, `SOCKS5`                                                    |
| `ProxySource`             | `MANUAL`, `WEBSHARE`                                                                   |
| `ProxyStatus`             | `UNTESTED`, `ALIVE`, `DEAD`                                                            |
| `ProxyMode`               | `NONE`, `SINGLE`, `RANGE`, `GLOBAL_ROUND_ROBIN`                                        |
| `ProxyStrategy`           | `STICKY`, `ROUND_ROBIN`, `LEAST_LATENCY`, `RANDOM`                                     |
| `CampaignStatus`          | `DRAFT`, `RUNNING`, `PAUSED`, `DONE`, `CANCELLED`                                      |
| `CampaignRecipientStatus` | `PENDING`, `SENT`, `FAILED`, `CANCELLED`                                               |

### Tabelas

São 26 tabelas. "Dono" é o módulo que escreve.

| Tabela                      | Dono            | Guarda                                 | Campos principais                                                                                                                                                                                                                                                       | Relações e chaves                                                                   |
| --------------------------- | --------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `users`                     | iam             | Usuários do painel                     | `username` (único), `name`, `passwordHash`, `role` (padrão `ADMIN`)                                                                                                                                                                                                     | 1:N `refresh_tokens`                                                                |
| `refresh_tokens`            | iam             | Refresh tokens do painel, por família  | `tokenHash` (único, SHA-512), `sessionId` (família), `expiresAt`, `revokedAt`, `replacedBy`, `userAgent`, `ip`                                                                                                                                                          | N:1 `users` em cascata                                                              |
| `wa_licenses`               | iam             | Token da licença instalada             | `id` fixo `singleton`, `token`, `installedAt`                                                                                                                                                                                                                           | nenhuma                                                                             |
| `wa_branding`               | iam             | Marca do produto                       | `id` fixo `singleton`, `productName`, `logoUrl`, `primaryColor`, `faviconUrl`                                                                                                                                                                                           | nenhuma                                                                             |
| `wa_audit_logs`             | iam             | Trilha de auditoria                    | `actor`, `method`, `path`, `statusCode`, `ip`, `createdAt`                                                                                                                                                                                                              | índice em `createdAt`                                                               |
| `wa_api_keys`               | iam             | Chaves de API                          | `name`, `prefix`, `hash` (único, SHA-512), `scopes` (lista, padrão vazia), `lastUsedAt`, `revokedAt`                                                                                                                                                                    | nenhuma                                                                             |
| `wa_sessions`               | sessions        | Sessões de WhatsApp                    | `name` (único), `engine`, `status`, `meJid`, `mePushName`, `lastMeJid`, `phoneNumber`, `autostart`, `creds`, `authEpoch`, `leaseOwner`, `leaseUntil`, `metadata` (sem leitura nem escrita no código), `lastError`, `lastErrorDetails`                                   | pai das tabelas por sessão                                                          |
| `wa_auth_keys`              | sessions        | Chaves de criptografia do Baileys      | `sessionId`, `type`, `keyId`, `data`                                                                                                                                                                                                                                    | chave composta (`sessionId`, `type`, `keyId`); cascata                              |
| `session_config`            | sessions        | Configuração de envio da sessão        | `capBase` (20), `warmupCurve` ([5,10,20]), `regiaoDdd`, `modo` (`cold_ok`), `janelaInicio` (8), `janelaFim` (20), `timezone` (`America/Sao_Paulo`), `device`, `wwebjsWebVersion`                                                                                        | 1:1 `wa_sessions`; cascata                                                          |
| `wa_connect_links`          | sessions        | Links públicos de conexão              | `tokenHash` (único, SHA-512), `createdBy`, `expectedPhone`, `expiresAt`, `revokedAt`, `revokedReason`, `consumedAt`, `newQrCount`, `lastNewQrAt`, `lastSeenAt`                                                                                                          | N:1 `wa_sessions`; cascata                                                          |
| `session_guardrail`         | guardrail       | Estado de saúde da sessão              | `state`, `reason`, `quarentenaDesde`, `cooldownAte`, `ultimoSinal`, `restrictionUntil`, `restrictionSignal`, `restrictionSource`, `restrictionType`, `eventTs`                                                                                                          | 1:1 `wa_sessions`; cascata                                                          |
| `guardrail_config`          | guardrail       | Limiares globais do guard-rail         | `id` fixo `singleton`, `nmin`, `throttleMult`, `quarantineMult`, `targetReplyRate`, `cooldownHours` (nulo usa o padrão do ambiente)                                                                                                                                     | nenhuma                                                                             |
| `session_metrics`           | observability   | Último reply-rate calculado por janela | `windowDays`, `coldTotal`, `coldMature`, `responded`, `replyRate`, `sample`, `reliable`, `deliveryRate`, `readRate`, `scoreSaude`, `computedAt`                                                                                                                         | único (`sessionId`, `windowDays`); cascata                                          |
| `wa_session_events`         | observability   | Linha do tempo da sessão               | `type` (`status` ou `error`; o comentário do schema cita `proxy`, que nenhum código grava), `status`, `detail`, `createdAt`                                                                                                                                             | N:1 `wa_sessions`; cascata                                                          |
| `wa_messages`               | messaging       | Mensagens enviadas e recebidas         | `keyId`, `chatJid`, `senderJid`, `fromMe`, `isCold`, `idempotencyKey`, `source`, `type`, `text`, `status`, `raw`, `mediaType`, `mimetype`, `fileName`, `mediaKey`, `fileSize`, `isForwarded`, `forwardingScore`, `revokedAt`, `editedAt`, `timestamp`                   | único (`sessionId`, `idempotencyKey`); sem único em (`sessionId`, `keyId`); cascata |
| `wa_pending_message_acks`   | messaging       | ACK que chegou antes da mensagem       | `sessionId`, `keyId`, `status`, `lastSeenAt`                                                                                                                                                                                                                            | chave (`sessionId`, `keyId`); cascata                                               |
| `wa_message_reactions`      | messaging       | Reações às mensagens                   | `chatJid`, `targetKeyId`, `senderKey`, `senderJid`, `fromMe`, `emoji` (vazio = removida), `timestamp`                                                                                                                                                                   | único (`sessionId`, `targetKeyId`, `senderKey`); cascata                            |
| `wa_send_intents`           | messaging       | Intenções de envio por idempotencyKey  | `idempotencyKey`, `fingerprint`, `status` (`pending`, `sent`, `failed`), `keyId`, `chatJid`, `error`, `attempts`                                                                                                                                                        | único (`sessionId`, `idempotencyKey`); cascata                                      |
| `wa_conversation_triage`    | messaging       | Marca amarela da caixa única           | `chatJid`, `markedKeyId`, `markedTimestamp`                                                                                                                                                                                                                             | único (`sessionId`, `chatJid`); cascata                                             |
| `wa_contacts`               | infra/directory | Diretório de contatos por sessão       | `waId`, `jid`, `lid`, `phone`, `pushName`, `name`, `verifiedName`, `imgUrl`, `status`, `source`, `data`                                                                                                                                                                 | único (`sessionId`, `waId`); cascata                                                |
| `webhooks`                  | webhooks        | Destinos de webhook                    | `sessionId` (nulo = todas), `url`, `events` (lista), `secret`, `headers`, `enabled`, `maxAttempts` (5)                                                                                                                                                                  | sem chave estrangeira                                                               |
| `webhook_dead_letters`      | webhooks        | Entregas que falharam de vez           | `webhookId`, `url`, `body`, `error`, `attempts`, `failedAt`, `redeliveredAt`                                                                                                                                                                                            | sem chave estrangeira                                                               |
| `proxies`                   | proxies         | Pool de proxies                        | `position` (único), `label`, `protocol`, `host`, `port`, `username`, `password`, `source`, `webshareId` (único), `country`, `exitIp`, `latencyMs`, `status`, `lastTestedAt`, `enabled`                                                                                  | índice (`enabled`, `status`)                                                        |
| `session_proxy_assignments` | proxies         | Atribuição de proxy por sessão         | `sessionId` (chave), `mode`, `rangeStart`, `rangeEnd`, `strategy`, `currentProxyId`, `releasedSessionName`, `releasedAt`                                                                                                                                                | sem chave estrangeira para `wa_sessions`                                            |
| `campaigns`                 | campaigns       | Campanhas                              | `name`, `messageType`, `text`, `mediaUrl`, `mediaMime`, `fileName`, `minDelaySec` (8), `maxDelaySec` (25), `dailyCap`, `typingPreview`, `firstContact` (true), `status`, `scheduleEpoch`, `total`, `sentCount`, `failedCount`, `scheduledAt`, `startedAt`, `finishedAt` | N:1 `wa_sessions`; cascata                                                          |
| `campaign_recipients`       | campaigns       | Destinatários da campanha              | `campaignId`, `to`, `status`, `keyId`, `error`, `sentAt`, `reservedAt`, `attempts`                                                                                                                                                                                      | N:1 `campaigns`; cascata                                                            |

### Regras do banco

1. Excluir uma sessão apaga em cascata as linhas dela em `wa_auth_keys`, `session_config`, `wa_connect_links`, `session_guardrail`, `session_metrics`, `wa_session_events`, `wa_messages`, `wa_pending_message_acks`, `wa_message_reactions`, `wa_send_intents`, `wa_conversation_triage`, `wa_contacts` e `campaigns` (com os destinatários) (`apps/gateway/prisma/schema.prisma`, `onDelete: Cascade`).
2. `webhooks`, `webhook_dead_letters` e `session_proxy_assignments` não têm chave estrangeira e sobrevivem à exclusão da sessão.
3. A linha de `session_proxy_assignments` de uma sessão excluída é registro intencional: guarda qual proxy a sessão usava, para sugerir ao recriar com o mesmo nome. Nenhuma rotina de retenção pode apagá-la; o teste `modules/observability/retention.service.spec.ts` quebra se a retenção tocar essa tabela (D-038).
4. `wa_messages` não tem índice único em (`sessionId`, `keyId`): a mesma mensagem pode ser gravada duas vezes se dois processos atenderem a mesma sessão ao mesmo tempo. O gateway evita a repetição sequencial consultando cache e banco antes de publicar o evento.
5. Segredos guardados só como hash SHA-512: refresh token (`refresh_tokens.tokenHash`), chave de API (`wa_api_keys.hash`) e token do link (`wa_connect_links.tokenHash`). A senha de usuário é guardada como hash scrypt (`shared-kernel/crypto.ts`, `hashPassword`).
6. Guardados em texto no banco: `webhooks.secret`, `proxies.password` e as credenciais de WhatsApp (`wa_sessions.creds`, `wa_auth_keys.data`). A API nunca devolve o segredo do webhook (só `hasSecret`) nem a senha do proxy (só `hasAuth`).
7. Três tabelas guardam o registro inativo em vez de apagar: `wa_api_keys` (`revokedAt`; a chave revogada continua na listagem), `wa_connect_links` (`revokedAt` e `consumedAt`; o link inativo só é apagado depois de 30 dias, quando outro link é criado para a mesma sessão) e `wa_message_reactions` (reação removida vira `emoji` vazio). As exclusões feitas pelo usuário são físicas (ver [Exclusões](#exclusões)).

## Ciclo de vida da sessão

### Estados de conexão

| Status         | Significado                                                 | Rótulo no painel     |
| -------------- | ----------------------------------------------------------- | -------------------- |
| `STOPPED`      | Parada, sem socket aberto                                   | Parado               |
| `STARTING`     | Abrindo a conexão                                           | Iniciando            |
| `SCAN_QR_CODE` | Esperando a leitura do QR                                   | Aguardando QR        |
| `PAIRING_CODE` | Esperando a digitação do código de pareamento no celular    | Código de pareamento |
| `WORKING`      | Conectada e pronta para enviar                              | Conectado            |
| `FAILED`       | Falha que exige intervenção; não reidrata no boot           | Falhou               |
| `DEGRADED`     | Reconexão esgotada ou instável; reidrata por último no boot | Degradado            |

Os rótulos ficam em `routes/Sessions.tsx` (`STATUS_META`). O status é gravado em `wa_sessions.status` e publicado no evento `session.status`.

### Operações e transições

1. Criar sessão exige `ADMIN`. O nome tem 1 a 64 caracteres de `[a-zA-Z0-9_-]`, é único e não pode coincidir com o ID de outra sessão (`modules/sessions/interface/dto.ts`, `sessionNameSchema`; `modules/sessions/interface/sessions.controller.ts`, `ensureNameNotShadowed`).
2. Na criação o motor é `BAILEYS` por padrão, o modo é `qr` ou `pairing`, e o modo `pairing` exige `phoneNumber` com 8 a 20 caracteres; sem ele responde 400 (`modules/sessions/interface/sessions.controller.ts`, `create`).
3. A criação respeita o limite de sessões da licença: com o total de sessões igual ou acima do limite, responde 409 (`modules/sessions/interface/sessions.controller.ts`, `create`).
4. Com `proxyId`, o proxy é validado antes de gravar a sessão e atribuído como `SINGLE` antes do start; se a atribuição falhar, a sessão recém-criada é apagada e a resposta é 400. O proxy precisa estar livre, salvo `allowSharedProxy: true` (`modules/sessions/interface/sessions.controller.ts`, `create`; D-008, D-051).
5. A sessão nasce `STOPPED` e é iniciada na mesma chamada, mesmo com `autostart: false`. O modo `pairing` não gera código na criação; o código sai por `POST /api/sessions/:id/pairing-code`.
6. Renomear (`PATCH /api/sessions/:id`, só `name`) exige `ADMIN`. O ID não muda, a sessão não reinicia e o nome antigo deixa de resolver na URL na hora. Nome de outra sessão responde 409 (`modules/sessions/interface/sessions.controller.ts`, `update`; D-053).
7. Depois de criada, a sessão não troca de motor: não existe rota para isso.
8. `start` abre a conexão com as credenciais guardadas. `restart` para e inicia de novo, mantendo as credenciais. `stop` para e grava `STOPPED`, mantendo as credenciais. `logout` desconecta a conta do WhatsApp, apaga as credenciais e grava `STOPPED` (`modules/sessions/application/session-manager.service.ts`, `SessionManager`).
9. `stop` e `logout` pelo operador revogam o link de conexão ativo da sessão antes de agir (`modules/sessions/interface/sessions.controller.ts`, `stop`, `logout`; `ConnectLinkService.revokeOnOperatorStop`).
10. `POST /api/sessions/:id/new-qr` para a sessão (teto de 10 s), apaga as credenciais (`wa_auth_keys` e `creds`; no whatsapp-web.js, também o perfil em disco) e inicia de novo, gerando QR novo (`modules/sessions/application/session-manager.service.ts`, `newQr`).
11. Excluir a sessão exige `ADMIN`. Depois da exclusão, o gateway carimba a atribuição de proxy `SINGLE` com o nome da sessão (`releasedSessionName`, `releasedAt`); a falha do carimbo só vai ao log (`modules/sessions/interface/sessions.controller.ts`, `remove`; `ProxyService.markReleased`).
12. `GET /api/sessions/:id/qr` devolve o status lido do banco e o QR lido da memória do processo. O código de pareamento corrente só aparece no motor whatsapp-web.js; o Baileys não o expõe nessa rota.
13. `POST /api/sessions/:id/pairing-code` roda sob o lock de ciclo de vida, com teto de 45 s. Sessão já conectada ou já pareada responde 409; qualquer falha responde 409 com o motivo (`modules/sessions/application/session-manager.service.ts`, `requestPairingCode`).
14. Operações de ciclo de vida na mesma sessão (`start`, `stop`, `restart`, `logout`, `new-qr`, código de pareamento, exclusão) rodam uma por vez no processo: a segunda entra na fila e espera a primeira terminar; o erro de uma não passa para a outra (`modules/sessions/application/session-manager.service.ts`, `runExclusive`). A resposta 409 "Operação em andamento na sessão" (`SessionBusyError`) sai em outros casos: a posse da sessão está com outro processo, o processo está desligando, a sessão está sendo drenada depois de perder a posse, ou o motor não confirmou a parada dentro do teto (10 s em `stop` e `new-qr`, 8 s na exclusão, 12 s no logout). O pedido de QR pela página pública é a exceção: não entra na fila e responde 409 `CONNECT_LINK_BUSY` se houver operação em andamento (ver [Link público de conexão](#link-público-de-conexão)).
15. Cada start tem teto de 15 s. Erro dentro do teto vai para quem chamou; erro depois do teto grava `FAILED` com `lastError` (`modules/sessions/application/session-manager.service.ts`, `START_TIMEOUT_MS`).
16. O QR do Baileys vale 60 s no primeiro ciclo e 20 s nos seguintes (comportamento da biblioteca). Se as referências de QR acabarem sem leitura, com o motivo exato `QR refs attempts ended`, código 408 e credenciais ainda iniciais, a sessão para em `STOPPED` com o diagnóstico, sem apagar credenciais nem mudar `autostart` (`modules/sessions/infrastructure/baileys/baileys.engine.ts`, `BaileysEngine`; D-048).
17. A configuração de envio (`GET` e `PATCH /api/sessions/:id/config`) cria a linha padrão na primeira leitura. `cap_atual` é calculado, não gravado: 0 em `quarentena`, `banida` e `pausa_manual`; metade de `capBase` em `throttled`; o primeiro valor de `warmupCurve` em `aquecimento`; `capBase` em `ativa` (`modules/sessions/application/session-config.service.ts`, `capFor`).
18. Os campos aceitos e os limites da configuração de envio e do perfil da conta estão em [INTEGRACAO.md](INTEGRACAO.md) (validação em `modules/sessions/interface/dto.ts`). Dos campos da configuração, só têm efeito `timezone` (dia do teto diário da campanha), `capBase` e `warmupCurve` (cálculo de `cap_atual`) e `wwebjsWebVersion` (versão do WhatsApp Web na próxima inicialização). `modo`, `janelaInicio`, `janelaFim`, `regiaoDdd` e `device` são só gravados e devolvidos (ver [Limites conhecidos](#limites-conhecidos)). A foto de perfil por URL é baixada pela política de egress.
19. `GET /api/sessions` aceita `?state=` com estados de saúde separados por vírgula; sessão sem linha de guard-rail conta como `ativa` (`modules/sessions/interface/sessions.controller.ts`, `list`).

### Reconexão e desconexão

Motor Baileys (`modules/sessions/infrastructure/baileys/disconnect-policy.ts`, `classifyDisconnect`; `baileys.engine.ts`, `scheduleBudgetedReconnect`):

| Código de fechamento               | Ação                                                              | Status final                                                           |
| ---------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 401 (desconectada pelo celular)    | Apaga as credenciais e para                                       | `STOPPED` com a mensagem "Desconectada pelo celular"                   |
| 403, 411                           | Para sem nova tentativa                                           | `FAILED`                                                               |
| 405 (versão do protocolo recusada) | Para e emite `session.client_too_old`                             | `FAILED`                                                               |
| 440 (conexão substituída)          | Espera 60 s e tenta uma vez em silêncio, sem gravar status        | não grava status terminal                                              |
| 515 (reinício pedido)              | Reconecta em 1 s sem gastar tentativa; repetição excessiva para   | `DEGRADED` se repetir demais                                           |
| 408, 428, 500, 503 e outros        | Reconecta com espera exponencial até 30 s, no máximo 5 tentativas | `DEGRADED` depois da 5ª; em 408, 428 e 503 segue tentando a cada 5 min |

Motor whatsapp-web.js (`modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts`, `handleDisconnect`, `syncWatchdogTick`, `healWedgedPage`, `qrWatchdogTick`):

| Situação                                                                                  | Ação                                                                       | Status final                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desconexão `LOGOUT`, `UNPAIRED`, `UNPAIRED_IDLE` ou `CONFLICT`                            | Para sem nova tentativa; só um start manual volta                          | `STOPPED` com o motivo                                                                                                                              |
| Desconexão `TOS_BLOCK` ou `SMB_TOS_BLOCK`                                                 | Para sem nova tentativa                                                    | `FAILED`                                                                                                                                            |
| Outra desconexão                                                                          | Reconecta com espera exponencial até 30 s, no máximo 5 tentativas          | `DEGRADED` gravado a cada tentativa; depois da 5ª, `DEGRADED` sem nova tentativa                                                                    |
| Página sem resposta na sondagem feita a cada 60 s                                         | Recarrega a página, no máximo 3 vezes, com pelo menos 2 min entre recargas | `DEGRADED` depois de 3 sondagens seguidas sem resposta; volta a `WORKING` quando a página responde conectada; `FAILED` quando faltaria a 4ª recarga |
| Página responde, mas o estado do WhatsApp Web é `UNPAIRED`, `UNPAIRED_IDLE` ou `CONFLICT` | Não reconecta                                                              | `DEGRADED` com a causa                                                                                                                              |
| QR ou código de pareamento sem renovar por 5 min                                          | Destrói a página e inicia de novo, no máximo 3 vezes                       | `FAILED` depois da 3ª                                                                                                                               |
| Código de pareamento renovado mais de 5 vezes sem conclusão                               | Para                                                                       | `FAILED`                                                                                                                                            |

Regras:

1. A conexão aberta grava `WORKING` com `meJid` e `mePushName` e zera os contadores de reconexão.
2. Um `session.status` com o mesmo status e o mesmo erro do anterior não é publicado de novo, mas o status é sempre gravado antes dessa checagem (`modules/sessions/application/session-manager.service.ts`, `handleEngineEvent`, `persistStatus`).
3. Encerrar o processo (deploy, SIGTERM) nunca grava status: a sessão continua `WORKING` no banco para religar no próximo boot (`modules/sessions/application/engine.port.ts`, `IEngine.shutdown`).
4. Entre uma queda e a nova tentativa, o Baileys marca `DEGRADED` só em memória: a queda grava apenas `lastErrorDetails`, `wa_sessions.status` e `GET /api/sessions` continuam com o status anterior até a nova tentativa gravar `STARTING`, e os envios respondem 400 "Sessão não está conectada". `DEGRADED` só é gravado quando as tentativas acabam ou o 515 se repete demais (`modules/sessions/infrastructure/baileys/baileys.engine.ts`, `scheduleBudgetedReconnect`).

### Reidratação e posse entre processos

1. No boot, o gateway religa as sessões com `autostart = true` e status `WORKING`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE` ou `DEGRADED`. `STOPPED` e `FAILED` ficam paradas (`modules/sessions/infrastructure/prisma-session.repository.ts`, `findAutostart`).
2. A reidratação liga uma sessão por vez, Baileys antes de whatsapp-web.js e `DEGRADED` por último, em segundo plano. O HTTP passa a responder sem esperar; a fila de campanhas só começa a consumir depois da primeira passada (`modules/sessions/application/session-manager.service.ts`, `whenRehydrated`).
3. Antes de abrir a conta, o processo adquire a posse da sessão no PostgreSQL: `leaseUntil` = relógio do banco + 30 s, renovado enquanto a sessão roda; `authEpoch` cresce a cada novo dono (`modules/sessions/infrastructure/postgres-session-lease.ts`, `PostgresSessionLease`; D-039).
4. Toda escrita de credencial e de status confere dono e época na mesma transação. O processo que perde a posse drena a engine e não grava mais nada daquela sessão.
5. O motor whatsapp-web.js guarda o perfil do navegador em disco. Descartar o perfil (logout, novo QR, número errado no link e exclusão) renomeia o diretório dentro da transação que confere a posse e só depois apaga o nome descartado; um processo que perdeu a posse não toca o perfil do novo dono (`modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts`, `FencedLocalAuth`, `WWebJSEngine.detachAuthDir`).
6. Eventos de uma engine que não é mais a registrada para a sessão são descartados (`modules/sessions/application/session-manager.service.ts`, `getOrCreateEngine`).

### Link público de conexão

O operador gera, pelo painel, um link para outra pessoa ler o QR em outra tela (`modules/sessions/application/connect-link.service.ts`, `ConnectLinkService`; `modules/sessions/domain/connect-link.ts`; D-037).

1. Criar, consultar e revogar o link exige login do painel (JWT). Criar e revogar exigem `OPERATOR`; consultar exige `VIEWER`.
2. O link só é criado para sessão Baileys que não está `WORKING` e não tem conta pareada; caso contrário responde 409 com `CONNECT_LINK_ENGINE_UNSUPPORTED`, `CONNECT_LINK_SESSION_WORKING` ou `CONNECT_LINK_SESSION_PAIRED`.
3. Validade de 10 a 4320 minutos, padrão 1440 (24 h). O painel oferece 1 h, 24 h e 72 h (`lib/connect-link.ts`, `TTL_OPTIONS`).
4. O token tem 32 bytes em base64url; o banco guarda só o SHA-512. O texto do link aparece uma vez, na criação.
5. Criar um link novo revoga o anterior da mesma sessão (motivo `REPLACED`) e apaga links inativos com mais de 30 dias.
6. A página pública calcula a fase com o status do banco e o status vivo do motor; o QR vem sempre do motor em memória (`modules/sessions/domain/connect-link.ts`, `publicPhase`). Ela pede QR novo até 5 vezes, com 30 s entre pedidos. O pedido só é aceito com a sessão parada e sem conta.
7. Estados do link: `ACTIVE`, `CONNECTED` (por 15 min depois de conectar), `USED`, `REVOKED`, `EXPIRED`. Motivos de revogação: `MANUAL`, `REPLACED`, `SESSION_STOPPED`, `WRONG_NUMBER`.
8. Quando a sessão fica `WORKING`, o link é consumido se não há `expectedPhone` ou se o número conectado bate com ele. Se o número não bate, o link é revogado com `WRONG_NUMBER` e a réplica dona da sessão faz logout, grava `STOPPED` com o motivo e repõe em `lastMeJid` o número esperado do link, no lugar do número que conectou por engano (`connect-link.service.ts`, `onSessionWorking`; `SessionManager.rejectConnectedAccount`).
9. O número esperado tem 10 a 15 dígitos, com DDI; número brasileiro sem o 55 responde 400. A comparação com o número conectado tolera o 9º dígito brasileiro; conexão sem número de telefone identificável (sem `meJid` ou com `@lid`) conta como número errado (`modules/sessions/domain/connect-link.ts`, `normalizeExpectedPhone`, `phoneMatches`).
10. Expirar ou revogar o link não para a sessão. O painel oferece "também parar a sessão" ao revogar, que chama o `stop` (`components/sessions/ConnectLinkDialog.tsx`).
11. `GET /api/public/connect` tem teto de 120 por minuto e `POST /api/public/connect/new-qr` de 10 por minuto, por IP. `HEAD` responde 405 (`bootstrap/rate-limit.ts`; `modules/sessions/interface/connect-link-token.guard.ts`).
12. A auditoria registra as ações feitas pelo link com o ator `link:<id> (de <quem criou>)`.

## Motores de WhatsApp

| Item                                                                                  | Baileys                                                                                                                                                                                           | whatsapp-web.js                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Arquivo                                                                               | `modules/sessions/infrastructure/baileys/baileys.engine.ts` (`BaileysEngine`)                                                                                                                     | `modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts` (`WWebJSEngine`)                                                 |
| Transporte                                                                            | WebSocket multiaparelho, sem navegador                                                                                                                                                            | Puppeteer com o Chromium do sistema                                                                                        |
| Credenciais                                                                           | `wa_sessions.creds` e `wa_auth_keys` no PostgreSQL                                                                                                                                                | Perfil do navegador em disco                                                                                               |
| QR e código de pareamento                                                             | sim                                                                                                                                                                                               | sim                                                                                                                        |
| Texto, mídia, localização, enquete, presença, perfil, marcar lida, reação, encaminhar | sim                                                                                                                                                                                               | sim                                                                                                                        |
| Grupos, contatos, canais                                                              | sim                                                                                                                                                                                               | sim                                                                                                                        |
| Sincronizar histórico (`POST .../messages/sync`)                                      | não: responde 501                                                                                                                                                                                 | sim                                                                                                                        |
| Arquivar, fixar, silenciar, marcar não lida (`POST .../messages/:chatId/flag`)        | não: responde 501                                                                                                                                                                                 | sim                                                                                                                        |
| Sinal de restrição nativa para o guard-rail                                           | sim                                                                                                                                                                                               | não                                                                                                                        |
| Teto de mídia                                                                         | o da API: 100 MB no upload e `MEDIA_MAX_BYTES` (64 MB) na mídia por URL                                                                                                                           | o da API, mais 24 MiB no envio (fixo) e 24 MiB no download de mídia recebida (padrão de `WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES`) |
| Versão do protocolo                                                                   | consulta a versão mais nova (teto de 3 s, guardada por 12 h); sem resposta, usa a última obtida ou a embutida na biblioteca; pode fixar uma versão em uma sessão canário (`latestBaileysVersion`) | versão do WhatsApp Web global ou por sessão (`session_config.wwebjsWebVersion`)                                            |
| Identidade do navegador                                                               | uma de 6 combinações de sistema e navegador, fixa por sessão (`baileys/browser-fingerprint.ts`, `browserFingerprint`)                                                                             | user agent de Chrome para Linux, versão fixa por sessão (`userAgentFor`)                                                   |
| Junta LID e telefone                                                                  | sim                                                                                                                                                                                               | sim                                                                                                                        |
| Marca mensagem apagada ou editada (`revokedAt`, `editedAt`)                           | sim                                                                                                                                                                                               | não                                                                                                                        |
| Link público de conexão                                                               | sim                                                                                                                                                                                               | não                                                                                                                        |

Regras:

1. O motor é escolhido na criação e gravado em `wa_sessions.engine`. `EngineFactory.create` devolve `WWebJSEngine` para `WWEBJS` e `BaileysEngine` para qualquer outro valor (`modules/sessions/infrastructure/engine.factory.ts`, `EngineFactory`).
2. Os dois motores cumprem o contrato `IEngine` (`modules/sessions/application/engine.port.ts`). Operação que o motor não tem lança `UnsupportedEngineOperationError`, que vira 501.
3. Com proxy exigido pelo ambiente e sem proxy vivo, os dois motores recusam conectar. Com atribuição de proxy que não tem candidato válido, os dois param em `FAILED` antes de abrir a conexão (ver [Proxies](#proxies)).
4. Desde 23/09/2026 toda a frota de produção usa Baileys, segundo o dono; o código não permite conferir isso. O whatsapp-web.js continua suportado.
5. Versões e patches aplicados às bibliotecas estão em [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes).

## Envio de mensagens

### Tipos de envio

| Envio                                          | Passa pela intenção de envio | Aceita `cold` | Escopo de chave         |
| ---------------------------------------------- | ---------------------------- | ------------- | ----------------------- |
| Texto                                          | sim                          | sim           | `mensagens:enviar`      |
| Mídia por upload (multipart, um arquivo)       | sim                          | sim           | `mensagens:enviar`      |
| Mídia por URL                                  | sim                          | sim           | `mensagens:enviar`      |
| Localização                                    | sim                          | sim           | nenhum                  |
| Enquete (2 a 12 opções)                        | sim                          | sim           | nenhum                  |
| Reação (emoji vazio remove)                    | não                          | não           | nenhum                  |
| Encaminhar (1 a 5 destinos)                    | sim, por lote e por destino  | sim           | nenhum                  |
| Presença ("digitando", "gravando", disponível) | não                          | não           | `presenca`              |
| Marcar como lida                               | não                          | não           | `mensagens:marcar-lida` |

Campos, limites e respostas de cada envio estão em [INTEGRACAO.md](INTEGRACAO.md).

### Regras de envio

1. A sessão precisa estar `WORKING` no processo que detém a posse dela. Fora disso o envio responde 400 com uma de três mensagens: "A posse da sessão expirou ou foi transferida" (sessão parada, nunca iniciada neste processo ou atendida por outra réplica), "Sessão não está conectada" (o motor existe e não está `WORKING`) ou "Sessão não iniciada" (posse sem motor) (`modules/sessions/application/session-manager.service.ts`, `sending`, `working`; `modules/messaging/interface/messages.controller.ts`, `sendWithIntent`).
2. Sem `idempotencyKey` o envio segue direto, sem reserva.
3. Com `idempotencyKey`, o gateway primeiro procura em `wa_messages` um envio já gravado com a mesma chave; se acha, devolve o resultado anterior com `deduped: true` (`messages.controller.ts`, `deduped`).
4. Depois reserva a intenção em `wa_send_intents`. A intenção guarda a impressão (SHA-256) do destino e do conteúdo (`modules/messaging/application/send-intent.decision.ts`, `sendFingerprint`).
5. Mesma chave com destino ou conteúdo diferente responde 409. Mesma chave já enviada devolve o resultado anterior com `deduped: true`. Mesma chave `pending` há menos de 2 minutos responde 409 "em andamento". Intenção `failed` ou `pending` antiga é assumida pela nova chamada (`send-intent.decision.ts`, `decideOnExistingIntent`, `PENDING_INTENT_TTL_MS`).
6. Com `cold: true`, o envio passa pelo bloqueio de frio do guard-rail antes do transporte; bloqueado, a intenção vira `failed` e a resposta é 423 `SESSION_QUARANTINED` (`messages.controller.ts`, `assertColdAllowed`).
7. Texto, mídia, localização, enquete, reação, cada destino do encaminhar e a campanha conferem a restrição nativa do WhatsApp; com prazo ativo respondem 423, com ou sem `cold`. Presença e marcar como lida não conferem (`modules/sessions/application/session-manager.service.ts`, `sending`; `modules/guardrail/guardrail.service.ts`, `canSendMessage`).
8. Qualquer outro erro do envio vira 400 com a mensagem do erro, e a intenção vira `failed`. Exceção: mídia no whatsapp-web.js sem confirmação a tempo (`PendingMediaSendError`) responde 400 e a intenção continua `pending` até o resultado real.
9. O destino é convertido em JID localmente, sem consulta à rede. O gateway não chama `onWhatsApp` no envio e não corrige o 9º dígito de número brasileiro.
10. Mídia por URL é baixada pela política de egress, com teto de `MEDIA_MAX_BYTES` (padrão 64 MB) e prazo de 20 s. Sem `type`, o tipo é deduzido do mimetype (`messages.controller.ts`, `inferType`).
11. O upload aceita um arquivo; um segundo arquivo responde 413 e nada é enviado. O limite do upload no Fastify é 100 MB (`bootstrap/fastify-adapter.ts`).
12. O envio gera um evento `message` com `fromMe: true`, `source: 'api'`, `isCold` e `idempotencyKey`, que é gravado e repassado como qualquer mensagem.
13. Envios não entram na auditoria: rotas com `/messages` são ignoradas pelo `AuditInterceptor`.
14. A reação exige o `keyId` de uma mensagem gravada na sessão; mensagem desconhecida responde 404.
15. A campanha envia pelo `SessionManager` direto, sem a intenção de envio (ver [Campanhas](#campanhas)).

### Encaminhar mensagem

`POST /api/sessions/:id/messages/:msgId/forward` copia uma mensagem da sessão para até 5 destinos da mesma sessão, com o selo "Encaminhada" (`modules/messaging/application/forward.service.ts`, `ForwardService`; `forward.decision.ts`; D-030).

1. `msgId` aceita o ID interno ou o `keyId`, só da mesma sessão; mensagem desconhecida responde 404.
2. Tipos encaminháveis: `text`, `image`, `video`, `audio`, `document`, `sticker`, `location`, `contact`. Enquete, evento, convite de grupo, voto e `other` respondem 400 `FORWARD_UNSUPPORTED` (`forward.decision.ts`, `FORWARDABLE_TYPES`).
3. Mensagem apagada ou editada responde 400 `FORWARD_UNSUPPORTED`. A marca só existe em sessão Baileys; no whatsapp-web.js nada grava `revokedAt` nem `editedAt`, então a recusa não acontece.
4. Destino canal (`@newsletter`), lista ou status (`@broadcast`) e bots responde 400. Destinos repetidos, inclusive com e sem o 9º dígito, respondem 400 (`forward.decision.ts`, `canonicalDestination`, `findDuplicate`).
5. Original com `forwardingScore` 5 ou mais só pode ir para um destino; mais de um responde 400 `FORWARD_LIMIT` (`forward.decision.ts`, `exceedsFrequentLimit`).
6. Destino sem mensagem recebida do número exato é tratado como frio, mesmo sem `cold: true`. Se algum destino é frio e a sessão está bloqueada para frio, o lote inteiro responde 423.
7. Com `idempotencyKey`, o lote tem uma intenção e cada destino tem a chave `<chave>:<destino>`. Repetir o lote retoma só os destinos que falharam.
8. Os destinos saem um por vez, com 1 a 3 s entre envios efetivos da sessão, e cada envio tem teto de 60 s (`forward.decision.ts`, `forwardGapMs`; `forward.service.ts`, `SEND_TIMEOUT_MS`).
9. Dois encaminhamentos da mesma sessão não se intercalam no mesmo processo (`forward.service.ts`, `withSessionLock`).
10. A resposta é 201 com `results` por destino quando ao menos um deu certo; nenhum certo devolve o status comum dos erros ou 400 `FORWARD_FAILED`.
11. No Baileys, a cópia usa a mensagem original guardada em `wa_messages.raw`. Sem `raw`, só texto é remontado e encaminhado; outro tipo responde 400 (`modules/sessions/infrastructure/baileys/baileys.engine.ts`, `prepareForward`).

## Recebimento de mensagens

### Caminho do evento

1. Todo evento de WhatsApp segue um caminho: motor, `deps.onEvent`, `SessionManager.handleEngineEvent`, envelope com ID ULID, tópico `wa.event` (`modules/sessions/application/session-manager.service.ts`, `handleEngineEvent`).
2. No Baileys, mensagens da fila offline (recebidas durante queda ou deploy) chegam como `append` e são aceitas até 48 h de idade; eco do próprio envio, status, canal e mensagens antigas são descartados (`modules/sessions/infrastructure/baileys/upsert-decision.ts`, `OFFLINE_UPSERT_MAX_AGE_SECONDS`).
3. Antes de publicar, o Baileys descarta `keyId` já visto em cache e já gravado em `wa_messages` (`baileys.engine.ts`, `onMessagesUpsert`).
4. Mensagem recebida em `@lid` com telefone alternativo ensina o par LID e telefone; par novo atualiza as mensagens antigas e o diretório de contatos.
5. Tipos gravados: `text`, `image`, `video`, `audio`, `document`, `sticker`, `location`, `contact`, `poll`, `event`, `group_invite`, `poll_vote` (só Baileys) e `other` (`modules/sessions/infrastructure/message-content.ts`).
6. Reação não é mensagem: sai só como `message.reaction` e vai para `wa_message_reactions`, com emoji vazio quando removida (D-028).
7. Em grupo, `senderJid` é o participante que mandou.
8. Na réplica que não é dona da sessão, o evento remoto só alimenta SSE e webhook; a gravação acontece só na réplica dona.

### Persistência e mídia

1. O `MessagePersister` grava cada `message` em `wa_messages` de forma assíncrona; a resposta do envio pode sair antes da gravação (`modules/messaging/application/message-persister.service.ts`, `MessagePersister`).
2. O caractere NUL é removido de `text`, `fileName`, `mimetype` e `raw` antes de gravar (`modules/messaging/infrastructure/prisma-message.repository.ts`, `save`).
3. Mídia recebida é baixada e guardada no S3 com a chave `media/<sessionId>/<keyId>.<ext>`. O evento sai com `mediaKey` e uma URL pré-assinada válida por `MEDIA_URL_TTL` segundos (padrão 3600) (`infra/storage/media-storage.service.ts`, `MediaStorage`). Ficam sem arquivo, só com metadados e sem `mediaKey`: mídia recebida no Baileys por sessão com proxy `SOCKS4` ou `SOCKS5` (ver [Proxies](#proxies)); mídia de grupo no whatsapp-web.js, salvo `WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA=true`; mídia acima do teto de download do whatsapp-web.js; e mídia cujo download ou gravação no S3 falha.
4. No Baileys, o download de mídia recebida tem prazo total de 90 s e pedido de reenvio de 20 s; falha gera um evento `message` sem `mediaKey` (`baileys.engine.ts`, `MEDIA_DOWNLOAD_WAIT_MS`).
5. `GET /api/sessions/:id/messages/:msgId/media` entrega os bytes guardados no S3; o painel usa essa rota em vez da URL pré-assinada.
6. Mensagem apagada no celular ganha `revokedAt`; editada ganha `editedAt` (Baileys).
7. O `raw` (mensagem original codificada) é guardado para reenvio, encaminhamento e depuração e zerado depois de 7 dias pela retenção. Ele nunca sai pelo webhook, pelo SSE nem pelo fan-out.
8. `GET /api/sessions/:id/messages` exige `chatId`; sem `@`, procura com e sem o 9º dígito e com os sufixos `@s.whatsapp.net` e `@c.us`. Devolve as mensagens mais recentes em ordem cronológica, com reações e nome do remetente de grupo (`modules/messaging/application/chat-jids.ts`, `candidateJids`).

### Confirmações de entrega

1. O ACK do WhatsApp vira `message.ack` com `sent`, `delivered`, `read` ou `error`.
2. ACK, gravação da mensagem e histórico disputam o mesmo lock transacional por sessão e `keyId` no PostgreSQL (`prisma-message.repository.ts`, `updateStatusByKey`; D-049).
3. ACK que chega antes da mensagem fica em `wa_pending_message_acks`; quando a mensagem é gravada, o maior status é aplicado e o pendente é apagado no mesmo commit.
4. O status só sobe na ordem `sent` < `delivered` < `read` < `error`; ACK repetido ou menor não regride.
5. O ACK não gera reenvio sintético de webhook nem de SSE.

## Caixa única e triagem

A caixa única junta as conversas 1:1 de todas as sessões e marca cada uma com uma cor (`modules/messaging/interface/inbox.controller.ts`, `InboxController`; `modules/messaging/application/triage-status.ts`; D-019).

| Cor      | Status     | Quando                                                                          |
| -------- | ---------- | ------------------------------------------------------------------------------- |
| Verde    | `answered` | A última mensagem da conversa é da conta, pelo painel, pela API ou pelo celular |
| Amarelo  | `ignored`  | Um operador marcou "não preciso responder" e não chegou mensagem nova depois    |
| Vermelho | `pending`  | Todos os outros casos                                                           |

1. A cor é calculada a cada leitura a partir dos dados, sem campo de status guardado (`triage-status.ts`, `deriveTriageStatus`).
2. Mensagem nova recebida sempre devolve a conversa ao vermelho, porque a marca amarela fica presa ao `keyId` da última mensagem recebida no momento do clique.
3. Grupos (`@g.us`), listas e status (`@broadcast`) e canais (`@newsletter`) não entram na caixa única. Marcar triagem para eles responde 400 (`modules/messaging/infrastructure/prisma-inbox.repository.ts`, `EXCLUDED_CHAT_SUFFIXES`).
4. Marcar amarelo exige `OPERATOR`. Se o painel manda o `keyId` visto na tela e já chegou mensagem mais nova, a marca não é gravada e a resposta volta `pending`.
5. Marcar `pending` apaga a marca amarela.
6. `GET /api/inbox/conversations` devolve até 500 conversas (padrão 200), mais recentes primeiro, e os contadores por cor calculados sobre o conjunto lido; `status` filtra só a lista. `sessions` filtra por sessões.
7. `GET /api/inbox/messages` devolve as mensagens de todas as sessões, da mais recente para a mais antiga, até 300 (padrão 100) (`prisma-inbox.repository.ts`, `listFeed`). O tempo real vem do SSE.
8. Responder a conversa usa o envio comum por sessão; a caixa única só lê e marca.

## Webhooks

### Eventos emitidos

| Evento                                                                                               | Quando é emitido                                                | Quem emite |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------- |
| `message`                                                                                            | Mensagem recebida, enviada pela API ou enviada pelo celular     | Motores    |
| `message.ack`                                                                                        | Confirmação de entrega ou leitura                               | Motores    |
| `message.reaction`                                                                                   | Reação adicionada ou removida                                   | Motores    |
| `session.status`                                                                                     | Mudança de status de conexão (sem repetir status e erro iguais) | Motores    |
| `session.client_too_old`                                                                             | WhatsApp recusou a versão do protocolo (405)                    | Baileys    |
| `session.recovered`, `session.throttled`, `session.quarantined`, `session.warming`, `session.banned` | Entrada no estado de saúde correspondente                       | Guard-rail |
| `session.restricted`                                                                                 | WhatsApp aplicou restrição com prazo                            | Guard-rail |
| `signal.463`, `signal.restriction`                                                                   | Sinal duro registrado                                           | Guard-rail |
| `send.blocked`                                                                                       | Envio barrado pelo bloqueio de frio ou pela restrição nativa    | Guard-rail |
| `webhook.test`                                                                                       | `POST /api/webhooks/:id/test`                                   | Webhooks   |

`session.banned` e `signal.restriction` existem no catálogo, mas nenhum código os dispara hoje (ver [Limites conhecidos](#limites-conhecidos)). `pausa_manual` não emite evento. Não existe evento de bloqueio ou denúncia por contato. O formato de cada payload está em [INTEGRACAO.md](INTEGRACAO.md).

### Entrega e tentativas

1. Todas as rotas de webhook exigem `ADMIN` (`modules/webhooks/interface/webhooks.controller.ts`, `WebhooksController`).
2. O cadastro aceita `sessionId` (nulo = todas as sessões), `url`, `events` (pelo menos um; `*` = todos), `secret` com 8 a 128 caracteres, `headers`, `enabled` (padrão true) e `maxAttempts` de 1 a 20 (padrão 5) (`modules/webhooks/interface/dto.ts`, `createWebhookSchema`).
3. URL privada, de loopback ou de metadados de nuvem responde 400 no cadastro, salvo os hosts liberados por ambiente (`shared-kernel/safe-fetch.ts`, `assertEgressAllowed`).
4. Um evento casa com o webhook quando o `sessionId` do webhook é nulo, igual ao ID ou igual ao nome da sessão, e quando `events` contém `*` ou o nome exato do evento (`modules/webhooks/application/webhook-dispatcher.service.ts`, `WebhookDispatcher.handle`).
5. Cada entrega é um job `deliver` na fila BullMQ `webhooks`, com jobId `<id do envelope>-<id do webhook>`; duas réplicas que enfileiram o mesmo evento geram um job só.
6. A entrega é um POST JSON com o envelope. Com `secret`, o cabeçalho `x-webhook-signature` leva `sha512=<hex>`, o HMAC SHA-512 do corpo (`modules/webhooks/infrastructure/webhook-queue.ts`, `deliver`).
7. Os cabeçalhos cadastrados não sobrescrevem `content-type`, `content-length`, `host`, `transfer-encoding`, `connection` e `x-webhook-signature`.
8. O prazo de cada entrega é 10 s, sem seguir redirecionamento. Só 2xx conta como sucesso.
9. Falha gera nova tentativa até `maxAttempts`, com espera exponencial de 2 s, 4 s, 8 s e assim por diante.
10. A política de egress é conferida de novo a cada entrega; destino bloqueado falha sem nova tentativa.
11. Esgotadas as tentativas, ou bloqueado o destino pela política de egress, a entrega vai para `webhook_dead_letters`, sem o `secret` e sem os cabeçalhos (`webhook-queue.ts`, `toDeadLetter`).
12. `GET /api/webhooks/dead-letters` lista até 200 pendentes. `POST /api/webhooks/dead-letters/redeliver` reenvia até 100 por chamada, do mais antigo, com a configuração atual do webhook; pula webhook removido ou desligado.
13. `POST /api/webhooks/:id/test` enfileira um `webhook.test` com uma tentativa, fora do barramento.
14. A fila processa `WEBHOOK_CONCURRENCY` entregas ao mesmo tempo (padrão 8).
15. A lista de webhooks fica em memória em cada processo e é recarregada no boot e depois de cada alteração feita naquele processo (`webhook-dispatcher.service.ts`, `refresh`).

## Campanhas

### Estados da campanha

| Status      | Significado                                                                |
| ----------- | -------------------------------------------------------------------------- |
| `DRAFT`     | Criada, ainda não iniciada                                                 |
| `RUNNING`   | Enviando                                                                   |
| `PAUSED`    | Pausada por pedido, por teto diário ou pelo guard-rail; volta com `resume` |
| `DONE`      | Todos os destinatários processados                                         |
| `CANCELLED` | Cancelada; os pendentes viram `CANCELLED`                                  |

Destinatário: `PENDING`, `SENT`, `FAILED` ou `CANCELLED`.

### Regras da fila de campanhas

1. Ler campanhas exige `VIEWER`; criar, iniciar, pausar, retomar, cancelar e excluir exigem `OPERATOR`. Não há escopo de chave para campanhas (`modules/campaigns/interface/campaigns.controller.ts`).
2. `sessionId` da campanha precisa ser o ID da sessão; o nome não é resolvido.
3. Criação: `name` com 1 a 120 caracteres; `messageType` `text`, `image`, `video`, `audio` ou `document` (padrão `text`); `text` obrigatório em texto e `mediaUrl` obrigatória em mídia; 1 a 100000 destinatários; `minDelaySec` (padrão 8) e `maxDelaySec` (padrão 25) entre 1 e 3600, com máximo maior ou igual ao mínimo; `dailyCap` opcional; `typingPreview` (padrão true); `firstContact` (padrão true); `scheduledAt` opcional; `autostart` (padrão false) (`campaigns.controller.ts`, `createCampaignSchema`).
4. Destinatários repetidos são removidos na criação (`modules/campaigns/infrastructure/campaign.repository.ts`, `create`).
5. Iniciar ou retomar muda o status para `RUNNING` e incrementa `scheduleEpoch` na mesma transação; dois inícios simultâneos agendam uma vez só. Campanha `DONE` ou `CANCELLED` não reinicia (`modules/campaigns/application/campaign.service.ts`, `start`). A proteção vale só para `start`: `pause` e `cancel` não conferem o estado atual, e `resume` aceita qualquer campanha `PAUSED` (ver [Limites conhecidos](#limites-conhecidos)).
6. Cada destinatário `PENDING` vira um job `send` com espera aleatória acumulada entre `minDelaySec` e `maxDelaySec`, somada ao tempo até `scheduledAt`. O jobId é `campaign-<id>-e<época>-<destinatário>`.
7. O worker processa até 4 jobs ao mesmo tempo, mas inicia no máximo um job a cada 8 s somando todas as réplicas; um slot global no Redis espaça os envios efetivos (`modules/campaigns/infrastructure/campaign-queue.ts`, `GLOBAL_JOB_INTERVAL_MS`).
8. O worker só começa a consumir depois da reidratação das sessões.
9. Job de campanha pausada, cancelada, concluída ou de época antiga termina sem enviar.
10. Sessão ainda não `WORKING` atrasa o mesmo job, com espera de 5 s dobrando até 120 s, sem marcar falha.
11. Restrição nativa ativa atrasa o job até o fim do prazo (no mínimo 30 s), sem pausar a campanha.
12. Com `firstContact: true`, cada envio passa pelo bloqueio de frio; sessão bloqueada sem prazo pausa a campanha até `resume` manual.
13. O destinatário é reservado sob lock da linha da campanha. Reserva parada há mais de 10 minutos é retomada; depois de 2 tentativas o destinatário vira `FAILED` (`campaign.repository.ts`, `reserveRecipient`, `MAX_RECIPIENT_ATTEMPTS`).
14. O teto diário conta os envios do dia no fuso `session_config.timezone` (padrão `America/Sao_Paulo`). Atingido pelos enviados, a campanha pausa e exige `resume` manual; ocupado só por reservas em andamento, o job espera.
15. Com `typingPreview`, a conta mostra "digitando" por 0,8 a 2,5 s antes de enviar. Pausa durante o "digitando" vale: o worker relê o status antes do envio.
16. O envio usa `idempotencyKey` `campaign-<id>-<destinatário>` e `cold` igual a `firstContact`.
17. Erro transitório (sessão fora, perda de posse, encerramento do processo, restrição, Redis fora) libera a reserva e atrasa o job; erro permanente marca o destinatário `FAILED`.
18. Excluir campanha apaga a campanha e os destinatários em qualquer status; os jobs restantes terminam sem enviar.

## Guard-rail

O guard-rail protege as contas contra banimento. Ele mede a resposta aos contatos frios, decide um estado de saúde e bloqueia envios frios em estados de risco.

### Componentes G1 a G8

Os códigos aparecem nos comentários do código.

| Código | O que é                                                                     | Onde                                                                                 |
| ------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| G1     | Marca de contato frio (`isCold`) e idempotência (`idempotencyKey`) no envio | `modules/sessions/application/engine.port.ts`, `SendOptions`; `wa_messages`          |
| G2     | Origem da mensagem da conta: `api` ou `phone`                               | `engine.port.ts`; `wa_messages.source`                                               |
| G3     | ACK de entrega e leitura                                                    | motores; `wa_messages.status`                                                        |
| G4     | Reply-rate por sessão e janela                                              | `modules/observability/reply-rate.service.ts`, `ReplyRateService`; `session_metrics` |
| G5     | Máquina de estados de saúde e bloqueio de frio com 423                      | `modules/guardrail/guardrail.service.ts`, `GuardrailService`                         |
| G6     | Eventos de saída do guard-rail e dead-letter de webhooks                    | `GuardrailService.emit`; `webhook_dead_letters`                                      |
| G7     | Saúde por sessão, override manual e limiares ajustáveis                     | `GuardrailService.health`, `setManualState`, `cfg`                                   |
| G8     | Configuração de envio por sessão e presença                                 | `modules/sessions/application/session-config.service.ts`, `SessionConfigService`     |

### Estados de saúde

| Estado         | Bloqueia envio frio | Muda pela avaliação automática                 | Evento ao entrar      |
| -------------- | ------------------- | ---------------------------------------------- | --------------------- |
| `ativa`        | não                 | sim                                            | `session.recovered`   |
| `throttled`    | não                 | sim                                            | `session.throttled`   |
| `aquecimento`  | não                 | sim                                            | `session.warming`     |
| `quarentena`   | sim, 423            | sim, salvo quarentena manual ou cooldown ativo | `session.quarantined` |
| `banida`       | sim, 423            | não                                            | `session.banned`      |
| `pausa_manual` | sim, 423            | não                                            | nenhum                |

Sessão sem linha em `session_guardrail` conta como `ativa`; a primeira leitura cria a linha.

### Avaliação automática

1. O reply-rate considera os contatos frios da sessão na janela (7 ou 30 dias). Maduro é o frio com mais de 72 h. Respondido é o maduro que recebeu mensagem do contato no mesmo chat em até 72 h, ou reação do contato (removida também conta) (`modules/observability/reply-rate.service.ts`, `computeFor`; D-028).
2. `replyRate` = respondidos / maduros; `deliveryRate` e `readRate` = entregues e lidos / frios; `scoreSaude` = 100 × (0,6 × reply + 0,25 × leitura + 0,15 × entrega), arredondado.
3. `reliable` é verdadeiro com amostra maior ou igual a Nmin (padrão 20) e sem maduro de reação ambígua (`ambiguousMature` igual a zero). Reação cujo alvo não identifica um único chat não conta como resposta nem como ausência (D-047).
4. Cada cálculo grava o snapshot da janela em `session_metrics`. Calculam e gravam: `GET /api/guardrail/:sessionId`, `GET /api/sessions/:id/health` e `GET /api/observability/reply-rate/:sessionId`. Só o primeiro avalia o estado.
5. A base é a mediana do reply-rate de 7 dias das sessões com snapshot confiável de até 24 h e amostra maior ou igual a Nmin. Com menos de 2 sessões, ou mediana zero, a base é `targetReplyRate` (padrão 0,35) (`guardrail.service.ts`, `fleetMedianReplyRate`).
6. A decisão segue esta ordem (`guardrail.service.ts`, `evaluate`):
   1. `banida` e `pausa_manual` não mudam;
   2. quarentena manual só sai por override;
   3. cooldown ativo mantém a quarentena;
   4. amostra menor que Nmin leva a `aquecimento`;
   5. maduro com reação ambígua mantém o estado atual;
   6. reply menor que base × `quarantineMult` (padrão 0,6) leva a `quarentena`;
   7. reply menor que base × `throttleMult` (padrão 0,75) leva a `throttled`;
   8. reply maior ou igual à base leva a `ativa`;
   9. entre os limiares, o estado atual se mantém.
7. A transição só é gravada com `GUARDRAIL_ENFORCE=true`. Com `false` (padrão), a avaliação calcula e devolve `applied: false`. O valor em produção não é verificável pelo código.
8. Entrar em `quarentena` grava `quarentenaDesde` e `cooldownAte` = agora + `cooldownHours` (padrão 48 h). Voltar a `ativa` limpa os dois.
9. A gravação da transição usa comparação por `eventTs`; evento mais antigo ou igual ao gravado é ignorado.
10. Os limiares (`nmin`, `throttleMult`, `quarantineMult`, `targetReplyRate`, `cooldownHours`) ficam em `guardrail_config` e são alterados por `PATCH /api/guardrail/config` (`ADMIN`); campo nulo usa o valor do ambiente (`guardrail.service.ts`, `cfg`).
11. `GET /api/guardrail/:sessionId` exige só `VIEWER` (ou chave completa). Com `GUARDRAIL_ENFORCE=true`, quem só lê pode aplicar a transição e disparar o evento; um coletor que chama essa rota periodicamente funciona como agendador (`modules/guardrail/guardrail.controller.ts`, `GuardrailController`).

### Bloqueios no envio

1. Bloqueio de frio (`canSendCold`): barra `quarentena`, `banida` e `pausa_manual`, em qualquer valor de `GUARDRAIL_ENFORCE`; emite `send.blocked` e responde 423 `SESSION_QUARANTINED` (`guardrail.service.ts`, `canSendCold`; `modules/guardrail/session-quarantined.exception.ts`).
2. O bloqueio de frio vale para envio HTTP com `cold: true`, campanha com `firstContact: true` e cada destino frio do encaminhar.
3. Restrição nativa (`canSendMessage`): com `session_guardrail.restrictionUntil` no futuro, texto, mídia, localização, enquete, reação, encaminhar e campanha respondem 423, com ou sem `cold`; presença e marcar como lida não são barradas. O prazo é lido do banco a cada envio e libera sozinho ao vencer.
4. Os sinais nativos do Baileys (erro 463, `reachoutTimeLock`, `message-capping`) gravam o prazo da restrição e emitem `session.restricted`. Sem prazo válido, vale um prazo provisório de 60 s (`guardrail.service.ts`, `recordReachoutRestriction`).
5. O sinal 463 não muda o estado de saúde nem cria cooldown.
6. Override manual (`POST /api/sessions/:id/quarantine`, `warmup`, `activate`, `pause`) exige `OPERATOR` e aplica sempre, em qualquer valor de `GUARDRAIL_ENFORCE`. O motivo gravado começa com `override manual:` (`guardrail.service.ts`, `setManualState`).

### O que é automático e o que não é

| Comportamento                                             | Automático | Como acontece                                                                                          |
| --------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| Calcular reply-rate                                       | não        | Só quando alguém chama uma das três rotas de cálculo                                                   |
| Avaliar e trocar o estado de saúde                        | não        | Só em `GET /api/guardrail/:sessionId` e só com `GUARDRAIL_ENFORCE=true`                                |
| Bloquear envio frio em quarentena, banida ou pausa manual | sim        | A cada envio frio                                                                                      |
| Bloquear envio durante restrição do WhatsApp              | sim        | A cada envio, menos presença e marcar como lida; libera no fim do prazo                                |
| Registrar restrição nativa                                | sim        | Sinais do Baileys                                                                                      |
| Passar para `banida`                                      | não        | Só por um sinal `ban` ou `restriction`, que nenhum código emite hoje                                   |
| Limitar volume em `throttled` ou `aquecimento`            | não        | `cap_atual` é só informativo                                                                           |
| Retomar campanha pausada pelo guard-rail                  | não        | Exige `resume` manual                                                                                  |
| Observar não entrega no whatsapp-web.js                   | opcional   | `UndeliveredDetectorService` roda só com `UNDELIVERED_SWEEP_MIN` maior que 0 e só escreve aviso no log |

## Proxies

| Modo                     | Comportamento                                                           |
| ------------------------ | ----------------------------------------------------------------------- |
| `NONE` ou sem atribuição | Conexão direta, permitida só quando o ambiente não exige proxy          |
| `SINGLE`                 | Um proxy fixo; ausente, desligado ou `DEAD` impede a conexão            |
| `RANGE`                  | Escolhe entre os proxies ligados das posições `rangeStart` a `rangeEnd` |
| `GLOBAL_ROUND_ROBIN`     | Escolhe entre todos os proxies ligados e não `DEAD`                     |

| Estratégia      | Escolha                                         |
| --------------- | ----------------------------------------------- |
| `STICKY`        | Índice fixo calculado pelo hash do ID da sessão |
| `ROUND_ROBIN`   | Próximo da fila, por contador no Redis          |
| `LEAST_LATENCY` | Menor `latencyMs`                               |
| `RANDOM`        | Rodízio por contador no Redis                   |

1. Todas as rotas de proxy exigem `ADMIN` (`modules/proxies/interface/proxies.controller.ts`, `ProxiesController`).
2. A escolha acontece uma vez por conexão. No Baileys, o mesmo proxy atende o WebSocket e o upload; o download de mídia recebida usa esse proxy só quando ele é `HTTP` ou `HTTPS`. Com proxy `SOCKS4` ou `SOCKS5`, a mídia recebida não é baixada: o evento `message` sai só com os metadados, sem `mediaKey` (`modules/proxies/application/proxy-resolver.service.ts`, `resolveBaileysTransport`).
3. Em `RANGE` e `GLOBAL_ROUND_ROBIN`, o proxy atual da sessão continua escolhido enquanto for elegível; a estratégia só escolhe a primeira saída ou substitui uma que perdeu elegibilidade (`proxy-resolver.service.ts`, `resolve`).
4. Proxy `UNTESTED` é utilizável; só `DEAD` e desligados ficam de fora.
5. Sem candidato válido, a conexão para em `FAILED` antes de abrir o transporte, mesmo sem exigência de proxy no ambiente.
6. Falha de autenticação ou de túnel do proxy em uso marca o proxy `DEAD`. Nos modos de rodízio, a próxima conexão escolhe outro; no `SINGLE`, não há troca.
7. O teste de saúde só marca `ALIVE` com resposta 2xx do serviço de eco; qualquer outro resultado marca `DEAD` (`modules/proxies/infrastructure/proxy-health-tester.ts`).
8. O pool é testado de novo a cada `PROXY_RETEST_INTERVAL_MIN` minutos (padrão 30; 0 desliga) (`modules/proxies/application/proxy.service.ts`).
9. `SINGLE` é exclusivo por padrão; compartilhar com outra sessão exige `allowSharedProxy: true` (D-051).
10. A importação em lote aceita `host:port`, `host:port:user:pass` e `user:pass@host:port`; usuário sem senha é recusado (`proxy.service.ts`, `bulkImport`).
11. A exclusão em lote ignora IDs repetidos e devolve os inexistentes em `notFound`. Atribuições que apontavam para o proxy excluído ficam sem proxy válido (`proxy.service.ts`, `removeMany`).
12. A sincronização com a Webshare cria os proxies novos e atualiza os existentes, com posição estável (`proxy.service.ts`, `syncWebshare`).
13. A sugestão de proxy ao recriar uma sessão lê só as atribuições carimbadas de sessões excluídas com o mesmo nome, comparado sem diferença de maiúsculas. Só atribuição `SINGLE` com proxy é carimbada; sessão que usava `RANGE` ou `GLOBAL_ROUND_ROBIN` não gera sugestão (`prisma-proxy.repository.ts`, `markReleased`, `findReleasedByName`). `PUT /api/sessions/:id/proxy` em uma atribuição carimbada zera o carimbo (`proxy.service.ts`, `suggestionFor`; D-038).
14. `GET` e `PUT /api/sessions/:id/proxy` resolvem ID ou nome de sessão existente; referência desconhecida é usada como veio.

## Grupos

1. Rotas de grupo: listar, criar (assunto de 1 a 100 caracteres e pelo menos um participante), consultar, leads, participantes (adicionar, remover, promover, rebaixar), sair, assunto, descrição (até 2000), convite (consultar e revogar), pedidos de entrada (aprovar, rejeitar), configurações (`announce`, `restrict`) e foto por URL (`modules/groups/interface/groups.controller.ts`).
2. Ler exige `VIEWER`; as demais exigem `OPERATOR`. Não há escopo: chave restrita recebe 403.
3. Leads são os participantes com telefone resolvido; `all=true` ou `all=1` inclui os sem telefone (LID anônimo). A resposta traz os totais com e sem número (`groups.controller.ts`, `leads`).
4. A foto do grupo por URL passa pela política de egress.

## Contatos e canais

1. `GET /api/sessions/:id/contacts/directory` lê `wa_contacts`, com busca e paginação até 1000 (`modules/contacts/interface/contacts.controller.ts`).
2. O diretório é alimentado pelos motores, por todas as fontes que trazem par LID e telefone e metadados; só o `ContactDirectory` escreve (`infra/directory/contact-directory.service.ts`, `ContactDirectory`).
3. `POST /api/sessions/:id/contacts/check` verifica de 1 a 50 números ao vivo no WhatsApp e devolve `exists` e o JID canônico. O Baileys faz uma consulta por número distinto do lote.
4. A cota de verificação é só observada: com `CONTACT_CHECK_MAX_PER_WINDOW` maior que 0, cada lote conta os números distintos no Redis na janela de `CONTACT_CHECK_WINDOW_SECONDS` (padrão 86400). Passar do limite gera aviso no log e `exceeded: true` na leitura, sem bloquear (`modules/contacts/application/contact-check-quota.service.ts`).
5. Foto de perfil, bloquear e desbloquear, salvar e remover contato vão direto ao motor.
6. Canais: criar (nome de 1 a 100, descrição até 2000), consultar por JID, seguir e deixar de seguir. Não há rota de listagem (`modules/channels/interface/channels.controller.ts`).
7. Canais não têm escopo de chave; ler exige `VIEWER` e as ações exigem `OPERATOR`.

## Observabilidade

### Saúde e métricas

1. `GET /health` testa PostgreSQL, Redis e escrita no S3 (teste do S3 em cache por 5 min) e mede a memória (`modules/health/health.service.ts`, `HealthService`).
2. Status `unhealthy` (HTTP 503) quando banco e Redis falham juntos; `ok` com banco e Redis no ar e memória abaixo de 90%; `degraded` nos demais casos. O S3 aparece em `checks.storage`, mas não muda o status.
3. `GET /metrics` exige o token `METRICS_TOKEN`, por `Authorization: Bearer` ou `?token=`; sem a variável, responde sempre 401 (`modules/observability/metrics.controller.ts`).
4. Métricas próprias: `wa_sessions` (por status), `wa_messages` (por direção), `gateway_process_errors_total` (erros engolidos, por tipo) e `wa_disconnects_total` (por motor e código), além das métricas padrão do Node. Os contadores ficam em cache no Redis por 10 s (`modules/observability/metrics.service.ts`).
5. Erros não tratados do processo (`uncaughtException`, `unhandledRejection`), falhas de auditoria e falhas de evento do guard-rail são registrados no log e contados em `gateway_process_errors_total`.

### Leituras de observabilidade

1. `GET /api/observability/summary` devolve o resumo da tela Logs & saúde.
2. `GET /api/observability/timeline/:sessionId` lê `wa_session_events` (1 a 200, padrão 50). Só aceita o ID: com o nome devolve lista vazia.
3. `GET /api/observability/reply-rate/:sessionId` aceita nome ou ID e `window=7` ou `30`; sem `window` devolve as duas janelas.
4. `GET /api/observability/new-recipients/:sessionId` conta os destinos individuais cujo primeiro envio observado foi nos últimos 30 dias e quantos responderam. Grupos, listas, canais e a própria conta ficam fora; LID sem vínculo é contado à parte. O resultado vale só para o histórico retido (`modules/observability/new-recipients.service.ts`).
5. `GET /api/sessions/account-inventory/snapshot` classifica as contas em `PERSONAL`, `BUSINESS` ou `UNKNOWN` pela plataforma recebida no pareamento do Baileys; whatsapp-web.js fica `UNKNOWN` (`modules/sessions/application/session-account-inventory.service.ts`).
6. O `SessionEventLogger` grava em `wa_session_events` cada `session.status` publicado, com `type` `status` ou `error` (quando o status traz erro). Status repetido não é publicado e por isso não gera linha. O tipo `proxy` aparece no comentário do schema, mas nenhum código o grava (`modules/observability/session-event.logger.ts`).

### Logs

1. O gateway escreve log pelo pino, uma linha por evento: JSON fora de desenvolvimento, texto formatado pelo pino-pretty com `NODE_ENV=development` e nada com `NODE_ENV=test`, salvo `LOG_LEVEL` definido (`bootstrap/http-logger.ts`, `httpLoggerOptions`).
2. O filtro global registra cada exceção HTTP em uma linha: 4xx como aviso e 5xx como erro com stack (`bootstrap/logging-exception.filter.ts`, `LoggingExceptionFilter`).
3. Cabeçalhos `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key` e `x-webhook-signature`, e parâmetros de query como `token` e `secret`, saem mascarados no log (`bootstrap/log-redaction.ts`).
4. Níveis de log e onde ler os logs em produção estão em [MANUTENCAO.md](MANUTENCAO.md#diagnóstico-em-produção).

### Retenção de dados

O `RetentionService` roda 2 minutos depois do boot e depois a cada `RETENTION_SWEEP_HOURS` horas (padrão 6). Valor 0 ou negativo desliga a janela correspondente (`modules/observability/retention.service.ts`).

| Dado                                    | Janela padrão            | Base da idade |
| --------------------------------------- | ------------------------ | ------------- |
| `wa_messages`                           | 90 dias                  | `createdAt`   |
| `wa_message_reactions`                  | 90 dias                  | `createdAt`   |
| `wa_pending_message_acks`               | 90 dias                  | `lastSeenAt`  |
| `wa_messages.raw` (zerado, não apagado) | 7 dias                   | `createdAt`   |
| `wa_session_events`                     | 30 dias                  | `createdAt`   |
| `wa_audit_logs`                         | 180 dias                 | `createdAt`   |
| `wa_send_intents`                       | 90 dias                  | `createdAt`   |
| `refresh_tokens` expirados              | 7 dias depois de expirar | `expiresAt`   |

1. A limpeza de refresh tokens roda no mesmo intervalo, em lotes de 500, até 20 lotes por passagem, e preserva a família inteira enquanto ela tiver um token não revogado dentro da margem (`modules/iam/application/refresh-token-purge.service.ts`; D-050).
2. Nenhuma rotina apaga `webhook_dead_letters`, `campaigns`, `campaign_recipients`, `wa_contacts`, `wa_conversation_triage`, `session_metrics` nem os arquivos de mídia no S3.
3. As variáveis de cada janela estão em [MANUTENCAO.md](MANUTENCAO.md#variáveis-de-ambiente).

## Autenticação

### Login do painel

1. `POST /api/auth/login` recebe `username` (1 a 64) e `password` (1 a 256). Credencial errada responde 401 "Credenciais inválidas". Sucesso responde 201 com `token` e `user` e grava dois cookies (`modules/iam/interface/auth.controller.ts`, `AuthController`).
2. O login tem teto próprio de 10 tentativas por minuto por IP (`bootstrap/rate-limit.ts`, `LOGIN_RATE_LIMIT`).
3. Usuário inexistente gasta o mesmo tempo de verificação de um existente. A senha é verificada com scrypt; se o custo configurado mudou, o hash é refeito no login (`modules/iam/application/auth-session.service.ts`, `login`).
4. Access token: JWT com `sub`, `username` e `role`, vida de 900 s por padrão, no cookie `token` (`httpOnly`, `sameSite: lax`, `path: /`, `secure` só em produção) (`modules/iam/application/token.service.ts`).
5. Refresh token: valor opaco `rt_<32 bytes em base64url>`, vida de 30 dias por padrão, no cookie `refresh_token` com `path: /api/auth`; o banco guarda só o SHA-512.
6. Cada login abre uma família nova de refresh (`refresh_tokens.sessionId`).
7. `POST /api/auth/refresh` troca o par de tokens. Refresh já trocado e apresentado de novo conta como reuso e revoga a família inteira. Duas abas que trocam ao mesmo tempo: a segunda recebe 401 sem revogar a família. Qualquer falha limpa os cookies e responde 401 "Sessão expirada" (`auth-session.service.ts`, `refresh`; D-009).
8. `POST /api/auth/logout` revoga a família do refresh do cookie e limpa os cookies.
9. `GET /api/auth/me` devolve `id`, `username` e `role`.
10. Refresh, logout e toda rota que recebe o JWT por cookie em `POST`, `PUT`, `PATCH` ou `DELETE` passam pela checagem de origem: com cabeçalho `Origin`, ele precisa estar em `CORS_ORIGIN` (`null` é recusado); sem `Origin` e com `Sec-Fetch-Site`, só `same-origin` e `none` passam; sem nenhum dos dois (cliente fora do navegador), passa. Recusa responde 403. Bearer e `X-Api-Key` não passam por essa checagem (`modules/iam/interface/csrf.ts`, `assertCsrfSafe`).
11. O painel renova o access token sozinho: em um 401, chama o refresh uma vez e repete o pedido uma vez; se o refresh falhar, volta ao login (`lib/api.ts`, `coreFetch`).

### Autenticação por chave de API

1. A chave tem o formato `cz_` seguido de 24 bytes aleatórios em base64url. O banco guarda o SHA-512 e o `prefix` (11 primeiros caracteres). O texto aparece uma vez, na criação (`modules/iam/application/api-key.service.ts`, `ApiKeyService`).
2. A chave vai no cabeçalho `X-Api-Key`. Chave inexistente ou revogada responde 401. Cada uso atualiza `lastUsedAt`.
3. `ApiKeyAuthGuard` aceita `X-Api-Key` ou o JWT do painel (Bearer ou cookie, com a checagem de origem) (`modules/iam/interface/api-key-auth.guard.ts`).
4. Criar, listar e revogar chaves exige login do painel com `ADMIN`. Na criação, `name` tem 1 a 60 caracteres; `preset` e `scopes` juntos respondem 400, `scopes` vazio responde 400 e escopo fora do catálogo responde 400. Sem nenhum dos dois, a chave nasce sem escopo, como a completa (`modules/iam/interface/api-keys.controller.ts`; `modules/iam/domain/api-key-scope.ts`, `scopesForCreate`).
5. A variável de ambiente `API_KEY` não é lida em tempo de execução: as chaves válidas são só as de `wa_api_keys`.

### Outras credenciais

1. `/metrics`: token de ambiente, descrito em [Saúde e métricas](#saúde-e-métricas).
2. Link de conexão: token no cabeçalho `Authorization: Bearer`, descrito em [Link público de conexão](#link-público-de-conexão).
3. SSE: JWT por cookie ou `?token=`, descrito em [Módulo events](#módulo-events).
4. Limite global: `RATE_LIMIT_MAX` requisições por minuto por IP (padrão 600; 0 desliga todos os tetos, inclusive o do login), em todas as rotas menos `GET /health` (`bootstrap/rate-limit.ts`, `registerRateLimit`).

## Licença e marca

Licença (`modules/iam/application/license.service.ts`, `LicenseService`; `modules/iam/domain/license.ts`):

1. O token tem o formato `CZL1.<claims>.<assinatura Ed25519>`; a chave pública fica no código (`modules/iam/domain/license-key.ts`).
2. As claims trazem `licenseId`, `customer`, `maxSeats`, `maxSessions`, `features`, `iat` e `exp` (nulo = perpétua).
3. Sem licença válida vale o modo comunidade, com os limites `MAX_SEATS` e `MAX_SESSIONS` do ambiente (padrão 1 e 1).
4. A licença vem de `wa_licenses` ou, sem linha no banco, da variável `LICENSE_KEY`.
5. Instalar, ver e remover a licença exige login do painel com `OWNER`. Token inválido responde 400 e não é gravado.
6. `maxSessions` limita a criação de sessões; `maxSeats` limita a criação de usuários.

Marca (`modules/iam/interface/branding.controller.ts`; `modules/iam/domain/branding.ts`):

1. `GET /api/branding` é público: a tela de login precisa da marca antes do login.
2. Editar exige `OWNER`: `productName` com 1 a 60 caracteres, `primaryColor` no formato `#rrggbb`, `logoUrl` e `faviconUrl` opcionais (URL até 2000).
3. Padrão: nome "WhatsApp Gateway", cor `#10b981`, sem logo e sem favicon.
4. O painel troca o título da aba, o favicon e os tons de destaque pela marca (`lib/branding.tsx`, `BrandingProvider`).

## Auditoria

1. O `AuditInterceptor` é global e registra as requisições `POST`, `PUT`, `PATCH` ou `DELETE` em `/api/*` que passam pelos guards da rota, menos as rotas com `/messages` (`modules/iam/interface/audit.interceptor.ts`, `shouldAudit`). No NestJS os guards rodam antes dos interceptors: pedido recusado por guard (401 de chave ou token inválido, 403 de papel, de escopo ou de origem) não entra na trilha, nem pedido barrado pelo limite de requisições (429), que roda antes do NestJS. Tentativa de login errada entra, porque o login não tem guard.
2. A decisão usa a rota resolvida pelo Fastify, não a URL crua; a coluna `path` guarda a URL como veio, sem query.
3. Cada linha guarda ator, método, caminho, status HTTP e IP em `wa_audit_logs`.
4. Ator: `<username> (<papel>)` para login do painel, `key:<nome>` para chave de API, `link:<id> (de <quem criou>)` para o link de conexão, `login:<username>` em tentativa de login, `anônimo` nos demais casos.
5. A gravação não bloqueia a requisição; falha vai ao log e soma em `gateway_process_errors_total{kind="audit_write"}`.
6. `GET /api/audit` exige login do painel com `ADMIN` e pagina com `limit` (1 a 500, padrão 100) e `offset`.
7. A trilha é apagada depois de 180 dias por padrão (ver [Retenção de dados](#retenção-de-dados)).

## Arquivos e mídia

1. O sistema recebe arquivo em três pontos: upload de mídia para envio (multipart, um arquivo, limite de 100 MB no parser), mídia por URL (baixada com teto de 64 MB) e mídia de campanha por URL.
2. Fotos de perfil e de grupo por URL também são baixadas pelo gateway.
3. Todo download por URL passa pela política de egress: bloqueia endereços privados, de loopback e de metadados, salvo liberação no ambiente (`shared-kernel/safe-fetch.ts`, `safeFetch`, `fetchImageByUrl`).
4. Mídia recebida e enviada fica no bucket S3 configurado, com a chave `media/<sessionId>/<keyId>.<ext>`.
5. A API entrega a mídia por URL pré-assinada no evento e por `GET /api/sessions/:id/messages/:msgId/media`.
6. O histórico sincronizado pelo whatsapp-web.js não traz arquivo de mídia.

## Exclusões

1. Excluir sessão, usuário, webhook, proxy e campanha é físico: a linha é apagada e não existe lixeira nem restauração.
2. Excluir sessão exige `ADMIN` e apaga em cascata os dados da sessão (ver [Regras do banco](#regras-do-banco)).
3. Excluir usuário exige `OWNER` e não pode remover o último `OWNER`.
4. Excluir webhook não apaga as dead-letters dele; a reentrega pula webhook removido.
5. Excluir proxy deixa as atribuições que apontavam para ele sem proxy válido.
6. Revogar chave de API grava `revokedAt`; a linha continua no banco.

## Configurações globais

| Configuração                               | Onde fica                               | Quem altera                                | Padrão                                                                 |
| ------------------------------------------ | --------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| Limiares do guard-rail                     | `guardrail_config`                      | `ADMIN`, por `PATCH /api/guardrail/config` | valores do ambiente; ver [Avaliação automática](#avaliação-automática) |
| Ligar a aplicação automática do guard-rail | variável `GUARDRAIL_ENFORCE`            | deploy                                     | `false`                                                                |
| Marca                                      | `wa_branding`                           | `OWNER`                                    | ver [Licença e marca](#licença-e-marca)                                |
| Licença                                    | `wa_licenses` ou variável `LICENSE_KEY` | `OWNER`                                    | modo comunidade                                                        |
| Configuração de envio por sessão           | `session_config`                        | `OPERATOR`                                 | ver [Tabelas](#tabelas)                                                |
| Atribuição de proxy por sessão             | `session_proxy_assignments`             | `ADMIN`                                    | sem atribuição                                                         |

As demais configurações técnicas vêm de variáveis de ambiente. As declaradas em `bootstrap/config.ts` são validadas no boot, e valor inválido derruba o boot. As de retenção, limite de requisições, métricas, novo teste de proxy, repasse de eventos entre réplicas e nível do log HTTP são lidas direto do ambiente, sem validação: valor inválido desliga a função ou vale o padrão. A lista está em [MANUTENCAO.md](MANUTENCAO.md#variáveis-de-ambiente).

## Segurança funcional

1. Toda rota de `/api` passa por autenticação, salvo `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` (por cookie), `GET /api/branding` e as duas rotas de `/api/public/connect` (por token do link).
2. O papel e o escopo são conferidos no gateway; o painel esconder um cartão não é controle de acesso.
3. O CORS libera só as origens de `CORS_ORIGIN`, com credenciais, e os cabeçalhos `Content-Type` e `Authorization`; `X-Api-Key` não está na lista (`main.ts`).
4. O helmet roda sem política de conteúdo (CSP) (`main.ts`).
5. A política de egress protege contra chamadas a endereços internos em webhooks, mídia por URL, fotos e mídia de campanha.
6. Segredos de usuário, chave de API, refresh e link ficam só como hash; segredo de webhook, senha de proxy e credenciais de WhatsApp ficam em texto no banco.
7. Logs mascaram cabeçalhos e parâmetros sensíveis.
8. Cuidados de operação e de segredos estão em [MANUTENCAO.md](MANUTENCAO.md#cuidados-de-segurança).

## Telas do painel

### Lista de telas

O painel tem 18 rotas em `App.tsx`, mais o curinga `*`, que volta para `/`. Não há menu lateral: o menu é a grade de cartões da tela inicial. Toda tela interna tem o link "←" para `/` e o botão "Sair". O visual de cada tela segue [DESIGN.md](DESIGN.md).

| Rota           | Nome que o usuário vê            | O que permite                                                                                                                                                                  | Cartão no menu                    | Papel que o gateway exige                                          |
| -------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------ |
| `/login`       | Entrar no painel                 | Entrar com usuário e senha                                                                                                                                                     | não                               | público                                                            |
| `/conectar`    | Conectar WhatsApp                | Pessoa de fora lê o QR pelo link, pede QR novo e acompanha a conexão                                                                                                           | não                               | token do link                                                      |
| `/`            | `<produto> · painel`             | Cartões do menu e cartão "Saúde do sistema" (status, PostgreSQL, Redis, uptime)                                                                                                | não                               | login                                                              |
| `/sessions`    | Sessões · WhatsApp               | Criar sessão (motor e proxy), iniciar, parar, reiniciar, deslogar, excluir, ver QR, código de pareamento, novo QR, renomear, filtrar, ordenar, gerar e revogar link de conexão | Sessões                           | ler `VIEWER`; operar `OPERATOR`; criar, renomear e excluir `ADMIN` |
| `/atendimento` | Atendimento · todos os aparelhos | Caixa única de todas as sessões, filtros por cor, marcar "não preciso responder", ver a conversa, responder texto, encaminhar                                                  | Atendimento                       | ler `VIEWER`; responder e triar `OPERATOR`                         |
| `/inbox`       | Inbox · mensagens                | Conversas de uma sessão conectada, enviar texto e mídia, ver mídia, encaminhar                                                                                                 | Inbox                             | ler `VIEWER`; enviar `OPERATOR`                                    |
| `/monitor`     | Event Monitor · tempo real       | Ver os 200 eventos mais recentes do SSE, com filtro de texto                                                                                                                   | Event Monitor                     | login                                                              |
| `/webhooks`    | Webhooks · integrações           | Criar, ativar, desativar, testar e remover webhooks                                                                                                                            | Webhooks                          | `ADMIN`                                                            |
| `/api-keys`    | API keys · integrações           | Criar chave com preset ("Atendimento / IA", "Somente leitura", "Completo"), listar e revogar                                                                                   | API keys                          | `ADMIN`                                                            |
| `/users`       | Usuários · equipe                | Criar usuário, mudar papel, redefinir senha, remover                                                                                                                           | Usuários, só para `OWNER`         | `OWNER`                                                            |
| `/license`     | Licença · licenciamento          | Ver status, instalar e remover licença                                                                                                                                         | Licença, só para `OWNER`          | `OWNER`                                                            |
| `/branding`    | Marca · white-label              | Editar nome do produto, cor, logo e favicon                                                                                                                                    | Marca, só para `OWNER`            | `OWNER`                                                            |
| `/audit`       | Auditoria · quem fez o quê       | Tabela paginada com quando, ator, ação, status e IP                                                                                                                            | Auditoria, para `OWNER` e `ADMIN` | `ADMIN`                                                            |
| `/proxies`     | Proxies · pool & rotação         | Criar, importar em lote, excluir em lote, ativar, desativar, testar um ou todos, sincronizar Webshare, atribuir por sessão                                                     | Proxies                           | `ADMIN`                                                            |
| `/groups`      | Grupos · gestão                  | Listar, criar, participantes, gerar e revogar convite, sair                                                                                                                    | Grupos                            | ler `VIEWER`; agir `OPERATOR`                                      |
| `/contacts`    | Contatos · verificar & canais    | Verificar números, diretório, foto de perfil, bloquear, criar, seguir e deixar de seguir canal                                                                                 | Contatos                          | ler `VIEWER`; agir `OPERATOR`                                      |
| `/campaigns`   | Campanhas · disparo + anti-ban   | Criar, iniciar, pausar, retomar, cancelar e remover campanha; acompanhar o progresso                                                                                           | Campanhas                         | ler `VIEWER`; agir `OPERATOR`                                      |
| `/health`      | Logs & saúde · observability     | Saúde, métricas (memória, uptime, sessões por status) e linha do tempo por sessão                                                                                              | Logs & saúde                      | login                                                              |

O painel não tem tela para: estado e override do guard-rail, configuração de envio por sessão, presença, perfil da conta, dead-letters de webhook, busca e sincronização de mensagens, reação, cota de verificação, inventário de contas; leads, assunto, descrição, foto, configurações e pedidos de entrada de grupo; envio de localização, enquete e mídia por URL; salvar e remover contato; teto diário, agendamento e lista de destinatários de campanha; reply-rate, destinatários novos e saúde por sessão. Essas funções existem só na API.

### Regras do painel

1. Toda rota, menos `/login` e `/conectar`, exige usuário logado; sem login, o painel manda para `/login` (`App.tsx`, `Protected`).
2. Os cartões de Usuários, Licença, Marca e Auditoria somem para quem não tem o papel, mas as rotas só exigem login no painel; quem nega a ação é o gateway, com 403 (`routes/Dashboard.tsx`).
3. O painel descobre a sessão por `GET /api/auth/me` e usa cookie `httpOnly`; o código do navegador não vê o token (`lib/auth.tsx`, `AuthProvider`).
4. A página `/conectar` lê o token do fragmento `#`, apaga o fragmento da barra de endereço e não chama `/api/auth/me` (`lib/connect-path.ts`, `isPublicPath`).
5. Sair chama `POST /api/auth/logout`, limpa o cache de mídia e os links de conexão lembrados (`lib/auth.tsx`, `signOut`).
6. Intervalos de leitura periódica: tela inicial 5 s; Logs & saúde 5 s; Inbox 5 s na lista e 2,5 s na conversa aberta; Sessões 3 s na lista e 2 s no QR; Campanhas 3 s; Atendimento 15 s e 20 s.
7. Event Monitor e Atendimento recebem eventos ao vivo pelo SSE. O Atendimento reconecta sozinho com espera de 1 s a 30 s e relê os dados depois de cair, porque o SSE não reenvia o perdido (`lib/use-live-stream.ts`, `useLiveStream`).
8. O Atendimento relê a lista de conversas 800 ms depois de um evento novo. Ao vivo, o painel trata só `message`, `message.ack` e `message.reaction` (`lib/live-events.ts`).
9. Filtro da tela de Sessões: por nome (sem diferença de acento e caixa), por status ("Desconectadas" = tudo que não está Conectado) e por número, com ou sem +55 e com ou sem o 9º dígito, procurando no número conectado, no último número conectado e no número informado na criação. O filtro fica na URL (`?nome=&status=&numero=`) (`lib/session-filter.ts`).
10. Ordenação da tela de Sessões pelos cabeçalhos Nome, Status, Número e Engine: clique na mesma coluna alterna crescente, decrescente e ordem original. Usa comparação `pt-BR` sem diferença de acento e com números em ordem natural; Status ordena pelo rótulo exibido; sessão sem número fica sempre no fim. A ordenação fica na URL (`?ordem=` e `?direcao=`) (`lib/session-sort.ts`).
11. Renomear a sessão acontece na própria linha da tabela, com as mesmas regras de nome do gateway; o painel confere a duplicidade contra a lista completa, não a filtrada (`lib/session-rename.ts`).
12. O diálogo de encaminhar mostra as conversas da mesma sessão, nunca envia `cold` e usa a chave `painel-fwd-<uuid>` por clique; repetir o mesmo conjunto de destinos usa a mesma chave (`lib/forward.ts`, `newForwardKey`).
13. A mídia das conversas é baixada pelo gateway como arquivo e guardada em cache por mensagem, não pela URL pré-assinada (`lib/api.ts`, `requestBlob`).
14. Se um pedaço do painel falha ao carregar depois de uma atualização, a página recarrega uma vez sozinha (`lib/error-boundary.tsx`).

## Regras transversais e invariantes

1. A API pública `/api` não muda de forma incompatível: campo novo entra como opcional e o tipo em `packages/contracts` muda no mesmo commit. O node n8n publicado consome o contrato atual.
2. jobId do BullMQ nunca contém `:`. Os jobIds são `<envelope>-<webhook>`, `dlq-redeliver-<id>` e `campaign-<id>-e<época>-<destinatário>` (`modules/webhooks/application/webhook-dispatcher.service.ts`; `modules/webhooks/infrastructure/webhook-queue.ts`; `modules/campaigns/application/campaign.service.ts`).
3. Todo evento de motor passa por `deps.onEvent` e pelo `SessionManager`; o motor nunca publica no barramento direto.
4. O status da sessão é gravado antes da checagem de repetição do `session.status`; só a publicação é deduplicada.
5. Encerrar o processo nunca grava status de sessão.
6. O envio não consulta a rede para resolver o destino: não há `onWhatsApp` no envio, na campanha nem no pareamento. A consulta existe só em `POST .../contacts/check`.
7. O campo `raw` nunca sai pelo webhook, pelo SSE nem pelo fan-out.
8. A idempotência em duas camadas (intenção de envio e índice único de `wa_messages`) vale só no envio HTTP; a campanha usa o índice único e a reserva de destinatário.
9. Efeito que roda sem esperar resposta (gravação de mensagem, enfileiramento de webhook, evento do guard-rail, dead-letter, linha do tempo, mídia recebida, diretório) sempre registra a falha no log.
10. A sessão na URL aceita nome ou ID nas rotas que usam `SessionRefPipe`, nas rotas do guard-rail, em `reply-rate`, `new-recipients` e `/proxy`. Não aceita nome em `timeline` nem no `sessionId` de campanha.
11. QR, código de pareamento e lista de webhooks ficam na memória de cada processo.
12. A estrutura do banco só muda por migration nova; migration aplicada não é editada.
13. Atribuições de proxy carimbadas de sessões excluídas nunca são apagadas por rotina.

## Limites conhecidos

O que o código não faz hoje, no commit indicado no cabeçalho:

1. A avaliação do guard-rail não tem agendador: só roda quando alguém chama `GET /api/guardrail/:sessionId`.
2. A passagem automática para `banida` não acontece: nenhum código emite o sinal `ban` ou `restriction`.
3. `throttled` e `aquecimento` não limitam o volume; `cap_atual` é só informativo.
4. `modo`, `janelaInicio`, `janelaFim`, `regiaoDdd` e `device` de `session_config` são gravados e devolvidos, mas nenhum envio os aplica.
5. O observador de não entrega do whatsapp-web.js só escreve no log; não muda estado nem bloqueia.
6. O barramento de eventos é só em memória: um evento perdido entre o barramento, a gravação e o enfileiramento do webhook não é recuperado (P-034).
7. O SSE recusa chave de API; um integrador com `X-Api-Key` não recebe eventos ao vivo.
8. Navegador em outra origem não consegue enviar `X-Api-Key`, porque o CORS não libera esse cabeçalho.
9. `GET /api/observability/timeline/:sessionId` com o nome da sessão devolve lista vazia, sem erro.
10. `POST .../presence` e `POST .../messages/:msgId/read` respondem 500 quando a sessão não está `WORKING` (P-122).
11. O 9º dígito de número brasileiro não é corrigido no envio; número móvel grafado sem o 9 pode não ser entregue (P-023).
12. A lista de webhooks, os limiares do guard-rail e a licença ficam em cache por processo: alteração feita em uma réplica só chega às outras no próximo boot delas (`webhook-dispatcher.service.ts`, `refresh`; `guardrail.service.ts`, `cfg`; `license.service.ts`, `reload`).
13. Numa réplica que não é dona da sessão, `GET /api/sessions/:id/qr` devolve `qr` nulo.
14. A expiração da licença só é conferida quando a licença é carregada (boot, instalação ou remoção); `features` da licença não liga nem desliga nada.
15. O limite de sessões da licença só é conferido na criação; o limite de assentos só na criação de usuário.
16. A retenção não cobre dead-letters, campanhas, contatos, triagem, snapshots de métricas nem a mídia no S3 (P-036, P-046).
17. `wa_messages` aceita a mesma mensagem duas vezes se dois processos atenderem a mesma sessão ao mesmo tempo.
18. O cadastro de webhook aceita qualquer nome em `events`; nome que não existe nunca casa. A constante `WEBHOOK_EVENTS` de `packages/contracts` lista `*` e só 6 dos 15 eventos da tabela [Eventos emitidos](#eventos-emitidos). A tela Webhooks oferece só essas opções: para ouvir um evento do guard-rail sem ouvir todos, o cadastro tem de ser feito pela API (`routes/Webhooks.tsx`).
19. Alguns tipos de `packages/contracts` não batem com a resposta real: `EventEnvelope` sem `sessionId`, `SendTextResponse` sem `deduped`, `SendTextRequest` sem `cold` e `idempotencyKey`.
20. O nome do contato não chega no evento ao vivo da caixa única; aparece na próxima leitura da lista (P-044).
21. O Baileys não sincroniza histórico nem gere arquivar, fixar, silenciar ou não lida (501).
22. No Baileys, depois que a retenção zera o `raw` (7 dias, por padrão), só mensagem de texto pode ser encaminhada; mídia e os demais tipos são recusados com 400.
23. `GET /health` não muda de status quando só o S3 falha.
24. O limite global de requisições também conta as chamadas a `/metrics`.
25. A auditoria não registra pedidos recusados com 401 ou 403 por guard nem com 429 pelo limite de requisições (P-036).
26. `POST /api/campaigns/:id/pause` aceita campanha em qualquer estado, e `cancel` regrava `CANCELLED` e `finishedAt` até em campanha `DONE`. Pausar e retomar uma campanha `DONE` ou `CANCELLED` deixa a campanha em `RUNNING` sem destinatário pendente, e ela não volta a `DONE`, porque o recálculo só roda ao fim de um job (`campaign.service.ts`, `pause`, `resume`, `cancel`; `campaign.repository.ts`, `refreshCounts`). Achado em leitura de código, sem reprodução.
27. `GET /api/campaigns/:id/recipients` devolve só os 500 primeiros destinatários, sem paginação, embora a campanha aceite até 100000 (`campaign.repository.ts`, `listRecipients`).
28. Não existe rota para editar webhook: mudar URL, eventos ou segredo exige apagar e criar de novo; só existem ligar e desligar (`webhooks.controller.ts`).
29. O Event Monitor não tem reconexão própria: depende da reconexão nativa do `EventSource` do navegador, que desiste quando a nova conexão recebe resposta diferente de 200; aí é preciso recarregar a tela (`routes/Monitor.tsx`).
30. `GET /api/sessions/:id/messages/:msgId/media` devolve o arquivo inteiro: a rota não atende pedido parcial (cabeçalho `Range`, resposta 206), então áudio e vídeo não permitem avançar sem baixar tudo. Vive em `MessagesController.downloadMedia`.

## Construção aceite e pendências

As seções do modelo de FSD do curso que só fazem sentido antes de construir ficam em outros documentos:

| Seção do modelo                                                  | Onde está                                                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Organização da implementação e ordem de construção               | [PLANO.md](PLANO.md)                                                                                       |
| Pontos pendentes e decisões futuras                              | [PLANO.md](PLANO.md#fases-pendentes) e [STATUS.md](STATUS.md#o-que-depende-do-dono)                        |
| Critérios de aceitação técnica (testes, tipos, fronteiras, lint) | [MANUTENCAO.md](MANUTENCAO.md#como-testar-alterações)                                                      |
| Stack, ambientes e deploy                                        | [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes) e [MANUTENCAO.md](MANUTENCAO.md#deploy-e-volta-de-versão) |
