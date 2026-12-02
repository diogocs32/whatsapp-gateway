# Erros e lições do ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Este documento é a memória de erros do projeto. Quem vai mexer no código ou na operação lê aqui o que já deu errado, por quê, como foi resolvido e como não repetir. Antes de investigar um problema do zero, procure o sintoma nas entradas abaixo.

## Como usar este arquivo

Cada entrada tem data e título curto no nível 2, seguidos dos quatro campos do modelo do curso: Sintoma, Causa, Solução aplicada e Como evitar no futuro. As entradas vão da mais recente para a mais antiga. A data é a do incidente ou da descoberta. Quando só se conhece a data em que o erro foi registrado, o campo Sintoma diz isso.

Regras de manutenção do arquivo:

1. Registre erro ou incidente real, com lição que continua útil.
2. Não registre erro de digitação corrigido na hora, contagem de testes, histórico de sessão nem hipótese não confirmada. Se a causa não foi confirmada, escreva "Causa: não confirmada" e diga o que falta.
3. Nunca copie segredo, IP de servidor, prefixo de chave, telefone nem arquivo de proxies para uma entrada.
4. Cuidado permanente que nasce de um erro aparece no campo Como evitar no futuro. A regra em si mora na seção "O que não fazer" de [MANUTENCAO.md](MANUTENCAO.md).
5. Pendência de código ou de operação mora em [PLANO.md](PLANO.md) e [STATUS.md](STATUS.md). A entrada só aponta para ela.
6. Não apague entrada. Quando um fato posterior desmente a conclusão de uma entrada antiga, a entrada antiga diz isso no próprio campo e aponta para a entrada que a corrige.

## Índice por assunto

Cada item leva à entrada neste arquivo.

### Deploy e Dokploy

