# Sessão: atualizacao-geral

- **Status:** ✅ DONE em código. Branch `feature/atualizacao-geral-2026-11`, sem push, sem PR e sem
  deploy. O dono decide quando publicar e quando abrir o PR.
- **Início:** 30/11/2026 21:36 BRT (rodada de medição de versões e advisories). Fim: 01/12 ~01:00.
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
  4. esta rodada de correções dos achados importantes do verificador.

## ECO DE LEITURA (R9 v4.3)

- Produção no último SHA documentado `768fb26` (15/09). Auto-deploy desligado (D-027).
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

| SHA     | Bloco                                                                               |
| ------- | ----------------------------------------------------------------------------------- |
| 34c24f3 | Nest 12.6.3 e Fastify 5.12.8 (fecha as 2 críticas do middie 9.3.4)                  |
| 5bca1ac | undici 8.10.2 → 8.12.4 (ProxyAgent/Agent da D-034)                                  |
| 1eb142b | Prisma 7.10.0 → 7.10.1 e pg 8.23.1                                                  |
| c968889 | BullMQ 6.3.10 → 6.7.10                                                              |
| aeabcfd | AWS SDK 3.1181.0, pino 10.4.0, dotenv 18.0.10                                       |
| aaa4bde | vitest 5.1.2, @swc/core 1.16.22, unplugin-swc 2, tipos                              |
| 877dfa5 | ws 8.23.1 (lock)                                                                    |
| f1e7700 | fast-copy 4.3.4 e ip-address 10.7.7 (lock)                                          |
| 6bc3afe | backport #2900 no patch do Baileys rc14 + guarda + 3 testes                         |
| 24452a1 | whatsapp-web.js 1.34.8 do npm com patch reduzido + guarda/e2e                       |
| 98033ef | proxy-chain 3.0.3 (4 GHSA)                                                          |
| 34bcd4e | sharp 0.35.6, music-metadata 11.16.1 e transitivas do Baileys (lock)                |
| 6b29303 | React 19.3.1, Vite 8.4.0, Tailwind 4.3.5 e tooling raiz                             |
| 0c0a255 | concurrently 10.0.7                                                                 |
| 3c54903 | React Router 8.5.3 no lugar do react-router-dom 7.18.4                              |
| dddee41 | Node 26.13.1 nas imagens e no CI (undici embutido 8.12.4)                           |
| 06bdc1e | nginx 1.30.8 e actions checkout v7.0.1 / setup-node v7.1.0                          |
| 92494c4 | Postgres 18.7 e Redis 7.4.12 por digest no dev/CI                                   |
| 7b8d0f8 | `@fastify/middie` 9.3.10 por override + lock + piso na guarda (GHSA-4c7f, P-112)    |
| (docs)  | reconciliação R3/R9 (CLAUDE, BASE, README, MAPA, DECISOES, PENDENCIAS...) e a skill |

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
- **Advisories:**
  - checar-advisories caiu de 127 para 75 pendências. No lockfile/runtime caiu de 52 para 0. As 75
    restantes são de Dokploy/Traefik e dependem da B-007.
  - npm audit caiu de 44 (2 critical, 19 high) para 20 (0 critical, 14 high, 6 moderate). O residual
    está em P-113/P-114.
- **Regras:**
  - TypeScript 5.9.3 nas 19 resoluções; CLI 11.0.24.
  - A única pré-release nova é o Baileys rc14. `@visx/*` alpha e `gensync` beta já vinham da main.
  - O lock usa 100% registry com integrity, sem tarball git.
  - jobId do BullMQ 6.7.10 continua recusando `:`.
  - Nenhum arquivo de `packages/contracts`, controller, DTO, schema zod, migration ou `schema.prisma`
    mudou.

## Achados menores do verificador (não corrigidos nesta rodada, registrados aqui)

- Comentários de código ainda citam 1.34.7: `wwebjs-content.ts:14,60`, `wwebjs.engine.ts:2759`,
  `wwebjs.forward-echo.ts:1` e três specs. Não mudam comportamento.
