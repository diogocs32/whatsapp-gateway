# Decisões técnicas

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Este documento é para quem mantém o ConexoZenvo e para a IA que trabalha no código. Ele responde por que a tecnologia e o desenho do sistema são os que estão no código, e quais decisões continuam valendo. Comandos, variáveis de ambiente e deploy estão em [MANUTENCAO.md](MANUTENCAO.md). Regras de funcionamento, telas e tabelas estão em [FSD.md](FSD.md). Rotas, payloads e códigos de erro da API estão em [INTEGRACAO.md](INTEGRACAO.md). Pendências (P-xxx) e bloqueios (B-xxx) estão em [PLANO.md](PLANO.md) e [STATUS.md](STATUS.md).

## Como usar este documento

- Cada decisão tem um número `D-xxx` fixo. Comentários de 77 arquivos em `apps/` e `packages/` citam esses números, por isso nenhum número é renumerado nem reaproveitado. A próxima decisão nova recebe o número D-062.
- Cada decisão traz seis campos: data, status, contexto, opções consideradas, decisão e consequências. Quando o registro original não traz um campo, ele aparece como "não registrado".
- Status possíveis: aceita; substituída por outra decisão; encerrada; não adotada (só a D-052, número reservado). Decisão revertida não é apagada: muda o status e aponta para a que a substituiu.
- As decisões D-001 a D-055 vieram do antigo `docs/DECISOES.md`, condensadas em 02/12/2026 sem mudar o sentido. O texto integral continua no histórico do Git. As decisões D-057 a D-061 foram registradas em 02/12/2026 a partir de outros registros do projeto; a origem está no campo "Data".
- Versões citadas como "na época" eram as do dia da decisão. A versão atual de cada peça está em [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes).

## Stack atual