- [25/09/2026 Update Config vazio do Dokploy sobe o container novo com o antigo vivo](#25092026-update-config-vazio-do-dokploy-sobe-o-container-novo-com-o-antigo-vivo)
- [16/08/2026 Container novo morre no boot sem o módulo zod](#16082026-container-novo-morre-no-boot-sem-o-módulo-zod)
- [14/08/2026 QR exigido a cada troca de container](#14082026-qr-exigido-a-cada-troca-de-container)
- [13/08/2026 Armadilhas do painel do Dokploy na operação](#13082026-armadilhas-do-painel-do-dokploy-na-operação)
- [21/06/2026 Build do Dokploy falha por tipo de build ou caminho do Dockerfile](#21062026-build-do-dokploy-falha-por-tipo-de-build-ou-caminho-do-dockerfile)
- [21/06/2026 Conexão com Postgres ou Redis falha por URL com senha especial](#21062026-conexão-com-postgres-ou-redis-falha-por-url-com-senha-especial)
- [21/06/2026 Painel responde 502 por healthcheck em IPv6](#21062026-painel-responde-502-por-healthcheck-em-ipv6)
- [21/06/2026 Gateway fica degraded por memória com o Chromium](#21062026-gateway-fica-degraded-por-memória-com-o-chromium)

### Motor Baileys

- [26/09/2026 Encaminhar no Baileys perde o selo e vaza a citação](#26092026-encaminhar-no-baileys-perde-o-selo-e-vaza-a-citação)
- [26/09/2026 Prazo de restrição de 60 segundos fabricado pela biblioteca](#26092026-prazo-de-restrição-de-60-segundos-fabricado-pela-biblioteca)
- [09/09/2026 Estado STOPPED gravado por cima de WORKING durante o deploy](#09092026-estado-stopped-gravado-por-cima-de-working-durante-o-deploy)
- [31/08/2026 Envio Baileys falha com número fora do WhatsApp para número válido](#31082026-envio-baileys-falha-com-número-fora-do-whatsapp-para-número-válido)
- [21/07/2026 Dois sockets Baileys na mesma sessão e credenciais mortas depois do logout](#21072026-dois-sockets-baileys-na-mesma-sessão-e-credenciais-mortas-depois-do-logout)
- [21/06/2026 Mensagem fica em Aguardando mensagem para sempre](#21062026-mensagem-fica-em-aguardando-mensagem-para-sempre)
- [21/06/2026 Mensagens de protocolo aparecem como other no inbox](#21062026-mensagens-de-protocolo-aparecem-como-other-no-inbox)

### Motor whatsapp-web.js

- [26/09/2026 Encaminhar no wwebjs sai duas vezes](#26092026-encaminhar-no-wwebjs-sai-duas-vezes)
- [07/09/2026 Sessão presa em STARTING e QR que não completa](#07092026-sessão-presa-em-starting-e-qr-que-não-completa)
- [31/08/2026 Envio wwebjs falha com No LID for user](#31082026-envio-wwebjs-falha-com-no-lid-for-user)
- [14/08/2026 Página do WhatsApp Web trava ao abrir grupo](#14082026-página-do-whatsapp-web-trava-ao-abrir-grupo)
- [13/08/2026 Sincronização do motor wwebjs parada em 99 por cento](#13082026-sincronização-do-motor-wwebjs-parada-em-99-por-cento)
- [13/08/2026 Build nova do WhatsApp Web quebra envio e leitura de grupos](#13082026-build-nova-do-whatsapp-web-quebra-envio-e-leitura-de-grupos)
- [13/08/2026 Proxy autenticado não conecta no wwebjs](#13082026-proxy-autenticado-não-conecta-no-wwebjs)
- [22/07/2026 Diagnóstico de sessão sem proxy feito pelo nome em vez do id](#22072026-diagnóstico-de-sessão-sem-proxy-feito-pelo-nome-em-vez-do-id)

### Filas e webhooks

- [29/09/2026 Desligamento do worker do BullMQ fica pendente com o Redis cortado](#29092026-desligamento-do-worker-do-bullmq-fica-pendente-com-o-redis-cortado)
- [10/07/2026 Quarentena 423 perde o lead no n8n](#10072026-quarentena-423-perde-o-lead-no-n8n)
- [03/07/2026 jobId do BullMQ com dois-pontos deixou os webhooks mudos](#03072026-jobid-do-bullmq-com-dois-pontos-deixou-os-webhooks-mudos)
- [21/06/2026 Fila BullMQ sem senha do Redis](#21062026-fila-bullmq-sem-senha-do-redis)

### Banco e migrations

- [01/10/2026 Default de data do guardrail não vale quando o Prisma envia o campo](#01102026-default-de-data-do-guardrail-não-vale-quando-o-prisma-envia-o-campo)
- [30/09/2026 Recibo de entrega perdido quando chega antes da mensagem](#30092026-recibo-de-entrega-perdido-quando-chega-antes-da-mensagem)
- [30/09/2026 Reação com alvo ambíguo contada como duas respostas](#30092026-reação-com-alvo-ambíguo-contada-como-duas-respostas)
- [27/09/2026 Migration dev pede reset do banco de desenvolvimento](#27092026-migration-dev-pede-reset-do-banco-de-desenvolvimento)
- [26/09/2026 Mensagem recebida some quando o texto traz caractere nulo](#26092026-mensagem-recebida-some-quando-o-texto-traz-caractere-nulo)
- [21/06/2026 Senha do admin não muda e reset de banco incompleto](#21062026-senha-do-admin-não-muda-e-reset-de-banco-incompleto)

### Build e dependências

- [30/11/2026 Override novo do npm não vale com lockfile existente](#30112026-override-novo-do-npm-não-vale-com-lockfile-existente)
- [30/11/2026 Correção sugerida pelo npm audit rebaixa a dependência](#30112026-correção-sugerida-pelo-npm-audit-rebaixa-a-dependência)
- [29/09/2026 Instalação estrita de scripts não é provada pelo npm antigo](#29092026-instalação-estrita-de-scripts-não-é-provada-pelo-npm-antigo)
- [18/08/2026 Build compila specs para a pasta dist](#18082026-build-compila-specs-para-a-pasta-dist)
- [02/07/2026 TypeScript 6 quebra o nest build](#02072026-typescript-6-quebra-o-nest-build)
- [21/06/2026 Build com o watch ativo corrompe a pasta dist](#21062026-build-com-o-watch-ativo-corrompe-a-pasta-dist)
- [21/06/2026 Instalar pacote remove dependência de outro workspace](#21062026-instalar-pacote-remove-dependência-de-outro-workspace)

### Painel

- [26/09/2026 Diálogo de encaminhar fecha à força com Esc repetido](#26092026-diálogo-de-encaminhar-fecha-à-força-com-esc-repetido)
- [26/09/2026 Clique na linha do Atendimento perdido e erro de envio longe do campo](#26092026-clique-na-linha-do-atendimento-perdido-e-erro-de-envio-longe-do-campo)
- [18/07/2026 Painel deslogava a cada 12 horas](#18072026-painel-deslogava-a-cada-12-horas)
- [21/06/2026 Login do painel responde 405](#21062026-login-do-painel-responde-405)

### API sessões segurança e configuração

- [07/11/2026 Nome de sessão igual ao id de outra sessão](#07112026-nome-de-sessão-igual-ao-id-de-outra-sessão)
- [07/11/2026 Evento com o nome antigo logo depois de renomear a sessão](#07112026-evento-com-o-nome-antigo-logo-depois-de-renomear-a-sessão)
- [25/09/2026 Limite de tentativas de login contornado por forma absoluta da URL](#25092026-limite-de-tentativas-de-login-contornado-por-forma-absoluta-da-url)
- [10/07/2026 GUARDRAIL_ENFORCE=false ligava o enforce](#10072026-guardrail_enforcefalse-ligava-o-enforce)

### Logs e diagnóstico

- [09/09/2026 Log de requisição sem código de status](#09092026-log-de-requisição-sem-código-de-status)
- [09/09/2026 Erro logado fora da chave err some do log](#09092026-erro-logado-fora-da-chave-err-some-do-log)
- [13/08/2026 Nível de log das engines escondeu o diagnóstico](#13082026-nível-de-log-das-engines-escondeu-o-diagnóstico)

### Testes e ambiente de desenvolvimento

- [01/12/2026 Teste de mutação deixou resíduo no banco e no Redis de desenvolvimento](#01122026-teste-de-mutação-deixou-resíduo-no-banco-e-no-redis-de-desenvolvimento)
- [27/09/2026 Teste e2e de dead-letter falha só no banco de desenvolvimento](#27092026-teste-e2e-de-dead-letter-falha-só-no-banco-de-desenvolvimento)
- [25/09/2026 Imagem do MinIO some do registro e quebra o CI](#25092026-imagem-do-minio-some-do-registro-e-quebra-o-ci)
- [21/06/2026 Reiniciar o gateway em rajada derruba a sessão real](#21062026-reiniciar-o-gateway-em-rajada-derruba-a-sessão-real)
- [21/06/2026 Comandos no WSL falham por aspas e por Node antigo](#21062026-comandos-no-wsl-falham-por-aspas-e-por-node-antigo)

## 01/12/2026 Teste de mutação deixou resíduo no banco e no Redis de desenvolvimento

- Sintoma: depois de uma rodada de mutações de teste das chaves de API com escopo (D-055), o e2e `baileys-offline` contou 2 webhooks em vez de 1 e o e2e `nest12-shutdown` recusou o Redis DB 10 por causa de um job `delayed`.
- Causa: a mutação que fazia uma chave restrita virar ADMIN deixou `POST /api/webhooks` passar e criou um webhook no banco de desenvolvimento. O webhook órfão enfileirou entregas no Redis, com retry por HTTP 405.
- Solução aplicada: apagar só a linha criada e os jobs daquele webhook, conferindo `webhookId` e URL de cada um. O e2e das rotas proibidas passou a mandar corpo inválido: com o guard quebrado a resposta é 400 e nada é criado.
- Como evitar no futuro: no caso de negação de um teste de mutação, mande corpo inválido. Apague só o que o próprio teste criou. Um teste de contrato que fixa a forma exata de uma resposta (`nest12-contract`) falha quando entra um campo aditivo: atualize o teste no mesmo commit. O e2e `api-key-scopes` ainda deixa linhas de auditoria no banco de desenvolvimento (P-127, ver [PLANO.md](PLANO.md)).

## 30/11/2026 Override novo do npm não vale com lockfile existente

- Sintoma: um override de dependência transitiva (`@fastify/middie`, para fechar o GHSA-4c7f-6888-3vrh) não mudou a versão instalada, e `npm ls` acusou `invalid` mesmo depois da correção.
- Causa: o npm 11.12.1 não aplica um override novo a dependência de workspace quando o lock já existe. Apagar a entrada do lock re-resolve a versão velha. O `@nestjs/platform-fastify` pina `@fastify/middie` em versão exata. Em 01/12/2026 o mesmo override funcionou num repositório mínimo sem workspace e falhou com workspace.
- Solução aplicada: editar à mão a entrada do lock (`version`, `resolved`, `integrity`) só quando as dependências da versão nova são iguais, provar com `npm ci` e `npm install` que a versão não volta e pôr um piso em `scripts/verificar-deps-runtime.cjs`. O override fica no `package.json` da raiz (P-112, ver [PLANO.md](PLANO.md)).
- Como evitar no futuro: depois de qualquer override, confira a versão real com `npm ls <pacote>` ou lendo o `package-lock.json`. O "up to date" do npm não prova nada. Abra uma pendência para remover o override quando o pacote pai subir, senão ele rebaixa a dependência. `npm ls` sai com `ELSPROBLEMS` por causa dos overrides `find-my-way` e `@fastify/middie`: isso é esperado e nenhum script do repositório usa `npm ls`.

## 30/11/2026 Correção sugerida pelo npm audit rebaixa a dependência

- Sintoma: o `fixAvailable` do `npm audit` propôs `whatsapp-web.js@1.34.2` e `prisma@6.12.0`, dois downgrades.
- Causa: não confirmada. O registro de 30/11/2026 mostra só o efeito: o `fixAvailable` propôs versões menores que as instaladas. O mecanismo do npm que leva a essa escolha não foi investigado.
- Solução aplicada: não aplicar. A rodada de atualização (D-054) usou `npm update <pacote transitivo>` quando a faixa do pai aceitava a versão corrigida e override escopado nos demais casos.
- Como evitar no futuro: nunca rode `npm audit fix --force` e nunca siga o `fixAvailable` sem ler o `via`. O `npm audit` também não enxerga advisories de repositório (por exemplo do Nest e do fastify): o repositório tem `scripts/checar-advisories.mjs` para isso, descrito em [checar-advisories.md](how-to/checar-advisories.md).

## 07/11/2026 Nome de sessão igual ao id de outra sessão

- Sintoma: registrado na revisão antes do merge, sem ocorrência em produção. Renomear ou criar uma sessão com o nome igual ao id (ULID) de outra deixaria a sessão alcançável só pelo id, e a integração que usa o nome falaria com a conta errada.
- Causa: o `SessionRefPipe` resolve id antes de nome, e um ULID passa na validação de formato do nome.
- Solução aplicada: `ensureNameNotShadowed` em `apps/gateway/src/modules/sessions/interface/sessions.controller.ts`, chamado no rename e no create. Responde 409 com mensagem própria. O próprio id da sessão é permitido.
- Como evitar no futuro: toda rota que aceita "id ou nome" precisa impedir que um nome sombreie um id. Há dois e2e para isso.

## 07/11/2026 Evento com o nome antigo logo depois de renomear a sessão

- Sintoma: registrado na revisão antes do merge. Renomear uma sessão logo depois do start deixaria o envelope de eventos com o nome antigo até o próximo restart.
- Causa: `SessionManager.noteRename` não fazia nada na janela entre a leitura do nome no `startUnlocked` e o `names.set`, nem com a sessão parada.
- Solução aplicada: `noteRename` grava sempre. O start só preenche o mapa de nomes quando ele está vazio. O `drain` apaga a entrada ao parar, então entrada presente é sempre a mais recente.
- Como evitar no futuro: dado lido antes de um lock e usado depois dele precisa ser revalidado ou ter um caminho de atualização que não perde a escrita.

## 01/10/2026 Default de data do guardrail não vale quando o Prisma envia o campo

- Sintoma: dúvida sobre qual `eventTs` o guardrail grava no bootstrap. A hipótese era que o `DEFAULT CURRENT_TIMESTAMP` do banco ou o fuso horário definia o valor. Sem ocorrência em produção.
- Causa: o Prisma 7.10 materializa `@default(now())` com o relógio do Node e envia o valor como parâmetro do INSERT. O default do catálogo do PostgreSQL só vale se o INSERT omitir a coluna. A prova usou um relógio simulado do Node (2001) contra o relógio SQL da transação (2026): o valor gravado foi o do Node.
- Solução aplicada: o comportamento foi caracterizado por testes numa fixture isolada por schema, sem mudar código. Depois, a P-104 corrigiu o bootstrap: `GuardrailService.getState` (`apps/gateway/src/modules/guardrail/guardrail.service.ts`) grava `eventTs` igual à epoch (`new Date(0)`), e o bootstrap deixa de disputar com a primeira transição no mesmo milissegundo. A correção aguarda deploy (ver [PLANO.md](PLANO.md)).
- Como evitar no futuro: em coluna com `@default(now())`, trate o relógio do Node como a fonte do valor. Para testar o default SQL, o INSERT precisa omitir a coluna.

## 30/09/2026 Recibo de entrega perdido quando chega antes da mensagem

- Sintoma: um recibo `delivered` ou `read` que chegava antes do INSERT da mensagem atualizava zero linhas e se perdia. O status ficava nulo ou atrasado. Reproduzido localmente num teste com PostgreSQL real; sem ocorrência confirmada em produção.
- Causa: `updateStatusByKey` não tinha alvo quando a mensagem ainda esperava mídia ou gravação.
- Solução aplicada: a tabela `wa_pending_message_acks` (chave `sessionId` e `keyId`) guarda só o recibo sem alvo. O maior status vence na ordem `sent`, `delivered`, `read`, `error`. Ao gravar a mensagem, o pendente é aplicado e removido na mesma transação (D-049).
- Como evitar no futuro: o e2e `ack-persistence.e2e-spec.ts` cobre a corrida. Não presuma que o recibo chega depois da mensagem.

## 30/09/2026 Reação com alvo ambíguo contada como duas respostas

- Sintoma: uma reação de LID desconhecido contava como duas respostas no reply-rate, tanto para o cold quanto para o follow-up. Reproduzido localmente; nenhuma ocorrência em produção.
- Causa: `keyId` tem índice por sessão, mas não é único em `wa_messages`. A reação casava com mais de uma mensagem.
- Solução aplicada: a reação só atribui resposta quando o alvo é unívoco. Os casos duvidosos viram `ambiguousMature` e `reliable=false`, e a avaliação do guardrail mantém o estado atual (D-047).
- Como evitar no futuro: nunca assuma `keyId` único. A ausência de unique em `(sessionId, keyId)` é um invariante do banco, e o código de métricas precisa tratar a ambiguidade.

## 29/09/2026 Desligamento do worker do BullMQ fica pendente com o Redis cortado

- Sintoma: `Worker.close()` do BullMQ não termina quando a conexão com o Redis é cortada com um comando `moveToActive` em voo. Sem ocorrência em produção. É a pendência P-100.
- Causa: duas esperas distintas, reproduzidas com BullMQ 5.81.5 e 6.3.10 sobre ioredis 5.11.1 (a prova nas duas versões descarta uma regressão da 5 para a 6). Primeira espera: com o `EVAL` do `moveToActive` em voo, cortar só a conexão principal mantém `Command.promise`, `mainLoop` e `close` pendentes até a rede voltar, e então tudo resolve. Segunda espera: cortar as duas conexões, esperar o estado `reconnecting` e só então chamar `close()` deixa `RedisConnection.disconnect(true)` da conexão bloqueante esperando um evento `end` que nunca vem, porque sem socket o timer de reconexão é cancelado e nenhum `close` é emitido. Principal e `mainLoop` se recuperam, mas `disconnect` e `close` continuam pendentes. A causa da segunda espera é a leitura do código instalado e da prova diferencial, não uma correção testada.
- Solução aplicada: pendente, ver [PLANO.md](PLANO.md).
- Como evitar no futuro: não use `close(true)` e não reduza tentativas, `retryStrategy` nem `maxRetriesPerRequest` para contornar. O deploy exige Redis saudável, e timeout ou kill no desligamento conta como falha de drenagem, não como sucesso. A prova está em `apps/gateway/test/bullmq-shutdown-pending.e2e-spec.ts` e na fixture `apps/gateway/test/fixtures/bullmq-shutdown-socketless.mjs`.

### Prova da P-100

Método, resumido para quem precisar repetir:

1. Redis e TCP locais, com proxies loopback, Redis DB 11 e prefixos de fila exclusivos. A limpeza apaga só a fixture.
2. O `EVAL` do `moveToActive` é reconhecido pelos 11 `KEYS`, e o corte do TCP acontece no mesmo turno em que o comando entra na `commandQueue`. O spy chama o método original: nenhuma Promise é fabricada.
3. Nada de `close(true)`, de `retryStrategy` alterada, de `maxRetriesPerRequest` modificado nem de mudança nas tentativas e no backoff dos jobs.
4. O harness manda SIGTERM ao subprocesso descartável só para limpar a reprodução depois de provar o estado pendente. Isso não é um desligamento aprovado.

Os três cenários, iguais em BullMQ 5.81.5 e 6.3.10 com ioredis 5.11.1:

| Cenário                                                                                      | Resultado                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moveToActive` real enviado, corta só a conexão principal, a bloqueante segue viva           | `Command.promise`, `mainLoop`, `run` e `close` ficam pendentes. Restaurar a rede resolve todos naturalmente                                                                                     |
| Worker drenado e filas vazias, corta as duas conexões e chama `close()` na hora              | O `close` termina normalmente, mesmo offline                                                                                                                                                    |
| `moveToActive` em voo, corta as duas conexões, espera `reconnecting` e então chama `close()` | `disconnect(true)` da conexão bloqueante espera o `end`. Restaurar a principal resolve o `EVAL`, o `mainLoop` e o `run`, mas `disconnect` e `close` continuam pendentes, com `end` igual a zero |

Fontes consultadas em 29/09/2026: a página oficial do BullMQ sobre graceful shutdown não define timeout próprio de `close`. O README do ioredis 5.11.1 explica comandos pendentes e reenvio. O código instalado do `Worker` (`dist/cjs/classes/worker.js`) e do `RedisConnection` mostra o `disconnect` esperando `end` ou `error`. O backend Redis do BullMQ já trata o estado `reconnecting` nas leituras bloqueantes, mas `Worker.close` não usa esse helper. A janela de 750 ms do teste vem depois de barreiras explícitas e não mede infinitude. Não há ocorrência em produção nem efeito em conta real verificados.

## 29/09/2026 Instalação estrita de scripts não é provada pelo npm antigo

- Sintoma: a validação local com npm 11.12.1 passou, mas não provava a política de scripts de instalação aprovados.
- Causa: o npm 11.12.1 não aplica `npm ci --strict-allow-scripts` como a política exige. O npm 11.19.1, que acompanha o Node dos runtimes pinados na época, aplica.
- Solução aplicada: a prova foi refeita com a distribuição oficial isolada do Node 26.10.0 e npm 11.19.1. O CI e os Dockerfiles instalam com `npm ci --strict-allow-scripts`.
- Como evitar no futuro: não aceite verde de um npm antigo como prova da política. Dependência nova com script de instalação precisa de decisão em `allowScripts` no `package.json` da raiz, por versão exata. Sem a decisão, o build falha com `ESTRICTALLOWSCRIPTS`: revise a entrada num PR, nunca libere tudo. Nenhum arquivo do projeto fixa a versão do npm: o CI e as imagens usam o npm que vem com o Node 26.13.1, e a versão exata desse npm não foi verificada.

## 27/09/2026 Migration dev pede reset do banco de desenvolvimento

- Sintoma: `prisma migrate dev` recusou rodar por checksum de uma migration antiga alterada no banco de desenvolvimento e pediu reset.
- Causa: o banco local tinha aplicado uma versão antiga de uma migration que depois mudou. O Prisma compara o checksum.
- Solução aplicada: não resetar. Gerar a migration com `prisma migrate diff` (schema anterior contra o atual) e aplicar com `migrate deploy`. A conferência `migrate diff --from-config-datasource` voltou sem diferença.
- Como evitar no futuro: migration é só para frente. Editar uma migration já aplicada é proibido: a correção é uma migration nova. Em produção só `migrate deploy`. Nunca `prisma migrate reset` nem `db push` destrutivo.

## 27/09/2026 Teste e2e de dead-letter falha só no banco de desenvolvimento

- Sintoma: o e2e `g6.e2e-spec` "dead-letter: reconciliação" falhava só na máquina local, com 128 dead-letters pendentes órfãs no PostgreSQL de desenvolvimento. No CI, com banco limpo, passava.
- Causa: ambiental. Webhooks apagados deixaram dead-letters sem dono, e `redeliverDeadLetters` lê só as 100 mais antigas. Jobs velhos de e2e processados pelo gateway de desenvolvimento somavam mais.
- Solução aplicada: não apagar dados de desenvolvimento por reflexo. O CI com banco limpo é a prova de que não é regressão. Quem precisar do verde local limpa as dead-letters órfãs.
- Como evitar no futuro: não deixe um webhook apagado com dead-letter pendente. Pare o gateway de desenvolvimento antes de rodar o e2e, para ele não consumir as filas de teste.

## 26/09/2026 Encaminhar no wwebjs sai duas vezes

- Sintoma: encaminhar uma mensagem pelo motor whatsapp-web.js enviava a cópia 2 vezes. Provado em teste.
- Causa: `Message.forward` devolve `Promise<void>`, sem id. O retorno `undefined` fazia o `withLidFallback` entender que nada havia saído e refazer o envio pelo número.
- Solução aplicada: a operação passada ao `withLidFallback` devolve o destino, nunca o `undefined` do `forward` (`forwardTo` em `wwebjs.engine.ts`). O eco da mensagem é correlacionado depois, por `ForwardEchoRegistry`.
- Como evitar no futuro: toda operação passada ao `withLidFallback` precisa devolver um valor que não seja nulo quando algo saiu. O teste `wwebjs.forward.spec.ts` cobre isso. A correlação do eco no aparelho real não foi verificada (P-083, ver [PLANO.md](PLANO.md)).

## 26/09/2026 Mensagem recebida some quando o texto traz caractere nulo

- Sintoma: uma mensagem recebida não aparecia no banco. O persister só loga a falha.
- Causa: `jsonb` e `text` do PostgreSQL 18 recusam o caractere `\u0000`. O `jsonb` também recusa surrogate UTF-16 solto, que aparece quando texto malformado é decodificado pelo protobufjs. Um único caractere desses derruba o INSERT inteiro. Desde 26/09/2026, quando a rota de encaminhar mensagem foi implementada, o `raw` também é gravado para as mensagens recebidas, com muitas strings de terceiros.
- Solução aplicada: `noNul` e `noNulDeep` em `apps/gateway/src/modules/messaging/infrastructure/prisma-message.repository.ts` removem o NUL e normalizam o texto (`toWellFormed`) na gravação.
- Como evitar no futuro: toda string de terceiros que vai para `text` ou `jsonb` passa pela limpeza do repositório. Há e2e com NUL e surrogate.

## 26/09/2026 Encaminhar no Baileys perde o selo e vaza a citação

- Sintoma: a mensagem encaminhada pelo Baileys rc14 saía sem o selo de encaminhada, e a citação ou as menções da original vazavam para o destino.
- Causa: `generateForwardMessageContent` do Baileys escolhe o nó do conteúdo por `Object.keys(content)[0]`. Com `messageContextInfo` ou `senderKeyDistributionMessage` presentes, a primeira chave é outra.
- Solução aplicada: `forwardableContent` em `baileys-content.ts` passa à biblioteca só `{ [ctype]: nó }`. Mensagem própria sem `force` sai sem selo, como no aplicativo.
- Como evitar no futuro: o teste `baileys.forward.spec.ts` usa a biblioteca real. Ao atualizar o Baileys, rode-o antes de confiar no encaminhar.

## 26/09/2026 Prazo de restrição de 60 segundos fabricado pela biblioteca

- Sintoma: o alerta de restrição da conta trazia um prazo de 60 segundos que ninguém havia confirmado com o WhatsApp.
- Causa: o Baileys rc14 fabrica `Date.now() + 60000` quando a notificação não traz `time_enforcement_ends`. O fallback está no código-fonte oficial da biblioteca.
- Solução aplicada: o prazo da notificação é gravado como `temporary`. Só a resposta direta do RPC `fetchAccountReachoutTimelock()` confirma o prazo. `timeEnforcementEnds` do alerta fica nulo até a confirmação (D-022).
- Como evitar no futuro: reconectar, cair ou vencer o prazo local não prova que a restrição acabou. Há teste de procedência do prazo no guardrail.

## 26/09/2026 Diálogo de encaminhar fecha à força com Esc repetido

- Sintoma: no painel, o diálogo de encaminhar fechava no meio do envio quando o usuário apertava Esc várias vezes, e o resultado se perdia.
- Causa: o Chrome fecha o elemento `<dialog>` à força no Esc repetido. Os eventos `onCancel` e `onClose` do `<dialog>` também borbulham na árvore do React.
- Solução aplicada: guarda `e.target === e.currentTarget` nos dois eventos e reabertura do resultado no fim, se algo falhou (`apps/dashboard/src/components/chat/ForwardDialog.tsx`). A correção foi provada à mão no Chrome.
- Como evitar no futuro: não há teste automatizado deste comportamento. Os testes do painel cobrem só funções puras, em ambiente node (`apps/dashboard/vitest.config.ts`). Ao mexer nos eventos do `<dialog>`, repita no Chrome o Esc repetido durante o envio. O clique fora do diálogo é feito à mão, porque o atributo `closedBy` ainda não existe no Safari estável.

## 26/09/2026 Clique na linha do Atendimento perdido e erro de envio longe do campo

- Sintoma: achado na conferência do dono no painel local em 26/09/2026; o comportamento existia desde 15/09/2026. Clicar numa conversa da tela Atendimento às vezes não abria nada. O botão "Enviar" parecia não fazer nada.
- Causa: só o nome e a prévia da linha formavam o `<button>`. A faixa de triagem e as margens ficavam fora dele, embora o fundo da linha inteira acendesse sob o ponteiro: um registrador de ponteiro mostrou dezenas de cliques caindo na `div` da linha. No envio, o POST saía e voltava 400 "Sessão não iniciada", mas o erro aparecia no topo da página, e o botão desabilitado parecia ativo.
- Solução aplicada: a linha inteira abre a conversa e os botões de triagem usam `stopPropagation` (`apps/dashboard/src/routes/Atendimento.tsx`). O erro de envio aparece junto da caixa, em linguagem de operador (`sendErrorMessage`), e a caixa trava com aviso quando o aparelho não pode enviar (`deviceBlockReason`). As duas funções estão em `apps/dashboard/src/lib/send-feedback.ts` e são usadas no Atendimento e no Inbox. O botão desabilitado fica cinza, com dica. A correção foi validada no Chrome.
- Como evitar no futuro: a área que acende sob o ponteiro precisa ser a área que recebe o clique. O erro de uma ação aparece ao lado do controle que a disparou, não no topo da página.

## 25/09/2026 Imagem do MinIO some do registro e quebra o CI

- Sintoma: o passo de infra do CI (Postgres, Redis e MinIO) falhou. Em 15/09/2026 com `pull access denied for minio/minio`. Em 25/09/2026, depois da troca para o quay.io, com resposta 401 dos dois repositórios.
- Causa: o projeto MinIO retirou as imagens públicas do Docker Hub e depois deixou de servi-las no quay.io. A tag anterior não era fixa, o que deixou a quebra chegar de surpresa.
- Solução aplicada: `docker-compose.yml` e `.github/workflows/ci.yml` usam o fork `pgsty/minio` e `pgsty/mc` com tag fixa. A produção não foi afetada: o MinIO de produção é um serviço próprio no Dokploy (B-006, ver [STATUS.md](STATUS.md)).
- Como evitar no futuro: toda imagem do `docker-compose.yml` e do CI usa tag fixa. Antes de trocar, confira a tag no registro de origem e o `entrypoint` com `docker image inspect`. O fork foi renomeado para `pgsty/silo` em 06/08/2026 e a tag usada é a última com identidade MinIO.

## 25/09/2026 Limite de tentativas de login contornado por forma absoluta da URL

- Sintoma: reproduzido localmente. Uma requisição com URL em forma absoluta (`POST http://x/api/auth/login`) ou com percent-encoding (`/api/auth/%6Cogin`) derrubava o teto de login de 10 por minuto para 600 por minuto e escapava da trilha de auditoria.
- Causa: o rate-limit, o log de requisição e o `AuditInterceptor` decidiam pela `req.url` crua, que é controlada por quem chama.
- Solução aplicada: decidir pela rota resolvida, `request.routeOptions.url`. Para o middleware do pino-http, que só vê o `IncomingMessage`, o hook `stampRouteUrl` em `apps/gateway/src/bootstrap/route-url.ts` carimba a rota no request cru (P-053).
- Como evitar no futuro: nenhuma decisão de segurança usa `req.url`. O e2e cobre as duas variantes. A prova só vale com o Traefik real na frente, que pode normalizar a URL antes de ela chegar (não verificado).

## 25/09/2026 Update Config vazio do Dokploy sobe o container novo com o antigo vivo

- Sintoma: durante todo deploy do gateway, o container antigo e o novo ficavam vivos por cerca de 15 segundos. As mesmas contas WhatsApp ficavam conectadas duas vezes, e o container que morria gravava `STOPPED` por cima do `WORKING` do novo (ver 09/09/2026).
- Causa: a premissa do projeto de que "campo vazio é stop-first" estava errada. Segundo o código do Dokploy v0.30.2 (o trecho que monta `UpdateConfig` e `RollbackConfig` quando `updateConfigSwarm` e `rollbackConfigSwarm` estão vazios, em `packages/server/src/utils/docker/utils.ts`), sem Update Config e Rollback Config o serviço recebe `Order: "start-first"`. A conferência foi feita em 25/09/2026. O estado do servidor hoje não foi verificado.
- Solução aplicada: o estado-alvo é preencher Update Config e Rollback Config com `"Order": "stop-first"`, conferido com `docker service inspect` (B-004, ver [STATUS.md](STATUS.md) e [MANUTENCAO.md](MANUTENCAO.md)). A decisão está em D-020.
- Como evitar no futuro: com start-first, duas conexões Baileys com as mesmas credenciais disputam a conexão (erro 440) e escrevem duas vezes no armazenamento de credenciais. No wwebjs, dois Chromium abririam o mesmo perfil. Por isso toda engine implementa `shutdown()` que não grava status, e o gateway aceita a sobreposição como fato até o B-004. Auditar o painel vale mais do que confiar no roteiro, mas a leitura do painel também precisa ser conferida no código da ferramenta: a auditoria de 14/08/2026 viu o campo vazio e concluiu stop-first (ver [QR exigido a cada troca de container](#14082026-qr-exigido-a-cada-troca-de-container)).

## 09/09/2026 Estado STOPPED gravado por cima de WORKING durante o deploy

- Sintoma: a sessão Baileys do número principal apareceu `STOPPED` depois do deploy, sem nenhuma parada manual. Ela seguia enviando mensagens com 201 enquanto o banco dizia `STOPPED`.
- Causa: no deploy com sobreposição, o container novo reidratou a sessão e gravou `WORKING`. Ao encerrar, o container antigo chamou `e.shutdown ?? e.stop()`. O `BaileysEngine` não tinha `shutdown()`, caiu no `stop()` e gravou `STOPPED` por cima. A última linha do log antigo (`Shutdown: todas as engines fecharam`) tinha o mesmo carimbo do `STOPPED`.
- Solução aplicada: `BaileysEngine.shutdown()` marca a engine como parada, cancela o timer de reconexão, solta os listeners do socket antes do `end()` (para o `close` tardio não reentrar e emitir `STOPPED`) e fecha o socket sem chamar `setStatus` (P-043). Ele roda fora do mutex de ciclo de vida, dentro do período de graça do SIGTERM.
- Como evitar no futuro: toda engine implementa `shutdown()` fechando o transporte sem gravar status, e solta os listeners antes de fechar. `findAutostart` só reidrata sessões com `autostart` ligado e status `WORKING`, `STARTING`, `SCAN_QR_CODE`, `PAIRING_CODE` ou `DEGRADED`: um `STOPPED` gravado cedo demais faz a sessão nem voltar no boot. O teste é `baileys.shutdown.spec.ts`. A primeira validação em produção passou por 1 segundo de sorte de ordem de gravação: a prova da correção é o deploy seguinte, e esse resultado não está registrado.

## 09/09/2026 Log de requisição sem código de status

- Sintoma: 100% das linhas `request completed` do log de produção traziam `res.statusCode: null` e nenhum cabeçalho de resposta, por algumas horas.
- Causa: o pino-http embrulha os serializers customizados (`wrapResponseSerializer`), então o serializer recebe o objeto já serializado. Reaplicar o serializer padrão de resposta nele lia `headersSent` de um objeto que não tem a propriedade. O teste unitário não pegava porque chamava o serializer com o objeto cru.
- Solução aplicada: os serializers de `apps/gateway/src/bootstrap/log-redaction.ts` detectam o objeto já serializado (campo `raw`) e só então aplicam o padrão. O teste `log-redaction.pino-http.spec.ts` usa o pino-http real sobre um servidor HTTP.
- Como evitar no futuro: se mexer nos serializers de log, rode `log-redaction.pino-http.spec.ts`. Passar serializers a um logger pré-construído não funciona, porque o logger filho do pino-http sobrepõe `req` e `res`.

## 09/09/2026 Erro logado fora da chave err some do log

- Sintoma: erros apareciam como `"e":{}` no log e a mensagem se perdia (por exemplo, `syncAddressBook falhou e={}`). Além disso, o libsignal e o BullMQ despejavam `console.*` multilinha fora do JSON, e havia 21 `catch` mudos.
- Causa: o pino só serializa `Error` na chave `err`. Eram 18 pontos de log com `{ e }` nas duas engines. O libsignal usa `console.info("Closing session", ...)`, e o BullMQ usa `console.error` quando o evento `error` não tem listener.
- Solução aplicada: o `logger` recebe `{ err: e }`. `errorAliasSerializers()` em `log-redaction.ts` cobre `e`, `error`, `cause` e `exception` como rede de segurança. `bootstrap/console-bridge.ts` roteia `console.*` para o pino (`log`, `info` e `debug` viram debug). `bootstrap/logging-exception.filter.ts` loga uma linha por exceção com `reqId`, método, URL mascarada, status e sessão. As duas filas BullMQ têm `on('error')`. Parar uma sessão agora emite `STOPPED` com `error: null`, o que acabou com o `lastError` fantasma de 14 sessões paradas.
- Como evitar no futuro: o erro vai sempre na chave `err`. Não use `console.*` no código do gateway: com `LOG_LEVEL=info`, `console.log` e `console.info` ficam invisíveis. Todo `catch` loga, e `catch` mudo só é aceito com comentário explicando por quê. O filtro global loga 4xx em `warn` e 5xx em `error`.

## 07/09/2026 Sessão presa em STARTING e QR que não completa

- Sintoma: 12 de 19 sessões em `SCAN_QR_CODE` depois de 11 LOGOUTs em rajada entre 26/08 e 02/09. Uma sessão ficou 6,6 dias em `STARTING`. O painel respondia 201 a qualquer ação sobre ela, mas nada acontecia.
- Causa: o LOGOUT em rajada de chips que fazem cold outreach foi o gatilho (não prova banimento). A trava veio do código: `client.initialize()` sem teto pendurava o mutex `serialize`, porque o `page.goto` da biblioteca usa `timeout: 0`, e não havia watchdog para `STARTING` nem para `SCAN_QR_CODE`. Hipótese de que a build fixa do WhatsApp Web, velha demais, impedia logins novos: refutada em 09/09/2026, quando uma sessão nova pareou em cerca de 30 segundos com a mesma build.
- Solução aplicada: teto no `initialize` (`WWEBJS_INIT_TIMEOUT_MS`, padrão 240 segundos) com uma retentativa na mesma build e depois `FAILED` com motivo, e watchdog da fase de QR (P-025). A pendência B-003 (o que o celular mostra nas sessões antigas) segue com o dono, ver [STATUS.md](STATUS.md).
- Como evitar no futuro: diagnóstico remoto sem mexer em nada: logs pelo WebSocket do Dokploy com `tail` de até 10000 linhas (o `tail` é aplicado antes do `grep`, então use janelas curtas) e a API do painel com o login do dono. O dump do libsignal polui o log. Todo `await` que depende de uma página do navegador precisa de teto.

## 31/08/2026 Envio Baileys falha com número fora do WhatsApp para número válido

- Sintoma: depois de uma reconexão, todo envio pelo Baileys morria com 400 "O número X não está no WhatsApp" para números válidos de 13 dígitos. Foram 6 envios reais falhos em 4 sessões em uma tarde.
- Causa: a consulta `onWhatsApp` feita a cada envio voltava vazia ou com `exists: false` logo depois da reconexão.
- Solução aplicada: `resolveJid` em `baileys.engine.ts` passou a só converter o número com `toJid`, sem consulta de rede. Validado em produção no mesmo dia: 201 nos envios e entrega confirmada 6 segundos depois.
- Como evitar no futuro: política do dono em 31/08/2026: nenhuma checagem de existência no caminho de envio, porque o padrão de contact-check arrisca banimento do chip. Permissão (cold e quarentena) é o único critério de bloqueio. Destino inexistente simplesmente não entrega, e o ACK conta essa história. `checkNumbers` (`/contacts/check`) segue como produto genérico fora do caminho de envio.

## 31/08/2026 Envio wwebjs falha com No LID for user

- Sintoma: em cerca de 30% dos envios e presenças pelo wwebjs a página lançava `No LID for user`, com o alvo já migrado para o endereçamento `@lid`.
- Causa: todo envio convergia em `toChatId()`, que gera `<número>@c.us`. Quando o chip remetente também migrou e o alvo não tem mapeamento número-para-LID no Store local, o `findOrCreateLatestChat` da Meta lança. É a issue 3834 da biblioteca, sem correção.
- Solução aplicada: `withLidFallback` em `wwebjs.lid-outbound.ts`. O envio tenta o número como sempre e só quando a página lança esse erro resolve o LID no Store local e tenta mais uma vez por `@lid`. Sem LID local, sobe o erro original. Quando não há mapeamento, o alvo continua sem entrega (falha honesta).
- Como evitar no futuro: o código injetado na página não pode usar `enforceLidAndPnRetrieval`, `getNumberId` nem `queryWidExists`, porque o fallback deles é uma consulta de existência pela rede. Há teste-guarda para isso. Grupo, broadcast e `@lid` não entram no reroteio. Pendência: `toChatId` em `wwebjs.engine.ts` repassa intacto um destino com `@s.whatsapp.net`, e só destino `@c.us` é elegível ao reroteio, então um alvo migrado nesse formato não reroteia (nenhum chamador conhecido usa esse formato; pendência registrada em [PLANO.md](PLANO.md), junto da P-023).

## 18/08/2026 Build compila specs para a pasta dist

- Sintoma: o `nest build` compilava os arquivos de teste para `dist/`, e eles iriam para a imagem.
- Causa: o `nest build` usava o `tsconfig` completo. Ao criar o projeto de teste unitário co-locado (`src/**/*.spec.ts`), o Vitest 4 também exigia `extends: true` explícito em cada projeto inline, senão a configuração da raiz não chegava aos projetos.
- Solução aplicada: `apps/gateway/nest-cli.json` aponta para `tsconfig.build.json`, que exclui `**/*spec.ts`. O `apps/gateway/vitest.config.mts` declara `extends: true` nos projetos (D-018).
- Como evitar no futuro: spec nunca vai para `dist/` nem para a imagem. Depois de mexer em build, valide com `require` do grafo completo a partir da imagem, não só com os `node_modules` do desenvolvimento.

## 16/08/2026 Container novo morre no boot sem o módulo zod

- Sintoma: depois do deploy manual, o container do gateway morria no boot com `Cannot find module 'zod'`. A migration já tinha sido aplicada. O Swarm segurou o container antigo, e a produção não caiu.
- Causa: um `npm update` fez uma devDependency da raiz exigir zod 4. O zod 4 tomou o lugar da raiz e o zod 3 do gateway ficou aninhado em `apps/gateway/node_modules`. O Dockerfile copiava só `/app/node_modules` para o runtime, e o `npm prune --omit=dev` removia o zod 4 da raiz por ser dependência de desenvolvimento. A imagem ficou sem nenhum zod.
- Solução aplicada: o runtime copia também `apps/gateway/node_modules`, e o build garante a pasta com `mkdir -p`. As guardas de build (`scripts/guardas-build.sh patches|dist|deps|prisma` e `scripts/verificar-deps-runtime.cjs`) e o job `imagens` do CI sobem a imagem e fazem `require` do grafo completo.
- Como evitar no futuro: depois de qualquer atualização de dependência, valide a imagem real (build e boot), não só o ambiente de desenvolvimento, onde o módulo aninhado existe e o `require` resolve. Esse caso é a razão de ser das guardas de build.

## 14/08/2026 Página do WhatsApp Web trava ao abrir grupo

- Sintoma: abrir um grupo no painel travava a página do WhatsApp Web da sessão wwebjs por minutos, ou para sempre. O envio e o logout ficavam presos junto, porque o mutex de ciclo de vida esperava a página.
- Causa: `getContacts()` tardio. O `groupInfo` chamava `getContacts()` para enriquecer nomes, e essa chamada trava o event loop da página quando feita muito depois do login. Ela só funciona logo depois do login. Com o teto de 45 segundos, o código caía em `getContactById` um por um, o que explicava a lentidão.
- Solução aplicada: `groupInfo` passou a resolver nomes pelo banco (`deps.contacts.resolveNames`), sem nenhuma chamada à página. O telefone dos leads vem do id do participante, do cache e do lote `getContactLidAndPhone`. Teto e probe nas operações do Store, auto-heal por reload da página com cooldown, e teto também no `logout()`.
- Como evitar no futuro: operação de leitura em massa na página (`getContacts`, `getChats`) só logo depois do login ou nunca. O que o banco já tem não se pergunta à página. Todo `evaluate` na página precisa de teto, e o envio nunca ganha um teto que o faça repetir (risco de duplicata): a verificação de página viva vem antes.

## 14/08/2026 QR exigido a cada troca de container

- Sintoma: depois de cada deploy, a sessão wwebjs pedia QR de novo. Foram 6 ocorrências ou mais. Reiniciar o processo dentro do mesmo container reconectava sem QR.
- Causa: o volume `gateway-wwebjs` montado em `/data/wwebjs` nunca tinha sido criado no Dokploy (a tela mostrava "No volumes/mounts configured"). O perfil `LocalAuth` morava no sistema de arquivos efêmero do container: um restart interno preserva, uma troca de container descarta tudo. Na época, o projeto descartou a sobreposição de containers porque o Update Config estava vazio e o entendimento era que campo vazio aplica stop-first. Essa conclusão foi corrigida em 25/09/2026 (ver [Update Config vazio do Dokploy sobe o container novo com o antigo vivo](#25092026-update-config-vazio-do-dokploy-sobe-o-container-novo-com-o-antigo-vivo)): campo vazio aplica start-first, então o container antigo e o novo conviviam em todo deploy. A causa do QR continua sendo o volume ausente, porque as trocas seguintes, ainda com sobreposição, voltaram sem QR depois de criado o volume. O shutdown sujo ficou registrado como co-fator teórico.
- Solução aplicada: criar o Volume Mount `gateway-wwebjs` em `/data/wwebjs` (D-014). Duas trocas de container seguintes voltaram sem QR. A linha de log de boot `[entrypoint] corrigindo dono de /data/wwebjs para node` apareceu no primeiro boot com o volume novo, porque um volume recém-criado nasce com dono root. Como co-fator, o `shutdown()` do wwebjs passou a ignorar o mutex, com `destroyTimeoutMs` de 7 segundos (menor que o período de graça de 10 segundos do Docker) e o marcador `.gateway-clean-shutdown` (`CLEAN_SHUTDOWN_MARKER`) para diagnóstico.
- Como evitar no futuro: antes de teorizar, audite o painel: runbook não é estado real. O volume é obrigatório, e o Update Config precisa de `stop-first` explícito para que dois Chromium nunca abram o mesmo perfil (ver 25/09/2026). Mesmo com tudo certo, reconexão do wwebjs não é confiável (ver 13/08/2026 sobre a sincronização), então agrupe deploys do gateway em janelas: um deploy pode custar um novo QR.

## 13/08/2026 Sincronização do motor wwebjs parada em 99 por cento

- Sintoma: `getChats` e `getContacts` penduravam por 240 segundos com `Runtime.callFunctionOn timed out`, embora a sessão estivesse `WORKING`. A mensagem de erro não dizia nada útil.
- Causa: não confirmada; falta o mecanismo dentro do WhatsApp Web. Observado: a re-sincronização incremental depois da reconexão empaca em parte das subidas. Em algumas a tela de carregamento fechava em 100% e em outras parava em 99%, e então todo `evaluate` no Store pendurava para sempre. O pareamento do zero (bootstrap) completou nas 3 vezes observadas, o incremental falhou cerca de 10 vezes em 3 builds. Não era proxy, nem rajada de QR, nem memória. O conserto de injeção concorrente pós-QR (commit `1780711` da biblioteca, hoje contido na `whatsapp-web.js` 1.34.8) ajudou, mas não curou o incremental.
- Solução aplicada: teto e probe do Store (`raceStoreOp`, `withStoreReady`) devolvem erro acionável em cerca de 10 segundos com a porcentagem da sincronização na mensagem (`lastLoadingPct`). Auto-heal por reload da página, com cooldown. Watchdog de sincronização (P-019): sonda a página a cada 60 segundos, três falhas colocam a sessão em `DEGRADED` com "re-escaneie o QR" e tentam curar.
- Como evitar no futuro: um restart de cada vez e esperar, nunca `new-qr` em rajada: login do zero repetido piora. Regra operacional: re-pareamento é confiável, reconexão do wwebjs não é. O diagnóstico só foi possível porque o log de `loading_screen` estava visível (ver 13/08/2026 sobre o nível de log das engines).

## 13/08/2026 Build nova do WhatsApp Web quebra envio e leitura de grupos

- Sintoma: depois de a variável `WWEBJS_WEB_VERSION` apontar para a build `2.3000.1045101284`, o envio pelo painel entregava a mensagem mas dava `Cannot read properties of undefined (reading 'id')` e o texto ficava no campo. `GET /groups/:g/leads` respondia 400, os grupos não abriam e `downloadMedia` falhava com um erro minificado `"r"`.
- Causa: a build renomeou `_serialized` para `$1` nos objetos internos do WhatsApp Web. A biblioteca `whatsapp-web.js` 1.34.7, a última no npm na época, não conhecia o nome novo. O perfil sincronizado por uma build nova também não reabre numa build mais antiga: o `init` estoura 30 segundos e cai na versão viva (efeito catraca).
- Solução aplicada: na época, patch `$1` com `patch-package`. Hoje a biblioteca é a `whatsapp-web.js` 1.34.8 exata, que traz o tratamento de `$1`, com `patches/whatsapp-web.js+1.34.8.patch` para a injeção concorrente pós-QR (D-013 e D-054). O patch é aplicado pelo `postinstall` (`patch-package --error-on-fail`), o `apps/gateway/Dockerfile` copia `patches/` antes do `npm ci`, e um teste falha se a biblioteca instalada não tiver o patch. O `apps/dashboard/Dockerfile` deixa `patches/` de fora de propósito (P-055): o `npm ci` do painel não instala o gateway, e o `patch-package --error-on-fail` falharia com patches de pacotes ausentes.
- Como evitar no futuro: a build do WhatsApp Web é pinada por `WWEBJS_WEB_VERSION` e o motor avisa quando a build fixa está velha ou fora do catálogo. A constante `DEFAULT_WEB_VERSION` do motor ainda aponta a build de 13/08/2026: a revalidação é pendência (P-026 e P-115, ver [PLANO.md](PLANO.md)). Nunca troque a build em produção sem testar numa sessão de teste: sincronização em 100%, leads com telefone e envio. O `patch-package` precisa de `--error-on-fail`: fora do CI ele sai com 0 mesmo quando o patch falha e a imagem subiria sem ele.

## 13/08/2026 Proxy autenticado não conecta no wwebjs

- Sintoma: ao reiniciar a sessão wwebjs, o Chromium falhava com `ERR_TUNNEL_CONNECTION_FAILED`, e o proxy, que estava saudável (19 de 20 vivos), era marcado `DEAD`.
- Causa: o provedor de proxy responde `407` com `Connection: close` ao `CONNECT` sem credencial. A autenticação por desafio do Puppeteer (interceptação do Fetch) não completa nesse caso. O Node funciona porque o `https-proxy-agent` manda `Proxy-Authorization` já no primeiro `CONNECT`.
- Solução aplicada: forwarder local com `proxy-chain` (`anonymizeProxy`): o Chromium fala com `127.0.0.1` sem autenticação, e o forwarder injeta a credencial no primeiro `CONNECT`. `page.authenticate` ficou como fallback. O forwarder é fechado ao parar, ao deslogar, na queda e na falha de init (`closeAnonProxy`). A validação em produção foi o QR aparecer através do proxy.
- Como evitar no futuro: o teste de contrato do `proxy-chain` roda no runtime. O pacote `proxy-chain` 3 é ESM-only e o Node 26 o carrega por `require(esm)`. O teste e2e não cobre um `CONNECT` autenticado ponta a ponta (P-117, ver [PLANO.md](PLANO.md)).

## 13/08/2026 Nível de log das engines escondeu o diagnóstico

- Sintoma: ao procurar `loading_screen` nos logs do Dokploy, nada aparecia, e a investigação ficou cega.
- Causa: as engines têm um logger pino separado do global, com nível `WA_LOG_LEVEL` (padrão `error`). A produção tinha `WA_LOG_LEVEL=warn`, e todos os logs de diagnóstico do wwebjs (`loading_screen`, "usando proxy", forwarder, código de pareamento) são `logger.info`.
- Solução aplicada: subir `WA_LOG_LEVEL` para `info` temporariamente e fazer Deploy. A sincronização parada em 99% só foi observada depois disso.
- Como evitar no futuro: há dois níveis de log, `LOG_LEVEL` (global) e `WA_LOG_LEVEL` (engines). Em investigação de sessão, confira os dois. Sem `info` nas engines, o diagnóstico de sessão wwebjs é impossível.

## 13/08/2026 Armadilhas do painel do Dokploy na operação

- Sintoma: variável de ambiente alterada no Dokploy não tinha efeito, a edição às vezes não persistia, a busca nos logs voltava vazia e o login do painel expirava no meio da leitura de logs.
- Causa: salvar a variável não a aplica: ela só entra no próximo Deploy manual. A edição feita pelo navegador pode não persistir. O filtro de busca dos logs quebra quando o termo tem dois-pontos (a busca por `wwebjs:` voltava vazia e escondeu a primeira subida). O deployment manual reaproveita o título do último commit.
- Solução aplicada: reabrir a tela e conferir a linha depois de salvar. Buscar termos sem dois-pontos (por exemplo `carregando` ou `wwebjs`).
- Como evitar no futuro: depois de salvar uma variável, faça o Deploy e confira a linha de novo. Registre o título do deployment sabendo que ele pode ser o de um commit antigo. As variáveis do servidor não aparecem no repositório: o que está aplicado em produção não foi verificado ao vivo. Ver [MANUTENCAO.md](MANUTENCAO.md).

## 22/07/2026 Diagnóstico de sessão sem proxy feito pelo nome em vez do id

- Sintoma: duas sessões foram marcadas pelo WhatsApp, e o primeiro diagnóstico dizia que a sessão estava sem proxy.
- Causa: a rota de proxy indexa por ULID, e a consulta foi feita pelo nome, o que devolveu o padrão `NONE`. O proxy estava atribuído. As causas reais do flag: o provedor de proxy era de datacenter (`mode=direct`), o fingerprint do navegador era estático ("WhatsApp Gateway" aparecia em Aparelhos Conectados) e houve churn de re-vínculo.
- Solução aplicada: fingerprint de navegador realista e estável por sessão (`browser-fingerprint.ts`, escolha determinística por `sessionId`), aviso `WARN` quando uma sessão conecta sem proxy e a variável `WA_REQUIRE_PROXY` (padrão `false`) que faz a engine recusar conectar sem proxy vivo. O efeito do fingerprint só aparece depois de um novo vínculo.
- Como evitar no futuro: consulte rotas de sessão por id (ULID), não por nome. Proxy de datacenter não elimina o risco de flag: só migrar para residencial ou 4G resolve. Em 07/09/2026 o ambiente do servidor novo não definia `WA_REQUIRE_PROXY`, então um proxy `DEAD` virava conexão direta sem bloqueio. Desde 29/09/2026 (D-041), uma sessão com proxy atribuído (fixo, faixa ou global) que fica sem proxy elegível vai para `FAILED`, sem conexão direta (`ProxyUnavailableError` em `apps/gateway/src/modules/proxies/application/proxy-resolver.service.ts`). Conexão direta só acontece no modo `NONE` ou sem atribuição, e só com `WA_REQUIRE_PROXY` desligada. O valor atual da variável em produção não foi verificado.

## 21/07/2026 Dois sockets Baileys na mesma sessão e credenciais mortas depois do logout

- Sintoma: um duplo clique, um restart sobre um start ou a criação seguida de autostart criavam dois sockets Baileys para a mesma sessão, e os dois brigavam pelas credenciais (conflito 440 em loop até esgotar as reconexões, QR nunca estabilizava). Quando o celular desvinculava o aparelho, a sessão ficava `FAILED` e todo restart reconectava com credenciais inválidas. O botão "Gerar novo QR" fazia restart com credenciais mortas.
- Causa: a engine Baileys não tinha mutex de ciclo de vida (o wwebjs já tinha). O `loggedOut` não limpava as credenciais.
- Solução aplicada: start, stop, logout e reconexão serializados por sessão. O `loggedOut` apaga `wa_auth_keys` e as credenciais e para em `STOPPED` com `lastError` claro. A rota `POST /api/sessions/:id/new-qr` limpa as credenciais e reinicia o socket.
- Como evitar no futuro: `new-qr` apaga credenciais sem checar o estado: nunca chame a partir de fluxo não autenticado, e só com a sessão parada e sem `creds.account` (D-037; `creds.me` sozinho não prova pareamento). Dentro do lock de ciclo de vida (`runExclusive`) chame as versões `*Unlocked`: chamar `start()` ou `stop()` públicos de dentro do lock trava, porque a promessa espera por ela mesma.

## 18/07/2026 Painel deslogava a cada 12 horas

- Sintoma: a cada 12 horas a sessão do painel morria no meio do trabalho. `GET /api/auth/me` respondia 401 e o console enchia de erros, com a tela aparentando sessão ativa. Foi reportado em 18/07/2026 ao tentar conectar uma sessão parada.
- Causa: o painel usava um único JWT com vida fixa de 12 horas, sem refresh e sem tratamento de 401. Não era erro de CORS nem de cookie: a entrega do cookie entre subdomínios estava correta.
- Solução aplicada: sessão com token de acesso curto (`JWT_ACCESS_TTL`, 900 segundos) e refresh rotativo (`JWT_REFRESH_TTL`, 30 dias) guardado como `sha512` em `refresh_tokens`, com detecção de reuso que revoga a família inteira (D-009, D-050). No painel, um 401 de `/api` (fora do login e da própria renovação) dispara uma única renovação, `POST /api/auth/refresh`, compartilhada entre as requisições em voo, e refaz a requisição. Só se a renovação falhar o painel desloga e redireciona ao `/login` (`coreFetch` e `tryRefresh` em `apps/dashboard/src/lib/api.ts`).
- Como evitar no futuro: o cookie de acesso continua chamado `token`: o `SseAuthGuard` lê `req.cookies.token`, e renomear quebra o SSE.

## 10/07/2026 GUARDRAIL_ENFORCE=false ligava o enforce

- Sintoma: descoberto ao documentar as variáveis de ambiente. `GUARDRAIL_ENFORCE=false` no Dokploy ligaria o enforce, e o rollback documentado como `=false` não funcionaria. O mesmo valia para `DB_SSL` e `S3_FORCE_PATH_STYLE`.
- Causa: `z.coerce.boolean()` do zod 3 faz `Boolean(texto)`, e qualquer texto não vazio vira `true`, inclusive `"false"` e `"0"`.
- Solução aplicada: o helper `envBool` em `apps/gateway/src/bootstrap/config.ts` aceita `true`, `1`, `yes` e `on` para ligar, e `false`, `0`, `no` e `off` para desligar, sem diferenciar maiúsculas. Valor inválido derruba o boot com o nome da variável (D-007). O teste de regressão é `config.e2e-spec.ts`.
- Como evitar no futuro: nunca use `z.coerce.boolean()` em variável de ambiente. Valor desconhecido deve falhar o boot, não virar o padrão sem aviso.

## 10/07/2026 Quarentena 423 perde o lead no n8n

- Sintoma: no teste do 423, o gateway respondeu `423 SESSION_QUARANTINED` antes da engine e nenhuma mensagem saiu, mas o node do n8n lançou `NodeApiError`, o passo "Registrar Resultado" não rodou e o lead ficou `enviado` sem envio real. Depois, um SQL de resgate rodado fora de ordem gerou uma leitura falsa de "lead enviado".
- Causa: `continueOnQuarantine` é opt-in por instância do node e vem desligado. Sem ele, o 423 vira erro do workflow em vez de dado.
- Solução aplicada: ligar `continueOnQuarantine` em todo node de envio cold e pôr `RETURNING id` no UPDATE do "Registrar Resultado", para que zero linhas atualizadas não passem em silêncio. O reteste fechou o requeue com evidência dentro da execução. A decisão de mudar o padrão do node (repositório do node n8n) não está registrada neste repositório.
- Como evitar no futuro: durante teste com fila, nenhum SQL manual: evidência primeiro, resgate depois. O gateway não controla esse comportamento do node: o contrato do 423 está em [INTEGRACAO.md](INTEGRACAO.md).

## 03/07/2026 jobId do BullMQ com dois-pontos deixou os webhooks mudos

- Sintoma: o n8n não recebia webhooks de mensagens novas. O registro do projeto fala em 24 horas de webhooks mudos.
- Causa: regressão da entrega multi-réplica (fan-out). O jobId de deduplicação usava `envelope.id:webhook.id`, e o BullMQ rejeita jobId com `:` (`Custom Id cannot contain :`). Todo enqueue lançava. O `catch` do dispatcher só registrava `enqueue webhook: <mensagem>` em nível error, sem teste do efeito, e a falha só apareceu quando o n8n parou de receber. Nenhum webhook saía desde o deploy do fan-out.
- Solução aplicada: separador `-` no jobId. Um teste e2e novo exercita o caminho EventBus, dispatcher e fila e falha se o job não entrar.
- Como evitar no futuro: jobId de BullMQ nunca tem `:`. O código usa `-` (`campaign-<id>-<recipient>`, `<envelope>-<webhook>`). Efeito crítico (webhook, evento, job) nunca em fire-and-forget com `catch` silencioso sem teste e2e do efeito. A chave de idempotência de intenção pode ter `:`, porque nunca vira jobId. Consulte a documentação da versão instalada antes de usar a API de uma biblioteca: o erro veio de suposição.

## 02/07/2026 TypeScript 6 quebra o nest build

- Sintoma: com TypeScript 6 (6.0.3 no registro de 02/07/2026), o `nest build` quebra. O build do gateway deixa de gerar `dist`.
- Causa: não confirmada em detalhe. O registro do projeto diz que o TypeScript 6 chega por dependência transitiva e que a CLI do Nest 11 não funciona com ele. A CLI 12 declara `typescript ~6.0.2` como dependência. O mecanismo exato da falha dentro do `nest build` não está registrado.
- Solução aplicada: override fixo `"typescript": "5.9.3"` no `package.json` da raiz (os `^5.8.0` dos workspaces resolvem para 5.9.3), `@nestjs/cli` e schematics na versão 11. O `tsconfig` do gateway já foi preparado para TypeScript 6 (D-045), sem instalá-lo.
- Como evitar no futuro: não suba o TypeScript além do override 5.9.3, nem a CLI do Nest para 12, sem prova documentada de que o build roda com 5.9.3 e com a CLI nova. Pré-releases e majors entram só com changelog ou guia de migração da versão alvo lido e os gates verdes (ver [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md)).

## 21/06/2026 Mensagem fica em Aguardando mensagem para sempre

- Sintoma: registrado em 21/06/2026 na base de conhecimento do projeto. O destinatário via "Aguardando mensagem" indefinidamente, inclusive para mídia.
- Causa: falha de descriptografia Signal sem recuperação. As chaves não tinham cache write-through (leituras concorrentes viam estado obsoleto e o ratchet dessincronizava), e o `getMessage` do retry só lia memória, que some em reconexão, restart ou eviction. O `raw` guardava só o texto, e `{ conversation }` não reenvia mídia. Havia ainda um bug de dessincronização de LID no Baileys 6.7.x, ao enviar pelo aparelho com o gateway conectado como companion, corrigido na linha 7.x (o log `Own LID session created successfully` indica o conserto ativo). O proxy foi investigado e descartado como causa.
- Solução aplicada: `auth.keys` envolvido em `makeCacheableSignalKeyStore`, `getMessage` durável (`loadMessageForRetry`, que lê `wa_messages.raw` com `BufferJSON` quando falta na memória) e o `proto.IMessage` inteiro gravado em `raw`. O `raw` é zerado pela retenção depois de `RETENTION_MESSAGE_RAW_DAYS` (padrão 7 dias).
- Como evitar no futuro: nunca persista só o texto no `raw`. O `raw` é detalhe interno e não pode vazar para consumidores externos: `stripRaw` em `webhook-dispatcher.service.ts` e o tratamento do SSE em `events.controller.ts`. Não reintroduza o `raw` nesses payloads. O script `scripts/diag-aguardando.sh` ajuda no diagnóstico. Não investigue o proxy de novo como causa.

## 21/06/2026 Mensagens de protocolo aparecem como other no inbox

- Sintoma: registrado em 21/06/2026 na base de conhecimento do projeto. Mensagens de protocolo e de sincronização, que chegam ao parear e ao enviar pelo próprio aparelho, apareciam no inbox como `type: 'other'`, em geral com `chatJid` igual ao número da própria sessão.
- Causa: o gateway é um aparelho conectado à conta e recebe essas mensagens pelo `messages.upsert` do Baileys. Sem filtro, toda mensagem sem tipo conhecido virava `other`.
- Solução aplicada: `describeBaileysMessage` em `apps/gateway/src/modules/sessions/infrastructure/baileys/baileys-content.ts` abre os invólucros com `extractMessageContent` (inclusive `deviceSentMessage`), identifica o tipo com `getContentType` e ignora o conteúdo vazio e os tipos da lista `IGNORED`, como `protocolMessage`, `senderKeyDistributionMessage` e as reações.
- Como evitar no futuro: abra os invólucros antes de classificar o tipo. Tipo que não é mensagem visível no chat do WhatsApp fica na lista `IGNORED`, não vira `other`.

## 21/06/2026 Build do Dokploy falha por tipo de build ou caminho do Dockerfile

- Sintoma: registrado na subida de produção de 21/06/2026. O build falhava com `Error: No start command could be found`, ou com `open Dockerfile: no such file`, ou com `cd: can't cd to .../Dockerfile`.
- Causa: o tipo de build era Nixpacks, e a raiz do monorepo não tem script `start`. Ou o Dockerfile Path estava vazio, ou o arquivo foi colocado no campo Context.
- Solução aplicada: aplicação (Application, não Compose) com Build Type `Dockerfile`. Dockerfile Path igual a `apps/gateway/Dockerfile` (ou `apps/dashboard/Dockerfile`), o arquivo relativo ao Context. Docker Context Path igual a `.`, a raiz do monorepo, porque os Dockerfiles copiam `package.json`, `apps/` e `packages/contracts/`.
- Como evitar no futuro: Path é o arquivo, Context é a pasta. Não inverta. Ver o passo a passo em [MANUTENCAO.md](MANUTENCAO.md).

## 21/06/2026 Conexão com Postgres ou Redis falha por URL com senha especial

- Sintoma: `NOAUTH Authentication required` no Redis com senha, e `P1013: scheme not recognized` no Prisma.
- Causa: as senhas geradas pelo Dokploy têm caracteres como `@`, `:`, `/`, `#` e chaves, que quebram uma URL sem escape. A `DATABASE_URL` ou a `REDIS_URL` mal formada (sem `postgresql://`, começando com `//`, ou com senha sem escape) tem prioridade sobre as partes e derruba tudo.
- Solução aplicada: usar as partes `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` e `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_DB`. O `apps/gateway/src/bootstrap/config.ts` e o `prisma.config.ts` montam a URL com escape.
- Como evitar no futuro: se a URL estiver definida, ela vence. Se a URL estiver errada, apague a variável e use só as partes. O host é o nome do serviço interno do Dokploy, nunca `localhost`.

## 21/06/2026 Fila BullMQ sem senha do Redis

- Sintoma: `NOAUTH` nas filas de webhooks e de campanhas com o Redis autenticado.
- Causa: as filas montavam a conexão só com host e porta, sem senha.
- Solução aplicada: `redisConnection()` em `apps/gateway/src/infra/redis/redis-connection.ts` é o helper central, usado por `RedisService`, `webhook-queue` e `campaign-queue`.
- Como evitar no futuro: toda fila nova usa `redisConnection()`.

## 21/06/2026 Painel responde 502 por healthcheck em IPv6

- Sintoma: o painel respondia 502 pelo Traefik, mesmo com o processo no ar.
- Causa: dentro do container, `localhost` resolve para `::1`. O nginx escutava só em IPv4 (`listen 80`) e o `wget` do BusyBox não faz fallback para IPv4, então o healthcheck falhava. O container ficava `unhealthy`, o Swarm o reiniciava em laço e o Traefik o tirava do balanceador.
- Solução aplicada: o nginx escuta também em `[::]:80` (`apps/dashboard/nginx.conf`) e os healthchecks usam `127.0.0.1` (`apps/dashboard/Dockerfile`, `apps/gateway/Dockerfile`).
- Como evitar no futuro: healthcheck sempre em `127.0.0.1`. Porta de domínio errada no Dokploy (gateway 3000, painel 80) também dá 502.

## 21/06/2026 Login do painel responde 405

- Sintoma: `POST https://<domínio do painel>/api/auth/login` respondia 405 (Method Not Allowed) no DevTools.
- Causa: `VITE_API_URL` é embutida no bundle durante `npm run build` (Vite estático). Sem ela, a base fica vazia, o painel chama o próprio domínio e o nginx recusa o POST.
- Solução aplicada: `VITE_API_URL` como Build Time Argument do painel (o Dockerfile declara `ARG VITE_API_URL`) e rebuild. Um restart não resolve. O valor é a URL da API.
- Como evitar no futuro: no DevTools, aba Network, confira para onde o login vai. O 405 do login do painel não tem relação com o 405 da conexão Baileys (código 405 do protocolo, `session.client_too_old`). Diagnóstico direto da API: `POST /api/auth/login` responde 401 para credencial errada, 405 para front no domínio errado e token quando está tudo certo.

## 21/06/2026 Senha do admin não muda e reset de banco incompleto

- Sintoma: "Credenciais inválidas" mesmo depois de mudar `DASHBOARD_PASSWORD`. Num outro caso, depois de recriar o schema, as migrations não recriavam as tabelas e o app quebrava.
- Causa: o `AdminSeeder` cria o admin só quando `users.count()` é zero, com `DASHBOARD_USERNAME` (padrão `admin`) e `DASHBOARD_PASSWORD`. Mudar a senha depois não atualiza o admin existente. Aspas ou espaços na variável do Dokploy também dão senha errada. Já o reset total do banco precisa limpar `_prisma_migrations` junto: se ela ficar, o `migrate deploy` acha que já aplicou e não recria nada. Houve também o caso de um cliente SQL externo apontado para outro banco que não o da API.
- Solução aplicada: para senha, gravar na coluna `passwordHash` da tabela `users` um hash gerado por `hashPassword` de `apps/gateway/src/shared-kernel/crypto.ts` (formato atual `s2$N$r$p$salt$hash`; o legado `salt:hash` ainda é aceito e é refeito no próximo login), pelo terminal do serviço Postgres do Dokploy, o banco interno que a API usa. Para reset total: `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`, que limpa as tabelas e a `_prisma_migrations`. O `docker-entrypoint.sh` roda `prisma migrate deploy` no start e só cria as tabelas, não o database.
- Como evitar no futuro: a tabela de usuários se chama `users` (o SQL antigo da base de conhecimento usava `"User"`, que não existe mais). Não transporte esse SQL: confira colunas no `schema.prisma`. Reset de banco é decisão do dono, nunca rotina. Em desenvolvimento, nunca `prisma migrate reset` nem `db push` destrutivo.

## 21/06/2026 Gateway fica degraded por memória com o Chromium

- Sintoma: `/health` ficava `degraded` com `heapUsedPct` perto de 0,9 depois de ligar o motor wwebjs.
- Causa: a imagem do gateway inclui o Chromium, e o wwebjs consome muita memória. O `docker-entrypoint.sh` dá cerca de 50% do limite do cgroup ao heap do Node, o que com 4 GB deixa cerca de 2 GB para o resto.
- Solução aplicada: aumentar o Memory Limit do container no Dokploy (subiu de 2 GB para 4 GB em 14/08/2026, com um crash de renderer e provável OOM no dia).
- Como evitar no futuro: `WWEBJS_DATA_PATH=/data/wwebjs` precisa de volume persistente (ver 14/08/2026). Não retire `chromium` e `fonts-liberation` do Dockerfile só para usar Baileys: as duas engines precisam seguir suportadas (D-021).

## 21/06/2026 Reiniciar o gateway em rajada derruba a sessão real

- Sintoma: registrado em 21/06/2026. Com uma sessão WhatsApp real conectada, a rajada de restarts do `nest start --watch` dessincronizava a sessão Signal (`Bad MAC`, `init queries Timed Out`).
- Causa: `npm run dev` recompila e reinicia o gateway a cada gravação de `.ts`. As credenciais persistem no Postgres, mas a rajada derruba a sessão.
- Solução aplicada: reconectar com "Iniciar" no painel.
- Como evitar no futuro: para trabalho cirúrgico, pare a stack, edite em lote e suba uma vez no fim. Valide sem reiniciar com `curl localhost:3000/health`, `scripts/verify-proxies.sh` ou `scripts/diag-aguardando.sh`. Em produção vale o mesmo cuidado: não reinicie em rajada com sessão real conectada.

## 21/06/2026 Build com o watch ativo corrompe a pasta dist

- Sintoma: `ENOTEMPTY` no `nest build`, e depois o app morria com `Cannot find module './bootstrap/config'`. Em outro caso, um segundo `nest build` saía com código zero sem gerar JavaScript.
- Causa: o `nest build` e o `nest start --watch` escrevem a mesma pasta `dist`. O `tsconfig` tem `incremental: true`, então o erro fica cacheado em `tsbuildinfo`. A CLI 11 apaga o `dist` e o cache juntos, e um cache implícito fora do `dist` fez o segundo build sair zero sem emitir.
- Solução aplicada: `tsBuildInfoFile` explícito em `./dist/tsconfig.build.tsbuildinfo`. O `.dockerignore` exclui todos os `tsbuildinfo` locais.
- Como evitar no futuro: nunca rode `nest build` com o watch ativo. Antes de validar com `tsc`, apague `apps/gateway/dist`. Para checar tipos sem gravar `dist`, use `npx tsc --noEmit -p apps/gateway/tsconfig.json`. A prova de que o build é confiável são dois builds consecutivos.

## 21/06/2026 Comandos no WSL falham por aspas e por Node antigo

- Sintoma: comandos rodados pela ponte do Windows para o WSL quebravam por aspas, usavam o Node 18, ou o `pkill` matava o próprio shell com saída 9. Registrado em 21/06/2026; vale só para a máquina Windows.
- Causa: aspas duplas dentro de `bash -lc '...'` são mangladas na ponte. O shell não interativo do WSL não carrega o nvm, e o `/usr/bin/node` (18) sombreia o Node 26. O `cd` inline às vezes vira um caminho UNC (`//wsl.localhost/...`). O `pkill -f "nest start"` digitado inline casa a própria linha de comando.
- Solução aplicada: só aspas simples externas. Para SQL ou JavaScript complexo, escrever um `.sh` e rodar `bash caminho.sh`, com `$$texto$$` em SQL. Forçar o Node com `. $HOME/.nvm/nvm.sh; nvm use 26`, ou usar `bash scripts/run.sh <comando>`. Rodar `pkill` de dentro de um `.sh`.
- Como evitar no futuro: o prefixo `wsl.exe` do `CLAUDE.md` vale só na máquina Windows. No macOS os comandos rodam direto na raiz do repositório.

## 21/06/2026 Instalar pacote remove dependência de outro workspace

- Sintoma: depois de instalar o Baileys 7, o pacote `https-proxy-agent` sumiu e o gateway falhava ao importá-lo.
- Causa: `npm install` pode des-hoistar ou remover dependências (hoisting parcial dos workspaces).
- Solução aplicada: conferir `node_modules/<pacote>` e, se a dependência estiver faltando mas declarada, `npm install <pacote> -w apps/gateway`.
- Como evitar no futuro: depois de qualquer mudança em dependências, confira os pacotes que o gateway importa. A imagem tem a mesma classe de risco (ver 16/08/2026), e as guardas de build existem para pegá-la antes do deploy.
