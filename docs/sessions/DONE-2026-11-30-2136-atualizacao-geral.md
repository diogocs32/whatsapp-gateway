# Sessão: atualizacao-geral

- **Status:** ✅ DONE em código. Branch `feature/atualizacao-geral-2026-11`, sem push, sem PR e sem
  deploy. O dono decide quando publicar e quando abrir o PR.
- **Início:** 30/11/2026 21:36 BRT (rodada de medição de versões e advisories). Fim: 01/12 ~01:30 (fechamento R9 depois da verificação r2).
- **Pedido literal do dono (30/11):** "atualize para versão mais atual do engine de whatzapp e também
  tudo do projeto para o mais atual possivel compativel, faça isso utilizando varios agentes de forma
  organizada, e crie uma skill para as atualizações".
- **Escopo:** dependências npm (gateway, painel, tooling), engines (Baileys, whatsapp-web.js e seus
  patches), Node/nginx das imagens, actions do CI, imagens da infra de dev/CI, guardas de build, docs
  R3/R9 e a skill `.claude/skills/atualizar-dependencias/SKILL.md`.
- **Fora do escopo:** rota, payload, migration e env (nada disso mudou); TypeScript 6/7 e
  `@nestjs/cli` 12 (regra dura); majors sem prova (P-116); infra de produção (Dokploy, Traefik,
  Redis, MinIO: B-006/B-007).
