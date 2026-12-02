# Manutenção do ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem mantém o código, pessoa ou IA. Responde: como o sistema está montado, como rodar, testar, publicar e voltar uma versão, e o que não pode quebrar. Regras de funcionamento ficam no [FSD](FSD.md), contrato da API no [INTEGRACAO](INTEGRACAO.md), motivos das escolhas no [DECISOES_TECNICAS](DECISOES_TECNICAS.md) e incidentes no [ERROS](ERROS.md).

## Visão geral

O ConexoZenvo é um gateway de WhatsApp self-hosted e multi-sessão, em produção como produto comercial. Atende dois públicos: integradores, que usam a API REST com chave `X-Api-Key`, recebem webhooks assinados e usam o node n8n `n8n-nodes-conexozenvo-gateway` (publicado no npm; versão não verificada neste repositório), e operadores, que usam o painel web. O que o sistema faz, tela por tela e regra por regra, está no [FSD](FSD.md); objetivo e público, no [PRD](PRD.md).

O repositório é um monorepo npm com três blocos:

| Bloco     | Pasta                | O que é                                                                                                                    |
| --------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Gateway   | `apps/gateway`       | API NestJS sobre Fastify, motores de WhatsApp (Baileys e whatsapp-web.js), filas BullMQ e acesso ao PostgreSQL, Redis e S3 |
| Painel    | `apps/dashboard`     | SPA React servida por nginx; fala só com o gateway                                                                         |
| Contratos | `packages/contracts` | Tipos TypeScript compartilhados entre gateway e painel (pacote privado, não publicado)                                     |

Como os blocos se falam:

```mermaid
graph LR
  painel[Painel React] -- HTTP /api com cookie e SSE --> gw[Gateway NestJS]
  integ[Integradores e node n8n] -- HTTP /api com X-Api-Key --> gw
  gw -- webhook assinado HMAC SHA-512 --> integ
  gw -- um motor por sessão, direto ou por proxy --> wa[WhatsApp]
  gw --> pg[(PostgreSQL)]
  gw --> rd[(Redis: filas e eventos)]
  gw --> s3[(Storage S3: mídia)]
```

Todo evento do WhatsApp segue um caminho só: o motor da sessão chama `deps.onEvent`, o `SessionManager` monta o envelope e publica no `EventBus` (tópico `wa.event`, em memória), e os assinantes gravam mensagens, registram a linha do tempo, enfileiram webhooks, alimentam o SSE do painel e repassam o evento às outras réplicas pelo canal Redis `wa:events`.

## Stack e ambientes

### Versões

Versões do `package-lock.json`, dos manifestos, dos Dockerfiles e do `docker-compose.yml` em 02/12/2026. O porquê de cada escolha está no [DECISOES_TECNICAS](DECISOES_TECNICAS.md).