A tabela diz qual decisão justifica cada peça da stack. As versões exatas, e o arquivo onde cada uma está fixada, estão em [MANUTENCAO.md](MANUTENCAO.md#stack-e-ambientes). "Não registrado" quer dizer que nenhuma decisão trata da peça.

| Tecnologia                                                                              | Decisões                   |
| --------------------------------------------------------------------------------------- | -------------------------- |
| Node.js nas imagens Docker e no CI                                                      | D-023, D-042, D-054        |
| Node.js mínimo exigido nos manifestos (`engines`)                                       | D-054                      |
| npm                                                                                     | não registrado             |
| TypeScript (override na raiz)                                                           | D-044, D-045, D-054        |
| NestJS (`core`, `common`, `platform-fastify`, `testing`)                                | D-044, D-054               |
| Nest CLI e schematics                                                                   | D-044, D-045               |
| `@nestjs/config`, `@nestjs/jwt`, `nestjs-pino`                                          | D-044                      |
| Fastify                                                                                 | D-016, D-054               |
| `@fastify/middie` (override)                                                            | D-054                      |
| `find-my-way` (override em `@prisma/dev`)                                               | D-054                      |
| Prisma (`prisma`, `@prisma/client`, `@prisma/adapter-pg`)                               | D-016, D-054               |
| PostgreSQL                                                                              | D-054                      |
| Redis                                                                                   | D-054                      |
| BullMQ                                                                                  | D-043, D-054               |
| ioredis                                                                                 | D-043                      |
| ulid                                                                                    | D-043                      |
| Baileys (`@whiskeysockets/baileys`), com patch local                                    | D-059, D-021, D-036, D-054 |
| whatsapp-web.js, com patch local                                                        | D-021, D-013, D-054        |
| Chromium usado pelo whatsapp-web.js                                                     | D-021, D-042               |
| puppeteer (dependência do whatsapp-web.js), com script de instalação negado             | D-042                      |
| proxy-chain                                                                             | D-054                      |
| undici                                                                                  | D-034, D-054               |
| zod (gateway)                                                                           | D-007, D-054               |
| pino                                                                                    | D-016                      |
| patch-package                                                                           | D-013, D-036               |
| Vitest e `@vitest/coverage-v8`                                                          | D-018, D-045, D-054        |
| `@swc/core` e `unplugin-swc`                                                            | D-045                      |
| dependency-cruiser                                                                      | D-018                      |
| ESLint, typescript-eslint e Prettier                                                    | D-042, D-054               |
| React e react-dom                                                                       | D-042, D-054               |
| React Router (`react-router`)                                                           | D-054                      |
| Vite                                                                                    | D-042, D-054               |
| Tailwind CSS e `@tailwindcss/vite`                                                      | D-054                      |
| nginx da imagem do painel                                                               | D-042, D-054               |
| MinIO no dev e no CI                                                                    | não registrado             |
| GitHub Actions `checkout` e `setup-node`, fixadas por SHA                               | D-042                      |
| Hospedagem e deploy no Dokploy, com build pelo `Dockerfile` de cada app e deploy manual | D-014, D-020, D-027        |

## Decisões em vigor

### D-002 Tabelas donas seguem o código real

- **Data:** 10/07/2026
- **Status:** aceita
- **Contexto:** o mapa de donos por tabela do documento-mestre antigo divergia do código. A fronteira entre módulos precisava partir do mapa verdadeiro antes de virar regra automática no CI (D-018).
- **Opções consideradas:** seguir o código real (escolhida); mover a escrita para os módulos "ideais" naquele momento, rejeitada porque seria refatoração sem testes unitários de domínio, que ainda não existiam.
- **Decisão:** o dono de cada tabela é o módulo que escreve nela no código. Divergências registradas: `wa_session_events` e `session_metrics` pertencem a `observability` (`session-event.logger.ts`, `reply-rate.service.ts`); `wa_contacts` é escrita por `infra/directory/contact-directory.service.ts`, e o módulo `contacts` só lê; não existem tabelas de grupos nem de leads.
- **Consequências:** a escrita de `wa_contacts` pela camada `infra` é exceção consciente à regra "infra não conhece negócio", a rever quando o módulo `contacts` for alterado. As tabelas estão descritas no [FSD.md](FSD.md).

### D-003 Módulo channels é o dos Canais do WhatsApp e as engines ficam em sessions

- **Data:** 10/07/2026
- **Status:** aceita
- **Contexto:** o documento-mestre antigo descrevia `channels` como a casa da engine. Implementar uma engine nova nesse módulo quebraria a fronteira entre módulos.
- **Opções consideradas:** não registrado.
- **Decisão:** o módulo `channels` expõe os Canais (newsletter) do WhatsApp, na rota `sessions/:id/channels`. A abstração de engine fica no módulo `sessions`: a interface `IEngine` em `modules/sessions/application/engine.port.ts`; o `EngineFactory` e as implementações `baileys/` e `wwebjs/` em `modules/sessions/infrastructure/` (locais conferidos no código em 02/12/2026).
- **Consequências:** uma engine nova, como a da API oficial da Meta (`META_CLOUD`, que não existe no código), entraria atrás da mesma `IEngine` em `modules/sessions/infrastructure/`. Extrair as engines para um módulo próprio exigiria decisão nova. Ver também a D-057.

### D-006 Contrato do 423 do guard-rail é dependência do node n8n

- **Data:** 10/07/2026
- **Status:** aceita
- **Contexto:** ligar o enforce do guard-rail ativa o bloqueio HTTP 423 para consumidores externos. O principal consumidor é o node n8n `n8n-nodes-conexozenvo-gateway`, publicado no npm a partir de um repositório separado.
- **Opções consideradas:** não registrado.
- **Decisão:** o payload do 423, `{ code: "SESSION_QUARANTINED", state, message }`, é contrato. O node desvia nesse código e re-enfileira o lead. Qualquer mudança nesse formato é breaking e exige plano de versão da API.
- **Consequências:** integradores em HTTP puro, ou com versões do node anteriores ao tratamento do 423, precisam tratar o 423 antes do enforce. A versão publicada do node não é verificável neste repositório. O contrato está em [INTEGRACAO.md](INTEGRACAO.md).

### D-007 Booleanos de ambiente com parser explícito

- **Data:** 10/07/2026
- **Status:** aceita
- **Contexto:** no zod 3, `z.coerce.boolean()` faz `Boolean(texto)`: qualquer texto não vazio vira `true`, inclusive `"false"` e `"0"`. Escrever `GUARDRAIL_ENFORCE=false` no Dokploy ligaria o enforce, `DB_SSL=false` tinha a mesma armadilha, e não dava para desligar `S3_FORCE_PATH_STYLE`.
- **Opções consideradas:** parser explícito (escolhida); documentar a armadilha sem mudar código, rejeitada porque o rollback ficaria contraintuitivo num incidente; tratar valor desconhecido como `false`, rejeitada porque erro de digitação silencioso em produção é pior que boot falhando com mensagem clara.
- **Decisão:** booleanos de ambiente usam o helper `envBool` de `apps/gateway/src/bootstrap/config.ts`. `true`, `1`, `yes` e `on` ligam; `false`, `0`, `no` e `off` desligam; ausente ou vazio usa o padrão; qualquer outro valor derruba o boot citando a variável.
- **Consequências:** `GUARDRAIL_ENFORCE=false` desliga de fato, o que sustenta o rollback da D-017. Hoje `envBool` cobre também, entre outras, `WA_REQUIRE_PROXY`, `REDIS_TLS`, `EGRESS_ALLOW_PRIVATE` e `WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA`. A regressão é travada por `apps/gateway/test/config.e2e-spec.ts`.

### D-008 Escolha de proxy livre na criação da sessão

- **Data:** 11/07/2026
- **Status:** aceita; complementada pela D-041 e pela D-051
- **Contexto:** o dono pediu em 10/07/2026 para escolher o proxy ao criar a sessão. A primeira versão do pedido era atribuição automática.
- **Opções consideradas:** escolha explícita com `proxyId` opcional (escolhida); atribuição automática de proxy livre, trocada pelo pedido refinado do dono; modo novo `AUTO_EXCLUSIVE` no enum, rejeitado por exigir migration sem necessidade, já que o modo `SINGLE` expressa o resultado.
- **Decisão:** `POST /api/sessions` aceita `proxyId` opcional (aditivo). `GET /api/proxies/available` lista os proxies livres: habilitados, não `DEAD` e que não são o `currentProxyId` de nenhuma sessão viva. Com `proxyId`, a sessão nasce com atribuição de modo `SINGLE` e estratégia `STICKY`, reusando `session_proxy_assignments`, sem migration. O `ProxyService`, exportado pelo módulo de proxies, valida e atribui. A criação valida antes e desfaz a sessão se a atribuição falhar: duas criações disputando o mesmo proxy dão 400, sem sessão órfã.
- **Consequências:** a exclusividade vale só para `SINGLE`; `RANGE` e `GLOBAL_ROUND_ROBIN` podem usar qualquer proxy em runtime. A checagem de "livre" é feita na aplicação, sem constraint no banco, porque `currentProxyId` único quebraria os modos de pool. Atribuições órfãs (a tabela não tem FK para `wa_sessions`) não seguram proxy. O parâmetro `proxyId` no node n8n é pendência do repositório do node (P-003).

### D-009 Sessão do painel com rotação de refresh token

- **Data:** 19/07/2026
- **Status:** aceita; complementada pela D-050
- **Contexto:** o painel usava um JWT único de 12 h no cookie httpOnly `token`, sem refresh. O 401 em `/api/auth/me` derrubava o usuário no meio do trabalho a cada 12 h.
- **Opções consideradas:** access curto com refresh opaco rotacionado (escolhida); sessão deslizante reemitindo o cookie de 12 h, rejeitada porque não dá revogação nem detecção de roubo; refresh em JWT com um segundo segredo, rejeitado por exigir segredo extra sem ganho.
- **Decisão:** access JWT de 15 min (`JWT_ACCESS_TTL`, padrão 900 s) no mesmo cookie `token`; refresh opaco de 30 dias (`JWT_REFRESH_TTL`), rotacionado a cada uso, com detecção de reuso que revoga a família inteira (`sessionId`). A tabela `refresh_tokens` guarda só o hash sha512. A rota é `POST /api/auth/refresh`, e o cookie do refresh usa o path `/api/auth` para o logout também recebê-lo. O painel renova em silêncio ao receber 401 e volta ao login se a renovação falhar. Base: OWASP Session Management e JWT Cheat Sheets e RFC 9700. Os prazos foram aprovados pelo dono.
- **Consequências:** a janela de um token vazado cai de 12 h para 15 min, e passa a existir revogação real de sessão. `X-Api-Key`, `Authorization: Bearer` e o formato `LoginResponse { token, user }` não mudaram. `JWT_EXPIRES_IN` ficou obsoleta: continua no schema só para não quebrar o boot, e o access usa `JWT_ACCESS_TTL`. A limpeza dos tokens vencidos está na D-050.

### D-013 Patch local do wwebjs por patch-package e build do WhatsApp Web fixa

- **Data:** 14/08/2026
- **Status:** aceita; o patch da versão 1.34.7 foi substituído pela D-054
- **Contexto:** as builds do WhatsApp Web a partir de 2.3000.104x renomearam `_serialized` para `$1`. Sem correção, qualquer build recente quebrava `sendMessage`, `getChats` e `downloadMedia` no whatsapp-web.js, e o upstream não tinha correção mesclada (issue #201852). A build fixa anterior expirava em 28/08/2026.
- **Opções consideradas:** patch local com build fixa (escolhida); procurar por bisect uma build "estável", rejeitado porque o catálogo de versões não tem curadoria de estabilidade; migrar para wa-js ou WPPConnect, fora de escopo na época (D-012).
- **Decisão:** o repositório carrega o patch da biblioteca em `patches/`, aplicado pelo `patch-package` no `postinstall` da raiz. Na época, os dois Dockerfiles copiavam `patches/` antes do `npm ci`. A versão do WhatsApp Web fica fixa, pela variável `WWEBJS_WEB_VERSION` ou pelo padrão no código; na época, `2.3000.1045101284-alpha`, validada em produção em 14/08/2026.
- **Consequências:** hoje o arquivo é `patches/whatsapp-web.js+1.34.8.patch`, e o tratamento de `$1` vem do upstream (D-054). O `postinstall` roda `patch-package --error-on-fail`, e `scripts/guardas-build.sh patches` confere os marcadores no CI e na imagem. Hoje só o Dockerfile do gateway copia `patches/`; o do painel deixou de copiar porque não instala as engines (D-036). O padrão no código (`DEFAULT_WEB_VERSION` em `wwebjs.engine.ts`) continua `2.3000.1045101284-alpha`, que já saiu do catálogo de versões (P-115).

### D-014 Operação do wwebjs com volume persistente e 4 GB de memória

- **Data:** 14/08/2026
- **Status:** aceita; a premissa sobre stop-first foi corrigida pela D-020
- **Contexto:** em produção, em 14/08/2026: o perfil do whatsapp-web.js não persistia entre containers e exigia QR a cada troca; com limite de 2 GB, Chromium e mídia de grupos pesados estouraram a memória e o container morreu; a ressincronização incremental após reconexão empacava em 99%.
- **Opções consideradas:** volume, stop-first e 4 GB (escolhida); start-first, rejeitado porque dois Chromium no mesmo perfil compartilhado corrompem o perfil; reduzir os grupos da sessão, paliativo refutado pela observação do dono de que a mesma conta roda leve depois de parear de novo.
- **Decisão:** (a) o app do gateway no Dokploy monta o volume persistente `gateway-wwebjs` em `/data/wwebjs` e não usa start-first; (b) o limite de memória é 4 GB; (c) todo deploy ou troca de container do gateway pode exigir novo scan do QR das sessões wwebjs, por isso deploys entram em lote, numa janela em que isso seja aceitável.
- **Consequências:** o item (a) supunha que deixar o Update Config vazio daria stop-first, o que é falso (D-020). Volume e limite de memória são configuração do Dokploy, fora do repositório e não verificáveis pelo código; o `Dockerfile` do gateway define `WWEBJS_DATA_PATH=/data/wwebjs`. A regra (c) vale para qualquer sessão wwebjs ligada (D-021).

### D-015 Status da sessão só é publicado quando muda

- **Data:** 16/08/2026
- **Status:** aceita
- **Contexto:** as duas engines reemitiam `session.status` sem mudança real. O Baileys emite `WORKING` a cada `connection 'open'` e o whatsapp-web.js a cada heal. Cada reemissão virava webhook e alerta no n8n do dono: "muitos alertas, mas quando vejo não mudou nada".
- **Opções consideradas:** filtro na fonte (escolhida); histerese ou debounce no gateway, rejeitada por ora porque atrasaria o `DEGRADED` para todos os consumidores (fica junto da P-001); filtrar só no n8n, rejeitado como solução única porque não corrige a fonte e a timeline `wa_session_events` seguiria acumulando repetições.
- **Decisão:** o gateway só publica `session.status` (webhook, timeline e SSE) quando o par (status, error) muda. O filtro fica em `SessionManager.handleEngineEvent`, com uma chave por sessão limpa sempre que a engine é removida. `persistStatus` roda sempre, antes do filtro.
- **Consequências:** não é breaking, porque status idêntico não é transição; formato e semântica do evento seguem iguais. Rollback é reverter o commit e publicar de novo, sem flag.

### D-016 Política de atualização de dependências

- **Data:** 16/08/2026
- **Status:** aceita; a lista de majors adiados foi superada pelas D-043, D-044, D-045 e D-054, e seus motivos foram corrigidos em 25/09/2026
- **Contexto:** manter as dependências atualizadas sem quebrar a cadeia de compatibilidade.
- **Opções consideradas:** não registrado.
- **Decisão:** (a) minor e patch dentro do range sobem juntos (`npm update` e ajuste dos ranges declarados); (b) o `fastify` segue sempre a versão exata que o `@nestjs/platform-fastify` instalado declara, nunca a latest do fastify; (c) major só entra com evidência de compatibilidade em toda a cadeia de dependentes. Na época entraram, entre outros, NestJS 11.2.1, Prisma 7.9.1, Baileys rc14 e pino 10.
- **Consequências:** a regra (b) confere em 02/12/2026: `@nestjs/platform-fastify` 12.6.3 declara `fastify` 5.12.8, a versão instalada. Correções de 25/09/2026 nos motivos de adiamento: o `@hapi/boom` 10 fica de fora por falta de ganho e porque o Baileys declara `^9.1.3` (o código não usa `instanceof Boom`); o `ulid` 3 não é ESM-only; o BullMQ 6 é testado upstream com ioredis 5 (base da D-043). Rollback de uma rodada é reverter o commit de dependências junto com o lockfile.

### D-017 Enforce do guard-rail ligado é o estado oficial

- **Data:** 18/08/2026
- **Status:** aceita
- **Contexto:** a documentação dizia "modo observação" enquanto o dono já tinha ligado `GUARDRAIL_ENFORCE=true` no Dokploy (constatado na leitura da env em 13/08/2026). A janela formal da D-005 tinha critérios só parcialmente cumpridos. Evidência disponível: coletas sem falso positivo e o teste do 423 no n8n aprovado de ponta a ponta.
- **Opções consideradas:** não registrado.
- **Decisão:** a fase do guard-rail ativo (a antiga onda M2 do processo encerrado) fica concluída, e `GUARDRAIL_ENFORCE=true` em produção é o estado oficial. Mais de um mês de enforcement real sem falso positivo vale como validação superior ao restante da janela.
- **Consequências:** rollback é `GUARDRAIL_ENFORCE=false` e novo deploy, que funciona por causa da D-007, ou remover a variável (o padrão é `false`). Histerese entre `DEGRADED` e `WORKING` e a escolha de quais status alertam seguem pendentes (P-001). Adendo de 26/09/2026: evidência recuperada mostra 12 coletas entre 10 e 19/07/2026, 8 antes do enforce, o que cumpre os 7 dias; a decisão não muda. O valor atual da variável em produção não foi verificado ao vivo.

### D-018 Fronteiras no CI com projetos de teste e cobertura sem piso

- **Data:** 18/08/2026
- **Status:** aceita
- **Contexto:** o levantamento de 18/08/2026 achou zero violação de fronteira em 176 módulos e 606 dependências, sem ciclos. Sem `tsconfig.build.json`, o `nest build` compilava os specs para `dist/`.
- **Opções consideradas:** não registrado.
- **Decisão:** (a) as regras de fronteira viram código em `.dependency-cruiser.cjs`, com 5 regras de severidade `error` (`sem-ciclos`, `modulo-nao-importa-internals-alheios`, `shared-kernel-independente`, `infra-nao-importa-modulos`, `src-nao-importa-testes`), e rodam no CI; (b) o Vitest tem dois projetos: `unit` (`src/**/*.spec.ts`, ao lado do código, sem infraestrutura) e `e2e` (exige Postgres, Redis e MinIO); (c) a cobertura v8 roda no CI sem piso até consolidar a baseline (42% das linhas em 18/08/2026); (d) o `nest build` usa `tsconfig.build.json`, que exclui os specs.
- **Consequências:** violação nova de fronteira quebra o build. Spec nunca vai para `dist/` nem para a imagem. Os comandos estão em [MANUTENCAO.md](MANUTENCAO.md).

### D-019 Caixa única com semáforo derivado das mensagens

- **Data:** 15/09/2026
- **Status:** aceita
- **Contexto:** o dono pediu uma caixa única de triagem para saber quais conversas esperam resposta.
- **Opções consideradas:** estado derivado das mensagens, com só a marca manual persistida (escolhida); coluna `status` gravada a cada evento, rejeitada porque exigiria escrita no caminho quente da recepção, divergiria quando um evento falha e recriaria o problema clássico do contador de não lidas.
- **Decisão:** a tela `/atendimento` e a API `/api/inbox/*` não guardam estado de conversa. Vermelho (`pending`) e verde (`answered`) são calculados na leitura a partir de `wa_messages`: a última mensagem decide. Se for do contato, vermelho; se for minha, verde, inclusive quando a resposta saiu do celular (`source='phone'`). Só a marca manual amarela é persistida, em `wa_conversation_triage` (uma linha por sessão e chat), ancorada no `keyId` da última mensagem de entrada no momento do clique.
- **Consequências:** mensagem nova de entrada devolve a conversa ao vermelho sozinha, sem job de limpeza. Escopo fechado com o dono em 15/09/2026: grupos, transmissões e canais ficam fora; histórico só do zero em diante; a cor muda apenas ao responder ou ao clicar, porque o WhatsApp não informa a leitura de mensagem alheia; o amarelo não registra autor. A consulta usa `DISTINCT ON` e `LEFT JOIN LATERAL` no PostgreSQL 18, parametrizada com `Prisma.sql`. Rollback: remover o `InboxController`, o provider `INBOX_REPOSITORY` e a rota do painel; a tabela pode ficar.

### D-020 Stop-first no Dokploy exige configuração explícita

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** a D-014 supunha que deixar o Update Config vazio no Dokploy dava stop-first. O código do Dokploy v0.30.2 (`packages/server/src/utils/docker/utils.ts`) aplica `Order: "start-first"` ao `UpdateConfig` e ao `RollbackConfig` quando os campos estão vazios. Em 09/09/2026 houve sobreposição de cerca de 15 s entre o container antigo e o novo.
- **Opções consideradas:** preencher stop-first explicitamente (escolhida); manter start-first, rejeitado porque abre duas conexões Baileys com as mesmas credenciais (disputa 440 e dois escritores do auth store) e, no whatsapp-web.js, dois Chromium no mesmo perfil; reescrever a D-014, rejeitado porque decisão não se apaga.
- **Decisão:** o estado-alvo do gateway é ter Update Config e Rollback Config preenchidos com `"Order": "stop-first"`, conferidos com `docker service inspect`. Até o dono fazer isso (B-004), todo deploy do gateway sobe o container novo com o antigo ainda vivo.
- **Consequências:** o stop-first perde a rede de segurança do start-first: em 16/08/2026, o container antigo segurou a API quando o novo caiu com `Cannot find module 'zod'`. Por isso as guardas de build vieram antes (`scripts/guardas-build.sh` e o job `imagens` do CI). Rollback: esvaziar os dois campos e fazer Deploy. É configuração externa ao repositório, e o estado atual em produção não foi verificado.

### D-021 Duas engines suportadas com Baileys na frota e wwebjs sob demanda

- **Data:** 25/09/2026
- **Status:** aceita; substitui a D-012 quanto ao foco; complementada em 02/12/2026 com a análise de memória de 23/09/2026
- **Contexto:** em 23/09/2026 o dono informou que a frota de produção roda 100% em Baileys, porque o whatsapp-web.js consome muita memória e processamento. É fato informado, não verificável pelo código, e a data exata da migração é desconhecida. A análise de 23/09/2026 mostrou que não existe modo de pouca memória no whatsapp-web.js: o custo é o Chromium, com cerca de 146 MB fixos por navegador que não se dividem entre sessões, mais o renderer que cresce com o tempo (medido em macOS, sem conta conectada); as flags restantes economizariam de 7% a 10%. Mostrou também que só três operações respondem 501 no Baileys (`listChats`, `fetchChatHistory` e `setChatFlag`) e que o Baileys rc14 já lê o telefone dos participantes identificados por `@lid` (o identificador oculto que o WhatsApp usa no lugar do telefone) no roster do grupo.
- **Opções consideradas:** manter as duas engines, com o Baileys na frota (escolhida); usar só o Baileys e remover o whatsapp-web.js, rejeitado pelo dono em 25/09/2026; manter o foco da D-012 no whatsapp-web.js, rejeitado porque a frota atual e o risco das contas estão no Baileys.
- **Decisão:** nas palavras do dono, em 25/09/2026: "quero as 2 engines atualizadas com o melhor funcionamento possível, pois usarei as 2 quando necessário". As duas engines continuam suportadas e recebem manutenção. O foco de estabilidade da frota atual é o Baileys. O whatsapp-web.js fica pronto para uso sob demanda. Remover o whatsapp-web.js ou o Chromium da imagem está fora de cogitação enquanto esta decisão valer.
- **Consequências:** a imagem do gateway continua instalando o Chromium (`WWEBJS_CHROME_PATH`). A regra de novo scan da D-014 vale para qualquer sessão wwebjs ligada: deploy com sessão wwebjs real conectada só em janela calma. Recursos que hoje só existem no whatsapp-web.js: backfill de histórico e gestão de chat (arquivar, fixar, silenciar, marcar não lida). Antes de voltar a usar o whatsapp-web.js em produção, a análise pede fechar o B-003 (11 chips wwebjs desvinculados entre 26/08 e 02/09/2026) e revalidar a build fixa do WhatsApp Web (P-115). O teste A/B de extração de leads que decide se o whatsapp-web.js ainda é necessário está na P-061, só como informação, sem remoção. A parte da D-012 sobre o tarball e o patch da D-013 deixaram de valer pela D-054.

### D-022 Sinal duro de restrição pausa o primeiro contato até o prazo informado

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** quando o WhatsApp sinalizava restrição real numa sessão (ack de erro `463`, `connection.update.reachoutTimeLock` ativo ou `message-capping.update` da rc14), a sessão seguia enviando durante a punição, porque `recordHardSignal` não tinha chamador (P-012).
- **Opções consideradas:** pausar até o prazo informado (escolhida); marcar a sessão como banida, rejeitado pelo dono porque exige liberação manual para um bloqueio com prazo conhecido; só registrar e alertar, rejeitado pelo dono.
- **Decisão:** diante do sinal, o gateway suspende os envios de primeiro contato da sessão até o horário informado pelo próprio WhatsApp (`timeEnforcementEnds`), grava o sinal, emite evento aditivo e alerta; ao vencer o prazo, volta sozinho. A trava fica no `SessionManager` e cobre também mensagem em chat aberto, mídia, reação e encaminhamento. Campanhas reagendam sem exigir `/resume`. A máquina de estados do guard-rail (chamada G5 no código) não vira `banida`. A resposta usa o 423 já existente, sem código HTTP novo para o node n8n.
- **Consequências:** a notificação da rc14 pode fabricar um prazo de agora mais 60 s quando o servidor omite o prazo. Por isso, prazo vindo da notificação é provisório (`source: temporary`), e só a resposta direta de `fetchAccountReachoutTimelock()` confirma o prazo. Sem prazo válido, a pausa é de 60 s. A consulta tem intervalo mínimo de 30 s e espera no máximo 3 s. Pode haver um alerta provisório seguido de uma atualização confirmada.

### D-023 Checagem diária de advisories com aceite datado

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** o `npm audit` só vê o banco global do GitHub. Um advisory high do Nest (GHSA-9c5c) ficou 8 dias invisível. Em 25/09/2026 havia 12 advisories de repositório no lockfile, 10 invisíveis ao `npm audit`, um deles crítico.
- **Opções consideradas:** checagem diária com aceite datado (escolhida); só o `npm audit`, rejeitado por ser cego ao caso real; checagem semanal, rejeitada por atrasar em até 7 dias um advisory crítico, sendo que o custo diário é de cerca de 1 min de Actions; falhar em pull request, rejeitado por bloquear trabalho por advisory alheio à mudança.
- **Decisão:** o workflow `.github/workflows/advisories.yml` roda `scripts/checar-advisories.mjs` todo dia e falha quando um advisory afeta, ou pode afetar, uma versão do lockfile sem aceite em `scripts/checar-advisories.config.json` (GHSA, pacote, motivo técnico e `revisarAte`). Aceite vencido volta a falhar. O undici embutido no Node é avaliado pela versão do Node fixada no `FROM` do Dockerfile do gateway, que por isso passa a ter versão exata; release de segurança do Node mais nova que a fixada vira pendência. Infra com versão de produção desconhecida (Traefik, Dokploy, Redis, MinIO) fica reconhecida no instante da leitura, e só advisory high ou critical posterior falha. Em pull request o job é informativo. Patch transitivo de segurança dentro da faixa declarada entra na mesma rodada, com o diff do lockfile conferido. Quem decide aceite é o dono.
- **Consequências:** com o Node fixado, a imagem não sobe mais de versão sozinha; hoje o `FROM` é `node:26.13.1-bookworm-slim` (D-054). Os 7 aceites iniciais do fastify foram removidos na D-044. A triagem passo a passo está em [how-to/checar-advisories.md](how-to/checar-advisories.md).

### D-024 Upload multipart lido até o fim com recusa de dois ou mais arquivos

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** com `req.file()`, a `@fastify/multipart` 10.1.2 respondia 201 enviando o primeiro arquivo e descartando o segundo em silêncio; a 10.1.1, em produção na época, dava 500 e travava a conexão keep-alive seguinte. Critério do dono: upload com dois arquivos deve dar 4xx.
- **Opções consideradas:** ler tudo e recusar (escolhida); só atualizar a biblioteca, rejeitado porque o 201 com descarte calado não atende o critério e esconde o erro do integrador.
- **Decisão:** `POST /api/sessions/:id/messages/media` consome o multipart inteiro com um único iterador `req.files()` antes de chamar a engine. Dois ou mais arquivos dão 413 (`reach files limit`) e nada é enviado. Campos de texto valem em qualquer ordem. Campo com nome de propriedade de `Object.prototype` dá 400.
- **Consequências:** o erro passa de 500 para 413, e uma parte declarada `application/json` com JSON inválido passa a dar 406. Cliente que manda um arquivo não muda. O node n8n usa `media-url`, não esta rota. O contrato está em [INTEGRACAO.md](INTEGRACAO.md).

### D-025 Borda HTTP decide pela rota resolvida

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** a forma absoluta (`POST http://host/api/auth/login`) e o %-encoding (`/api/auth/%6Cogin`, `/%61pi/...`) casam a mesma rota no router, mas escapavam das decisões feitas sobre `req.url`. Das 13 variantes medidas, 10 furavam o teto do login, e mutações em `/%61pi/...` saíam da auditoria.
- **Opções consideradas:** decidir pela rota resolvida, com contador próprio no login (escolhida); manter o contador compartilhado e só trocar a comparação de texto, rejeitado porque fixa o prefixo `/api` e mantém o login bloqueável pelo próprio tráfego do IP (20 GETs levavam o login a 429, medido).
- **Decisão:** rate-limit, log de requisição e auditoria usam a rota resolvida pelo router (`request.routeOptions.url`). O login tem `@RouteConfig({ rateLimit: { max: 10, timeWindow: '1 minute' } })` em `AuthController.signIn`, com contador próprio por rota. O limite global é de 600 por minuto por IP (`RATE_LIMIT_MAX`), com `/health` isento, registrado uma vez em `bootstrap/rate-limit.ts`, antes das rotas. O log de requisição recebe a rota carimbada por um hook `onRequest` (`bootstrap/route-url.ts`, ligado em `bootstrap/fastify-adapter.ts`); `/health` e `/metrics` ficam silenciosos, exceto em 5xx. A auditoria decide quem audita pela rota (começa com `/api/` e não é de mensagens), e a coluna `path` guarda o alvo cru. Complemento: alvo em forma absoluta com `?` ou `#` antes do caminho recebe 400 na borda (`rejectAmbiguousAbsoluteForm`).
- **Consequências:** nenhuma variante fura o teto do login, e o polling do painel não bloqueia o login. Efeitos aceitos: sessão cujo nome começa com `messages` passa a ter as mutações auditadas; `/health?x`, `HEAD /health` e a forma absoluta do `/health` ficam fora do rate-limit. O contrato não muda (o 429 já existia). Fora do escopo, registrado: `trustProxy: true` aceita o `X-Forwarded-For` do cliente se o Traefik não o limpar (conferir no B-007); 404 não passa pelo rate-limit.

### D-026 Egress com BlockList do Node e IPv6 só no unicast global

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** o URL do WHATWG normaliza `http://[::ffff:127.0.0.1]/` para o host `::ffff:7f00:1`, que a regex antiga tratava como público (reproduzido no macOS e no Linux do Docker). As rotas de foto por URL usavam `fetch` cru, sem política.
- **Opções consideradas:** não registrado.
- **Decisão:** `isPrivateAddress`, em `apps/gateway/src/shared-kernel/safe-fetch.ts`, usa a `net.BlockList` do Node 26. No IPv4, bloqueia as faixas que o registro da IANA marca como não alcançáveis globalmente, inclusive TEST-NET-1, 2 e 3 e `192.88.99.0/24`. No IPv6, bloqueia tudo fora de `2000::/3`, mais `2001::/23`, `2001:db8::/32`, `2002::/16`, `3fff::/20` e `::/8` sem `::ffff:0:0/96`. IPv4 mapeado em IPv6 segue as regras do IPv4. As rotas de foto de grupo e de perfil por URL passam a usar o `safeFetch`.
- **Consequências:** armadilha registrada: regra IPv6 que contenha `::ffff:0:0/96` bloqueia todo IPv4 e para o egress inteiro; o spec tem guarda. Risco aceito: host com AAAA em `2002::/16` ou DNS64 no resolvedor do container passa a ser recusado; host interno legítimo entra em `EGRESS_ALLOW_HOSTS`. Limite que continua: rebinding de DNS entre a validação e a conexão.

### D-027 Deploy manual no Dokploy nos dois apps

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** com auto-deploy, todo merge na `main` publicava, inclusive o gateway, cujo deploy derruba ou duplica as contas conectadas enquanto o start-first valer (D-020, até o B-004).
- **Opções consideradas:** não registrado.
- **Decisão:** o dono desligou o Auto Deploy do Dokploy nos dois apps, gateway e painel, em 25/09/2026: "desativei tudo que era automático por enquanto". Merge ou push na `main` não publica nada; cada app entra em produção quando o dono clica Deploy no Dokploy. O CI e o workflow de advisories seguem ativos.
- **Consequências:** o dono escolhe a janela de cada deploy, sem campanha rodando e sem ninguém pareando. Merge sem Deploy deixa a `main` à frente da produção, e esse estado fica em [STATUS.md](STATUS.md). A ordem é gateway antes do painel. Conferido no código em 02/12/2026: o `ci.yml` não publica imagem nem faz deploy, e não existe workflow de publicação. O estado do toggle no Dokploy é ação e leitura do dono, não verificável pelo repositório. O deploy por imagem pronta, proposto na fase A5 do processo antigo, não foi adotado (D-052).

### D-028 Reação não é mensagem

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** a reação era gravada e emitida como mensagem (`message` do tipo `other`, texto null). Ela poluía o chat e contava como resposta no reply-rate e como handoff. Com `GUARDRAIL_ENFORCE=true`, tirar a reação das mensagens sem compensação derrubaria o reply-rate e poderia pôr sessão em quarentena falsa.
- **Opções consideradas:** o dono aceitou a recomendação do roteiro de trabalho; outras opções não registradas. Para voto em enquete, foi descartada por ora a opção de ignorar o voto e contá-lo por outra via, porque exigiria guardar o voto.
- **Decisão:** a reação existe só como o evento `message.reaction`, gravada em `wa_message_reactions`: uma linha por sessão, mensagem-alvo e autor; trocar o emoji substitui; remover vira lápide com `emoji = ''`, que guarda o horário para uma reação antiga reprocessada fora de ordem não ressuscitar. O cálculo do reply-rate (chamado G4 no código) conta a reação do contato como resposta, em até 72 h do primeiro contato (cold): reação ao próprio cold pelo `keyId`, reação no mesmo chat depois do cold, ou reação a outra mensagem daquele chat enviada depois do cold. Tipos novos substituem `other` nas duas engines: `location`, `contact`, `poll`, `event` e `group_invite`; o voto do contato em enquete no Baileys vira `poll_vote`, com texto null. Respostas de botão e de lista viram `text`. Ficam de fora, por não serem mensagem no chat: reação, resposta a evento, fixar, álbum-mãe, protocolo, editadas e apagadas (P-069). O selo de encaminhada vai em `wa_messages.isForwarded` e `forwardingScore`; "encaminhada com frequência" é `forwardingScore >= 5`, uma inferência a partir da FAQ oficial. O remetente da reação em grupo no Baileys passa a ser quem reagiu, preferindo o lado telefone do par `@lid`.
- **Consequências:** quem assina só `message` deixa de receber reação e precisa assinar `message.reaction` ou `*`. Reação do dono pelo celular não pausa mais a IA. Reação não devolve a conversa ao vermelho na caixa única. Fluxos que filtravam `type === 'other'` param de ver localização, contato e enquete como "outro". Deixam de contar como resposta: fixar, resposta a evento, pedido de telefone, placeholder (Baileys) e registro de ligação (whatsapp-web.js). Um rollback com enforce ligado faz as reações da janela deixarem de contar. Não verificado: quanto do `other` em produção era reação, e o formato da chave-alvo da reação no whatsapp-web.js na build de produção. O contrato está em [INTEGRACAO.md](INTEGRACAO.md).

### D-029 Painel fiel ao WhatsApp Web com mídia por blob e senderJid do participante

- **Data:** 25/09/2026
- **Status:** aceita
- **Contexto:** o painel precisava mostrar as conversas como o WhatsApp Web. Em grupo, o `senderJid` das mensagens recebidas era o jid do grupo, idêntico ao `chatJid` e sem informação.
- **Opções consideradas:** para a mídia, carregar pela `mediaUrl` pré-assinada foi rejeitado, porque ela muda a cada leitura e o helmet barra `<img>` de outra origem com `Cross-Origin-Resource-Policy: same-origin`; as demais escolhas não registram alternativas.
- **Decisão:** (1) por decisão do dono, em mensagem recebida em grupo o `senderJid` passa a ser o participante, nas duas engines. No Baileys, o lado telefone vem primeiro (`phoneFirst(participant, participantAlt)`). No whatsapp-web.js, o `@lid` do autor vira telefone só pelo cache em memória, sem consulta de rede (D-058). (2) `senderName` aditivo em `GET /messages` e `/search` (agenda, depois pushName); ele não vai no webhook. (3) A mídia do painel vem só de `GET .../:msgId/media`, como blob com cookie, em cache por mensagem. Documento, SVG e mimetype composto ou malformado viram `application/octet-stream`, e o painel nunca abre um `blob:` em aba. (4) Tiques só em `fromMe`, nunca em grupo, transmissão ou canal; o painel nunca manda recibo de leitura. (5) O `Content-Disposition` do `/media` mantém o header antigo para nome seguro; os outros nomes ganham `filename` ASCII e `filename*` UTF-8 (RFC 5987). (6) O balão de saída usa `emerald-800`, com contraste de 7,6:1, no lugar do `emerald-600`, que reprovava o WCAG. (7) O painel ganha testes Vitest em ambiente node para `src/lib/*`.
- **Consequências:** muda o valor de um campo existente do webhook `message` sem `/api/v1`: um fluxo que respondia para `senderJid` em grupo passaria a mandar no privado. Conversas 1:1, `fromMe` e linhas já gravadas não mudam. O balão de saída deixa de seguir a cor de marca do cliente. Nome de arquivo fora do Latin-1 deixou de dar 500 (P-076).

### D-030 Encaminhar pela API com limites do dono e lote idempotente

- **Data:** 26/09/2026
- **Status:** aceita
- **Contexto:** encaminhar mensagens pela API como no WhatsApp Web, sem abrir caminho para envio em massa nem para duplicação.
- **Opções consideradas:** responder 422 foi rejeitado em favor de 400 com `code`, porque o gateway nunca usou 422 e o node n8n trata 400 genérico. Casar a conversa do "gêmeo" com ou sem o nono dígito foi rejeitado, porque pode ser outra pessoa e trataria o destino como conversa existente. Aceitar qualquer linha do chat como prova de conversa foi rejeitado, porque um envio anterior sem `cold` escaparia da trava para sempre. Demais escolhas não registram alternativas.
- **Decisão:** limites do dono: até 5 destinos por pedido; só 1 quando a original já tem `forwardingScore >= 5`; só na mesma sessão; destino sem conversa é primeiro contato, com a trava 423; `idempotencyKey` por destino. A rota aditiva `POST /api/sessions/:id/messages/:msgId/forward`, com `{ to[], cold?, idempotencyKey? }`, responde 201 com `results[]`. Tudo o que recusa vem antes de enviar. O gate de primeiro contato roda uma vez e, se bloquear, o lote inteiro recebe 423 e nada sai. A chave reserva o pedido inteiro: a mesma chave com outra original ou outro conjunto de destinos dá 409. Cada destino usa `<chave>:<destino>`, o que é seguro porque chave de intenção nunca vira jobId do BullMQ. "Tem conversa" significa que existe mensagem recebida daquele chat na sessão, no número exato; o cliente só pode subir o `cold`, nunca rebaixar. Um destino por vez, com 1 a 3 s entre envios. O Baileys passa a guardar a original completa também das mensagens recebidas (`wa_messages.raw`, com a retenção `RETENTION_MESSAGE_RAW_DAYS` de 7 dias) e encaminha só o nó de conteúdo. Mensagem apagada, editada, de visualização única ou temporária vencida é recusada (`wa_messages.revokedAt` e `editedAt`). O whatsapp-web.js usa o caminho nativo (`Message.forward`), com o eco correlacionado. O texto gravado perde o caractere NUL, e surrogate UTF-16 solto vira U+FFFD.
- **Consequências:** a rota de texto não muda. Mídia antiga sem `raw` no Baileys dá `FORWARD_SOURCE_UNAVAILABLE` (P-080). Erro inesperado depois da reserva marca as intenções como `failed`. Não verificado, por depender de chip: o selo "Encaminhada" no aparelho do destinatário, o destino sem conversa no whatsapp-web.js, o limite real de destinos do servidor e o timeout do Traefik ou do n8n para um pedido de 10 a 20 s. Os códigos de erro estão em [INTEGRACAO.md](INTEGRACAO.md).

### D-031 Encaminhar no painel uma mensagem por vez

- **Data:** 26/09/2026
- **Status:** aceita
- **Contexto:** a interface de encaminhar no painel precisava ser fiel ao WhatsApp Web e não ter nenhum caminho que reenviasse para quem já recebeu.
- **Opções consideradas:** selecionar várias mensagens por vez, como no WhatsApp Web, foi rejeitado pelo dono, como diferença consciente: um pedido envia no máximo 5 mensagens, o mesmo risco da D-030. Outras opções não registradas.
- **Decisão:** o modo seleção marca só 1 mensagem. Os destinos são contatos e grupos da mesma sessão, lidos de `GET .../messages/conversations`. Textos e limites seguem o WhatsApp Web, conferidos em 26/09/2026. O painel aplica a regra oficial "mensagem já encaminhada só para 1 grupo", que a API não tem (P-085). A idempotência é por clique, em `lib/forward.ts` (`planAttempt`): a chave `painel-fwd-<uuid>` nasce no clique, e repetir o mesmo conjunto reaproveita a chave. Destino que saiu, saiu sem confirmação ou pode ter saído fica travado. Desfecho incerto sem `results[]` congela o pedido até chegar uma resposta com `results[]`. A memória é por aba, em `sessionStorage` (`lib/forward-memory.ts`, 24 h, 50 mensagens). O painel nunca manda `cold`. `ApiError` ganha `code` e `body`, de forma aditiva.
- **Consequências:** o 404 de rota ausente (painel novo com gateway antigo) mostra um aviso sem travar. Não verificado: o comportamento no Safari, o selo "com frequência" quando a cópia sai com contador 5 pelo Baileys (P-085) e o eco do whatsapp-web.js no painel.

### D-032 Build do WhatsApp Web por sessão e estados terminais sem reconexão no wwebjs

- **Data:** 26/09/2026
- **Status:** aceita; o item do patch foi substituído pela D-054
- **Contexto:** a build global validada, `2.3000.1045101284-alpha`, sairia do catálogo em 13/10/2026, e a candidata `2.3000.1046934385-alpha` não tinha sido testada com chip. Contas wwebjs que exigiam intervenção ficavam em loop de QR e reload.
- **Opções consideradas:** não registrado.
- **Decisão:** o padrão validado fica até o canário real. A candidata é configurável por sessão em `session_config.wwebjsWebVersion` (`PATCH` e `GET /api/sessions/:id/config`) e vale no próximo start; sem override, prevalece `WWEBJS_WEB_VERSION`. Os logs após `ready` registram a versão pedida e a efetiva e a versão e o caminho do Chromium; divergência é WARN. Falha terminal: `LOGOUT`, `UNPAIRED`, `UNPAIRED_IDLE` e `CONFLICT` param em `STOPPED`; `TOS_BLOCK` e `SMB_TOS_BLOCK` param em `FAILED`, sempre com o código bruto. Reconexão automática só para quedas transitórias. Código de pareamento e heal têm teto, e o start manual zera os contadores.
- **Consequências:** a coluna nullable veio por migration aditiva. Promover a candidata exigia decisão depois do teste com chip; o padrão no código continua `2.3000.1045101284-alpha`, fora do catálogo (P-115). O patch hoje é o da 1.34.8 (D-054): a validação do cache de versões segue no patch, e `__x_id` e `$1` vêm do upstream.

### D-033 Mídia de grupo opcional e teto de 24 MB no envio pelo wwebjs

- **Data:** 26/09/2026
- **Status:** aceita
- **Contexto:** a análise local de 23/09/2026 mediu picos de cerca de 200 MB no renderer ao baixar 24 MB pela API base64 e crash ao enviar 64 MB.
- **Opções consideradas:** não registrado.
- **Decisão:** mídia recebida 1:1 no whatsapp-web.js usa `Message.downloadMediaStream` em blocos de 2 MB. Mídia de grupo só é baixada com `WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA=true` (padrão `false`): o webhook de grupo segue com a mensagem e os metadados, sem `mediaKey`, e `GET /media` responde 404. O envio pelo whatsapp-web.js recusa mídia acima de 24 MB com 400, antes de chegar ao Chromium. A fila de mídia é por sessão; se a espera de 120 s pelo envio expira, a intenção com chave fica pendente até a operação real concluir, para uma repetição não enviar duas vezes. JSHeap, IndexedDB e PSS da árvore do Chromium são logados por sessão após `ready` e a cada 5 min. Flags do Chromium: sem `--max-semi-space-size=64`, com `SpareRendererForSitePerProcess` desligado e sem `--disable-software-rasterizer`.
- **Consequências:** a prova foi feita em `about:blank` no macOS, sem conta: a soma de RSS da árvore caiu de 739.622.912 para 651.640.832 bytes, número que não representa uma sessão conectada. A comparação real depende de um canário com chip, ainda pendente.

### D-034 Download do Baileys com dispatcher próprio por mídia

- **Data:** 26/09/2026
- **Status:** aceita
- **Contexto:** na rc14, `downloadMediaMessage` chega ao `fetch` com `options.dispatcher`, e o `fetchAgent` só atende o upload. A CDN devolve `Boom.output.statusCode` em 404 e 410, enquanto o reupload automático verifica `.status`. O Node 26 embute o Undici, mas não expõe o `ProxyAgent` como módulo importável sem dependência direta.
- **Opções consideradas:** dispatcher Undici por mídia (escolhida). Rejeitadas: reaproveitar o `http.Agent` como dispatcher (interfaces incompatíveis); chamar o resolvedor de proxy de novo a cada mídia (muda o proxy nas estratégias `ROUND_ROBIN` e `RANDOM`); deixar o fetch direto sob SOCKS (exporia o IP do servidor); confiar só no `Promise.race` sem destruir o dispatcher (o stream continuaria ativo).
- **Decisão:** o proxy é escolhido uma vez por conexão. O Agent do Node atende WebSocket e upload. Cada mídia cria um dispatcher Undici próprio para o fetch da CDN em HTTP e HTTPS, destruído ao concluir ou expirar. A espera total é de 90 s, com até 20 s para o reupload. Com proxy SOCKS4 ou SOCKS5, o gateway publica só os metadados, sem fetch direto pelo IP do servidor, até um canário provar o caminho completo. O payload público e a opcionalidade de `mediaKey` não mudam.
- **Consequências:** o `undici` virou dependência direta; hoje é 8.12.4, a mesma versão embutida no Node 26.13.1 (D-054). O `Promise.race` do reupload não cancela o listener interno de `sock.updateMediaMessage` (P-087). O IP de saída pelo proxy e o comportamento com chip dependem de canário do dono.

### D-035 ACK de não entrega não é sinal duro

- **Data:** 26/09/2026
- **Status:** aceita
- **Contexto:** um commit local propunha uma varredura a cada 5 min, ligada por padrão, que chamava `recordHardSignal(sessionId, 'restriction')` após 5 primeiros contatos sem entrega em 3 chats. Com `GUARDRAIL_ENFORCE=true`, isso aplicaria `banida` de forma permanente e repetiria o sinal enquanto os mesmos ACKs estivessem nas últimas 24 h. A D-022 reserva a ação de restrição ao sinal nativo com prazo.
- **Opções consideradas:** a proposta do commit, que aplicava restrição por padrão, foi rejeitada; outras opções não registradas.
- **Decisão:** a consulta entra só como observador do whatsapp-web.js, desligado por padrão (`UNDELIVERED_SWEEP_MIN=0`). Mesmo ligado, ele registra WARN e não chama `recordHardSignal`, não emite webhook nem bloqueia. A varredura não se sobrepõe, e o timer é limpo no shutdown.
- **Consequências:** ACK sem entrega continua sendo indício inconclusivo. A ativação operacional e um eventual alerta dependem da P-088. O contrato `/api` não muda.

### D-036 Patch local mínimo do Baileys rc14

- **Data:** 26/09/2026
- **Status:** aceita; o patch ganhou o backport do PR #2900 pela D-054
- **Contexto:** a rc14 instalada aceitava uma assinatura adulterada de 64 bytes, endereçava como hosted um device comum vindo depois de um hosted, e o corpo da mídia usava `fetched.pipe(output)` sem propagar o erro da fonte. O PR upstream #2751 corrigiu assinatura e domínio só no branch `develop`, e o #2716, que cobre o stream, seguia aberto.
- **Opções consideradas:** não registrado.
- **Decisão:** três correções são portadas para o JS compilado via `patch-package`, em `patches/@whiskeysockets+baileys+7.0.0-rc14.patch`: o retorno de `curve.verifySignature`, o domínio derivado por device e `pipeline(fetched, output)` no corpo da mídia. Os marcadores são conferidos no build, inclusive na imagem final, e o `postinstall --error-on-fail` torna fatal uma incompatibilidade futura. O Dockerfile do painel não copia patches, porque não instala as engines.
- **Consequências:** `baileys.patch.spec.ts` prova as correções com a rc14 real (assinaturas, devices mistos, erro do stream e cancelamento); nenhum fluxo com conta real foi executado. O `pipeline` não cancela `waitForMsgMediaUpdate` do reupload (P-087).

### D-037 Link público de conexão por QR

- **Data:** 27/09/2026
- **Status:** aceita
- **Contexto:** o dono pediu, em 26 e 27/09/2026, um link para enviar a uma pessoa que conecta a sessão de outro lugar, quando a sessão cai ou é criada. É exceção deliberada à regra da auditoria de 09/2026 de entregar QR só a usuário autenticado. A revisão do desenho achou riscos: "gerar novo QR" apaga credenciais sem guarda (`SessionManager.newQr`); o QR do Baileys fica em memória depois de expirar ou de ser lido; qualquer WhatsApp que ler o QR vira a conta da sessão; o evento `WORKING` consome o link antes da próxima consulta da página; o link aberto no próprio celular não pode ser lido por ele.
- **Opções consideradas:** compartilhar o link por `wa.me` foi rejeitado, porque o token iria em query string para terceiros; outras opções não registradas.
- **Decisão:** (1) só sessões Baileys (409 `CONNECT_LINK_ENGINE_UNSUPPORTED`). (2) Criar e revogar só com login do painel, papel OPERATOR ou maior; por API key fica para a P-093. Validade de 10 min a 72 h, padrão de 24 h, e um link ativo por sessão: criar outro revoga o anterior, com `SELECT ... FOR UPDATE` em `wa_sessions`. (3) O link nunca recupera nem apaga login salvo: sessão com `creds.account` dá 409 `CONNECT_LINK_SESSION_PAIRED`, e a página só pede QR na fase `IDLE`, 5 vezes por link, com 30 s entre pedidos. (4) Número esperado opcional, com DDI, preenchido com `lastMeJid`: conexão com outro número revoga o link (`WRONG_NUMBER`) e desfaz a conexão. (5) A fase pública é calculada pelo estado vivo da engine (`liveView`), não pelo status do banco; após o consumo, fica `CONNECTED` por 15 min e depois responde 410 `CONNECT_LINK_USED`. (6) Token de 32 bytes, só o sha512 no banco, levado no fragmento da URL do painel e em `Authorization: Bearer` no gateway, fora de log, de auditoria e do `Referer`. (7) Lock de ciclo de vida por sessão no `SessionManager`; o caminho público não espera na fila (409 `CONNECT_LINK_BUSY`), e toda operação dentro do lock tem teto. (8) CORS com `maxAge: 600`, e o `AuditInterceptor` usa `req.auditActor`. (9) Datas da tabela nova, `wa_connect_links`, em `timestamptz`. (10) A página pública segue o WCAG 2.2 AA no que toca; o axe no CI fica para a P-095.
- **Consequências:** restringir a Baileys contraria a letra da D-021, por isso a extensão ao whatsapp-web.js fica para o dono validar (P-092). Não verificado: o fragmento `#` sobreviver ao toque no link dentro do WhatsApp, no Android e no iOS, e a leitura real do QR. O lock é por processo; a sobreposição de containers é o B-004. Link expirado não para a sessão (P-091; ver D-048). Janela residual com número errado: o `session.status WORKING` daquele número e 1 a 2 s de ingestão de mensagens.

### D-038 Sugestão do proxy de sessão apagada

- **Data:** 27/09/2026
- **Status:** aceita
- **Contexto:** pedido do dono em 26/09/2026: ao apagar uma sessão que usava proxy e recriá-la com o mesmo nome, sugerir aquele proxy, sem bloquear outra escolha. A exclusão apaga a sessão de vez, e a sessão recriada ganha ULID novo. A linha de `session_proxy_assignments`, sem FK, já ficava órfã, mas sem o nome.
- **Opções consideradas:** colunas aditivas na própria atribuição (escolhida, abordagem A da P-084), no lugar de uma tabela de histórico; busca com `mode: 'insensitive'` do Prisma, rejeitada porque vira `ILIKE` sem escape e o `_` permitido no nome casaria qualquer caractere; carimbar antes da exclusão, rejeitado porque deixaria uma sessão viva carimbada se a exclusão falhasse.
- **Decisão:** as colunas `releasedSessionName` e `releasedAt` (timestamptz) de `session_proxy_assignments` são carimbadas depois de `SessionManager.remove`, no `SessionsController.remove`, só para atribuição `SINGLE` com `currentProxyId`. `ProxyService.markReleased` nunca lança erro. As órfãs carimbadas são registro intencional, e nenhuma retenção pode apagá-las. A busca compara em minúsculas via `$queryRaw` (`lower(col) = lower($1)`), só entre sessões que não existem mais, com `LIMIT 20`, preferindo a mesma caixa e depois a exclusão mais recente. `PUT /api/sessions/:id/proxy` numa órfã apaga o carimbo. A rota é `GET /api/proxies/suggestion`, com papel ADMIN. O painel pré-seleciona a sugestão só quando o dono ainda não escolheu e segura o Enter até a sugestão responder, com teto de 1,5 s.
- **Consequências:** `POST /api/sessions` não muda. O índice simples em `releasedSessionName` não atende a busca e fica inócuo. Limites: exclusões anteriores ao recurso, ou atendidas pelo container antigo durante o start-first, não têm nome; trocar para `NONE` antes de apagar perde a memória; proxy recriado pela sincronização da Webshare ganha id novo. O carimbo usa o nome vigente na hora da exclusão (D-053).

### D-039 Lease e fencing de sessão no PostgreSQL

- **Data:** 27/09/2026
- **Status:** aceita
- **Contexto:** com duas réplicas, ou com containers sobrepostos, dois processos podiam abrir a mesma sessão e escrever no mesmo auth store.
- **Opções consideradas:** lease e epoch no PostgreSQL (escolhida); só `SET NX PX` no Redis, rejeitado porque não impede um escritor antigo de concluir uma transação SQL depois de perder a chave.
- **Decisão:** `wa_sessions` ganha `leaseOwner`, `leaseUntil` e `authEpoch`, por migration aditiva. Cada `SessionManager` tem um UUID próprio, e `UPDATE ... WHERE leaseUntil <= clock_timestamp()` adquire a linha e incrementa o epoch, com TTL de 30 s e renovação a cada 8 s. Reidratação, start e operações de ciclo de vida só abrem a engine depois da aquisição. Fencing: toda leitura e escrita do auth store do Baileys e toda escrita de status e diagnóstico bloqueiam a linha com `SELECT ... FOR UPDATE` e validam dono, epoch e prazo pelo relógio do banco, na mesma transação. Envios conferem a posse no banco depois do gate do guard-rail. Perder a posse descarta a engine. No whatsapp-web.js, o `FencedLocalAuth` troca o nome do perfil sob lock.
- **Consequências:** o primeiro deploy deste código exige stop-first (B-004), porque o container anterior não conhece a lease. Para o whatsapp-web.js, stop-first continua necessário depois disso, porque o Postgres não cerca efeitos externos já iniciados, e a lease não cancela RPC ou envio ao WhatsApp já em andamento. A remoção do perfil descartado pode deixar resíduo no volume (P-098). A prova foi feita com duas instâncias e engine falsa, sem chip.

### D-040 Época de agendamento e espaçamento global nas campanhas

- **Data:** 29/09/2026
- **Status:** aceita
- **Contexto:** pausar e retomar campanhas deixava jobs antigos vivos. O limiter do BullMQ age só no início do job, então downloads de mídia simultâneos ainda podiam enviar em rajada.
- **Opções consideradas:** não registrado.
- **Decisão:** `campaigns.scheduleEpoch` começa em zero e incrementa a cada start ou resume. Cada job tem o ID `campaign-<id>-e<época>-<destinatário>`, com separador `-`, porque o BullMQ rejeita jobId com `:` (conferido em `campaign.service.ts` em 02/12/2026). Jobs de época antiga ou de campanha `PAUSED` terminam sem reenfileirar. Agendamento parcial que falha devolve a campanha a `PAUSED` por CAS. O Worker usa `autorun:false` e só roda depois da primeira passada da reidratação de sessões, com limiter global de um início a cada 8 s entre réplicas. Antes de cada envio, um script atômico reserva no Redis o próximo slot global de 8 s, usando o `TIME` do próprio Redis. Situações transitórias (sessão fora de `WORKING`, restrição nativa, réplica sem lease, shutdown) liberam a reserva e atrasam o job com backoff, sem marcar `FAILED`.
- **Consequências:** o teto diário atingido por mensagens enviadas pausa a campanha, com retomada manual por `/resume`. Jobs antigos já em espera podem consumir slots antes de serem descartados no primeiro deploy (P-099). Não há contrato `/api` novo.

### D-041 Afinidade de proxy e recusa de saída direta implícita

- **Data:** 29/09/2026
- **Status:** aceita; complementada pela D-051
- **Contexto:** a seleção de proxy podia trocar o IP de uma conta a cada conexão, e falhas ambíguas de rede marcavam proxies como `DEAD`.
- **Opções consideradas:** não registrado.
- **Decisão:** `currentProxyId` é a afinidade persistida da conta. Os modos `RANGE` e `GLOBAL_ROUND_ROBIN` reutilizam o proxy fixado quando ele está habilitado, não `DEAD` e no conjunto de candidatos; só a primeira escolha ou a perda de elegibilidade roda a estratégia, com CAS. O modo `SINGLE` nunca troca sozinho: proxy ausente, removido, desabilitado ou `DEAD` gera `ProxyUnavailableError` e `FAILED` antes de abrir o socket ou o Chromium. `NONE`, ou sessão sem atribuição, só admite saída direta com `WA_REQUIRE_PROXY=false`. Modo e proxy fixado são gravados no mesmo upsert, e a validação do `SINGLE` se repete em transação com `SELECT ... FOR UPDATE` no proxy. Só assinaturas próprias de autenticação ou de túnel marcam `DEAD`; erros genéricos de DNS e de conexão, não.
- **Consequências:** payloads e rotas não mudam; `PUT` com `SINGLE` inválido responde 400 sem gravar e não cancela conexão em andamento. `RANGE` e `GLOBAL_ROUND_ROBIN` seguem compartilhando o pool (D-008). O primeiro deploy deste código exige stop-first (B-004), backup (B-005) e diagnóstico (B-007).

### D-042 Imagens e Actions fixadas e scripts de instalação revisados

- **Data:** 29/09/2026
- **Status:** aceita; versões atualizadas pela D-054
- **Contexto:** imagens base, Actions e scripts de instalação de dependências mudavam sem revisão.
- **Opções consideradas:** não registrado.
- **Decisão:** o Node das imagens fica fixado por digest do índice OCI multiarquitetura em todos os estágios Node, e o nginx do painel também por digest. As Actions `checkout` e `setup-node` ficam fixadas por SHA, com runners Ubuntu 24.04. Os pins vivem nos Dockerfiles e nos workflows, e atualizar exige PR com builds e smoke. A instalação é estrita: `npm ci --strict-allow-scripts`, com `allowScripts` no `package.json` da raiz; dependência sem decisão falha, e `false` é uma decisão válida. Aprovados por versão: msgpackr-extract, prisma, protobufjs, `@prisma/engines`, Baileys, `@swc/core` e fsevents (macOS). Negado: puppeteer, porque o whatsapp-web.js usa o Chromium do sistema (`WWEBJS_CHROME_PATH`) e o CI e as imagens usam `PUPPETEER_SKIP_DOWNLOAD=true`. O `ts-node` foi removido por não ter uso. O smoke `scripts/smoke-dashboard.mjs` e o job `imagens` do CI provam as imagens.
- **Consequências:** `apt` e Chromium continuam variáveis, então a imagem não é reproduzível por inteiro. Valores em 02/12/2026: `node:26.13.1-bookworm-slim` e `nginx:1.30.8-alpine` por digest; `actions/checkout` v7.0.1 e `actions/setup-node` v7.1.0 por SHA (na época, 5.1.0 e 5.0.0). O npm 11.12.1 de uma máquina local não comprova a política `--strict-allow-scripts`; na época, o npm dos runtimes fixados era o 11.19.1, e a versão do npm embutido no Node 26.13.1 não foi verificada. O login manteve o status 201 existente.

### D-043 BullMQ 6 com ioredis 5 e ULID 3

- **Data:** 29/09/2026
- **Status:** aceita; versão do BullMQ atualizada pela D-054
- **Contexto:** subir o BullMQ para a major 6 sem trocar o ioredis 5. O BullMQ 6 é testado upstream com ioredis 5.11.1, e o ioredis 6 usa RESP3 por padrão (D-016).
- **Opções consideradas:** não registrado.
- **Decisão:** BullMQ 6 e ULID 3.0.2 em versão exata; o ioredis segue 5.11.1. O alias de desenvolvimento `bullmq-v5` (5.81.5) existe para provas cruzadas e sai da imagem no prune. A v6 removeu `Queue.client`, e o slot global de campanha passou a usar `queue.getBackend().client`, com cast restrito a `TIME` e `EVAL`.
- **Consequências:** o produto não usa repeat, debounce, flows nem pausa global. Antes de deploy e de rollback, conferir no Redis que o repeat está vazio, a flag `meta.paused` ausente e a lista `:paused` vazia nas duas filas, e não misturar versões com pausa global. Hoje o BullMQ é 6.7.10 (na época, 6.3.10). Não drenar filas (P-099).

### D-044 Nest 12 no runtime com a CLI 11

- **Data:** 29/09/2026
- **Status:** aceita; versões atualizadas pela D-054
- **Contexto:** migrar o runtime para o Nest 12 sem mexer na CLI nem no TypeScript, cujo override 5.9.3 protege o `nest build`.
- **Opções consideradas:** usar `nest upgrade` foi rejeitado, porque ele também atualiza a CLI e o TypeScript; outras opções não registradas.
- **Decisão:** `@nestjs/common`, `core`, `platform-fastify` e `testing` 12 em versão exata; CLI 11, schematics 11 e TypeScript 5.9.3 preservados. `@nestjs/config`, `@nestjs/jwt` e `nestjs-pino` sobem para as versões que aceitam o Nest 12, e Fastify e find-my-way ficam alinhados ao adapter. A aplicação continua CommonJS, e o Node 26 carrega o Nest ESM por `require(esm)`. A guarda da imagem final (`scripts/verificar-deps-runtime.cjs`) exige identidade única de `common` e `core` entre gateway, adapter, config, JWT e logger. O contrato `/api` foi provado com o AppModule e o banco reais. A ordem de shutdown foi provada: campanhas e webhooks antes das sessões, engine antes de liberar a lease, fan-out antes do Redis, infraestrutura antes do HTTP.
- **Consequências:** os sete aceites temporários do Fastify saíram, porque a versão nova corrige os advisories. Sem migration, env ou payload novo. Versões em 02/12/2026: Nest 12.6.3, CLI 11.0.24, schematics 11.1.0, config 12.1.1, JWT 12.0.5, nestjs-pino 5.3.2 e Fastify 5.12.8 (na época, Nest 12.1.1). A pendência sobre esperas do BullMQ durante o shutdown é a P-100.

### D-045 Vitest 5 sem trocar o TypeScript nem a CLI

- **Data:** 29/09/2026
- **Status:** aceita; versão do Vitest atualizada pela D-054
- **Contexto:** migrar para o Vitest 5 e preparar o código para o TypeScript 6 sem instalá-lo.
- **Opções consideradas:** não registrado.
- **Decisão:** Vitest e `@vitest/coverage-v8` em versão exata, com o provider de cobertura como dependência direta na raiz, porque o runner, instalado na raiz, importa o provider a partir de si mesmo, e o provider só no gateway dava `ERR_MODULE_NOT_FOUND`. `oxc:false`, `extends:true` e `clearMocks:false` explícitos preservam decorators, herança de configuração e semântica dos mocks; o e2e segue serial; a configuração do gateway fica em `.mts`. O compilador é único, TypeScript 5.9.3, com a CLI 11. O gateway usa `module: node20` e `moduleResolution: node16`, com emissão CommonJS, e `baseUrl` foi removido. O `tsBuildInfoFile` fica explícito dentro de `dist`, porque a CLI 11 apaga `dist` e o cache fora dele fazia o segundo build sair sem `main.js`; o `.dockerignore` exclui os caches.
- **Consequências:** o TypeScript 6 não foi instalado nem testado. Dois builds seguidos são o gate dessa correção. Versões em 02/12/2026: Vitest 5.1.2, `@swc/core` 1.16.22 e `unplugin-swc` 2.0.0 (na época, Vitest 5.0.2, SWC 1.16.2 e unplugin-swc 1.6.0). A troca de major do `unplugin-swc` entrou no PR #49, da rodada da D-054, sem decisão registrada.

### D-046 Métricas de produto sem mudar o gate de envio

- **Data:** 29/09/2026
- **Status:** aceita
- **Contexto:** medir novas relações, cota de consulta de números e tipo de aparelho sem alterar o gate de envio. As perguntas opcionais ao dono ficaram sem resposta durante a implementação, e foram adotados os padrões recomendados.
- **Opções consideradas:** não registrado.
- **Decisão:** novas relações são medidas pelo primeiro envio observado nos últimos 30 dias, sem mensagem recebida antes e sem `isCold`, num endpoint aditivo sob demanda, que não grava snapshot do reply-rate nem avalia o guard-rail. A cota de consulta de números (`CONTACT_CHECK_MAX_PER_WINDOW`, padrão 0, desligada; janela `CONTACT_CHECK_WINDOW_SECONDS`) só observa: excesso ou falha do Redis não alteram o `POST`, e um `GET` aditivo informa o saldo. O tipo de conta vem da projeção de `creds.platform` do pareamento Baileys: `smba` e `smbi` são Business; `android` e `iphone` são pessoais, por inferência; whatsapp-web.js fica `UNKNOWN`. Não há consulta de conta Business na rede.
- **Consequências:** contratos novos só em rotas aditivas, com a autenticação existente; `/contacts/check` e os envios não mudam. Aplicar a cota de fato fica para decisão explícita. A P-064 segue parcial, e P-101 e P-102 seguem abertas.

### D-047 Identidade comprovada e dúvida explícita no reply-rate

- **Data:** 30/09/2026
- **Status:** aceita
- **Contexto:** uma reprodução sintética mostrou que uma única reação em dois chats podia contar resposta duas vezes. `wa_messages` indexa sessão e key sem UNIQUE. Nenhuma ocorrência em produção foi constatada.
- **Opções consideradas:** não registrado.
- **Decisão:** chat explícito desambigua; `@lid` sem alias local só infere a chave dentro de um único chat individual; aliases contraditórios não autorizam fallback. O campo aditivo `ambiguousMature` conta primeiros contatos maduros ainda sem resposta certa, sem mudar o denominador nem a amostra. Snapshot com dúvida relevante fica `reliable=false` e sai da mediana, e a avaliação mantém o estado, sem nova transição causada pela dúvida. A consulta é uma só, parametrizada, sem `raw`, texto ou mídia.
- **Consequências:** sem status HTTP, env ou migration novos; `packages/contracts` e [INTEGRACAO.md](INTEGRACAO.md) mudaram no mesmo diff. Métricas anteriores podem ficar na mediana por 24 h; antes do primeiro enforce ou canário, recalcular 7 dias da frota ou esperar a expiração.

### D-048 QR inicial esgotado encerra a sessão em STOPPED

- **Data:** 30/09/2026
- **Status:** aceita
- **Contexto:** sessões nunca pareadas entravam em ciclos de QR e reconexão (P-018). A rc14 fecha com 408 e o motivo `QR refs attempts ended`, mas `connectionLost` também é 408.
- **Opções consideradas:** não registrado; aplica a alternativa de parar ao esgotar os QRs, já prevista na P-091.
- **Decisão:** só o 408 com esse motivo exato, auth presente com `registered=false`, sem `account`, `me` ou `sock.user`, e status anterior diferente de `WORKING`, autoriza parar. O `doStop` interno limpa socket, listeners, timer e QR e emite `STOPPED` com erro acionável e diagnóstico. Credenciais, chaves, epoch e autostart permanecem.
- **Consequências:** `STOPPED` fica fora do autostart, e uma nova ação manual reabre a sessão. Expirar ou revogar um link de conexão invalida o token na hora, mas não desliga a engine na hora. Sessão `DEGRADED` antiga pode abrir um ciclo no primeiro boot depois da publicação, antes de parar. Sem status, rota, env, dependência ou migration novos.

### D-049 ACK pendente durável com consumo atômico

- **Data:** 30/09/2026
- **Status:** aceita
- **Contexto:** um ACK que chegava antes de a mensagem ser salva se perdia, o que foi reproduzido sobre PostgreSQL com um ACK `read` aguardado antes do save; a concorrência do `MessagePersister` também foi reproduzida. Nenhuma ocorrência em produção foi constatada.
- **Opções consideradas:** não registrado.
- **Decisão:** a tabela `wa_pending_message_acks` guarda só ACKs pendentes, cujo alvo ainda não existe: PK `(sessionId, keyId)`, status restrito a `sent`, `delivered`, `read` e `error`, `lastSeenAt` em timestamptz e FK em cascata de `wa_sessions`. ACK, save ao vivo e histórico compartilham `pg_advisory_xact_lock` por sessão e key. O consumo aplica o máximo na ordem `sent < delivered < read < error` e remove o pendente na mesma transação do INSERT ou do update. A retenção usa `lastSeenAt` com `RETENTION_MESSAGES_DAYS` (padrão de 90 dias; 0 desliga).
- **Consequências:** migration aditiva `20260930163000_pending_message_acks`, sem mudança de rota, payload, env ou engine. A versão anterior do gateway ignora a tabela e o lock, por isso a primeira implantação exige stop-first. Não há replay sintético de webhook ou SSE, e a tabela não substitui o outbox da P-034.

### D-050 Limpeza de refresh tokens preserva a trilha de reuso

- **Data:** 30/09/2026
- **Status:** aceita
- **Contexto:** a D-009 confere `revokedAt` antes da expiração e renova `expiresAt` a cada rotação. Apagar um token antigo só pela data perderia a revogação do seguinte e a detecção de reuso. Não havia limpeza (P-005).
- **Opções consideradas:** não registrado.
- **Decisão:** o `RefreshTokenPurgeService` apaga, em lotes de 500, só tokens com `expiresAt` anterior ao corte, e conserva a família que tenha qualquer token não revogado válido além do corte. A margem é `RETENTION_REFRESH_TOKENS_GRACE_DAYS` (padrão de 7 dias; 0 desliga). Todos os escritores do IAM coordenam por advisory lock por `userId`; a limpeza tenta o lock e revalida antes do DELETE. Até 20 lotes por varredura, com timers de 2 min e de `RETENTION_SWEEP_HOURS` (padrão 6 h), execução única e shutdown aguardado.
- **Consequências:** famílias sempre ativas retêm seus ancestrais, sem horizonte arbitrário. A primeira publicação e o rollback exigem stop-first, porque a versão anterior ignora o lock. TTL, cookies e HTTP não mudam.

### D-051 Proxy fixo compartilhado só por escolha explícita

- **Data:** 11/10/2026
- **Status:** aceita
- **Contexto:** pedido do dono em 11/10/2026: marcar vários proxies e excluir com uma confirmação só; nos seletores de proxy, verde para livre e vermelho para em uso, com quantas sessões usam, sem impedir usar o mesmo proxy em outra sessão. Pela D-008 e pela D-041, o modo `SINGLE` era exclusivo e respondia 400 "Proxy já está em uso por outra sessão".
- **Opções consideradas:** compartilhar por opt-in em cada pedido (escolhida). Rejeitadas: remover a exclusividade para todos, porque mudaria o comportamento do contrato publicado e a garantia de concorrência da D-041; confirmar com o `confirm()` nativo do navegador, porque o dono pediu menos confirmações; `<select>` nativo colorido, porque o Chrome e o Safari do macOS não pintam `<option>` (MDN), trocado por um combobox "select-only" do WAI-ARIA APG.
- **Decisão:** `allowSharedProxy: true`, aditivo em `POST /api/sessions` e em `PUT /api/sessions/:id/proxy`, dispensa só a checagem de dono, sob o mesmo `SELECT ... FOR UPDATE`; sem o campo, a exclusividade segue igual. O painel só envia o campo quando o dono escolheu na lista um proxy que estava vermelho naquela hora; valor herdado, sugestão pré-selecionada ou verde que virou vermelho depois nunca contam. "Em uso" segue uma régua única, `proxyUsageMap` em `proxies/domain/proxy-usage.ts`, exposta no `GET /api/proxies` (`sessionCount` e `sessions[{id,name}]`). A exclusão em lote usa `POST /api/proxies/bulk-delete` com `{ ids }`, papel ADMIN, resposta `{ deleted, notFound }`, numa transação que trava as linhas em ordem de posição; ela não bloqueia proxy em uso, o painel avisa antes e o gateway registra WARN.
- **Consequências:** contas no mesmo IP ficam correlacionáveis pelo WhatsApp, por decisão do dono, e a tela avisa. Um proxy compartilhado marcado `DEAD` derruba a próxima conexão de todas as sessões `SINGLE` que o usam. A política operacional recomendada continua sendo um IP residencial por sessão (B-001). Deploy: gateway antes do painel.

### D-053 Nome da sessão editável com o id como identidade

- **Data:** 07/11/2026
- **Status:** aceita
- **Contexto:** pedido do dono em 07/11/2026 para editar o nome da sessão sem precisar excluí-la e recriá-la, o que derrubava a conexão e perdia histórico e atribuição. O nome era imutável porque o `SessionRefPipe` o trata como referência estável das integrações. O levantamento mostrou que nada em runtime depende do nome, além do mapa `SessionManager.names`, que alimenta o campo `session` do envelope `wa.event`.
- **Opções consideradas:** `PATCH` no próprio recurso (escolhida). Rejeitadas: `POST /api/sessions/{sessao}/rename`, porque o `PATCH` já cobre campos futuros; exigir a sessão parada, porque pararia uma conexão viva à toa; um apelido separado do nome da URL, porque criaria duas identidades para o dono gerir; o nome antigo continuar resolvendo por um prazo, fora do pedido.
- **Decisão:** a rota aditiva `PATCH /api/sessions/{sessao}` com `{ name }` exige papel ADMIN, e a regra do nome é a mesma da criação (`sessionNameSchema`). Responde 409 se outra sessão já tem o nome (pré-checagem e `SessionNameTakenError` do índice único), 404 se a sessão sumiu, e 200 sem escrever se o nome é o mesmo. O `id` (ULID) é a identidade: nada mais muda e a sessão não reinicia; `SessionManager.noteRename` só atualiza o nome do envelope dos eventos desta réplica. O `SessionRefPipe` continua aceitando id ou nome.
- **Consequências:** o nome antigo deixa de resolver na hora, e workflows n8n que o usam recebem 404 até serem atualizados; o painel avisa no editor. Com réplicas sobrepostas, a que não recebeu o `PATCH` pode emitir o nome antigo até reiniciar a sessão. O carimbo da D-038 usa o nome vigente na exclusão. O contrato está em `packages/contracts` (`UpdateSessionRequest`) e em [INTEGRACAO.md](INTEGRACAO.md). Sem migration nem env.

### D-054 Atualização geral de versões de novembro de 2026

- **Data:** 30/11/2026
- **Status:** aceita
- **Contexto:** pedido do dono em 30/11/2026: atualizar a engine de WhatsApp para a versão mais atual e o resto do projeto para o mais atual compatível. O workflow de advisories falhava todo dia desde 07/10/2026, com 127 pendências, 52 delas no lockfile ou no runtime (2 críticas no `@fastify/middie` 9.3.4). O Baileys não tinha versão nova: a 7.0.0-rc14 seguia como `latest` do npm.
- **Opções consideradas:** rejeitadas: usar a main do whatsapp-web.js, porque não tem release e arrisca as builds fixas mais antigas; manter o tarball do commit `1780711`, porque perde 3 correções upstream e mantém uma dependência fora do registry; aceitar o GHSA-4c7f com `revisarAte`, porque havia correção de patch e aceite é decisão do dono; regenerar o lockfile inteiro para o override valer, porque centenas de entradas mudariam fora do recorte.
- **Decisão:** (1) o Baileys fica na 7.0.0-rc14, e o patch ganha o backport do PR #2900, em que o `extractHost` ignora o host placeholder `a.whatsapp.net`, que dava ENOTFOUND no download de mídia sem reupload; o patch tem guarda nova e 3 testes portados do upstream. (2) O whatsapp-web.js sai do tarball do commit `1780711a` e vai para a 1.34.8 exata do registry, release de 12/11/2026. O patch vira `whatsapp-web.js+1.34.8.patch`: saem os trechos que o upstream incorporou (`__x_id` e `$1`) e ficam o single-flight do `ready`, o `getChats` tolerante, o `exposeFunction` tolerante e a validação do cache de versões; a guarda confere que os fixes upstream estão presentes. (3) proxy-chain de 2.7.1 para 3.0.3 (4 GHSA), carregado por `require(esm)`. (4) Linhas estáveis mais novas: Nest 12.6.3, Fastify 5.12.8, undici 8.12.4, Prisma 7.10.1, BullMQ 6.7.10, AWS SDK 3.1181.0, dotenv 18, Vitest 5.1.2, React 19.3.1, React Router 8.5.3 (a v8 removeu `react-router-dom` e exige Node 22.22.0 ou mais novo, daí o `engines.node` da raiz), Vite 8.4.0, Tailwind 4.3.5 e ESLint 10.16; Node 26.13.1 nas imagens e no CI; nginx 1.30.8 no painel; PostgreSQL 18.7 e Redis 7.4.12 por digest no dev e no CI. (5) `@fastify/middie` 9.3.10, que fecha o GHSA-4c7f-6888-3vrh, por override escopado na raiz e entrada do lockfile editada, porque o `@nestjs/platform-fastify` 12.6.3 fixa a 9.3.9 e o npm 11.12.1 não aplica override novo a dependência de workspace quando o lockfile já existe. (6) `find-my-way` 9.10.2 em cópia única, por override escopado em `@prisma/dev`, que fecha o GHSA-fcj7-c534-vj7f.
- **Consequências:** ficam mantidos pelas regras: TypeScript 5.9.3, CLI e schematics 11, ioredis 5, zod 3, Prisma 7, Redis 7 e Debian bookworm; nenhuma pré-release nova além do Baileys. A D-012 perde o pin do tarball, e a D-013 e a D-032 perdem o patch da 1.34.7. A build padrão do WhatsApp Web continua `2.3000.1045101284-alpha`, fora do catálogo (P-115). Um `npm install` que resolva de novo o `@nestjs/platform-fastify` pode trazer a middie 9.3.9 de volta; `scripts/verificar-deps-runtime.cjs` exige 9.3.10 ou mais no `node_modules` final. Os dois overrides saem quando o Nest e o Prisma trouxerem as versões corrigidas (P-112). As versões adiadas, com motivo e gatilho, estão nas P-113 a P-116. Pelo histórico do Git, o PR #49 desta rodada também trocou as Actions `checkout` e `setup-node` para a v7, o `unplugin-swc` para a 2.0.0 e as versões do dependency-cruiser, do Prettier e do typescript-eslint; o registro da decisão não cita essas trocas. O deploy é manual, nos dois apps (D-027), sem migration nem env.

### D-055 Chave de API com escopo

- **Data:** 01/12/2026
- **Status:** aceita; substitui a antiga regra "API key = ADMIN", que passa a valer só para chave sem escopo
- **Contexto:** pedido do dono em 01/12/2026. Toda `X-Api-Key` valia ADMIN, regra que vivia só num comentário do `RolesGuard` e na pendência P-033; a coluna `wa_api_keys.scopes` era gravada vazia e ninguém a lia. Com o guia de IA em `docs/ia`, a chave passou a ir para agentes de IA, que com ADMIN podiam apagar e deslogar sessões, mudar o guard-rail e cadastrar webhooks.
- **Opções consideradas:** escopos finos por rota, com negação por padrão (escolhida). Rejeitadas: escopos amplos de leitura, envio e administração, porque "administração" devolveria o ADMIN e "envio" não separa presença e leitura; escopo na classe do controller, porque libera rotas de escrita sem querer; liberar por padrão o que não declara escopo, porque rota nova nasceria aberta para a chave do agente; migrar as chaves existentes para um preset, porque quebraria integrações em produção; escopo `webhooks:gerenciar`, porque contradiz a regra "chave restrita nunca é ADMIN" e abre caminho para exfiltração; `mensagens:primeiro-contato` separado de `mensagens:enviar`, porque é a mesma rota e o guard teria de ler o corpo; `scopes: []` explícito como acesso total, porque uma lista vazia viraria acesso total (agora dá 400). Escopo por sessão e expiração ficaram fora do pedido (P-123).
- **Decisão:** catálogo único de 9 escopos em `iam/domain/api-key-scope.ts`: `sessoes:ler`, `saude:ler`, `mensagens:ler`, `mensagens:enviar`, `mensagens:marcar-lida`, `presenca`, `contatos:ler`, `contatos:verificar` e `inbox:ler`. O catálogo é espelhado em `packages/contracts`, e `api-key-scope.spec.ts` prova que os dois são idênticos. `@RequiresScope(x)` vai só no método; rota sem o decorator é negada para chave restrita; a tabela rota-escopo é executável (`iam/interface/api-key-scope-routes.spec.ts`). No `RolesGuard`, `scopes` vazio é ADMIN, como antes; não vazio é OPERATOR, só em rota com escopo contido na chave e papel mínimo até OPERATOR; rota ADMIN ou OWNER é negada mesmo com o decorator; a resposta é 403 com o motivo. Presets: `atendimento-ia` (as 11 ferramentas de `docs/ia/ferramentas.json`), `somente-leitura` e `completo` (`[]`). `POST /api/api-keys` aceita `preset` ou `scopes`. O painel escolhe o preset ao criar, com "Atendimento / IA" pré-selecionado, e mostra um selo por chave. Ficam fora de qualquer escopo, de propósito: webhooks, `GET /api/guardrail/{sessao}`, ciclo de vida, QR, localização, enquete, reação, encaminhar, grupos, canais, campanhas, perfil e configuração de envio.
- **Consequências:** contrato aditivo, sem migration (a coluna já existia) e sem env. Chaves já emitidas e o node n8n não mudam. Rollback do gateway para uma versão anterior trata toda chave restrita como ADMIN: revogar as chaves restritas antes, ou aceitar o risco. Os escopos não mudam depois de criada a chave (criar outra e revogar a antiga). Uma chave restrita alcança todas as sessões (P-123). Ajustes da revisão de 01/12/2026: `wa_api_keys.scopes` NULL é normalizado para `[]` (um marcador explícito de acesso total fica na P-124); `GET .../contacts/:jid/profile-picture` passou para `contatos:verificar`, porque é consulta ao vivo no WhatsApp e serve para enumerar números; `presenca` com `available` ou `unavailable` muda a presença global da conta (restringir isso fica na P-123). Achados anteriores, registrados sem implementar: P-125, P-126 e P-127. A tabela de rotas por escopo está em [INTEGRACAO.md](INTEGRACAO.md).

### D-056 Documentação no conjunto do curso Estudonauta

- **Data:** 02/12/2026
- **Status:** aceita
- **Contexto:** pedido do dono em 02/12/2026: revisar a documentação e deixar só o que importa, com base no curso Estudonauta, batendo com o código. A documentação seguia a base universal v4.3, com regras de processo R0 a R21, ondas e registros de sessão em `docs/sessions/`, e dezenas de documentos de processo, análises e diários duplicavam fatos e divergiam do código.
- **Opções consideradas:** não registrado.
- **Decisão:** a documentação segue o conjunto de documentos do curso Estudonauta (`README.md`, `CHANGELOG.md`, `CLAUDE.md`, `docs/PRD.md`, `docs/DESIGN.md`, `docs/DECISOES_TECNICAS.md`, `docs/FSD.md`, `docs/INSUMOS.md`, `docs/PLANO.md`, `docs/STATUS.md`, `docs/ERROS.md`, `docs/MANUTENCAO.md`, `docs/COMO-PEDIR-MUDANCAS.md`) e o Padrão de Qualidade de Documentação. Ficam fora do conjunto, por terem uso comprovado: `docs/INTEGRACAO.md`, os arquivos de `docs/ia/`, as instruções do Hermes em `integracoes/` e os arquivos citados por scripts e workflows, como `docs/how-to/checar-advisories.md`.
- **Consequências:** os documentos do processo antigo (base universal, documento-mestre, mapas, estado, sessões, pendências, roteiro, arquitetura, guias antigos de deploy e de operação, análises e auditorias datadas, `docs/sessions/` e `docs/reference/`) saem do repositório e ficam no histórico do Git. Os números D-xxx, P-xxx e B-xxx continuam valendo, porque o código os cita; P-xxx e B-xxx passam a morar em [PLANO.md](PLANO.md) e [STATUS.md](STATUS.md). As decisões D-001, D-004 e D-011 ficam encerradas por esta decisão. A D-010 já tinha sido substituída pela D-011.

### D-057 Não embutir WAHA nem Evolution nem Z-API

- **Data:** 21/06/2026, data do documento de origem (`docs/motores-whatsapp.md`, que saiu do repositório); registrada aqui em 02/12/2026
- **Status:** aceita
- **Contexto:** o gateway já é um servidor HTTP self-hosted, multi-sessão e multi-engine. Outros produtos (WAHA, Evolution API e Evolution Go, Z-API) também resolvem LID, mídia e multi-sessão, e a pergunta era se valia embuti-los. Aqui, "motor" é a biblioteca in-process que implementa `IEngine`, não um servidor REST inteiro.
- **Opções consideradas:** embutir WAHA, Evolution ou Z-API como sub-motor, rejeitado: são concorrentes do produto (um gateway dentro do gateway, com mais latência), o multi-sessão do WAHA exige plano pago (o Core grátis tem 1 sessão) e a Z-API é um SaaS pago, com dados passando por terceiro (LGPD). Integrar bibliotecas in-process: Baileys e whatsapp-web.js (escolhidas), com WPPConnect em modo biblioteca e Venom como opções de baixa prioridade. whatsmeow, só como microserviço Go e só se a escala exigir. API oficial da Meta (Cloud API), canal oficial que agrega algo novo, para o futuro.
- **Decisão:** só bibliotecas in-process viram engine, atrás de `IEngine` e do `EngineFactory`, com a engine escolhida por sessão. WAHA, Evolution e Z-API não entram no produto; servem só de referência de implementação, como foi o caso do merge de conversas `@lid`. A API oficial da Meta seria um canal oficial à parte, provavelmente um módulo de canal próprio (templates, opt-in, janela de 24 h), e não só uma `IEngine`.
- **Consequências:** o enum `Engine` do `schema.prisma` tem só `BAILEYS` e `WWEBJS`; a API oficial não existe no código e depende de decisão do dono (P-064). Ressalvas sobre a API oficial, conferidas em fontes oficiais em 25/09/2026: ela não é "sem risco de ban" (a política prevê limitar ou remover o acesso, com bloqueios de envio de 1 a 30 dias); exige WhatsApp Business Account, número verificado e Meta Business aprovado; fora da janela de 24 h só envia template aprovado; cobra por mensagem desde 01/07/2025; e entrega o BSUID nos webhooks desde abril de 2026, o que exige mapear identificador e contato. O LID já é resolvido nas duas engines em uso, então ele não justifica outro motor. Ver também a D-003 e a D-021.

### D-058 Nenhuma consulta de existência do número no caminho de envio

- **Data:** 31/08/2026, política do dono anotada no registro de sessão daquele dia e nos comentários do código; registrada aqui em 02/12/2026
- **Status:** aceita
- **Contexto:** em 31/08/2026, a consulta `onWhatsApp` que ficava em `resolveJid` no Baileys passou a voltar vazia, ou com `exists:false`, para números válidos depois de reconexões, e todo envio morria com 400 "O número X não está no WhatsApp"; 6 envios reais falharam em 4 sessões. No whatsapp-web.js, os resolvedores de LID da biblioteca (`enforceLidAndPnRetrieval` e `getNumberId`) caem em `queryWidExists`, que é uma consulta de rede.
- **Opções consideradas:** não registrado.
- **Decisão:** política do dono de 31/08/2026: não existe consulta de existência do número no caminho de envio, porque esse padrão de checagem de contatos arrisca o banimento do chip. A permissão é o único critério de bloqueio; destino inexistente simplesmente não recebe, e o registro de ACKs mostra isso. No Baileys, `resolveJid` em `baileys.engine.ts` só converte o número em JID localmente (`toJid`). No whatsapp-web.js, a nova tentativa por `@lid` depois do erro "No LID for user" usa só o Store local (`wwebjs.lid-outbound.ts`), e o teste `wwebjs.lid-outbound.spec.ts` proíbe `queryWidExists`, `getNumberId` e `enforceLidAndPnRetrieval` no caminho de envio.
- **Consequências:** a consulta de existência continua disponível só na verificação de contatos (`checkNumbers`, `POST /api/sessions/:id/contacts/check`), fora do envio, com cota observável (D-046) e escopo próprio `contatos:verificar` (D-055). Número de celular escrito sem o nono dígito segue como veio e pode não ser entregue (P-023). A mesma regra vale para resolver o autor `@lid` em grupo no whatsapp-web.js (D-029). Validação em produção em 31/08/2026: envios com resposta 201 e entrega confirmada em 6 s.

### D-059 Migração do Baileys 6 para o 7

- **Data:** 21/06/2026, segundo o histórico de decisões de `docs/agent-whatzapp_api.md` (seção 7), que saiu do repositório; registrada aqui em 02/12/2026
- **Status:** aceita
- **Contexto:** no Baileys 6.7.x, enviar pelo aparelho com o gateway conectado como dispositivo companheiro fazia o destinatário ver "Aguardando mensagem", um bug de dessincronização de LID no multi-device. A linha 7.x corrigiu a migração de LID.
- **Opções consideradas:** não registrado.
- **Decisão:** migrar do Baileys 6.7.23 para a 7.0.0-rc13, depois atualizada para a rc14 (D-016). O escopo foi pequeno: o Baileys 7 é ESM-only, mas o Node 26 faz `require()` de ESM, e o projeto, compilado para CommonJS, funciona sem import dinâmico. O registro da época fala em quatro ajustes de API e descreve três: `Contact.phoneNumber` no lugar de `Contact.jid`; `m.key.remoteJidAlt` no lugar de `m.key.senderPn`; `onWhatsApp()` não devolve mais `lid`, e o par LID e telefone vem do `lidMapping` interno do Baileys. O auth state e o `proto.fromObject` ficaram iguais, e credenciais da 6.x reconectaram sem novo QR.
- **Consequências:** o projeto usa uma pré-release do Baileys; a D-054 mantém a rc14 como exceção à regra de não adotar pré-release, porque não há versão estável mais nova. A rc14 recebe correções locais por patch (D-036 e D-054). A validação da época foi o gateway estável por cerca de 6,6 h em ambiente local.

### D-060 Migration nova sem prisma migrate dev

- **Data:** 27/09/2026, data do incidente descrito em [ERROS.md](ERROS.md) e no registro de sessão daquele dia, que saiu do repositório; escrita como proibição no roteiro de atualização de dependências (`.claude/skills/atualizar-dependencias/SKILL.md`) em 01/12/2026; registrada aqui em 02/12/2026
- **Status:** aceita
- **Contexto:** em 27/09/2026, ao criar uma migration, o `prisma migrate dev` recusou o banco de desenvolvimento e pediu reset. O banco tinha aplicado uma versão antiga de uma migration que depois mudou, e o checksum não batia. Reset apaga os dados do banco. O `CLAUDE.md` antigo mandava criar migration com `npm run prisma:migrate -w apps/gateway -- --name <slug>`, que roda `prisma migrate dev`.
- **Opções consideradas:** não registrado.
- **Decisão:** o projeto não usa `prisma migrate dev`, nem pelos scripts que o chamam: `gateway:migrate` no `package.json` da raiz e `prisma:migrate` em `apps/gateway/package.json`. Migration nova é gerada com `prisma migrate diff`, que compara o banco local com o `schema.prisma`, e aplicada com `prisma migrate deploy`, o mesmo comando do CI (script `prisma:deploy`) e do `apps/gateway/docker-entrypoint.sh`. Continuam proibidos `prisma migrate reset` e `prisma db push`.
- **Consequências:** os scripts `gateway:migrate` e `prisma:migrate` continuam nos manifestos e não devem ser usados. A conferência final é um `prisma migrate diff` sem diferença. O passo a passo está em [MANUTENCAO.md](MANUTENCAO.md#banco-de-dados-e-persistência). A documentação do Prisma 7, consultada em 02/12/2026, descreve o `migrate dev` como comando só de desenvolvimento, que usa um banco sombra para detectar drift, e o `migrate deploy` como o comando de produção, que não procura drift, não reseta o banco e não gera migration.

### D-061 Conversas LID fundidas ao telefone no wwebjs

- **Data:** 21/06/2026, segundo o histórico de decisões de `docs/agent-whatzapp_api.md` (seção 7), que saiu do repositório; registrada aqui em 02/12/2026
- **Status:** aceita
- **Contexto:** no motor whatsapp-web.js, a mesma conversa ficava dividida em duas: as mensagens recebidas chegavam no `@lid` do contato, e as enviadas, no `<telefone>@c.us`.
- **Opções consideradas:** não registrado.
- **Decisão:** o motor capta recebidas e enviadas de qualquer aparelho pelo evento `message_create` e resolve o `@lid` para o telefone dentro da página do WhatsApp Web, com `enforceLidAndPnRetrieval` e `getContact` do `window.WWebJS`, porque o `window.Store` não é exposto no whatsapp-web.js 1.34. Ao descobrir o telefone, reescreve para ele as mensagens e as reações já gravadas com o `@lid` (`resolveNumberJid`, `resolveLidToPhone` e `mergeLidMessages` em `modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts`). No primeiro `ready` de cada instância do motor, `mergeExistingLids` faz o mesmo com todos os `@lid` já gravados da sessão. O WAHA serviu de referência de implementação (D-057).
- **Consequências:** contato sem telefone conhecido continua no `@lid`. O par aprendido fica num cache em memória de até 5000 entradas e no diretório de contatos (`wa_contacts`, origem `wwebjs-lid`). A resolução roda no recebimento, nas reações, na leitura de histórico, no boot e, como alternativa à resolução em lote, na lista de participantes de grupo (`groupInfo`); nunca no envio: no caminho de envio, `enforceLidAndPnRetrieval` é proibido porque cai numa consulta de rede (D-058). As regras de recebimento estão no [FSD.md](FSD.md).

## Decisões substituídas ou encerradas

### D-001 Processo de ondas com documentação viva

- **Data:** 10/07/2026
- **Status:** encerrada por D-056
- **Contexto:** produto em produção, com contrato de API público consumido pelo node n8n, precisava de um processo que protegesse a produção e de memória externa consistente entre conversas.
- **Opções consideradas:** processo de ondas com documentação viva (escolhida); seguir sem processo, pela memória da IA, rejeitado porque já tinha causado retrabalho e estado divergente entre conversas.
- **Decisão:** o projeto passava a operar por ondas (M0 a M6), regras de processo (R0 a R10), sessões paralelas com branch própria e checkpoint por onda.
- **Consequências:** o processo foi substituído pelo conjunto de documentos do curso (D-056). As regras de trabalho vigentes ficam no `CLAUDE.md`.

### D-004 Documentos existentes ficam como fonte e são linkados

- **Data:** 10/07/2026
- **Status:** encerrada por D-056
- **Contexto:** ao criar a documentação de processo, evitar duas fontes que divergem.
- **Opções consideradas:** manter os documentos e linká-los (escolhida); consolidar tudo nos documentos novos de arquitetura e projeto, rejeitado porque perderia histórico e quebraria links externos.
- **Decisão:** o contrato da API, a auditoria de 07/2026, o guia de deploy no Dokploy, a base de conhecimento de operação e o comparativo de engines ficavam como estavam, e os documentos novos os referenciavam.
- **Consequências:** com a D-056, só o [INTEGRACAO.md](INTEGRACAO.md) continua. O conteúdo vigente dos outros foi levado para os documentos do curso, e o resto fica no histórico do Git.

### D-005 Janela de observação do guard-rail antes do enforce

- **Data:** 10/07/2026
- **Status:** encerrada pela D-017
- **Contexto:** o bloqueio 423 afeta consumidores externos, e um falso positivo de quarentena bloquearia envio legítimo de cliente. Sete dias cobrem mais de dois ciclos de maturação do reply-rate, já que o primeiro contato só conta no denominador depois de 72 h.
- **Opções consideradas:** janela mínima com critérios objetivos (escolhida); ligar direto, rejeitado por falta de evidência de que os limiares não geram falso positivo com a frota real; observar sem prazo, rejeitado porque viraria nunca.
- **Decisão:** observar o guard-rail por pelo menos 7 dias, com coleta diária por `scripts/guardrail-observe.mjs`, e só ligar `GUARDRAIL_ENFORCE=true` quando 5 critérios de aceite fossem cumpridos, inclusive testar o 423 nos fluxos do n8n.
- **Consequências:** a D-017 encerrou a janela por reconciliação: o enforce já estava ligado, e a operação real valeu como validação.

### D-010 Base de processo universal v3

- **Data:** 21/07/2026
- **Status:** substituída pela D-011, que foi encerrada pela D-056
- **Contexto:** o dono trouxe a base universal de processo v3.2 para substituir a adaptação v2.1.
- **Opções consideradas:** adotar a v3.2 num arquivo canônico novo (escolhida); reescrever o documento antigo no lugar, rejeitado porque a regra pedia um arquivo canônico na raiz e o histórico da v2.1 tinha valor; renumerar as regras, rejeitado porque quebraria todas as referências existentes.
- **Decisão:** adotar a base v3.2 em `BASE_CONEXOZENVO.md`, com as regras de processo R11 a R18; os itens que exigiam código ou infraestrutura viraram fases de adoção.
- **Consequências:** a base foi substituída pela v4.3 (D-011).

### D-011 Base de processo universal v4

- **Data:** 12/08/2026
- **Status:** encerrada por D-056
- **Contexto:** o dono trouxe a base universal de processo v4.3.
- **Opções consideradas:** adotar o contrato completo (escolhida); manter as duas bases lado a lado, rejeitado porque duas fontes divergem; aplicar só as regras baratas e adiar as outras, rejeitado porque a base era o contrato completo.
- **Decisão:** `BASE_CONEXOZENVO.md` reescrito para a v4.3, com o quadro de pendências (`PENDENCIAS.md`, com pendências P-xxx e bloqueios B-xxx), avisos entre sessões, as regras R19 a R21 e a reconciliação documental no fim de cada sessão.
- **Consequências:** os identificadores P-xxx e B-xxx nasceram aqui e continuam valendo, agora em [PLANO.md](PLANO.md) e [STATUS.md](STATUS.md). O processo foi encerrado pela D-056.

### D-012 Foco exclusivo no wwebjs com dependência presa em commit

- **Data:** 14/08/2026
- **Status:** substituída pela D-021 quanto ao foco e pela D-054 quanto à dependência
- **Contexto:** o Store do whatsapp-web.js travava depois de ciclos de QR (P-014). O commit `1780711a` da main da biblioteca continha o PR #201653, que evita eventos `ready` duplicados na reinjeção, ausente de qualquer release do npm.
- **Opções consideradas:** tarball do commit (escolhida). Rejeitadas: esperar release oficial, porque havia 3,5 meses sem release; fixar o HEAD da main, porque o commit exato já tinha precedente em produção de terceiros; procurar por bisect uma build "estável" do WhatsApp Web, porque o catálogo de versões não tem curadoria de estabilidade.
- **Decisão:** por decisão do dono, o trabalho de engine focava só no whatsapp-web.js. A dependência saía do npm (1.34.7) e passava a ser o tarball do commit `1780711a`, em vez de URL git, porque o build Docker não tem `git` e uma dependência git rodaria o `prepare` da biblioteca.
- **Consequências:** o foco passou ao Baileys como frota (D-021, 25/09/2026), e o tarball deu lugar à 1.34.8 do registry, que contém o commit (D-054, 30/11/2026).

### D-052 Reservado para a A5 não adotada

- **Data:** 27/10/2026, data do registro na branch `feature/adocao-a5-deploy`
- **Status:** não adotada; número reservado
- **Contexto:** a A5, uma fase de adoção do processo antigo, propunha deploy por imagem pronta no GHCR, com promoção por etiqueta e retenção das últimas 11 imagens. O trabalho foi feito na branch `feature/adocao-a5-deploy`.
- **Opções consideradas:** não registrado na `main`.
- **Decisão:** D-052 reservado para a A5, não adotada: o PR #46 foi fechado sem merge em 24/11/2026; ver [PLANO.md](PLANO.md).
- **Consequências:** o deploy que vale é o manual da D-027. Não existe na `main` workflow que publique imagem.