- As actions checkout v7.0.1 e setup-node v7.1.0 (majors, ESM) só se provam no CI do PR.
- `npm ls` sai com ELSPROBLEMS por causa dos overrides `find-my-way` (`@prisma/dev`) e middie
  (P-112). Nenhum script do repo usa `npm ls`.
- Pré-releases transitivas anteriores a esta branch: `@visx/*` 4.0.1-alpha.0 via
  `@prisma/studio-core` e `gensync` 1.0.0-beta.2.

## ✅ CHECKPOINT — ATUALIZAÇÃO GERAL · SESSÃO atualizacao-geral

- **Entregue:**
  - Engines no mais novo publicado: Baileys rc14 com backport #2900 e wwebjs 1.34.8 do registry.
  - Gateway, painel, tooling, Node, nginx, actions e infra de dev/CI nas linhas estáveis mais novas
    compatíveis.
  - Advisories de lockfile/runtime zerados.
  - Skill de atualização. P-112 a P-116.
- **Não entregue (de propósito):** ioredis 6, zod 4, Prisma 8 (rc), TS 6/7, CLI 12, puppeteer 25,
  Redis 8, troca do MinIO, Node 26.14.0, wwebjs main. Motivo e gatilho de cada um estão em P-113 a
  P-116.
- **Efeito de deploy (R0):** nenhum até o dono publicar. Deploy manual dos DOIS apps (D-027),
  gateway antes do painel, sem migration nem env nova.
  - No boot do gateway, conferir `Runtime: Node v26.13.1`.
  - No painel, `nginx -v` 1.30.8.
  - Validar o painel no Chrome com login real (React Router 8).
  - O deploy também leva tudo de E20 a E30, ainda não publicado (produção em `768fb26`).
  - A engine wwebjs, se for usada, ainda depende do canário da P-115: a build fixa saiu do catálogo.
- **BLOQUEADO EM VOCÊ:**
  1. Revisar e abrir o PR desta branch. O CI prova as actions v7.
  2. Fazer o deploy manual.
  3. Decidir o aceite proposto na P-114 (`revisarAte` 31/01/2027).
  4. Quando subir o Postgres de produção para 18.7: REINDEX e backup completo novo (P-116).
  5. B-007: versões de produção do Traefik, Dokploy e Redis. As 75 pendências restantes do
     advisories são dessa infra.
  6. Merge da A5 (PR #46): refazer no `ci.yml` os pins novos (checkout v7.0.1, setup-node v7.1.0,
     node 26.13.1).
  7. O próximo `npm run infra:up` recria os containers de dev (Postgres 18.7, Redis 7.4.12, mesmos
     volumes).
- **DOCS TOCADAS:** `CLAUDE.md` (Stack: wwebjs 1.34.8, RR8, Node 22.22, linha da skill),
  `BASE_CONEXOZENVO.md` (STACK REAL), `README.md` (pré-requisitos e tabela de stack),
  `docs/DECISOES.md` (D-054 e notas em D-012/D-013/D-032), `docs/PENDENCIAS.md` (P-112 a P-116 e 📎
  em P-038/P-055/P-059/P-062/P-106), `docs/MAPA-CODIGO.md` (nota de topo e linhas de estado atual) +
  `docs/reference/mapa-codigo/` regenerado, `docs/ESTADO.md`, `docs/SESSOES.md` (aviso e histórico)
  - `docs/SESSOES_ARQUIVO.md`, `CHANGELOG.md`, `docs/how-to/checar-advisories.md` (Node/undici,
    advisories globais, armadilha do override), este DONE, `.claude/skills/atualizar-dependencias/SKILL.md`.
- **Docs-n/a:** `docs/how-to/deploy-d-manutencao.md` registra o nginx 1.30.5 do Deploy D (E16) e é
  histórico. Não foi reescrito: o deploy desta rodada é o procedimento manual de sempre, com as
  conferências acima.
- **Próximo:** quando sair Nest com middie >= 9.3.10, remover o override (P-112). Depois, P-113 (zod 4
  ou limites) e o canário da P-115 se a wwebjs voltar. A fila do roteiro volta para E21/P-022.