| Item                                                      | Versão                                                                                                              | Onde está fixada                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Node exigido                                              | `>=22.22.0` na raiz; `>=22.12.0` no gateway                                                                         | `package.json`; `apps/gateway/package.json`                                                                            |
| Node de desenvolvimento                                   | 26                                                                                                                  | `.nvmrc`                                                                                                               |
| Node das imagens e do CI                                  | 26.13.1                                                                                                             | `apps/gateway/Dockerfile`; `apps/dashboard/Dockerfile`; `.github/workflows/ci.yml`                                     |
| npm                                                       | não definido no projeto                                                                                             | nenhum arquivo fixa a versão                                                                                           |
| TypeScript                                                | 5.9.3 (override fixo)                                                                                               | `package.json`, campo `overrides`                                                                                      |
| NestJS (`@nestjs/core`, `common`, `platform-fastify`)     | 12.6.3                                                                                                              | `apps/gateway/package.json`                                                                                            |
| `@nestjs/cli`                                             | 11.0.24                                                                                                             | `package-lock.json`                                                                                                    |
| Fastify                                                   | 5.12.8                                                                                                              | `apps/gateway/package.json`                                                                                            |
| Prisma (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) | 7.10.1                                                                                                              | `package-lock.json`                                                                                                    |
| pg                                                        | 8.23.1                                                                                                              | `package-lock.json`                                                                                                    |
| BullMQ                                                    | 6.7.10                                                                                                              | `apps/gateway/package.json`                                                                                            |
| ioredis                                                   | 5.11.1                                                                                                              | `package-lock.json`                                                                                                    |
| Baileys (`@whiskeysockets/baileys`)                       | 7.0.0-rc14, com patch                                                                                               | `package-lock.json` (faixa `^7.0.0-rc14` no `apps/gateway/package.json`); `allowScripts`; `patches/`                   |
| whatsapp-web.js                                           | 1.34.8, com patch                                                                                                   | `apps/gateway/package.json`; `patches/`                                                                                |
| puppeteer (dependência do whatsapp-web.js)                | 24.38.0, script de instalação negado                                                                                | `package.json`, campo `allowScripts`                                                                                   |
| zod (gateway)                                             | 3.25.76                                                                                                             | `package-lock.json`                                                                                                    |
| pino / nestjs-pino                                        | 10.4.0 / 5.3.2                                                                                                      | `package-lock.json`                                                                                                    |
| React / react-dom                                         | 19.3.1                                                                                                              | `package-lock.json`                                                                                                    |
| React Router (`react-router`)                             | 8.5.3                                                                                                               | `package-lock.json` (faixa `^8.5.3` no `apps/dashboard/package.json`)                                                  |
| Vite                                                      | 8.4.0                                                                                                               | `package-lock.json`                                                                                                    |
| Tailwind CSS                                              | 4.3.5                                                                                                               | `package-lock.json`                                                                                                    |
| Vitest                                                    | 5.1.2                                                                                                               | `apps/gateway/package.json` e `apps/dashboard/package.json` (`vitest`); `package.json` da raiz (`@vitest/coverage-v8`) |
| ESLint / Prettier / dependency-cruiser                    | 10.16.0 / 3.10.1 / 18.9.0                                                                                           | `package-lock.json`                                                                                                    |
| PostgreSQL local e CI                                     | `postgres:18.7-trixie` por digest                                                                                   | `docker-compose.yml`                                                                                                   |
| Redis local e CI                                          | `redis:7.4.12-alpine` por digest                                                                                    | `docker-compose.yml`                                                                                                   |
| MinIO local e CI                                          | `pgsty/minio:RELEASE.2026-08-04T00-00-00Z`                                                                          | `docker-compose.yml`                                                                                                   |
| Imagem do painel                                          | `nginx:1.30.8-alpine` por digest                                                                                    | `apps/dashboard/Dockerfile`                                                                                            |
| Chromium da imagem do gateway                             | o do Debian bookworm no momento do build (sem versão fixa)                                                          | `apps/gateway/Dockerfile`                                                                                              |
| PostgreSQL e Redis de produção                            | major 18 no PostgreSQL segundo comentário do `docker-compose.yml`; minor e versão do Redis não definidas no projeto | diagnóstico pendente no bloqueio B-007 ([STATUS](STATUS.md#o-que-depende-do-dono))                                     |

### Ambientes

| Ambiente              | Onde roda                                                                                                                           | Como sobe                                                               | Observação                                                                                                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desenvolvimento local | máquina de quem mantém (macOS direto; Windows dentro do WSL Ubuntu)                                                                 | `npm run infra:up` e `npm run dev`                                      | PostgreSQL na porta 5436, Redis na 6382, MinIO na 9000 (console 9001), gateway na 3000, painel na 5173                                                                                                                                          |
| CI                    | GitHub Actions, `ubuntu-24.04`                                                                                                      | `.github/workflows/ci.yml` a cada push na `main` e em todo pull request | valida; não publica imagem nem faz deploy                                                                                                                                                                                                       |
| Produção              | um servidor com Dokploy (Docker Swarm): um app para o gateway e um para o painel, cada um construído a partir do próprio Dockerfile | deploy manual pelo dono (D-027)                                         | 1 réplica do gateway; PostgreSQL e Redis no próprio Dokploy, segundo os guias antigos (não verificável pelo código); mídia num MinIO community no próprio servidor, segundo o registro do bloqueio B-006 de 23/09/2026 (não verificado ao vivo) |
| Homologação           | não existe                                                                                                                          | não se aplica                                                           | qualquer teste "em produção" acontece na frota real de sessões                                                                                                                                                                                  |

Domínios de produção, segundo o `CLAUDE.md`: `conexozenvo.com` (painel) e `api.conexozenvo.com` (API). O mesmo servidor também responde em `api.conexozenvo.cloud` (informado pelo dono em 31/08/2026). O código não define domínio.

Estado da produção: o último deploy documentado é o commit `768fb26`, de 15/09/2026, não verificado ao vivo. Tudo o que entrou na `main` depois aguarda deploy manual. O quadro atualizado está em [STATUS](STATUS.md#produção-e-código). A frota está 100% no motor Baileys desde 23/09/2026, segundo o dono (o código não permite verificar); o motor whatsapp-web.js continua suportado.

## Como rodar localmente

### Pré-requisitos

- Node 26 (`.nvmrc`). O CI e as imagens usam 26.13.1.
- npm recente: a instalação usa `--strict-allow-scripts`, que depende da política `allowScripts` do npm. O npm 11.12.1 não comprovou essa política em 29/09/2026; o CI usa o npm que acompanha o Node 26.13.1.
- Docker com Docker Compose, para PostgreSQL, Redis e MinIO.
- Na máquina Windows, todos os comandos rodam dentro do WSL (Ubuntu), na raiz do repositório. De fora do WSL, o formato é `wsl.exe -d Ubuntu -u <usuário-do-wsl> -- bash -lc 'cd <pasta-do-repositório> && <comando>'`. No macOS, rodam direto na raiz do repositório.

### Passos

1. Instale as dependências. O `postinstall` aplica os dois patches de `patches/` e falha se algum não aplicar.

   ```bash
   # origem: .github/workflows/ci.yml e apps/gateway/Dockerfile
   npm ci --strict-allow-scripts
   ```

2. Suba a infraestrutura local (PostgreSQL, Redis e MinIO, projeto Compose `whatsapp-gateway-dev`).

   ```bash
   # origem: package.json da raiz, script infra:up (docker compose up -d)
   npm run infra:up
   ```

3. Crie os arquivos de ambiente. Os exemplos já apontam para a infra local. O gateway lê `apps/gateway/.env` porque o processo roda com a pasta `apps/gateway` como diretório atual.

   ```bash
   cp apps/gateway/env.example apps/gateway/.env
   cp apps/dashboard/env.example apps/dashboard/.env
   ```

4. Gere o client do Prisma em `apps/gateway/src/generated/prisma` (pasta ignorada pelo Git). Antes disso, o editor acusa erro nos imports gerados.

   ```bash
   # origem: package.json da raiz, script gateway:generate (prisma generate)
   npm run gateway:generate
   ```

5. Aplique as migrations no banco novo. Use `prisma migrate deploy`, o mesmo comando do CI (passo "Migrations") e do `apps/gateway/docker-entrypoint.sh`. Não use `npm run gateway:migrate`: ele roda `prisma migrate dev`, que pede reset do banco quando o histórico diverge (ver [O que não fazer](#o-que-não-fazer)).

   ```bash
   # origem: apps/gateway/package.json, script prisma:deploy (prisma migrate deploy)
   npm run prisma:deploy -w apps/gateway
   ```

6. Suba gateway (porta 3000, modo watch) e painel (porta 5173) juntos. No WSL, prefira `bash scripts/dev.sh`, que força o Node do `.nvmrc` antes de chamar `npm run dev`.

   ```bash
   # origem: package.json da raiz, script dev (concurrently gateway:dev + dashboard:dev)
   npm run dev
   ```

7. Confira o gateway. A resposta deve ter `"status":"ok"` e `checks.database`, `checks.redis` e `checks.storage` verdadeiros. No primeiro boot o gateway cria o bucket `wa-media` no MinIO (`MediaStorage`, em `apps/gateway/src/infra/storage/media-storage.service.ts`).

   ```bash
   curl http://localhost:3000/health
   ```

8. Abra `http://localhost:5173` e entre com `DASHBOARD_USERNAME` (padrão `admin`) e `DASHBOARD_PASSWORD`, lidos de `apps/gateway/.env`. Esse usuário OWNER só é criado no primeiro boot, quando a tabela `users` está vazia (`AdminSeeder`, em `apps/gateway/src/modules/iam/infrastructure/admin-seeder.ts`).

Avisos:

- O `npm run dev` roda o gateway com `nest start --watch`, que recompila e reinicia o processo a cada arquivo `.ts` salvo. Com uma sessão WhatsApp real conectada, a rajada de reinícios dessincroniza ou derruba a sessão. Para trabalho com sessão real: pare a stack, edite em lote e suba uma vez no fim.
- Nunca rode `nest build` (ou `npm run gateway:build`) com o watch ligado: os dois escrevem em `apps/gateway/dist` e corrompem o build. Para checar tipos sem tocar no `dist`, use o typecheck de [Como testar alterações](#como-testar-alterações).
- Ao subir, o gateway reconecta, uma por vez, as sessões do banco local com `autostart` ligado e status WORKING, STARTING, SCAN_QR_CODE, PAIRING_CODE ou DEGRADED. Se o banco local tiver sessões pareadas com números reais, elas voltam a conectar.

## Mapa de pastas

### Pastas da raiz

| Pasta ou arquivo                                                                 | O que guarda                                                                                                       | Quando mexer                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/gateway/`                                                                  | API, motores, filas, schema do banco, testes e2e, Dockerfile e entrypoint de produção                              | regra de negócio, rota, tabela, motor                                                                                                                                                                                                             |
| `apps/dashboard/`                                                                | painel React, `nginx.conf` e Dockerfile do painel                                                                  | tela, cliente HTTP do painel                                                                                                                                                                                                                      |
| `packages/contracts/`                                                            | `src/index.ts` com os tipos compartilhados (pacote `@whatsapp-gateway/contracts`)                                  | todo payload novo ou alterado, no mesmo commit                                                                                                                                                                                                    |
| `patches/`                                                                       | `whatsapp-web.js+1.34.8.patch` e `@whiskeysockets+baileys+7.0.0-rc14.patch`, aplicados pelo `patch-package`        | só ao atualizar ou corrigir um motor; `scripts/guardas-build.sh patches` confere os marcadores                                                                                                                                                    |
| `scripts/`                                                                       | guardas de build e smokes chamados pelo CI e pelo Dockerfile, checagem de advisories e scripts manuais de operação | guardas e smokes do build só com mudança de build; os scripts manuais `status.sh`, `diag-aguardando.sh`, `dev-daemon.sh`, `_check-node.sh` e os `smoke-*.sh` têm o caminho do WSL da máquina Windows fixo e não rodam em outra máquina sem ajuste |
| `.github/workflows/`                                                             | `ci.yml` (validação) e `advisories.yml` (advisories diários)                                                       | mudar o que o CI bloqueia                                                                                                                                                                                                                         |
| `integracoes/hermes/`                                                            | instruções que um agente de IA instala para operar o produto (ver [docs/ia](ia/README.md))                         | muda junto com `docs/ia/README.md`                                                                                                                                                                                                                |
| `docs/`                                                                          | documentação; o mapa de cada arquivo está no [README](../README.md)                                                | a cada alteração, conforme [Como registrar progresso](#como-registrar-progresso)                                                                                                                                                                  |
| `package.json`                                                                   | workspaces, scripts, `overrides` e `allowScripts`                                                                  | dependência nova exige decidir o script de instalação em `allowScripts`                                                                                                                                                                           |
| `docker-compose.yml`                                                             | infra de desenvolvimento e CI                                                                                      | só versões de PostgreSQL, Redis e MinIO                                                                                                                                                                                                           |
| `.dependency-cruiser.cjs`                                                        | regras de fronteira entre módulos (rodam no CI)                                                                    | só com decisão registrada                                                                                                                                                                                                                         |
| `.nvmrc`, `eslint.config.mjs`, `.prettierrc.json`, `.dockerignore`, `.gitignore` | configuração de ferramentas                                                                                        | raramente                                                                                                                                                                                                                                         |

### Dentro do gateway

| Pasta                             | O que guarda                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/gateway/src/main.ts`        | sobe o Fastify: helmet sem CSP, rate limit, prefixo `api` (exceto `/health` e `/metrics`), CORS, escuta em `0.0.0.0`                                                                                 |
| `apps/gateway/src/app.module.ts`  | ordem de registro dos módulos                                                                                                                                                                        |
| `apps/gateway/src/bootstrap/`     | validação de ambiente (`config.ts`), adaptador Fastify com `trustProxy`, rate limit, log HTTP, redação de segredos, ponte do `console.*`, filtro de exceções, rota resolvida (`route-url.ts`)        |
| `apps/gateway/src/infra/`         | `prisma` (`PrismaService` com adapter pg), `redis` (`RedisService`, `redisConnection()`, `EventFanout`), `storage` (`MediaStorage`, S3), `directory` (`ContactDirectory`, que escreve `wa_contacts`) |
| `apps/gateway/src/shared-kernel/` | `EventBus`, relógio, ULID, `Result`, `crypto.ts` (scrypt, HMAC e SHA-512), `safe-fetch.ts` (bloqueio de rede privada nas URLs de saída) e utilitários                                                |
| `apps/gateway/src/modules/`       | os 13 módulos (tabela abaixo)                                                                                                                                                                        |
| `apps/gateway/src/generated/`     | client do Prisma gerado; não editar, não versionar                                                                                                                                                   |
| `apps/gateway/prisma/`            | `schema.prisma` e `migrations/`                                                                                                                                                                      |
| `apps/gateway/test/`              | testes e2e (`*.e2e-spec.ts`), `setup-app.ts` e fixtures                                                                                                                                              |

### Dentro do painel

| Pasta                            | O que guarda                                                                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/dashboard/src/App.tsx`     | as 18 rotas, carregadas sob demanda, e o componente `Protected` que exige login                                                                                  |
| `apps/dashboard/src/main.tsx`    | providers: `BrowserRouter`, `BrandingProvider`, `AuthProvider`                                                                                                   |
| `apps/dashboard/src/routes/`     | uma tela por arquivo (`Sessions.tsx`, `Atendimento.tsx` e as demais)                                                                                             |
| `apps/dashboard/src/components/` | componentes reutilizáveis de `chat/`, `proxies/` e `sessions/`                                                                                                   |
| `apps/dashboard/src/lib/`        | cliente HTTP (`api.ts`), sessão do usuário (`auth.tsx`), marca (`branding.tsx`), SSE com reconexão (`use-live-stream.ts`) e lógica pura com testes (`*.spec.ts`) |

O padrão visual está no [DESIGN](DESIGN.md).

### Módulos do gateway

Cada módulo fica em `apps/gateway/src/modules/<nome>/`. `guardrail`, `health` e `observability` são planos (arquivos na raiz do módulo). `iam`, `messaging`, `proxies`, `sessions` e `webhooks` usam `domain/`, `application/`, `infrastructure/` e `interface/`; `campaigns` não tem `domain/`; `contacts` tem `application/` e `interface/`; `channels`, `events` e `groups` só têm `interface/`.

O que cada módulo faz, as rotas que expõe e as tabelas que escreve estão no [FSD](FSD.md), seção "Módulos do gateway". Aqui fica só quem importa quem:

| Módulo          | Importa (módulos Nest)         |
| --------------- | ------------------------------ |
| `health`        | nenhum                         |
| `observability` | `iam`                          |
| `iam`           | `JwtModule`                    |
| `sessions`      | `iam`, `proxies`, `guardrail`  |
| `messaging`     | `iam`, `sessions`, `guardrail` |
| `events`        | `iam`                          |
| `webhooks`      | `iam`                          |
| `proxies`       | `iam`                          |
| `groups`        | `iam`, `sessions`              |
| `contacts`      | `iam`, `sessions`              |
| `channels`      | `iam`, `sessions`              |
| `campaigns`     | `iam`, `sessions`, `guardrail` |
| `guardrail`     | `iam`, `observability`         |

### Regras de dependência entre módulos

O `npm run depcruise` aplica estas regras de `.dependency-cruiser.cjs` a `apps/gateway/src` (exceto `src/generated`), contando também imports só de tipo. O CI roda no passo "Fronteiras de módulo".

| Regra                                  | O que proíbe                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `sem-ciclos`                           | dependência circular entre arquivos                                                                                                         |
| `modulo-nao-importa-internals-alheios` | um módulo importar `domain/` ou `infrastructure/` de outro módulo; `application/`, `interface/` e arquivos da raiz do módulo são permitidos |
| `shared-kernel-independente`           | `shared-kernel/` importar `modules/`                                                                                                        |
| `infra-nao-importa-modulos`            | `infra/` importar `modules/`, sem exceção                                                                                                   |
| `src-nao-importa-testes`               | `src/` importar `test/`                                                                                                                     |

Como os módulos se falam: por provider exportado no `.module.ts` (chamada síncrona, por exemplo `SessionManager`, `GuardrailService`, `ProxyResolver`) ou pelo `EventBus` (assíncrono). Todo módulo com rota usa os guards de `iam/interface`. Cada tabela tem um módulo dono (listado no [FSD](FSD.md)); as exceções de escrita que existem hoje estão em [Dono de cada tabela](#dono-de-cada-tabela). Mudança de import entre módulos pode mudar a ordem de shutdown (ver [Invariantes que não podem quebrar](#invariantes-que-não-podem-quebrar)).

## Banco de dados e persistência

### Onde fica o schema

- Schema: `apps/gateway/prisma/schema.prisma`. Gerador `prisma-client`, saída em `apps/gateway/src/generated/prisma`, `moduleFormat = "cjs"`.
- Migrations: `apps/gateway/prisma/migrations/`, 35 pastas, da `20260620063008_init` à `20260930163000_pending_message_acks`, mais o `migration_lock.toml`.
- Conexão do CLI do Prisma: `apps/gateway/prisma.config.ts`, que lê `DATABASE_URL` ou monta a URL com `DB_*` (senha com URL-encode) e carrega o `.env` da pasta atual.
- Conexão em tempo de execução: `PrismaService` (`apps/gateway/src/infra/prisma/prisma.service.ts`) com o driver `@prisma/adapter-pg` e o pool configurado por `DB_POOL_*`.
- Dados iniciais: não há seed versionado. O único dado criado automaticamente é o primeiro usuário OWNER (`AdminSeeder`).
- Produção: o entrypoint do container roda `prisma migrate deploy` antes de iniciar o app, sem nova tentativa se o banco não responder.

### Criar e aplicar uma migration

Comece com o banco local em dia com todas as migrations. Os comandos `npx prisma` rodam dentro de `apps/gateway`, onde estão o `prisma.config.ts` e o `.env`; os `npm run`, na raiz.

1. Altere `apps/gateway/prisma/schema.prisma`.
2. Crie a pasta da migration com data e hora e um nome curto, no padrão das existentes: `apps/gateway/prisma/migrations/AAAAMMDDHHMMSS_nome_curto/`.
3. Gere o SQL comparando o schema da `main` com o schema alterado, e não com o banco local: diferença que só exista no banco de desenvolvimento entraria na migration e iria para a produção. Se a sua branch já tem outra migration nova, compare com o schema do commit dessa migration. Origem do caminho: incidente de 27/09/2026 no [ERROS](ERROS.md).

   ```bash
   # Prisma 7.10.1, prisma migrate diff (opções --from-schema, --to-schema, --script e --output)
   git show origin/main:apps/gateway/prisma/schema.prisma > /tmp/schema-anterior.prisma
   (cd apps/gateway && npx prisma migrate diff --from-schema /tmp/schema-anterior.prisma --to-schema prisma/schema.prisma --script --output prisma/migrations/AAAAMMDDHHMMSS_nome_curto/migration.sql)
   ```

4. Abra o `migration.sql` e confira que ele só contém SQL e só faz o que você quer (nenhum `DROP` inesperado).
5. Aplique no banco local e regenere o client.

   ```bash
   # origem: apps/gateway/package.json (prisma:deploy) e package.json da raiz (gateway:generate)
   npm run prisma:deploy -w apps/gateway
   npm run gateway:generate
   ```

6. Confirme que o banco local ficou igual ao schema. Esta conferência usa `--from-config-datasource`, que lê a conexão do `prisma.config.ts`. Com `--exit-code`, o comando sai com 0 quando não há diferença e com 2 quando há.

   ```bash
   (cd apps/gateway && npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code)
   ```

7. Atualize o modelo de dados no [FSD](FSD.md) no mesmo commit.

### Regras que protegem os dados

- Migration só anda para a frente. Correção de migration é uma migration nova.
- Nunca edite uma migration já aplicada: o checksum muda e o `migrate` recusa o banco.
- Nunca rode `prisma migrate reset`, `prisma db push` nem `prisma migrate dev`. A proibição do `migrate dev` nasceu do incidente de 27/09/2026 do [ERROS](ERROS.md) e é decisão registrada em [DECISOES_TECNICAS](DECISOES_TECNICAS.md).
- Mudança de schema é aditiva: coluna nova opcional ou com padrão, tabela nova. Não remova nem renomeie coluna no mesmo release que para de usá-la: na volta de versão, a imagem antiga roda sobre o schema novo.
- Índice em tabela grande (`wa_messages`, `wa_message_reactions`, `wa_contacts`) trava escrita enquanto é criado. A regra do processo antigo pedia `CREATE INDEX CONCURRENTLY` em tabela populada; as migrations existentes usam `CREATE INDEX` simples, e o uso de `CONCURRENTLY` com `prisma migrate deploy` não foi verificado no projeto. Teste no banco local antes.
- Coluna nova de data e hora usa `DateTime @db.Timestamptz(3)`. Hoje 10 das 63 colunas `DateTime` do schema têm fuso; as demais são `timestamp` sem fuso (migração planejada na Fase 13 do [PLANO](PLANO.md#fases-pendentes), a antiga onda A3).
- Coluna nova que guarda segredo: hoje nenhum segredo persistido é cifrado (ver [Cuidados de segurança](#cuidados-de-segurança)).

### Dono de cada tabela

O módulo dono de cada tabela, com campos, relações e regras, está no [FSD](FSD.md), seção "Tabelas". O dono é quem escreve. Esta tabela lista só as exceções de escrita que existem hoje.

| Tabela                    | Módulo dono | Outros que escrevem ou apagam                                                                                     |
| ------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `wa_audit_logs`           | `iam`       | `observability` apaga por idade                                                                                   |
| `wa_messages`             | `messaging` | motores em `sessions` (junção de LID e marcas de apagada e editada); `observability` apaga por idade e zera `raw` |
| `wa_pending_message_acks` | `messaging` | `observability` apaga por `lastSeenAt`                                                                            |
| `wa_message_reactions`    | `messaging` | motores em `sessions` (junção de LID); `observability` apaga por idade                                            |
| `wa_send_intents`         | `messaging` | `observability` apaga por idade                                                                                   |

Linhas órfãs de `session_proxy_assignments` não são apagadas por ninguém (ver [Invariantes que não podem quebrar](#invariantes-que-não-podem-quebrar)).

### Redis e filas

Conexão: o `RedisService` e as duas filas montam a conexão com `redisConnection()` (`apps/gateway/src/infra/redis/redis-connection.ts`), que aceita `REDIS_URL` (`redis://` ou `rediss://`) ou as partes e já leva a senha. Fila nova usa o mesmo helper. Prefixo das chaves das filas: o padrão do BullMQ, `bull:`.

| Fila ou chave                         | Uso                                                                                                                                                                           | Onde no código                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| fila `webhooks`, job `deliver`        | entrega do envelope ao webhook; jobId `${env.id}-${w.id}`; reentrega da dead-letter `dlq-redeliver-${it.id}`; concorrência `WEBHOOK_CONCURRENCY`                              | `modules/webhooks/infrastructure/webhook-queue.ts`            |
| fila `campaigns`, job `send`          | um destinatário de campanha; jobId `campaign-${id}-e${epoch}-${r.id}`; concorrência 4; limite de 1 job a cada 8 s entre réplicas; só começa depois da reidratação das sessões | `modules/campaigns/infrastructure/campaign-queue.ts`          |
| `bull:campaigns:send-slot`            | espaçamento global dos envios de campanha entre réplicas                                                                                                                      | `campaign-queue.ts`                                           |
| canal `wa:events`                     | fan-out de eventos entre réplicas (sem o campo `raw`)                                                                                                                         | `infra/redis/event-fanout.ts`                                 |
| `obs:counters`                        | cache de 10 s dos contadores do `/metrics`                                                                                                                                    | `modules/observability/metrics.service.ts`                    |
| `wa:contacts-check:quota:<sessionId>` | cota observada de `contacts/check`                                                                                                                                            | `modules/contacts/application/contact-check-quota.service.ts` |

Com `NODE_ENV=test`, as filas, os workers e o fan-out não sobem.

### Armazenamento de mídia

- `MediaStorage` (`apps/gateway/src/infra/storage/media-storage.service.ts`) grava a mídia recebida em storage S3-compatível: MinIO no desenvolvimento e no CI. Em produção, segundo o registro do bloqueio B-006 (23/09/2026, não verificado ao vivo), é um MinIO community no próprio servidor do Dokploy; o `apps/gateway/env.production.example` traz um roteiro para Cloudflare R2, que não é o que roda.
- A URL pré-assinada é gerada contra `S3_ENDPOINT` (`MediaStorage.presignedGetUrl`). Em produção esse endpoint precisa responder num domínio público, porque a `mediaUrl` vai nos webhooks e é baixada pelos integradores.
- No boot, o gateway confere o bucket e tenta criá-lo se faltar. Credencial restrita a um bucket não cria bucket: em produção o bucket precisa existir. Sem storage, a mensagem chega só com metadados e o download da mídia responde 404.
- O bucket é privado; o acesso sai por URL pré-assinada com validade `MEDIA_URL_TTL`.
- O código nunca apaga objeto do bucket. Regra de ciclo de vida, se houver, fica no provedor (não verificado).
- O perfil de cada sessão whatsapp-web.js fica em disco, em `WWEBJS_DATA_PATH` (`/data/wwebjs` na imagem). Em produção essa pasta precisa de volume persistente (ver [Deploy e volta de versão](#deploy-e-volta-de-versão)).

### Retenção de dados

`RetentionService` (`apps/gateway/src/modules/observability/retention.service.ts`) e `RefreshTokenPurgeService` (`apps/gateway/src/modules/iam/application/refresh-token-purge.service.ts`) rodam 2 minutos depois do boot e depois a cada `RETENTION_SWEEP_HOURS`. Não rodam com `NODE_ENV=test`. Valor menor ou igual a zero desliga a janela.

O que cada limpeza apaga e a regra de cada uma estão no [FSD](FSD.md), seção "Retenção de dados". As variáveis e os padrões estão em [Variáveis de retenção](#variáveis-de-retenção).

### Backup

Não há rotina de backup do PostgreSQL no projeto (nenhum script em `scripts/`) e o teste de restauração nunca foi feito. A Fase 1 do [PLANO](PLANO.md#fases-pendentes) (bloqueio B-005, a antiga onda A1) cobre o backup. Enquanto ela não existir, todo deploy com migration nova exige o backup manual descrito em [Passos do deploy](#passos-do-deploy).

## Autenticação, autorização e usuários

Rotas, payloads e códigos de erro estão no [INTEGRACAO](INTEGRACAO.md). Aqui fica onde cada coisa vive.

### Login do painel

| O que                | Como funciona                                                                                                                                                                                                                                                                                                                                            | Onde                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login                | `POST /api/auth/login` valida usuário e senha com zod; erro dá 401                                                                                                                                                                                                                                                                                       | `modules/iam/interface/auth.controller.ts`; `modules/iam/application/auth-session.service.ts`                                                         |
| Senha                | scrypt com custo `PASSWORD_SCRYPT_LOG2N`; refeita no login quando o custo muda; usuário inexistente gasta o mesmo tempo                                                                                                                                                                                                                                  | `shared-kernel/crypto.ts`                                                                                                                             |
| Token de acesso      | JWT assinado com `JWT_SECRET`, vida `JWT_ACCESS_TTL`, no cookie httpOnly `token` (`sameSite: lax`, `secure` com `NODE_ENV=production`)                                                                                                                                                                                                                   | `modules/iam/application/token.service.ts`; `auth.controller.ts`                                                                                      |
| Refresh              | token opaco `rt_...` no cookie `refresh_token` (caminho `/api/auth`); o banco guarda só o SHA-512 em `refresh_tokens`; cada uso rotaciona; reuso de token revogado revoga a família inteira                                                                                                                                                              | `auth-session.service.ts`                                                                                                                             |
| CSRF                 | só em métodos com efeito (todos menos GET, HEAD e OPTIONS) autenticados por cookie: com `Origin`, ele precisa estar em `CORS_ORIGIN` (`null` é recusado); sem `Origin`, `Sec-Fetch-Site` precisa ser `same-origin` ou `none`; sem nenhum dos dois (cliente que não é navegador), passa. Bearer e `X-Api-Key` não passam por essa checagem. Recusa dá 403 | `modules/iam/interface/csrf.ts` (`csrfVerdict`), chamado por `auth.guard.ts`, `api-key-auth.guard.ts` e, no refresh e no logout, `auth.controller.ts` |
| Guard do painel      | `JwtAuthGuard` aceita `Authorization: Bearer` ou o cookie `token`                                                                                                                                                                                                                                                                                        | `modules/iam/interface/auth.guard.ts`                                                                                                                 |
| SSE                  | `SseAuthGuard` aceita o cookie `token` ou `?token=`                                                                                                                                                                                                                                                                                                      | `modules/events/interface/sse-auth.guard.ts`                                                                                                          |
| Limite de tentativas | 10 logins por minuto por IP, preso à rota; limite global `RATE_LIMIT_MAX`                                                                                                                                                                                                                                                                                | `bootstrap/rate-limit.ts`                                                                                                                             |
| Primeiro usuário     | criado como OWNER no primeiro boot com `DASHBOARD_USERNAME` e `DASHBOARD_PASSWORD`; mudar a variável depois não altera o usuário                                                                                                                                                                                                                         | `modules/iam/infrastructure/admin-seeder.ts`                                                                                                          |
| Lado do painel       | cookie httpOnly com `credentials: 'include'`; em 401 faz um refresh e repete o pedido uma vez; se falhar, volta ao `/login`                                                                                                                                                                                                                              | `apps/dashboard/src/lib/api.ts`; `apps/dashboard/src/lib/auth.tsx`                                                                                    |

Caminhos abreviados: `modules/`, `shared-kernel/` e `bootstrap/` ficam em `apps/gateway/src/`.

### Papéis

- Hierarquia: VIEWER < OPERATOR < ADMIN < OWNER (`modules/iam/domain/role.ts`).
- O `RolesGuard` (`modules/iam/interface/roles.guard.ts`) usa o `@MinRole` do método ou da classe. Sem ele, GET, HEAD e OPTIONS exigem VIEWER e os demais verbos exigem OPERATOR.
- Exigem ADMIN: chaves de API, auditoria, proxies, webhooks, `PATCH /api/guardrail/config`, criar, renomear e excluir sessão. Exigem OWNER: usuários, licença e edição da marca.
- O painel só esconde cartões por papel (`apps/dashboard/src/routes/Dashboard.tsx`); as rotas `/users`, `/license`, `/branding` e `/audit` do painel exigem apenas login. Quem nega de fato é o gateway.
- Tela ou rota nova protegida: coloque `@UseGuards(ApiKeyAuthGuard, RolesGuard)` no controller e `@MinRole` quando a ação for administrativa.

### Chaves de API e escopos

| O que             | Como funciona                                                                                                                                                                                                  | Onde                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Formato           | `cz_` mais 24 bytes aleatórios; o banco guarda o prefixo e o SHA-512 em `wa_api_keys`; o texto aparece uma vez                                                                                                 | `modules/iam/application/api-key.service.ts`                 |
| Uso               | header `X-Api-Key`; o `ApiKeyAuthGuard` aceita a chave ou o JWT do painel                                                                                                                                      | `modules/iam/interface/api-key-auth.guard.ts`                |
| Escopos e presets | 9 escopos e 3 presets (`atendimento-ia`, `somente-leitura`, `completo`)                                                                                                                                        | `modules/iam/domain/api-key-scope.ts`                        |
| Chave sem escopo  | vale ADMIN (chave legada ou preset completo)                                                                                                                                                                   | `api-key-scope.ts`                                           |
| Chave com escopo  | vale OPERATOR e só passa em rota com `@RequiresScope` no método                                                                                                                                                | `modules/iam/interface/roles.decorator.ts`; `roles.guard.ts` |
| Rota nova         | nasce negada para chave com escopo; para liberar, `@RequiresScope('<escopo>')` no método, linha na tabela de `modules/iam/interface/api-key-scope-routes.spec.ts` e no [INTEGRACAO](INTEGRACAO.md) no mesmo PR | idem                                                         |
| Ferramentas de IA | `docs/ia/ferramentas.json` é lido por `apps/gateway/test/api-key-scopes.e2e-spec.ts`, que prova que as ferramentas cabem no preset `atendimento-ia`                                                            | ver [docs/ia](ia/README.md)                                  |

A variável `API_KEY` não é lida em tempo de execução. As chaves reais são as `cz_*`, geridas por `/api/api-keys` e pela tela API keys do painel.

### Outras credenciais

| Credencial              | Regra                                                                                                         | Onde                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `/metrics`              | exige `METRICS_TOKEN` por `Authorization: Bearer` ou `?token=`; sem a variável, responde 401                  | `modules/observability/metrics.controller.ts`                                            |
| Link público de conexão | token por `Authorization: Bearer` em `/api/public/connect`; o banco guarda só o SHA-512 em `wa_connect_links` | `modules/sessions/interface/connect-link-token.guard.ts`; `public-connect.controller.ts` |
| Licença                 | token `CZL1...` assinado com Ed25519; sem licença valem `MAX_SEATS` e `MAX_SESSIONS`                          | `modules/iam/application/license.service.ts`                                             |

### Emissão de licença

Feita pelo dono, fora do servidor.

- A chave privada fica fora do repositório, em `~/.conexo-license/private.pem`. Quem tem a chave privada emite licenças válidas. Backup dessa chave: não definido no projeto.
- A chave pública está embutida em `apps/gateway/src/modules/iam/domain/license-key.ts`.
- `scripts/gen-license-keys.mjs` gera o par uma única vez e se recusa a rodar se o par já existir. Gerar outro par invalida todas as licenças emitidas e exige trocar `license-key.ts`.
- O token sai no formato `CZL1...` e é instalado por um OWNER na tela Licença do painel.

```bash
# origem: cabeçalho de scripts/issue-license.mjs (--days perpetual emite sem expiração; --key aponta outra chave privada)
node scripts/issue-license.mjs --customer "<cliente>" --seats 5 --sessions 10 --days 365
```

## Variáveis de ambiente

Valor real nunca entra aqui. O gateway valida no boot as variáveis do schema (`validateEnv` em `apps/gateway/src/bootstrap/config.ts`, chamado pelo `ConfigModule`); valor inválido derruba o boot com o nome da variável. Booleanos aceitam `true`, `1`, `yes` ou `on` para ligar e `false`, `0`, `no` ou `off` para desligar; ausente ou vazio usa o padrão (D-007). Algumas variáveis são lidas direto de `process.env`, fora do schema.

Toda variável nova entra no mesmo commit em `apps/gateway/src/bootstrap/config.ts` (quando validada), em `apps/gateway/env.example`, em `apps/gateway/env.production.example` e nesta seção. Em produção, os valores ficam no Environment do app no Dokploy.

Abreviações da coluna "Onde é lida": `config.ts` é `apps/gateway/src/bootstrap/config.ts`; os demais caminhos começam em `apps/gateway/src/`.

### Banco e Redis

| Variável                     | Para que serve                                                            | Obrigatória                                     | Padrão                                              | Onde é lida                                                                    |
| ---------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`               | URL do PostgreSQL; tem prioridade sobre as partes                         | sim, se faltar `DB_HOST`, `DB_USER` e `DB_NAME` | nenhum                                              | `config.ts`; `infra/prisma/prisma.service.ts`; `apps/gateway/prisma.config.ts` |
| `DB_HOST`                    | host do PostgreSQL (forma em partes)                                      | sim, sem `DATABASE_URL`                         | nenhum (o CLI do Prisma usa `localhost`)            | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_PORT`                    | porta do PostgreSQL                                                       | não                                             | 5432                                                | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_USER`                    | usuário do PostgreSQL                                                     | sim, sem `DATABASE_URL`                         | nenhum                                              | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_PASSWORD`                | senha do PostgreSQL (segredo)                                             | não                                             | nenhum                                              | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_NAME`                    | nome do banco                                                             | sim, sem `DATABASE_URL`                         | nenhum                                              | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_SSL`                     | liga TLS na conexão                                                       | não                                             | false (o CLI do Prisma só reconhece o texto `true`) | `config.ts`; `prisma.service.ts`; `prisma.config.ts`                           |
| `DB_SSL_CA`                  | certificado da CA em PEM; com ele, o certificado do servidor é verificado | não                                             | nenhum                                              | `config.ts`; `prisma.service.ts`                                               |
| `DB_SSL_REJECT_UNAUTHORIZED` | sem CA, verifica o certificado do servidor                                | não                                             | false                                               | `config.ts`; `prisma.service.ts`                                               |
| `DB_POOL_MAX`                | conexões máximas do pool                                                  | não                                             | 10                                                  | `config.ts`; `prisma.service.ts`                                               |
| `DB_POOL_CONNECT_TIMEOUT_MS` | espera máxima por uma conexão do pool, em ms                              | não                                             | 5000                                                | `config.ts`; `prisma.service.ts`                                               |
| `DB_POOL_IDLE_TIMEOUT_MS`    | tempo de conexão ociosa no pool, em ms                                    | não                                             | 300000                                              | `config.ts`; `prisma.service.ts`                                               |
| `REDIS_URL`                  | URL do Redis (`redis://` ou `rediss://`); tem prioridade sobre as partes  | sim, se faltar `REDIS_HOST`                     | nenhum                                              | `config.ts`; `infra/redis/redis-connection.ts`                                 |
| `REDIS_HOST`                 | host do Redis                                                             | sim, sem `REDIS_URL`                            | nenhum                                              | `config.ts`; `redis-connection.ts`                                             |
| `REDIS_PORT`                 | porta do Redis                                                            | não                                             | 6379                                                | `config.ts`; `redis-connection.ts`                                             |
| `REDIS_USERNAME`             | usuário do Redis, usado só com senha                                      | não                                             | `default`                                           | `config.ts`; `redis-connection.ts`                                             |
| `REDIS_PASSWORD`             | senha do Redis (segredo)                                                  | não                                             | nenhum                                              | `config.ts`; `redis-connection.ts`                                             |
| `REDIS_DB`                   | banco lógico do Redis                                                     | não                                             | 0                                                   | `config.ts`; `redis-connection.ts`                                             |
| `REDIS_TLS`                  | liga TLS na forma em partes                                               | não                                             | false                                               | `config.ts`; `redis-connection.ts`                                             |

### Processo HTTP e logs

| Variável              | Para que serve                                                                                                             | Obrigatória | Padrão                                                     | Onde é lida                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`            | `development`, `production` ou `test`; `production` liga o cookie `secure`; `test` desliga filas, timers e fan-out         | não         | `development`                                              | `config.ts` e leitura direta em vários serviços (por exemplo `modules/iam/interface/auth.controller.ts`)  |
| `PORT`                | porta HTTP do gateway                                                                                                      | não         | 3000                                                       | `config.ts`; `main.ts`                                                                                    |
| `CORS_ORIGIN`         | origens do painel aceitas, separadas por vírgula; vale também para a checagem de CSRF                                      | não         | `http://localhost:5173`                                    | `config.ts`; `main.ts`; `modules/iam/interface/auth.controller.ts`; `modules/iam/interface/auth.guard.ts` |
| `RATE_LIMIT_MAX`      | pedidos por minuto por IP; 0, negativo ou valor não numérico desliga todos os limites (global, login e link público)       | não         | 600                                                        | `bootstrap/rate-limit.ts`                                                                                 |
| `LOG_LEVEL`           | nível do log da aplicação                                                                                                  | não         | `silent` em test, `info` em production, `debug` nos demais | `bootstrap/http-logger.ts`                                                                                |
| `WA_LOG_LEVEL`        | nível do log próprio dos motores (`fatal` a `trace`, ou `silent`)                                                          | não         | `error`                                                    | `config.ts`; `modules/sessions/application/session-manager.service.ts`                                    |
| `METRICS_TOKEN`       | token de acesso ao `/metrics` (segredo); sem ele, `/metrics` responde 401                                                  | não         | nenhum                                                     | `modules/observability/metrics.controller.ts`                                                             |
| `EVENT_FANOUT`        | `off` desliga o repasse de eventos entre réplicas pelo Redis                                                               | não         | ligado                                                     | `infra/redis/event-fanout.ts`                                                                             |
| `NODE_OPTIONS`        | opções do Node; sem `max-old-space-size`, o entrypoint põe o heap em 50% do limite de memória do container (mínimo 256 MB) | não         | nenhum                                                     | `apps/gateway/docker-entrypoint.sh`                                                                       |
| `npm_package_version` | versão mostrada no `/health`; o npm define quando o processo sobe por script npm                                           | não         | `0.1.0`                                                    | `modules/health/health.service.ts`                                                                        |

### Autenticação e licença

| Variável                | Para que serve                                                                                                                          | Obrigatória                  | Padrão            | Onde é lida                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------- | --------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`            | assina o token de acesso do painel (segredo)                                                                                            | sim, no mínimo 16 caracteres | nenhum            | `config.ts`; `modules/iam/iam.module.ts`                                                            |
| `JWT_ACCESS_TTL`        | vida do token de acesso e do cookie `token`, em segundos                                                                                | não                          | 900               | `config.ts`; `modules/iam/application/token.service.ts`; `modules/iam/interface/auth.controller.ts` |
| `JWT_REFRESH_TTL`       | vida do refresh e do cookie `refresh_token`, em segundos                                                                                | não                          | 2592000 (30 dias) | `config.ts`; `modules/iam/application/auth-session.service.ts`; `auth.controller.ts`                |
| `JWT_EXPIRES_IN`        | obsoleta: só entra no padrão do `JwtModule` e é sobreposta por `JWT_ACCESS_TTL`; mantida para não quebrar o boot de quem ainda a define | não                          | 43200             | `config.ts`; `modules/iam/iam.module.ts`                                                            |
| `PASSWORD_SCRYPT_LOG2N` | custo do scrypt das senhas, de 12 a 20                                                                                                  | não                          | 14                | `config.ts`; `shared-kernel/crypto.ts`                                                              |
| `DASHBOARD_USERNAME`    | usuário do OWNER criado no primeiro boot                                                                                                | não                          | `admin`           | `config.ts`; `modules/iam/infrastructure/admin-seeder.ts`                                           |
| `DASHBOARD_PASSWORD`    | senha desse OWNER (segredo); mudar depois não altera o usuário existente                                                                | sim, no mínimo 6 caracteres  | nenhum            | `config.ts`; `admin-seeder.ts`                                                                      |
| `API_KEY`               | legada: validada no boot (mínimo 8 caracteres), mas nunca lida em tempo de execução                                                     | não                          | nenhum            | só `config.ts`                                                                                      |
| `MAX_SEATS`             | usuários permitidos sem licença                                                                                                         | não                          | 1                 | `config.ts`; `modules/iam/application/license.service.ts`                                           |
| `MAX_SESSIONS`          | sessões permitidas sem licença                                                                                                          | não                          | 1                 | `config.ts`; `license.service.ts`                                                                   |
| `LICENSE_KEY`           | licença `CZL1...` instalada no boot; o caminho normal é instalar pelo painel                                                            | não                          | nenhum            | `config.ts`; `license.service.ts`                                                                   |

### Guard-rail e cota de verificação

Os cinco limiares `GUARDRAIL_*` abaixo de `GUARDRAIL_ENFORCE` podem ser sobrepostos em tempo de execução por `PATCH /api/guardrail/config`, que grava em `guardrail_config`. Coluna vazia no banco usa a variável. A rota não aceita `null` (responde 400): depois de gravado, o limiar só muda com novo PATCH, e voltar ao valor da variável pela API não está definido no projeto.

| Variável                       | Para que serve                                                                    | Obrigatória | Padrão | Onde é lida                                                                |
| ------------------------------ | --------------------------------------------------------------------------------- | ----------- | ------ | -------------------------------------------------------------------------- |
| `GUARDRAIL_ENFORCE`            | grava as transições automáticas do guard-rail; desligado, a avaliação só calcula  | não         | false  | `config.ts`; `modules/guardrail/guardrail.service.ts`                      |
| `GUARDRAIL_NMIN`               | amostra mínima para um veredito                                                   | não         | 20     | `config.ts`; `guardrail.service.ts`                                        |
| `GUARDRAIL_THROTTLE_MULT`      | multiplicador da base abaixo do qual a sessão vai para `throttled`                | não         | 0.75   | `config.ts`; `guardrail.service.ts`                                        |
| `GUARDRAIL_QUARANTINE_MULT`    | multiplicador da base abaixo do qual a sessão vai para `quarentena`               | não         | 0.6    | `config.ts`; `guardrail.service.ts`                                        |
| `GUARDRAIL_TARGET_REPLY_RATE`  | reply-rate alvo quando não há mediana da frota                                    | não         | 0.35   | `config.ts`; `guardrail.service.ts`                                        |
| `GUARDRAIL_COOLDOWN_HOURS`     | cooldown da quarentena, em horas                                                  | não         | 48     | `config.ts`; `guardrail.service.ts`                                        |
| `UNDELIVERED_SWEEP_MIN`        | intervalo, em minutos, do observador de não-entrega do whatsapp-web.js; 0 desliga | não         | 0      | `config.ts`; `modules/guardrail/undelivered-detector.service.ts`           |
| `UNDELIVERED_STUCK_MIN`        | idade mínima, em minutos, para uma mensagem contar como presa                     | não         | 15     | `config.ts`; `undelivered-detector.service.ts`                             |
| `UNDELIVERED_MIN_MSGS`         | mínimo de mensagens presas para registrar aviso                                   | não         | 5      | `config.ts`; `undelivered-detector.service.ts`                             |
| `UNDELIVERED_MIN_CHATS`        | mínimo de contatos distintos presos para registrar aviso                          | não         | 3      | `config.ts`; `undelivered-detector.service.ts`                             |
| `CONTACT_CHECK_MAX_PER_WINDOW` | cota informativa de verificações de número por janela; 0 desliga                  | não         | 0      | `config.ts`; `modules/contacts/application/contact-check-quota.service.ts` |
| `CONTACT_CHECK_WINDOW_SECONDS` | tamanho da janela da cota, em segundos                                            | não         | 86400  | `config.ts`; `contact-check-quota.service.ts`                              |

### Motores e proxies

| Variável                             | Para que serve                                                                                              | Obrigatória                      | Padrão                                                                | Onde é lida                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `WA_REQUIRE_PROXY`                   | o motor recusa conectar sessão sem proxy vivo                                                               | não                              | false                                                                 | `config.ts`; `modules/sessions/application/session-manager.service.ts` |
| `WEBSHARE_API_KEY`                   | token da Webshare para sincronizar o pool de proxies (segredo)                                              | não                              | nenhum                                                                | `config.ts`; `modules/proxies/infrastructure/webshare.client.ts`       |
| `PROXY_TEST_ECHO_URL`                | URL usada no teste de saúde de proxy                                                                        | não                              | `https://api.ipify.org?format=json`                                   | `config.ts`; `modules/proxies/infrastructure/proxy-health-tester.ts`   |
| `PROXY_RETEST_INTERVAL_MIN`          | intervalo do re-teste de proxies, em minutos; 0 ou menos desliga                                            | não                              | 30                                                                    | `modules/proxies/application/proxy.service.ts`                         |
| `BAILEYS_PROTOCOL_VERSION`           | versão `x.y.z` do protocolo, aplicada só à sessão canário                                                   | só junto com a variável seguinte | nenhum                                                                | `config.ts`; `modules/sessions/application/session-manager.service.ts` |
| `BAILEYS_PROTOCOL_CANARY_SESSION_ID` | id da sessão canário                                                                                        | só junto com a variável anterior | nenhum                                                                | `config.ts`; `session-manager.service.ts`                              |
| `WWEBJS_CHROME_PATH`                 | caminho do Chromium                                                                                         | não                              | `/usr/bin/google-chrome-stable` (a imagem define `/usr/bin/chromium`) | `config.ts`; `modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts` |
| `WWEBJS_DATA_PATH`                   | pasta dos perfis do whatsapp-web.js; em produção precisa de volume                                          | não                              | `auth/wwebjs` (a imagem define `/data/wwebjs`)                        | `config.ts`; `wwebjs.engine.ts`; `apps/gateway/docker-entrypoint.sh`   |
| `WWEBJS_WEB_VERSION`                 | build do WhatsApp Web: versão fixa, `auto` ou `live`; `session_config.wwebjsWebVersion` sobrepõe por sessão | não                              | `2.3000.1045101284-alpha`                                             | `config.ts`; `wwebjs.engine.ts`                                        |
| `WWEBJS_USER_AGENT`                  | user agent global; sem ele, cada sessão usa um user agent estável próprio                                   | não                              | nenhum                                                                | `config.ts`; `wwebjs.engine.ts`                                        |
| `WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA`   | baixa automaticamente a mídia de grupos                                                                     | não                              | false                                                                 | `config.ts`; `wwebjs.engine.ts`                                        |
| `WWEBJS_INIT_TIMEOUT_MS`             | teto da inicialização do cliente, em ms                                                                     | não                              | 240000                                                                | `config.ts`; `wwebjs.engine.ts`                                        |
| `WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES`    | teto de download de mídia recebida                                                                          | não                              | 25165824 (24 MiB)                                                     | `wwebjs.engine.ts`                                                     |

### Mídia filas e saída de rede

| Variável               | Para que serve                                                                                                                                                                                                     | Obrigatória | Padrão                                    | Onde é lida                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `S3_ENDPOINT`          | endpoint do storage S3-compatível                                                                                                                                                                                  | não         | `http://localhost:9000`                   | `config.ts`; `infra/storage/media-storage.service.ts`                                                                   |
| `S3_REGION`            | região do storage                                                                                                                                                                                                  | não         | `us-east-1`                               | `config.ts`; `media-storage.service.ts`                                                                                 |
| `S3_BUCKET`            | bucket da mídia                                                                                                                                                                                                    | não         | `wa-media`                                | `config.ts`; `media-storage.service.ts`                                                                                 |
| `S3_ACCESS_KEY`        | chave de acesso do storage (segredo)                                                                                                                                                                               | não         | credencial do MinIO local (valor omitido) | `config.ts`; `media-storage.service.ts`                                                                                 |
| `S3_SECRET_KEY`        | segredo do storage (segredo)                                                                                                                                                                                       | não         | credencial do MinIO local (valor omitido) | `config.ts`; `media-storage.service.ts`                                                                                 |
| `S3_FORCE_PATH_STYLE`  | endereçamento por caminho: true para MinIO, R2 e B2; false para AWS S3                                                                                                                                             | não         | true                                      | `config.ts`; `media-storage.service.ts`                                                                                 |
| `MEDIA_URL_TTL`        | validade do link pré-assinado, em segundos                                                                                                                                                                         | não         | 3600                                      | `config.ts`; `media-storage.service.ts`                                                                                 |
| `MEDIA_MAX_BYTES`      | teto do download de mídia por URL (`POST .../messages/media-url` e campanhas); o upload multipart tem teto fixo de 100 MB (`DEFAULT_MAX_FILE_BYTES` em `bootstrap/fastify-adapter.ts`), que esta variável não muda | não         | 67108864 (64 MB)                          | `config.ts`; `modules/messaging/interface/messages.controller.ts`; `modules/campaigns/infrastructure/campaign-queue.ts` |
| `WEBHOOK_CONCURRENCY`  | entregas de webhook em paralelo                                                                                                                                                                                    | não         | 8                                         | `config.ts`; `modules/webhooks/infrastructure/webhook-queue.ts`                                                         |
| `EGRESS_ALLOW_PRIVATE` | desliga o bloqueio de rede privada nas URLs de saída; só para desenvolvimento                                                                                                                                      | não         | false                                     | `config.ts`; `shared-kernel/safe-fetch.ts`                                                                              |
| `EGRESS_ALLOW_HOSTS`   | hosts internos liberados nas URLs de saída, separados por vírgula                                                                                                                                                  | não         | nenhum                                    | `config.ts`; `safe-fetch.ts`                                                                                            |

### Variáveis de retenção

| Variável                              | Para que serve                                        | Obrigatória | Padrão | Onde é lida                                                                                            |
| ------------------------------------- | ----------------------------------------------------- | ----------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `RETENTION_SWEEP_HOURS`               | intervalo da limpeza, em horas; 0 ou menos desliga    | não         | 6      | `modules/observability/retention.service.ts`; `modules/iam/application/refresh-token-purge.service.ts` |
| `RETENTION_MESSAGES_DAYS`             | prazo de mensagens, reações e ACKs pendentes, em dias | não         | 90     | `retention.service.ts`                                                                                 |
| `RETENTION_MESSAGE_RAW_DAYS`          | prazo para zerar `wa_messages.raw`, em dias           | não         | 7      | `retention.service.ts`                                                                                 |
| `RETENTION_EVENTS_DAYS`               | prazo da linha do tempo de sessão, em dias            | não         | 30     | `retention.service.ts`                                                                                 |
| `RETENTION_AUDIT_DAYS`                | prazo da auditoria, em dias                           | não         | 180    | `retention.service.ts`                                                                                 |
| `RETENTION_INTENTS_DAYS`              | prazo das intenções de envio, em dias                 | não         | 90     | `retention.service.ts`                                                                                 |
| `RETENTION_REFRESH_TOKENS_GRACE_DAYS` | dias depois de expirar até apagar o refresh           | não         | 7      | `refresh-token-purge.service.ts`                                                                       |

### Painel

| Variável       | Para que serve                                                                                                              | Obrigatória | Padrão                  | Onde é lida                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------- | -------------------------------------------------------------------- |
| `VITE_API_URL` | URL da API embutida no bundle no build; mudar em tempo de execução não tem efeito; em produção vai como Build Time Argument | não         | `http://localhost:3000` | `apps/dashboard/src/lib/api.ts`; `apps/dashboard/Dockerfile` (`ARG`) |

Nenhuma outra variável é lida pelo painel. Tudo o que começa com `VITE_` fica público no bundle.

## Como adicionar uma nova tela

1. Leia a tela parecida no [FSD](FSD.md) e o padrão visual no [DESIGN](DESIGN.md).
2. Crie `apps/dashboard/src/routes/<Nome>.tsx` exportando uma função nomeada `<Nome>`. Copie o cabeçalho de uma tela existente (link "←" para `/` e botão "Sair"), por exemplo `Webhooks.tsx`.
3. Registre a rota em `apps/dashboard/src/App.tsx`: `const <Nome> = page(() => import('./routes/<Nome>'), '<Nome>');` e um `<Route path="/<rota>">` com o elemento dentro de `<Protected>`. Só páginas públicas, como `/conectar`, ficam fora do `Protected`.
4. Adicione o cartão no menu em `apps/dashboard/src/routes/Dashboard.tsx`. Esconder o cartão por papel é só cosmético.
5. Adicione as chamadas no objeto `api` de `apps/dashboard/src/lib/api.ts`, usando `request<T>` e os tipos de `@contracts` (`packages/contracts/src/index.ts`).
6. Se a tela precisar de rota nova no gateway, crie-a no `interface/` do módulo dono, com `@UseGuards(ApiKeyAuthGuard, RolesGuard)`, `@MinRole` quando for ação administrativa, validação com zod e, se a rota for usada por integração de IA, `@RequiresScope` (ver [Chaves de API e escopos](#chaves-de-api-e-escopos)).
7. Ponha a lógica que não depende de tela em `apps/dashboard/src/lib/<nome>.ts`, com teste em `<nome>.spec.ts`. Os testes do painel rodam em ambiente `node`, sem DOM: não há teste de componente.
8. Rode o typecheck, os testes e o build do painel (ver [Como testar alterações](#como-testar-alterações)) e abra a tela no navegador com `npm run dev`.
9. Atualize o [FSD](FSD.md) (telas), o [COMO-PEDIR-MUDANCAS](COMO-PEDIR-MUDANCAS.md) se o nome da tela aparece lá, o [DESIGN](DESIGN.md) se nasceu um padrão visual novo, o [STATUS](STATUS.md) e o `CHANGELOG.md` (seção Não lançado).

## Como adicionar um novo campo

Exemplo: um campo novo numa tabela, exposto pela API e editado no painel.

1. Adicione o campo ao model em `apps/gateway/prisma/schema.prisma`, opcional ou com padrão. Data e hora usa `DateTime @db.Timestamptz(3)`.
2. Gere, revise e aplique a migration conforme [Criar e aplicar uma migration](#criar-e-aplicar-uma-migration), e rode `npm run gateway:generate`.
3. No módulo dono, atualize a entidade em `domain/` (quando existir) e o repositório em `infrastructure/` (por exemplo `modules/proxies/infrastructure/prisma-proxy.repository.ts`).
4. Valide a entrada no schema zod do módulo: em `sessions`, `proxies` e `webhooks` ele fica em `interface/dto.ts` (por exemplo `createSessionSchema` em `modules/sessions/interface/dto.ts`); nos demais, no próprio controller (por exemplo `createCampaignSchema` em `modules/campaigns/interface/campaigns.controller.ts`). Para não quebrar quem já chama a rota, o campo novo entra como opcional.
5. Inclua o campo na resposta do controller e no tipo correspondente em `packages/contracts/src/index.ts`, no mesmo commit. Nunca remova nem renomeie campo de resposta: o node n8n e os integradores dependem dele.
6. No painel, atualize o formulário e a listagem em `apps/dashboard/src/routes/<Tela>.tsx` e a chamada em `apps/dashboard/src/lib/api.ts`.
7. Teste: unitário da validação ou da regra (`*.spec.ts` ao lado do arquivo) e e2e da rota em `apps/gateway/test/` (por exemplo `sessions.e2e-spec.ts`). Se a rota está em `docs/ia/ferramentas.json`, atualize o arquivo e rode `api-key-scopes.e2e-spec.ts`.
8. Atualize o [FSD](FSD.md) (tabela e tela), o [INTEGRACAO](INTEGRACAO.md) (payload), o [STATUS](STATUS.md) e o `CHANGELOG.md` (seção Não lançado).

## Como adicionar uma nova regra de negócio

1. Leia a regra no [FSD](FSD.md) e as decisões ligadas no [DECISOES_TECNICAS](DECISOES_TECNICAS.md). Regra nova ou alterada precisa estar escrita lá antes do código.
2. Localize onde a regra é aplicada: no módulo dono (o que cada módulo faz está no [FSD](FSD.md), seção "Módulos do gateway"; as camadas de cada um, em [Módulos do gateway](#módulos-do-gateway)). Regra pura vai em `domain/`; orquestração em `application/`; borda HTTP em `interface/`. Regras de envio passam pelos bloqueios do `GuardrailService` (`canSendCold` e `canSendMessage`): não crie caminho de envio que os contorne.
3. Escreva a regra como função pura sempre que der, com teste unitário ao lado (`*.spec.ts`, roda sem infra). Cubra o cenário principal e os de erro.
4. Se a regra produz efeito (webhook, evento, job), escreva um teste e2e em `apps/gateway/test/` que prove o efeito.
5. Se a regra muda resposta da API, mude só de forma aditiva, documente códigos de erro no [INTEGRACAO](INTEGRACAO.md) e atualize `packages/contracts` no mesmo commit.
6. Se a regra é configurável, crie a variável no schema de `config.ts` com padrão seguro (booleano sempre com `envBool`) e siga a regra de [Variáveis de ambiente](#variáveis-de-ambiente).
7. Rode todas as verificações de [Como testar alterações](#como-testar-alterações).
8. Atualize o [FSD](FSD.md), o [DECISOES_TECNICAS](DECISOES_TECNICAS.md) se houve decisão, o [STATUS](STATUS.md) e o `CHANGELOG.md` (seção Não lançado).

### Invariantes que não podem quebrar

| Invariante                                                                                                                                        | Por quê                                                                                                                        | Onde                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| jobId do BullMQ nunca contém `:`                                                                                                                  | a biblioteca recusa o job                                                                                                      | `webhook-dispatcher.service.ts`, `webhook-queue.ts`, `campaign.service.ts`              |
| Todo evento de motor passa por `deps.onEvent` e pelo `SessionManager.handleEngineEvent`; o motor não publica no `EventBus` direto                 | o `SessionManager` descarta eventos de motor substituído                                                                       | `modules/sessions/application/session-manager.service.ts`                               |
| `persistStatus` roda antes da deduplicação de `session.status`                                                                                    | mudar a ordem quebra a deduplicação e a linha do tempo                                                                         | `session-manager.service.ts`                                                            |
| `shutdown()` de motor nunca grava status                                                                                                          | o boot só reidrata WORKING, STARTING, SCAN_QR_CODE, PAIRING_CODE e DEGRADED; um STOPPED gravado no deploy impede a reidratação | `modules/sessions/application/engine.port.ts`; `baileys.engine.ts`                      |
| Listener novo do socket Baileys entra em `SOCKET_EVENTS`                                                                                          | `detachSocketListeners` percorre essa lista no encerramento                                                                    | `modules/sessions/infrastructure/baileys/baileys.engine.ts`                             |
| Dentro do lock de ciclo de vida (`runExclusive`), chame as versões `*Unlocked`                                                                    | chamar `start()` ou `stop()` públicos dentro do lock trava                                                                     | `session-manager.service.ts`                                                            |
| `raw` nunca sai em webhook, SSE ou fan-out                                                                                                        | é detalhe interno de persistência e retry                                                                                      | `webhook-dispatcher.service.ts` (`stripRaw`); `events.controller.ts`; `event-fanout.ts` |
| Sem verificação de existência do número (`onWhatsApp`) no caminho de envio                                                                        | risco de ban e falso "não está no WhatsApp" depois de reconexão                                                                | `baileys.engine.ts`; a consulta só existe em `contacts/check`                           |
| Fila nova usa `redisConnection()`                                                                                                                 | sem ele a fila conecta sem senha e falha com `NOAUTH`                                                                          | `infra/redis/redis-connection.ts`                                                       |
| Linhas órfãs de `session_proxy_assignments` não são apagadas                                                                                      | são a memória do proxy de sessão excluída (D-038); um teste quebra se a retenção tocar nelas                                   | `modules/observability/retention.service.spec.ts`                                       |
| Ordem de shutdown: campanhas e webhooks fecham antes do `SessionManager`; o HTTP fecha por último                                                 | mudar imports entre módulos pode mudar essa ordem                                                                              | `apps/gateway/src/app.module.ts` e imports dos `*.module.ts`                            |
| Idempotência do envio HTTP em duas camadas: `wa_send_intents` antes do transporte e índice único (`sessionId`, `idempotencyKey`) de `wa_messages` | campanhas só têm a segunda camada e a reserva do destinatário                                                                  | `modules/messaging/`                                                                    |

## Como testar alterações

### Comandos de verificação

Rode da raiz do repositório.

```bash
# typecheck sem escrever dist (origem: .github/workflows/ci.yml)
npx tsc --noEmit -p apps/gateway/tsconfig.json
npx tsc --noEmit -p apps/dashboard/tsconfig.json
npx tsc --noEmit -p packages/contracts/tsconfig.json

# origem: package.json da raiz
npm run lint            # eslint .
npm run format:check    # prettier --check .
npm run depcruise       # fronteiras entre módulos
npm run test:unit       # unit do gateway (sem infra) + testes do painel
npm run test            # unit + e2e do gateway (precisa de npm run infra:up) + painel
npm run gateway:build   # nest build (nunca com o watch ligado)
npm run dashboard:build # vite build
```

Para filtrar um arquivo, rode por workspace. No script da raiz, o filtro iria só para o painel.

```bash
# origem: apps/gateway/package.json e apps/dashboard/package.json
npm run test:unit -w apps/gateway -- <arquivo>
npm run test:e2e -w apps/gateway -- <arquivo>
npm run test -w apps/dashboard -- <arquivo>
npm run test:cov -w apps/gateway   # unit + e2e com cobertura, como no CI
```

Imagens, como no CI e no Dokploy:

```bash
# origem: .github/workflows/ci.yml, job imagens
docker build -f apps/gateway/Dockerfile -t gateway:ci .
docker build -f apps/dashboard/Dockerfile -t dashboard:ci .
node scripts/smoke-dashboard.mjs http://127.0.0.1:8080   # com o container do painel publicado na 8080
```

### O que o CI bloqueia

O `ci.yml` roda a cada push na `main` e em todo pull request. Qualquer passo vermelho deixa o PR vermelho, exceto o `npm audit`, que é só informativo. Proteção da `main` exigindo o CI verde no GitHub: não verificado (é configuração fora do repositório). A regra do projeto continua: não mesclar na `main` sem o CI verde.

| Job       | Passos                                                                                                                                                                                                                                                                                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci`      | `npm ci --strict-allow-scripts`; guarda dos patches; `prisma generate`; lint; `format:check`; `depcruise`; typecheck de gateway, painel e contratos; testes do painel; `npm audit --audit-level=high --omit=dev` (informativo); infra pelo Compose; bucket `wa-media`; `prisma:deploy`; `test:cov` do gateway; build do gateway; guarda do `dist/main.js`; build do painel |
| `imagens` | build das duas imagens com os mesmos Dockerfiles do Dokploy; `nginx -t` e smoke HTTP do painel; boot do gateway contra a infra com `/health` ok; 401 com chave inválida; login 201 com cookie; 10 logins errados dão 401 e o 11º dá 429                                                                                                                                    |

As guardas de `scripts/guardas-build.sh` (`patches`, `dist`, `deps`, `prisma`) e os smokes sem rede rodam também dentro do `docker build` do gateway: imagem quebrada não chega a ser gerada. O CI não publica imagem nem faz deploy.

### Teste manual

1. Suba o ambiente local ([Como rodar localmente](#como-rodar-localmente)) e confira `/health`.
2. Entre no painel e percorra a tela alterada, incluindo os casos de erro e de lista vazia.
3. Para mudança em motor, envio ou recebimento, use um número de teste. Não há homologação: em produção, todo teste é na frota real.
4. Leia o log do gateway no terminal: o erro vem numa linha com a chave `err` ou, em boa parte do código existente, como texto (ver [Convenção de log](#convenção-de-log)).
5. Se algo falhou e foi resolvido, registre no [ERROS](ERROS.md).

### Armadilhas do ambiente de teste

- Os testes e2e usam o banco e o Redis do `apps/gateway/.env`, ou seja, o banco de desenvolvimento, e rodam em série. Pare o gateway de desenvolvimento antes de rodá-los.
- `g6.e2e-spec.ts` pode falhar só na máquina local por dead-letters órfãs acumuladas no banco de desenvolvimento; o CI usa banco limpo.
- `proxy-affinity.e2e-spec.ts`, caso "dois PUT SINGLE concorrentes", tem falha intermitente por timeout do pool no primeiro arquivo frio. Rode de novo antes de chamar de regressão.
- Prova por mutação (quebrar o código de propósito para ver o teste falhar) só vale com controle positivo antes: sem dependências instaladas, o Vitest roda zero testes e parece passar.
- `npm run lint` e `npm run format:check` olham o repositório inteiro, inclusive arquivos locais não versionados. Arquivo solto na raiz ou em `apps/` quebra os dois.
- `npm ls` acusa `invalid` em `@fastify/middie` e `find-my-way`: as entradas do lock foram editadas à mão por causa de override (P-112). É esperado.
- O `vitest.config.mts` do gateway força `NODE_ENV=test`, `MAX_SESSIONS=50` e `MAX_SEATS=50`; filas, workers, fan-out e timers não sobem em teste.

## Deploy e volta de versão

O deploy é manual e é do dono (D-027). A IA descreve os passos; nunca opera o Dokploy nem simula ação nele. Mesclar na `main` não publica nada: não existe workflow que publique imagem. O deploy por imagem pronta no GHCR (fase A5, D-052) não está na `main`; o estado dele está no [PLANO](PLANO.md#fases-pendentes).

### Passos do deploy

1. Confirme que o PR está mesclado na `main` com o CI verde.
2. Liste o que vai subir desde o último commit publicado (ver [STATUS](STATUS.md#produção-e-código)) e veja se há migration nova: ela roda sozinha no boot do container.

   ```bash
   # comandos padrão do Git
   git fetch origin
   git log --oneline <ultimo-commit-publicado>..origin/main
   git diff --stat <ultimo-commit-publicado>..origin/main -- apps/gateway/prisma/migrations
   ```

3. Antes de clicar em Deploy, confira as duas condições abaixo. Sem as duas, não faça o deploy.
   - Stop-first: no app do gateway, Update Config e Rollback Config preenchidos com `stop-first` e Stop Grace Period de 30 s, conferidos com o comando de [Configuração do Dokploy](#configuração-do-dokploy). Aplicar essa configuração é o bloqueio B-004, com o estado em [STATUS](STATUS.md#o-que-depende-do-dono). Sem ela, o container novo abre as mesmas contas com o antigo vivo.
   - Backup: se o passo 2 mostrou migration nova, existe um backup do PostgreSQL de produção feito logo antes deste deploy e guardado fora do servidor. A migration roda no boot e não volta atrás (ver [Avisos de volta de versão](#avisos-de-volta-de-versão)). Enquanto a Fase 1 do [PLANO](PLANO.md#fases-pendentes) (bloqueio B-005) não existir, esse backup é um `pg_dump` manual do banco de produção, feito pelo dono.
4. No Dokploy, abra o app do gateway e clique em Deploy. O Dokploy constrói `apps/gateway/Dockerfile` com contexto na raiz. Se o build falhar, a produção não mudou: corrija e repita.
5. Acompanhe os logs do app. A sequência esperada é `[entrypoint] prisma migrate deploy...`, `[entrypoint] iniciando o gateway (node dist/main.js)...`, `Runtime: Node v26.13.1` e a mensagem padrão do Nest `Nest application successfully started`. Procure também `Cannot find module`, `P1001` (banco) e `ECONNREFUSED` (Redis).
6. Abra `https://api.conexozenvo.com/health`: espere 200, `"status":"ok"` e `database`, `redis` e `storage` verdadeiros.
7. Espere as sessões voltarem a WORKING no painel. A reidratação é uma sessão por vez, Baileys primeiro; em 09/09/2026 levou cerca de 3 minutos para 20 sessões.
8. Só então abra o app do painel no Dokploy e clique em Deploy. O Dokploy constrói `apps/dashboard/Dockerfile` com `VITE_API_URL` como Build Time Argument.
9. Abra o painel, entre e percorra as telas alteradas. Opcional: rode o smoke contra o painel publicado.

   ```bash
   # origem: scripts/smoke-dashboard.mjs (usado pelo job imagens do ci.yml)
   node scripts/smoke-dashboard.mjs https://conexozenvo.com
   ```

10. Faça um envio de teste com um número de teste.
11. Registre no [STATUS](STATUS.md#produção-e-código) o commit publicado e a data. No `CHANGELOG.md`, mova o bloco Não lançado para uma seção datada "AAAA-MM-DD Deploy".

### Configuração do Dokploy

Configuração feita uma vez em cada app. Ela vive no Dokploy, fora do repositório; só o HEALTHCHECK dos Dockerfiles é verificável pelo código.

| Item                                  | Valor                                                                                                                                                                 | Por quê                                                                                                                                                                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipo do app                           | Application, Build Type Dockerfile                                                                                                                                    | com Nixpacks o build falha com `No start command could be found`                                                                                                                                                                                                                             |
| Dockerfile Path e Docker Context Path | `apps/gateway/Dockerfile` ou `apps/dashboard/Dockerfile`, contexto `.`                                                                                                | os Dockerfiles copiam arquivos da raiz do monorepo                                                                                                                                                                                                                                           |
| Porta do container                    | gateway 3000; painel 80                                                                                                                                               | porta errada no domínio dá 502                                                                                                                                                                                                                                                               |
| Volume do gateway                     | Volume Mount com caminho `/data/wwebjs` (nome usado até hoje: `gateway-wwebjs`)                                                                                       | sem ele, cada deploy apaga o perfil do whatsapp-web.js e a sessão pede QR de novo (incidente de 13 e 14/08/2026)                                                                                                                                                                             |
| Réplicas do gateway                   | 1                                                                                                                                                                     | sessão WhatsApp é stateful e o volume é local ao nó                                                                                                                                                                                                                                          |
| Update Config e Rollback Config       | no gateway, em Advanced, Cluster Settings, Swarm Settings: preenchidos com `stop-first` (JSON abaixo); nunca vazios                                                   | com o campo vazio o Dokploy injeta `start-first` (código do Dokploy v0.30.2 conferido em 25/09/2026, D-020) e o container novo abre as mesmas contas com o antigo vivo; aplicar esta configuração é o bloqueio B-004, com o estado em [STATUS](STATUS.md#o-que-depende-do-dono)              |
| Stop Grace Period do gateway          | `30000000000` (30 s; o campo é em nanossegundos), na mesma tela                                                                                                       | o `onModuleDestroy` do `SessionManager` espera até 15 s pelo encerramento dos motores, e depois ainda fecham as filas                                                                                                                                                                        |
| Health Check do Swarm                 | vazio                                                                                                                                                                 | a issue Dokploy [#5171](https://github.com/Dokploy/dokploy/issues/5171) (aberta em 24/08/2026, ainda aberta em 25/09/2026, não reconferida depois) prende as tasks em `Starting`; o HEALTHCHECK do `apps/gateway/Dockerfile` (`curl` em `/health`, 30 s, start-period 60 s) continua valendo |
| `VITE_API_URL` do painel              | Build Time Argument com a URL da API                                                                                                                                  | é embutida no build; sem ela o login responde 405                                                                                                                                                                                                                                            |
| Environment do gateway                | as variáveis de [Variáveis de ambiente](#variáveis-de-ambiente); `NODE_ENV=production`; `CORS_ORIGIN` igual à origem exata do painel; `WWEBJS_DATA_PATH=/data/wwebjs` | em 13/08/2026 o editor de variáveis do Dokploy só aplicou a mudança no Deploy seguinte; reabra e confira a linha depois de salvar                                                                                                                                                            |

Update Config:

```json
{
  "Parallelism": 1,
  "Delay": 10000000000,
  "FailureAction": "rollback",
  "Order": "stop-first"
}
```

Rollback Config:

```json
{
  "Parallelism": 1,
  "Order": "stop-first"
}
```

O Dokploy v0.30.2 aceita nesses campos só `Parallelism` e `Order` (obrigatórias) e `Delay`, `FailureAction`, `Monitor` e `MaxFailureRatio` (opcionais), com tempo em nanossegundos. A configuração vale a partir do Deploy seguinte. Custo do stop-first: 30 a 90 segundos de API fora por deploy, e imagem quebrada vira indisponibilidade, por isso as guardas de build existem.

Conferência, feita pelo dono no servidor. O esperado é `"Order":"stop-first"` nos dois JSON e `30s` no fim. O `--format` mostra a duração em texto; com `{{json .Spec.TaskTemplate.ContainerSpec.StopGracePeriod}}`, o mesmo valor sai em nanossegundos, `30000000000`.

```bash
# comando padrão do Docker Swarm; formato do guia antigo do bloqueio B-004
docker service inspect <servico-do-gateway> --format '{{json .Spec.UpdateConfig}} {{json .Spec.RollbackConfig}} {{.Spec.TaskTemplate.ContainerSpec.StopGracePeriod}}'
```

### Como voltar uma versão

A `main` não publica imagem em registry: cada deploy reconstrói a imagem a partir do código. Voltar uma versão é publicar de novo o código anterior.

1. Reverta pelo fluxo normal de PR, a partir da `main`.

   ```bash
   # comandos padrão do Git; branch feature/* conforme o CLAUDE.md
   git fetch origin
   git switch -c feature/reverter-<assunto> origin/main
   git revert -m 1 <sha-do-merge>
   git push -u origin feature/reverter-<assunto>
   ```

2. Abra o PR, espere o CI verde e mescle.
3. Faça o Deploy manual do gateway e confira como nos [Passos do deploy](#passos-do-deploy). Se a reversão tocou o painel, faça o Deploy dele depois.
4. Registre o que voltou e por quê no [STATUS](STATUS.md) e no `CHANGELOG.md` (seção Não lançado, no tipo que couber); o incidente vai para o [ERROS](ERROS.md).

### Avisos de volta de versão

- Migrations não voltam. A imagem antiga roda sobre o schema novo. As migrations do projeto são aditivas, mas a compatibilidade de cada imagem antiga com o schema novo não foi testada. Nunca reverta migration à mão.
- O rollback por registry do Dokploy exige um registry configurado no app, o que não está definido no projeto.
- O rollback automático do Swarm (`FailureAction: rollback`) volta a spec anterior, que aponta para a mesma etiqueta de imagem recém-construída (leitura do código do Dokploy em 23/09/2026). Serve de rede quando a task nem sobe, mas não volta código.
- Chave de API com escopo vira ADMIN em versão anterior ao PR #51 (commit `2516b5b`, D-055), que não conhece escopos. Antes de voltar para uma versão assim, inclusive a `768fb26` do último deploy documentado, revogue na tela API keys as chaves com escopo.
- Voltar para uma versão anterior à migration `20260925203458_reacoes_encaminhada` (inclusive a `768fb26`) deixa o reply-rate de 7 dias subestimado: as reações recebidas entre o deploy e a volta ficam em `wa_message_reactions`, que a imagem antiga não lê (D-028). O efeito dura até essa janela sair dos 7 dias. Com `GUARDRAIL_ENFORCE=true`, nesse período não chame `GET /api/guardrail/:sessionId`; se uma sessão estiver perto do corte, baixe `quarantineMult` e `throttleMult` com `PATCH /api/guardrail/config` ou ponha `GUARDRAIL_ENFORCE=false` até a janela passar.
- Com `GUARDRAIL_ENFORCE=true`, `GET /api/guardrail/:sessionId` aplica a transição de estado; não é só leitura. Para olhar sem mudar o estado depois de uma volta de versão, use `GET /api/sessions/:id/health`, `GET /api/observability/reply-rate/:sessionId?window=7` ou `/health`. Valor gravado por `PATCH /api/guardrail/config` não volta sozinho ao da variável (ver [Guard-rail e cota de verificação](#guard-rail-e-cota-de-verificação)).
- Não reinicie o gateway em rajada tentando destravar: com sessão real conectada, o WhatsApp derruba ou desloga a sessão. Um deploy, uma verificação.

## Diagnóstico em produção

### Logs

- O dono lê os logs na aba Logs do app no Dokploy. Em produção o log é JSON (pino), uma linha por evento.
- São dois níveis: `LOG_LEVEL` para a aplicação (padrão `info` em produção) e `WA_LOG_LEVEL` para os motores (padrão `error`; o `env.production.example` usa `warn`). Com `warn`, os `info` dos motores somem; em 13/08/2026 isso impediu achar um travamento até subir o nível para `info` temporariamente.
- O filtro de busca de logs do Dokploy quebrou com `:` no termo em 13/08/2026: busque termos sem dois-pontos. Em leituras longas, limite a cauda (até 10000 linhas) antes de filtrar.

### Convenção de log

- Regra para código novo: todo `catch` registra o erro. Ao passar objeto ao logger, o erro vai na chave `err`: `logger.error({ err }, 'mensagem')`.
- O logger da aplicação tem apelidos (`e`, `error`, `cause`, `exception`, em `errorAliasSerializers` de `bootstrap/log-redaction.ts`) como rede de segurança. O logger pino dos motores, criado no `SessionManager` com `WA_LOG_LEVEL`, não tem: lá, `{ e }` vira `"e":{}`.
- Boa parte do código existente usa o `Logger` do Nest com a mensagem em texto, sem stack, e há `catch` que não registra (por exemplo `checkDatabase` em `modules/health/health.service.ts`, que só devolve `false`).
- Não use `console.*` no gateway. `bootstrap/console-bridge.ts` manda o `console.*` das bibliotecas para o pino (`log` e `info` viram `debug`).
- `LoggingExceptionFilter` (`bootstrap/logging-exception.filter.ts`) registra uma linha por exceção com método, rota mascarada, status, código, sessão, quem chamou e `reqId`: 4xx em `warn`, 5xx em `error` com stack. A resposta da API não muda.
- Log de requisição (`bootstrap/http-logger.ts`): GET 2xx não aparece, mutações em `info`, 4xx em `warn`, 5xx em `error`; `/health` e `/metrics` só aparecem com 5xx.
- `bootstrap/log-redaction.ts` mascara os cabeçalhos `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key` e `x-webhook-signature` e os parâmetros de query `token`, `access_token`, `refresh_token`, `api_key`, `apikey`, `x-api-key`, `secret`, `password`, `signature`, `code` e `key`. Se mexer nos serializers, rode `log-redaction.pino-http.spec.ts`, que testa com o pino-http real.

### Verificações por HTTP

| Rota                                         | O que mostra                                                                                                                                               | Efeito                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `GET /health`                                | `status` (`ok`, `degraded` ou `unhealthy`), `checks.database`, `checks.redis`, `checks.storage`, uso de memória, versão                                    | nenhum                                                                             |
| `GET /metrics` com `METRICS_TOKEN`           | métricas Prometheus: sessões por status (`wa_sessions`), mensagens por direção, erros de processo, desconexões por motor e código (`wa_disconnects_total`) | nenhum                                                                             |
| `GET /api/sessions/:id/health`               | estado do guard-rail, reply-rate, taxas de entrega e leitura, restrição ativa                                                                              | atualiza o retrato de reply-rate em `session_metrics`; não muda o estado da sessão |
| `GET /api/observability/timeline/:sessionId` | linha do tempo de status e erros da sessão                                                                                                                 | nenhum                                                                             |
| `GET /api/guardrail/config`                  | limiares efetivos do guard-rail                                                                                                                            | nenhum                                                                             |
| `GET /api/guardrail/:sessionId`              | avalia a sessão                                                                                                                                            | grava a transição quando `GUARDRAIL_ENFORCE=true`                                  |

Detalhes de cada rota no [INTEGRACAO](INTEGRACAO.md).

### Versão do protocolo Baileys

- Cada tentativa de conexão Baileys registra no log da aplicação, no nível padrão de produção, a linha `Baileys protocolo <sessionId>: versão <versão> (<fonte>)` (`SessionManager`, em `modules/sessions/application/session-manager.service.ts`).
- A fonte é `latest` (consulta nova confirmada), `cache` (confirmada há menos de 12 h), `stale-cache` (última confirmada, já vencida), `bundled` (a embutida na biblioteca) ou `canary-override` (sessão canário).
- A consulta `fetchLatestBaileysVersion()` espera no máximo 3 s e não se repete em menos de 30 s. Só uma resposta `isLatest: true` renova o cache de 12 h. Se a consulta falha, estoura o tempo ou devolve `isLatest: false`, a conexão usa a última versão confirmada ou a embutida, e o motor registra um aviso no log dos motores, visível só com `WA_LOG_LEVEL` em `warn` ou mais detalhado (`latestBaileysVersion` em `modules/sessions/infrastructure/baileys/baileys.engine.ts`).
- Para testar uma versão candidata em uma sessão de teste, defina juntas `BAILEYS_PROTOCOL_VERSION` e `BAILEYS_PROTOCOL_CANARY_SESSION_ID` (ver [Motores e proxies](#motores-e-proxies)). Só uma das duas impede o boot (`validateEnv` em `bootstrap/config.ts`). As outras sessões não mudam. Pôr ou tirar as variáveis exige Deploy manual em janela calma.

### Coleta do guard-rail e GUARDRAIL_ENFORCE

- A coleta grava, uma linha por sessão num arquivo JSONL, o estado atual do guard-rail e o que ele faria, mais a config efetiva. Os scripts são `scripts/guardrail-observe.mjs` e `scripts/coleta.sh`, que lê a chave de `scripts/coleta.secret.local` (ignorado pelo Git).
- Ela chama `GET /api/guardrail/:sessionId` para cada sessão. Com `GUARDRAIL_ENFORCE=true`, essa rota aplica transição de estado: a coleta é ação operacional, rodada só em janela combinada com o dono.
- A rota não libera chave com escopo: a coleta precisa de chave sem escopo (preset Completo). Sem `GATEWAY_URL`, o script usa a API de produção.
- Use sempre um arquivo novo. `docs/observacao/guardrail-m2.jsonl` é o histórico da coleta de 07/2026, e os dois scripts se recusam a gravar nele.

```bash
# origem: cabeçalho de scripts/guardrail-observe.mjs
GATEWAY_API_KEY=<chave> node scripts/guardrail-observe.mjs docs/observacao/guardrail-AAAA-MM-DD.jsonl

# origem: cabeçalho de scripts/coleta.sh (lê GATEWAY_API_KEY de scripts/coleta.secret.local)
bash scripts/coleta.sh docs/observacao/guardrail-AAAA-MM-DD.jsonl
```

Ligar ou desligar o enforce é decisão do dono (D-017; a janela de observação antiga é a D-005): no Environment do gateway no Dokploy, `GUARDRAIL_ENFORCE=true` ou `false`, Save e Deploy. Depois, confira o campo `enforce` em `GET /api/guardrail/config`.

### Consultas somente leitura no PostgreSQL

O dono roda estas consultas no terminal do serviço PostgreSQL do Dokploy; a IA não acessa o banco de produção. Existência de usuário só de leitura no banco de produção: não verificado. Use só as consultas abaixo, todas `SELECT`. Elas não leem senha de proxy (`proxies.password`) nem credenciais de sessão (`wa_sessions.creds`, `wa_auth_keys`); não as acrescente.

Sessões por status:

```sql
SELECT name, engine, status, autostart, "updatedAt"
FROM wa_sessions
ORDER BY "updatedAt" DESC;
```

Estado do guard-rail por sessão:

```sql
SELECT s.name, g.state, g.reason, g."restrictionUntil"
FROM session_guardrail g
JOIN wa_sessions s ON s.id = g."sessionId"
ORDER BY s.name;
```

Sessões SINGLE com proxy ausente, removido, desabilitado ou DEAD (não conectam, mesmo com `WA_REQUIRE_PROXY=false`):

```sql
SELECT w.id, w.name, w.engine, w.status,
       a."currentProxyId", p.position, p.enabled, p.status AS proxy_status,
       CASE
         WHEN a."currentProxyId" IS NULL THEN 'SEM_PIN'
         WHEN p.id IS NULL THEN 'PROXY_REMOVIDO'
         WHEN NOT p.enabled THEN 'DESABILITADO'
         WHEN p.status = 'DEAD' THEN 'DEAD'
       END AS motivo
FROM wa_sessions w
JOIN session_proxy_assignments a ON a."sessionId" = w.id
LEFT JOIN proxies p ON p.id = a."currentProxyId"
WHERE a.mode = 'SINGLE'
  AND (a."currentProxyId" IS NULL OR p.id IS NULL
       OR NOT p.enabled OR p.status = 'DEAD')
ORDER BY w.name;
```

Sessões RANGE e GLOBAL_ROUND_ROBIN com candidatos elegíveis (zero candidatos significa falha explícita ao conectar):

```sql
SELECT w.id, w.name, a.mode, a."rangeStart", a."rangeEnd", a."currentProxyId",
       count(p.id) AS candidatos_elegiveis,
       coalesce(bool_or(p.id = a."currentProxyId"), false) AS atual_elegivel
FROM wa_sessions w
JOIN session_proxy_assignments a ON a."sessionId" = w.id
LEFT JOIN proxies p
  ON p.enabled AND p.status <> 'DEAD'
 AND (a.mode = 'GLOBAL_ROUND_ROBIN'
      OR (a.mode = 'RANGE' AND p.position BETWEEN a."rangeStart" AND a."rangeEnd"))
WHERE a.mode IN ('RANGE', 'GLOBAL_ROUND_ROBIN')
GROUP BY w.id, w.name, a.mode, a."rangeStart", a."rangeEnd", a."currentProxyId"
ORDER BY w.name;
```

Sessões sem atribuição de proxy ou em modo NONE (as únicas que usam saída direta enquanto `WA_REQUIRE_PROXY=false`):

```sql
SELECT w.id, w.name, w.engine, w.status
FROM wa_sessions w
LEFT JOIN session_proxy_assignments a ON a."sessionId" = w.id
WHERE a."sessionId" IS NULL OR a.mode = 'NONE'
ORDER BY w.name;
```

Dead-letters de webhook ainda não reentregues (a reentrega é `POST /api/webhooks/dead-letters/redeliver`, descrita no [INTEGRACAO](INTEGRACAO.md)):

```sql
SELECT "webhookId", count(*) AS pendentes, max("failedAt") AS ultima_falha
FROM webhook_dead_letters
WHERE "redeliveredAt" IS NULL
GROUP BY "webhookId";
```

Campanhas em andamento:

```sql
SELECT id, name, status, "scheduleEpoch", "sentCount", "failedCount", total
FROM campaigns
WHERE status = 'RUNNING';
```

### Contagens somente leitura no Redis

O dono roda estes comandos no Redis de produção, com a mesma autenticação e o mesmo banco lógico do gateway (`REDIS_URL` ou `REDIS_DB`). A estrutura das chaves (lista para `wait` e `active`, conjunto ordenado para `delayed` e `failed`) é a documentada pelo BullMQ. Troque `campaigns` por `webhooks` para a outra fila.

```text
LLEN bull:campaigns:wait
ZCARD bull:campaigns:delayed
LLEN bull:campaigns:active
ZCARD bull:campaigns:failed
```

Não drene fila, não rode `obliterate` nem `FLUSHDB`, não apague chaves em massa. Campanha pausada é estado no PostgreSQL, não pausa da fila.

### Senha do painel perdida

- O `AdminSeeder` só cria o OWNER quando a tabela `users` está vazia. Mudar `DASHBOARD_PASSWORD` depois não altera o usuário existente.
- Um OWNER redefine a senha de outro usuário na tela Usuários.
- Recuperar o acesso quando o único OWNER perdeu a senha: não definido no projeto. Não há script para isso, e o SQL dos guias antigos usava um nome de tabela que não existe mais.
- Para separar credencial errada de painel mal configurado, chame `POST /api/auth/login` direto na API: 401 é credencial errada. Se a API aceita e o painel falha com 405, o painel está chamando o próprio domínio porque o build saiu sem `VITE_API_URL`.

## Rotinas periódicas

| Rotina                                                 | Quando                                                                                | Como                                                                                                                                                    | Onde registrar                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Advisories de repositório (o que o `npm audit` não vê) | todo dia às 10:23 UTC (07:23 em Brasília), automático                                 | workflow `.github/workflows/advisories.yml`; leitura, execução manual e aceite em [checar-advisories](how-to/checar-advisories.md)                      | aceite em `scripts/checar-advisories.config.json`; pendência no [PLANO](PLANO.md)         |
| `npm audit`                                            | a cada execução do CI (informativo) e na triagem de dependências                      | passo "Auditoria npm" do `ci.yml`; comando abaixo                                                                                                       | pendência no [PLANO](PLANO.md)                                                            |
| Triagem de dependências                                | mensal (cadência da agenda antiga de 23/09/2026); última rodada em 30/11/2026 (D-054) | comandos abaixo; regras em [Cuidados de segurança](#cuidados-de-segurança)                                                                              | [DECISOES_TECNICAS](DECISOES_TECNICAS.md) e seção [Stack e ambientes](#stack-e-ambientes) |
| Build do WhatsApp Web do whatsapp-web.js               | antes de usar o motor whatsapp-web.js em sessão real                                  | conferir a versão padrão `2.3000.1045101284-alpha` ou definir `wwebjsWebVersion` por sessão em `PATCH /api/sessions/:id/config` (vale no próximo start) | [PLANO](PLANO.md)                                                                         |
| Teste de restauração de backup                         | trimestral, quando houver backup                                                      | não há backup no projeto (Fase 1 do PLANO, bloqueio B-005)                                                                                              | [PLANO](PLANO.md#fases-pendentes)                                                         |
| Ensaio de volta de versão                              | trimestral                                                                            | nunca executado; seguir [Como voltar uma versão](#como-voltar-uma-versão) num momento sem sessão crítica                                                | [STATUS](STATUS.md) e [ERROS](ERROS.md)                                                   |
| Revisão deste documento e do README                    | a cada deploy ou a cada 3 meses sem deploy                                            | ler do começo ao fim e atualizar o cabeçalho "Vale para"                                                                                                | este arquivo                                                                              |

```bash
# checagem manual de advisories (origem: docs/how-to/checar-advisories.md)
node scripts/checar-advisories.mjs --informativo

# auditoria do npm, igual ao CI (origem: .github/workflows/ci.yml)
npm audit --audit-level=high --omit=dev

# triagem de versões (comandos padrão do npm, usados na rodada de 30/11/2026)
npm outdated --all --long
npm audit --json
npm view <pacote> dist-tags time
```

## Cuidados de segurança

Regras que protegem a produção, os dados e o contrato da API. Valem em qualquer alteração.

| Tema                  | Regra                                                                                                                                                                                                                                                                                                                                                               | Onde no código                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Contrato da API       | a `/api` atual é a v1 de fato: mudança só aditiva; quebra exige plano `/api/v1`; payload muda junto com `packages/contracts` no mesmo commit                                                                                                                                                                                                                        | `packages/contracts/src/index.ts`                                                                            |
| Rotas para IA         | rota nova nasce negada para chave com escopo; liberar exige `@RequiresScope`, a tabela de `api-key-scope-routes.spec.ts` e o [INTEGRACAO](INTEGRACAO.md); mudou rota usada por IA, mude `docs/ia/ferramentas.json` e `docs/ia/README.md` no mesmo PR                                                                                                                | `modules/iam/interface/roles.decorator.ts`                                                                   |
| Autorização           | ação administrativa tem `@MinRole`; o painel só esconde cartões, quem nega é o gateway                                                                                                                                                                                                                                                                              | `modules/iam/interface/roles.guard.ts`                                                                       |
| Sessão do painel      | não renomeie o cookie `token` (o SSE lê esse nome); cookie `secure` depende de `NODE_ENV=production`                                                                                                                                                                                                                                                                | `modules/iam/interface/auth.controller.ts`                                                                   |
| CSRF e CORS           | `CORS_ORIGIN` igual à origem exata do painel; o CORS não libera `X-Api-Key` para navegador                                                                                                                                                                                                                                                                          | `main.ts`; `modules/iam/interface/csrf.ts`                                                                   |
| Validação de entrada  | todo corpo e query passam por schema zod (`safeParse`) antes de chegar à regra                                                                                                                                                                                                                                                                                      | `interface/dto.ts` do módulo ou o próprio controller, como em `modules/iam/interface/branding.controller.ts` |
| Borda HTTP            | decisões de borda (rate limit, auditoria, log) usam a rota resolvida, nunca `req.url` (D-025)                                                                                                                                                                                                                                                                       | `bootstrap/route-url.ts`                                                                                     |
| Saída de rede         | URL vinda de cliente (webhook, `mediaUrl`, foto por URL) passa por `safe-fetch`, que bloqueia rede privada, loopback e metadata; `EGRESS_ALLOW_PRIVATE` só em desenvolvimento                                                                                                                                                                                       | `shared-kernel/safe-fetch.ts`                                                                                |
| Segredos              | `.env` nunca vai para o Git; produção usa o Environment do Dokploy; `VITE_*` é público                                                                                                                                                                                                                                                                              | `.gitignore`; `apps/gateway/env.production.example`                                                          |
| Segredos persistidos  | hoje não há cifragem: `wa_sessions.creds`, `wa_auth_keys`, `proxies.password` e `webhooks.secret` ficam em texto no banco; acesso ao banco equivale a acesso às contas (pendência P-035 no [PLANO](PLANO.md))                                                                                                                                                       | nenhuma chamada de cifra em `apps/gateway/src`                                                               |
| Logs                  | nunca logar segredo; a redação mascara os cabeçalhos `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key` e `x-webhook-signature` e os parâmetros de query `token`, `secret`, `password`, `signature`, `code`, `key` e variações (lista completa em [Convenção de log](#convenção-de-log))                                                   | `bootstrap/log-redaction.ts`                                                                                 |
| Dados internos        | `raw` não sai em webhook, SSE nem fan-out                                                                                                                                                                                                                                                                                                                           | `webhook-dispatcher.service.ts`; `events.controller.ts`; `event-fanout.ts`                                   |
| Booleanos de ambiente | só com `envBool`; `z.coerce.boolean()` transforma `"false"` em true (D-007)                                                                                                                                                                                                                                                                                         | `bootstrap/config.ts`                                                                                        |
| Padrões seguros       | bloqueios que se relaxam por variável têm padrão seguro; o boot falha alto com o nome da variável inválida                                                                                                                                                                                                                                                          | `bootstrap/config.ts`                                                                                        |
| Limites               | rate limit global de 600 pedidos por minuto por IP (o `/health` fica fora), 10 logins por minuto e, no link público de conexão, 120 consultas e 10 pedidos de QR por minuto; `RATE_LIMIT_MAX=0` desliga todos e não se usa em produção; upload multipart até 100 MB por arquivo (fixo no código); mídia por URL até `MEDIA_MAX_BYTES`                               | `bootstrap/rate-limit.ts`                                                                                    |
| Anti-ban              | sem verificação de existência de número no envio; bloqueios do guard-rail não se contornam; `GUARDRAIL_ENFORCE` só muda com decisão do dono                                                                                                                                                                                                                         | `modules/guardrail/guardrail.service.ts`                                                                     |
| Dependências          | instalar com `npm ci --strict-allow-scripts`; dependência nova exige decidir o script em `allowScripts`, por versão exata; TypeScript fixo em 5.9.3 e `@nestjs/cli` na 11; nenhuma pré-release exceto o Baileys; PostgreSQL 18 e Redis 7 até o diagnóstico B-007; nunca seguir o `fixAvailable` do `npm audit` sem ler o `via` (em 30/11/2026 ele propôs downgrade) | `package.json`                                                                                               |
| Motores               | patches dos motores conferidos por `scripts/guardas-build.sh patches`; Node fixado por digest nos dois estágios do `apps/gateway/Dockerfile`                                                                                                                                                                                                                        | `patches/`; `scripts/guardas-build.sh`                                                                       |
| Container             | o gateway inicia como root só para corrigir o dono de `/data/wwebjs` e desce para o usuário `node` (uid 1000) com `gosu`; a imagem do painel não declara usuário (usuário do processo do nginx não verificado)                                                                                                                                                      | `apps/gateway/docker-entrypoint.sh`; `apps/dashboard/Dockerfile`                                             |
| Produção              | a IA não opera o Dokploy nem acessa o banco de produção; as consultas de [Diagnóstico em produção](#diagnóstico-em-produção) são rodadas pelo dono, que devolve o resultado; mudanças operacionais são descritas para o dono executar                                                                                                                               | `CLAUDE.md`                                                                                                  |

## Siglas usadas no código

Comentários do código citam estas siglas. As de processo antigo ficam aqui só para quem precisar achar a origem.

| Sigla                           | O que é                                                                                                                                                                                                                                                                                           | Onde achar                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-xxx                           | decisão técnica                                                                                                                                                                                                                                                                                   | [DECISOES_TECNICAS](DECISOES_TECNICAS.md); D-052 está reservada à fase A5 e D-056 registra a reorganização desta documentação                      |
| P-xxx                           | pendência técnica                                                                                                                                                                                                                                                                                 | abertas no [PLANO](PLANO.md); para uma P-xxx que não estiver lá, procure no `CHANGELOG.md` ou no histórico do Git (`git log --oneline -S "P-041"`) |
| B-xxx                           | bloqueio que depende do dono                                                                                                                                                                                                                                                                      | [STATUS](STATUS.md#o-que-depende-do-dono) e [PLANO](PLANO.md)                                                                                      |
| G1 a G8                         | camadas do guard-rail: G1 idempotência de envio, G2 origem `api` ou `phone`, G3 ACK, G4 reply-rate com maturação de 72 h, G5 máquina de estados com quarentena e 423, G6 eventos de saída e dead-letter, G7 rotas de saúde e override, G8 config de envio por sessão, presença e marcar como lida | [FSD](FSD.md); código em `modules/guardrail` e `modules/observability`                                                                             |
| LID e PN                        | LID é o identificador anônimo da Meta que esconde o telefone; PN é o número de telefone no JID `@s.whatsapp.net`                                                                                                                                                                                  | [FSD](FSD.md)                                                                                                                                      |
| 423                             | HTTP 423 com código `SESSION_QUARANTINED`: envio barrado pelo guard-rail ou por restrição do WhatsApp                                                                                                                                                                                             | [INTEGRACAO](INTEGRACAO.md)                                                                                                                        |
| N1 a N8                         | tratamentos no node n8n, que vive em outro repositório (N7 é o desvio no 423)                                                                                                                                                                                                                     | fora deste repositório                                                                                                                             |
| E1 a E32                        | etapas do roteiro de 09 a 12/2026, uma etapa por conversa                                                                                                                                                                                                                                         | `CHANGELOG.md` e as decisões D-xxx ligadas                                                                                                         |
| M0 a M6                         | ondas de melhoria do processo antigo                                                                                                                                                                                                                                                              | as pendentes estão no [PLANO](PLANO.md)                                                                                                            |
| A1 a A11                        | ondas de adoção da base de processo antiga (A1 backup, hoje Fase 1 do PLANO; A3 datas com fuso, dentro da Fase 13; A5 deploy por imagem, Fase 6)                                                                                                                                                  | [PLANO](PLANO.md#fases-pendentes)                                                                                                                  |
| R0 a R21                        | regras do processo antigo                                                                                                                                                                                                                                                                         | as que valem estão em [Cuidados de segurança](#cuidados-de-segurança) e [O que não fazer](#o-que-não-fazer)                                        |
| W1 a W8                         | ondas de trabalho no motor whatsapp-web.js em 08/2026                                                                                                                                                                                                                                             | histórico do Git                                                                                                                                   |
| F0 a F9 (e F7.2, F9.5)          | fases do blueprint original de 06/2026; `§` seguido de número nos comentários aponta para seção desse blueprint, que saiu do repositório                                                                                                                                                          | histórico do Git                                                                                                                                   |
| C1 a C10                        | correções e recortes de teste do guard-rail citados nos testes (por exemplo, C2: só envio frio com mais de 72 h entra no reply-rate)                                                                                                                                                              | o comentário onde a sigla aparece                                                                                                                  |
| WA-xx, ABE-xx, UP-xx (e CON-xx) | achados da revisão de código de 09/09/2026: WA motores, ABE backend, UP atualizações, CON contatos (este não aparece no código)                                                                                                                                                                   | execução nas pendências P-027 a P-040 do [PLANO](PLANO.md); relatório no histórico do Git                                                          |
| "item N da auditoria 07/2026"   | achado da auditoria de código de 07/2026                                                                                                                                                                                                                                                          | histórico do Git                                                                                                                                   |

## Como registrar progresso

Ao fim de toda alteração, no mesmo commit do código:

1. Atualize o [STATUS](STATUS.md): o que foi feito, a data e o próximo passo. O arquivo é sobrescrito.
2. Se aconteceu um erro, registre no [ERROS](ERROS.md): data, sintoma, causa, solução e prevenção. O arquivo só cresce.
3. Se uma fase foi concluída, adicionada ou reordenada, atualize o [PLANO](PLANO.md). Pendência nova ganha o próximo número P-xxx livre; bloqueio que depende do dono ganha B-xxx no [STATUS](STATUS.md) e no [PLANO](PLANO.md).
4. Registre em `CHANGELOG.md`, seção Não lançado, no tipo que couber: Adicionado, Modificado, Obsoleto, Removido, Corrigido ou Segurança. O projeto não numera versões por entrega e não usa tag.
5. Atualize os outros documentos conforme o que mudou:

   | O que mudou              | Atualizar também                                                                                                                                             |
   | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | rota ou payload          | [INTEGRACAO](INTEGRACAO.md), `packages/contracts`, e `docs/ia/ferramentas.json` e `docs/ia/README.md` se a rota é usada por IA                               |
   | tela, campo ou regra     | [FSD](FSD.md); [COMO-PEDIR-MUDANCAS](COMO-PEDIR-MUDANCAS.md) se o nome da tela aparece lá; [DESIGN](DESIGN.md) se nasceu padrão visual                       |
   | tabela ou migration      | [FSD](FSD.md) e [Banco de dados e persistência](#banco-de-dados-e-persistência)                                                                              |
   | variável de ambiente     | [Variáveis de ambiente](#variáveis-de-ambiente), `apps/gateway/env.example` e `apps/gateway/env.production.example`                                          |
   | dependência ou versão    | [DECISOES_TECNICAS](DECISOES_TECNICAS.md) e [Stack e ambientes](#stack-e-ambientes)                                                                          |
   | comando, pasta ou deploy | este documento                                                                                                                                               |
   | decisão técnica          | [DECISOES_TECNICAS](DECISOES_TECNICAS.md), com novo número D-xxx                                                                                             |
   | deploy feito pelo dono   | [STATUS](STATUS.md#produção-e-código), com commit e data; no `CHANGELOG.md`, mover o bloco Não lançado para a data do deploy, numa seção "AAAA-MM-DD Deploy" |

6. Atualize o cabeçalho "Última revisão" e "Vale para" de cada documento tocado.
7. Faça commit em branch `feature/*`, com mensagem no padrão Conventional Commits em português (`feat:`, `fix:`, `docs:` e os demais tipos do [CLAUDE.md](../CLAUDE.md)).

## O que não fazer

- Não rode `prisma migrate reset`, `prisma db push` nem `prisma migrate dev`: apagam dados ou pedem reset do banco.
- Não edite migration já aplicada: o checksum muda e o banco recusa; a correção é migration nova.
- Não remova nem renomeie coluna no mesmo release que para de usá-la: na volta de versão a imagem antiga roda sobre o schema novo.
- Não mude rota ou payload da `/api` de forma incompatível sem plano `/api/v1`: o node n8n publicado e os integradores quebram.
- Não mude payload sem mudar `packages/contracts` no mesmo commit: gateway e painel divergem em silêncio.
- Não use `:` em jobId do BullMQ: a biblioteca recusa o job; já causou 24 horas de webhooks mudos.
- Não suba o TypeScript além de 5.9.3: o TypeScript 6 quebra o `nest build`.
- Não rode `nest build` com o watch ligado: os dois escrevem em `dist/` e corrompem o build.
- Não reinicie o gateway em rajada com sessão real conectada: o WhatsApp derruba ou desloga a sessão.
- Não deixe efeito crítico (webhook, evento, job) em fire-and-forget com `catch` silencioso sem teste e2e de efeito: a falha fica invisível.
- Não deixe a IA operar ou simular ação no Dokploy: ela descreve os passos e o dono executa.
- Não aponte ferramenta com acesso a banco para o banco de produção: banco, só o local. As consultas de diagnóstico em produção são rodadas pelo dono.
- Não faça deploy de migration sem backup do PostgreSQL de produção guardado fora do servidor: migration não volta atrás.
- Não deixe Update Config e Rollback Config vazios no Dokploy: o Dokploy aplica `start-first` e abre as mesmas contas duas vezes.
- Não preencha o Health Check do Swarm enquanto a issue Dokploy #5171 estiver aberta: as tasks ficam presas em `Starting`.
- Não commite `.env`, credenciais nem dado pessoal real: o repositório guarda o histórico para sempre.
- Não crie coluna nova que guarde segredo sem decidir a cifragem com o dono e registrar a decisão: hoje nenhum segredo persistido é cifrado (P-035).
- Não use `z.coerce.boolean()` em variável de ambiente: `"false"` vira true.
- Não chame `onWhatsApp` no caminho de envio: risco de ban e falso negativo depois de reconexão.
- Não reintroduza `raw` em webhook, SSE ou fan-out: é dado interno de persistência.
- Não grave status no `shutdown()` de um motor: a sessão não reidrata no boot seguinte.
- Não apague linhas órfãs de `session_proxy_assignments`: são a memória de proxy da sessão excluída (D-038).
- Não use `fetch` direto em URL vinda de cliente: passe por `safe-fetch`, que bloqueia SSRF.
- Não decida nada na borda HTTP por `req.url`: a forma absoluta e o percent-encoding contornam a regra.
- Não libere todos os scripts de instalação nem siga o `fixAvailable` do `npm audit` sem ler o `via`: já houve proposta de downgrade.
- Não regenere o `package-lock.json` às cegas: há entradas editadas à mão por causa de override (P-112).
- Não drene fila, não rode `obliterate` nem `FLUSHDB` no Redis de produção: perde jobs de campanha e webhooks.
- Não trate `GET /api/guardrail/:sessionId` como leitura com `GUARDRAIL_ENFORCE=true`: ele grava a transição.
- Não mescle na `main` sem o CI verde: o CI é a única barreira antes do deploy.
- Não reescreva o sistema, não troque a stack nem a arquitetura sem decisão registrada no [DECISOES_TECNICAS](DECISOES_TECNICAS.md): funcionalidades existentes quebram sem aviso.
- Não remova segurança para resolver rápido: cada cuidado acima nasceu de um incidente ou de um risco medido.
- Não mexa em várias áreas no mesmo PR sem explicar o impacto de cada uma: a revisão e a volta de versão ficam impossíveis.