- **Branch:** `feature/atualizacao-geral-2026-11`, na worktree
  `/Users/diogosantos/Projects/conexozenvo-atualizacao-2026-11`, criada da `origin/main=3b9c5b7`
  (merge do PR #48).
- **Organização (vários agentes, como pedido):**
  1. três pesquisas em paralelo: gateway, engines, painel+tooling+infra;
  2. três trilhas de aplicação em sequência na mesma branch, cada uma com seus gates;
  3. uma verificação independente do zero (`rm -rf node_modules` + `npm ci`, docker build sem cache
     e boot do container);
  4. uma rodada de correções dos achados importantes do verificador (middie 9.3.10, docs, skill);
  5. uma segunda verificação independente (r2, HEAD `4e323ce`: aprovado com ressalvas) e o
     fechamento R9 com os achados dela (P-112 corrigida, P-117, nota na B-007, docs restantes).
- **Etapa no roteiro:** E31 (onda 5, manutenção), registrada em `docs/ROTEIRO-ONDAS-2026-09.md`.

## ECO DE LEITURA (R9 v4.3)

- Produção no último SHA documentado `768fb26` (15/09). Auto-deploy desligado (D-027). B-004
  (`stop-first` no Swarm do gateway) continua aberta, e o primeiro deploy do lease (E13/D-039)
  depende dela.
- A5/E29 no PR #46 (`feature/adocao-a5-deploy`) reserva E29, D-052, P-109 e B-008. Esta sessão usa
  D-054 e P-112 a P-116.
- `lid-envio-wwebjs` é a única sessão ativa alheia e ficou intacta: nenhum arquivo dela foi tocado
  além de comentários e do e2e do patch.
- Avisos preservados: E30/E30b (Sessões), E28/D-051 (ProxyPicker), E21 (gates manuais, stop-first,
  P-099/P-100).
- **PENDENCIAS:** P-038 (Prisma/CI), P-055 (guardas), P-059 (wwebjs), P-062 (manutenção), P-106
  (audit) e P-022.

## Decisões (D-054)

- **Engines:**
  - Baileys continua na 7.0.0-rc14 (a `latest`, de 29/07). O patch ganhou o backport do #2900
    (host placeholder `a.whatsapp.net`).
  - whatsapp-web.js vai para a 1.34.8 do registry, que contém o commit `1780711` preso antes, com
    patch reduzido de 238 para 134 linhas.
  - A main `38eb45b` e o #2741 (WIN_HYBRID) ficaram fora (P-115).
- **Resto:** a linha estável mais nova dentro das regras. O middie 9.3.10 entrou por override com
  lock editado à mão (P-112). Detalhes, alternativas e fontes estão na D-054.

## Commits (ordem)

| SHA     | Bloco                                                                             |
| ------- | --------------------------------------------------------------------------------- |
| 34c24f3 | Nest 12.6.3 e Fastify 5.12.8 (fecha as 2 críticas do middie 9.3.4)                |
| 5bca1ac | undici 8.10.2 → 8.12.4 (ProxyAgent/Agent da D-034)                                |
| 1eb142b | Prisma 7.10.0 → 7.10.1 e pg 8.23.1                                                |
| c968889 | BullMQ 6.3.10 → 6.7.10                                                            |
| aeabcfd | AWS SDK 3.1181.0, pino 10.4.0, dotenv 18.0.10                                     |
| aaa4bde | vitest 5.1.2, @swc/core 1.16.22, unplugin-swc 2, tipos                            |
| 877dfa5 | ws 8.23.1 (lock)                                                                  |
| f1e7700 | fast-copy 4.3.4 e ip-address 10.7.7 (lock)                                        |
| 6bc3afe | backport #2900 no patch do Baileys rc14 + guarda + 3 testes                       |
| 24452a1 | whatsapp-web.js 1.34.8 do npm com patch reduzido + guarda/e2e                     |
| 98033ef | proxy-chain 3.0.3 (4 GHSA)                                                        |
| 34bcd4e | sharp 0.35.6, music-metadata 11.16.1 e transitivas do Baileys (lock)              |
| 6b29303 | React 19.3.1, Vite 8.4.0, Tailwind 4.3.5 e tooling raiz                           |
| 0c0a255 | concurrently 10.0.7                                                               |
| 3c54903 | React Router 8.5.3 no lugar do react-router-dom 7.18.4                            |
| dddee41 | Node 26.13.1 nas imagens e no CI (undici embutido 8.12.4)                         |
| 06bdc1e | nginx 1.30.8 e actions checkout v7.0.1 / setup-node v7.1.0                        |
| 92494c4 | Postgres 18.7 e Redis 7.4.12 por digest no dev/CI                                 |
| 7b8d0f8 | `@fastify/middie` 9.3.10 por override + lock + piso na guarda (GHSA-4c7f, P-112)  |
| 6c8f3b2 | skill `.claude/skills/atualizar-dependencias/SKILL.md` (1ª versão)                |
| 4e323ce | reconciliação R3/R9 (CLAUDE, BASE, README, MAPA, DECISOES, PENDENCIAS...)         |
| (final) | R9 com os achados da verificação r2 (P-112, P-117, B-007, roteiro E31) e skill v2 |

## Provas

- **Gates na verificação r1 (HEAD 92494c4, do zero):** todos verdes e iguais à linha de base.
  - `npm ci` com os 2 patches; generate (Client 7.10.1); tsc do gateway e do painel; lint;
    format:check.
  - depcruise 307/1166/0. A queda de 309 para 307 vem do fix #1128 do dependency-cruiser 18.9, que
    deduplica os stubs; o conjunto de módulos é o mesmo.
  - test:unit 1313 + 363; `test -w apps/gateway` com 122 arquivos / 1993 testes; painel 363.
  - gateway:build + verificar-deps-runtime (219 arquivos / 33 pacotes); dashboard:build.
  - docker build do painel (nginx 1.30.8, smoke-dashboard ok) e do gateway `--no-cache` (guardas e
    smokes sharp/brace-expansion/ip-address em Node 26.13.1).
  - Boot do container contra banco descartável: /health ok, 401/201/429.
- **Depois do middie (7b8d0f8):**
  - `test -w apps/gateway`: 122/1993.
  - `npm ci`, `npx npm@11.19.1 ci --strict-allow-scripts` e `npm install` mantêm a 9.3.10.
  - Guarda de deps ok, e a prova negativa com 9.3.9 falha.
  - Boot do `dist` local contra o banco descartável `corr_middie_tmp` e o Redis db 9 da infra de dev,
    os dois removidos depois: /health ok (banco, Redis, storage); API key inválida 401; login 201 com
    cookie; 10 variantes 401 e a 11ª 429; pino-http logando pelo middie; nenhum log de nível 50/60.
- **Verificação r2 (01/12, HEAD 4e323ce, do zero, sem corrigir nada):** aprovado com ressalvas.
  - `npm ci` (990 pacotes, os 2 patches com ✔); generate; tsc do gateway e do painel; lint;
    format:check; depcruise.
  - test:unit 70/1313 + 18/363; `test -w apps/gateway` 122/1993 em 314 s (9 linhas ERROR
    esperadas, iguais à base); painel 363.
  - gateway:build, dashboard:build (chunk index 284.79 kB, base 285.49 kB) e as guardas
    patches/dist/deps.
  - docker build do painel (nginx 1.30.8, `nginx -t`, smoke-dashboard) e do gateway (guardas e
    smokes dentro do build; Node v26.13.1, undici 8.12.4).
  - Boot da IMAGEM do gateway contra o banco descartável `cz_verif_r2` e o Redis db 9: 35
    migrations, /health ok em ~12 s, 401, login 201, 10×401 e a 11ª 429, forma absoluta ambígua 400. Tudo removido no fim.
  - `require` das duas engines a partir do dist; o proxy-chain 3 carrega por require(esm).
  - Ressalvas viraram P-112 (texto corrigido: os dois overrides são desta rodada), P-113 (zod),
    P-117 (e2e do proxy-chain, undici em `pacotes`, comentários 1.34.7) e o 📎 01/12 da B-007
    (infra do advisories).
- **Advisories:**
  - checar-advisories caiu de 127 para 75 pendências. No lockfile/runtime caiu de 52 para 0. As 75
    restantes são de Dokploy (30 critical + 28 high, corrigidas a partir da 0.31.1) e Traefik (17
    high, até a v3.7.19) e dependem do dono (B-007).
  - npm audit caiu de 44 (2 critical, 19 high) para 20 (0 critical, 14 high, 6 moderate). O residual
    está em P-113/P-114.
- **Regras:**
  - TypeScript 5.9.3 nas 19 resoluções; CLI 11.0.24.
  - A única pré-release nova é o Baileys rc14. `@visx/*` alpha e `gensync` beta já vinham da main.
  - O lock usa 100% registry com integrity, sem tarball git.
  - jobId do BullMQ 6.7.10 continua recusando `:`.
  - Nenhum arquivo de `packages/contracts`, controller, DTO, schema zod, migration ou `schema.prisma`
    mudou.

## Achados menores dos verificadores (r1 e r2), cada um com destino

- Comentários de código ainda citam 1.34.7 (`wwebjs-content.ts:14,60`, `wwebjs.engine.ts:2759`,
  `wwebjs.forward-echo.ts:1` e três specs). Não mudam comportamento → P-117 (3).
- O e2e do proxy-chain 3 não testa CONNECT autenticado; a prova ponta a ponta só rodou em scratch →
  P-117 (1).
- O undici direto não está em `pacotes` no `checar-advisories.config.json` → P-117 (2).
- As actions checkout v7.0.1 e setup-node v7.1.0 (majors, ESM) só se provam no CI do PR →
  BLOQUEADO EM VOCÊ, item 1.
- `npm ls` sai com ELSPROBLEMS por causa dos overrides `find-my-way` (`@prisma/dev`) e middie, os
  dois desta rodada → P-112. Nenhum script do repo usa `npm ls`.
- Node 26.14.0 saiu em 30/11 sem ser de segurança → P-116.
- Pré-releases transitivas anteriores a esta branch: `@visx/*` 4.0.1-alpha.0 via
  `@prisma/studio-core`, `@prisma/engines-version` fixado pelo `@prisma/engines` e `gensync`
  1.0.0-beta.2. Nenhuma foi escolhida aqui.

## ✅ CHECKPOINT — ATUALIZAÇÃO GERAL · SESSÃO atualizacao-geral

- **Entregue:**
  - Engines no mais novo publicado: Baileys rc14 com backport #2900 e wwebjs 1.34.8 do registry.
  - Gateway, painel, tooling, Node, nginx, actions e infra de dev/CI nas linhas estáveis mais novas
    compatíveis.
  - Advisories de lockfile/runtime zerados.
  - Skill de atualização (v2 com orquestração, gates e checklist). P-112 a P-117.
- **Não entregue (de propósito):** ioredis 6, zod 4, Prisma 8 (rc), TS 6/7, CLI 12, puppeteer 25,
  Redis 8, troca do MinIO, Node 26.14.0, wwebjs main. Motivo e gatilho de cada um estão em P-113 a
  P-116.
- **Pacotes adicionados/removidos:** `react-router` 8.5.3 entra no painel e `react-router-dom` sai
  (a v8 removeu o pacote). Nenhuma dependência nova no gateway; o resto é troca de versão.
- **Decisões:** D-054 (e notas em D-012, D-013 e D-032).
- **Efeito de deploy (R0):** nenhum até o dono publicar. Sem migration e sem env nova.
  - Deploy manual dos DOIS apps (D-027), **gateway antes do painel**.
  - O deploy leva também tudo o que está na main depois de `768fb26` (E1 a E30, deploys A a G
    ainda pendentes). Seguir os pré-requisitos do roteiro ("Ações que só o dono pode fazer"),
    principalmente B-004 e B-005.
  - **stop-first antes do deploy (B-004, aberta):** com o Update Config vazio, o Dokploy aplica
    `start-first` (`deploy-dokploy.md` §2, D-020), e o container novo sobe com o antigo vivo: as
    mesmas contas abertas duas vezes (440/"replaced") e o container antigo não conhece o lease da
    E13. Preencher Update/Rollback Config com `stop-first` e conferir com `docker service inspect`
    antes de clicar Deploy. O custo é de 30 a 90 s de API fora.
  - **Sessões reais:** um Deploy só, sem restart em rajada. Esperar a reidratação terminar e conferir
    nos logs que não há 440/"replaced"/401 em massa antes de qualquer outra ação.
  - No boot do gateway, conferir `Runtime: Node v26.13.1`. No painel, `nginx -v` 1.30.8 e navegação
    com login real no Chrome (React Router 8).
  - A engine wwebjs, se for usada, ainda depende do canário da P-115: a build fixa saiu do catálogo.
- **Classe de erro introduzível e gate que a captura:**
  - Patch que não aplica, ou marcador que passa sem patch: `patch-package --error-on-fail` e
    `scripts/guardas-build.sh patches`, com prova negativa.
  - Override que volta para a versão vulnerável: piso do middie em `scripts/verificar-deps-runtime.cjs`.
  - Major quebrando a API pública: e2e de contrato e os smokes 401/201/429 do job `imagens` do CI.
  - Binário nativo ausente depois do prune (sharp): smokes dentro do Dockerfile.
  - Action v7 incompatível: só o CI do PR prova.
- **BLOQUEADO EM VOCÊ:**
  1. Revisar e abrir o PR desta branch. O CI prova as actions v7.
  2. Antes do deploy: B-004 (`stop-first`) e o backup fora da VPS da B-005.
  3. Fazer o deploy manual, gateway antes do painel, com as conferências acima.
  4. Decidir o aceite proposto na P-114 (`revisarAte` 31/01/2027).
  5. B-007: atualizar Dokploy (>= 0.31.1) e Traefik (>= v3.7.20), ou reconhecer as 75 pendências
     de infra na config com motivo. Até lá, o workflow de advisories segue vermelho todo dia.
  6. Quando subir o Postgres de produção para 18.7: REINDEX e backup completo novo (P-116).
  7. Merge da A5 (PR #46): refazer no `ci.yml` os pins novos (checkout v7.0.1, setup-node v7.1.0,
     node 26.13.1).
  8. O próximo `npm run infra:up` recria os containers de dev (Postgres 18.7, Redis 7.4.12, mesmos
     volumes).
- **DOCS TOCADAS:**
  - `CLAUDE.md` (Stack: wwebjs 1.34.8, RR8, Node 22.22, linha da skill) e `BASE_CONEXOZENVO.md`
    (STACK REAL).
  - `README.md` (pré-requisitos, tabela de stack e "Manutenção recente").
  - `docs/DECISOES.md` (D-054 com o override do find-my-way; notas em D-012/D-013/D-032).
  - `docs/PENDENCIAS.md` (P-112 a P-117, 📎 em P-038/P-055/P-059/P-062/P-106 e na B-007).
  - `docs/MAPA-CODIGO.md` (nota de topo e linhas de estado atual: Nest, BullMQ, RR8) +
    `docs/reference/mapa-codigo/` regenerado.
  - `docs/ESTADO.md`, `docs/SESSOES.md` (aviso e histórico), `docs/SESSOES_ARQUIVO.md`,
    `CHANGELOG.md` e `docs/ROTEIRO-ONDAS-2026-09.md` (E31, ação do dono e diário).
  - `docs/how-to/checar-advisories.md` (Node/undici, advisories globais, armadilha do override) e
    `docs/how-to/canario-baileys-onda2.md` (nome do patch do wwebjs).
  - `docs/motores-whatsapp.md` e `docs/agent-whatzapp_api.md` (versões das engines e imagens de dev).
  - Este DONE e `.claude/skills/atualizar-dependencias/SKILL.md`.
- **Docs-n/a:**
  - `docs/how-to/deploy-d-manutencao.md` registra o nginx 1.30.5 do Deploy D (E16) e é histórico. O
    deploy desta rodada é o procedimento manual de sempre, com as conferências acima.
  - `BASE_CONEXOZENVO.md` R21/V5 ("rotas RR7") está numa seção de regras marcada "NÃO ALTERAR" →
    P-117 (4).
  - `docs/ARQUITETURA.md` e `docs/deploy-dokploy.md` não citam versão que mudou (conferido por grep).
- **Comandos para validar:** `npm ci && npm run gateway:generate`, `npm run lint`,
  `npm run format:check`, `npm run depcruise`, `npm run test:unit`, `npm run test -w apps/gateway`,
  `npm run gateway:build`, `npm run dashboard:build` e
  `GITHUB_TOKEN=$(gh auth token) node scripts/checar-advisories.mjs` (deve sair só com as 75 de infra).
- **Próximo:** quando sair Nest com middie >= 9.3.10, remover o override (P-112). Depois, P-113 (zod 4
  ou limites), P-117 e o canário da P-115 se a wwebjs voltar. A fila do roteiro volta para E21/P-022.
- **Para continuar em nova conversa:** "Leia docs/ESTADO.md e docs/SESSOES.md; a atualização geral
  (E31, D-054) espera o PR e o deploy do dono; siga para E21/P-022 ou para a P-113."
