# Status do projeto

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem abre o projeto e precisa saber, em dois minutos, onde ele está, o que vem a seguir e o que só o dono pode fazer. O histórico e a lista completa de pendências ficam em [PLANO.md](PLANO.md).

## Onde estamos

- **15/09/2026:** último deploy documentado, commit `768fb26` (caixa única de triagem). Ninguém reconferiu a produção ao vivo desde então. Tudo o que entrou na `main` depois aguarda deploy manual.
- **23/09/2026:** frota 100% no motor Baileys, segundo o dono. O motor whatsapp-web.js segue suportado, sob demanda (D-021).
- **25/09/2026:** o dono desligou o auto-deploy nos dois apps (D-027). Merge na `main` não publica nada; o dono faz o deploy pelo Dokploy, primeiro o gateway e depois o painel.
- **27/10/2026:** a A5 (deploy por imagem pronta no GHCR) foi feita só na branch `feature/adocao-a5-deploy`.
- **24/11/2026:** o PR #46 da A5 foi fechado sem merge; o motivo não está registrado.
- **01/12/2026:** a `main` está no commit `2516b5b`, merge do PR #51 (chave de API com escopo, D-055). Os PRs #47 a #50 também estão mesclados: renomear sessão, ordenar sessões, atualização geral de versões (D-054) e guia para agentes de IA.
- **02/12/2026:** documentação reorganizada no conjunto do curso Estudonauta (D-056), na branch `feature/docs-estudonauta`.
- **02/12/2026:** bloqueios abertos: B-001, B-003, B-004, B-005, B-006 e B-007. O B-008 só existe na branch da A5. Produção sem backup no último registro (23/09/2026).

### Fases do plano

Nenhuma fase do [PLANO](PLANO.md#fases-pendentes) tem trabalho em andamento registrado; o trabalho de 02/12/2026 é a reorganização da documentação (D-056). A próxima fase do dono é a 1 e a próxima fase de código é a 5. O checklist de cada fase está no PLANO.

| Fase | Assunto                                     | Estado em 02/12/2026                                        | Depende de                          |
| ---- | ------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- |
| 1    | Backup com restauração testada              | não iniciada                                                | dono (B-005)                        |
| 2    | Diagnóstico e atualização da infraestrutura | não iniciada em produção; dev e CI já atualizados           | dono (B-007 e B-006)                |
| 3    | Deploy manual da `main`                     | não iniciada; o CI prova o build das duas imagens           | dono (B-004 e B-005)                |
| 4    | Aceites e canários em produção              | não iniciada                                                | Fase 3; dono (B-001, B-003 e B-007) |
| 5    | Chave restrita e respostas 500 indevidas    | não iniciada; próxima fase de código                        | nada                                |
| 6    | A5, deploy por imagem pronta                | parada na branch; PR #46 fechado sem merge                  | decisão do dono; B-004 e B-008      |
| 7    | Cobertura de testes restante                | parcial: testes de domínio entregues, sem baseline nem piso | nada                                |
| 8    | Dependências com advisory sem correção      | aberta                                                      | dono, na P-114                      |
| 9    | Entrega durável e assinatura de webhooks    | parcial                                                     | nada                                |
| 10   | Contrato tipado e integrações               | não iniciada                                                | dono, na P-118 e na P-135           |
| 11   | Conexão e envio na engine Baileys           | parcial                                                     | B-001, para a P-002                 |
| 12   | Política de contato e quotas                | parcial                                                     | decisões do dono                    |
| 13   | Retenção completa e fuso horário            | parcial                                                     | Fase 1, antes da migration de fuso  |
| 14   | Autenticação, segredos e capacidade         | parcial                                                     | nada                                |
| 15   | Link de conexão e QR                        | não iniciada                                                | canário de pareamento da Fase 4     |
| 16   | Painel e caixa única                        | não iniciada                                                | dono, na P-045                      |
| 17   | Encaminhar e conversas restantes            | não iniciada                                                | decisões do dono                    |
| 18   | Motor wwebjs sob demanda                    | parada até o motor voltar a ser usado                       | decisão do dono; B-003              |
| 19   | Ampliações da chave de API                  | não iniciada                                                | decisão do dono                     |
| 20   | Gates, rotinas e higiene de código          | não iniciada; o CI básico já existe                         | nada                                |
| 21   | Achados da auditoria de 09/2026             | aberta: WA-17                                               | nada                                |
| 22   | Segurança de longo prazo                    | não iniciada                                                | nada                                |
| 23   | Observabilidade com alertas                 | não iniciada                                                | nada                                |
| 24   | Canal oficial da Meta                       | não iniciada                                                | decisão do dono                     |
| 25   | Multiempresa                                | não iniciada                                                | decisão do dono                     |
| 26   | Contrato da API versão 1                    | não iniciada                                                | uma mudança que quebre o contrato   |

## Próximo passo

Fase 1 do PLANO: backup do PostgreSQL com restauração testada (B-005), seguida da Fase 3, o deploy manual da `main` com stop-first. As duas estão em [Fases pendentes](PLANO.md#fases-pendentes) e dependem do dono.

A próxima fase de código que não depende do dono é a Fase 5: impedir que a chave "Atendimento / IA" pule a quarentena de primeiro contato ou envie para grupos, e corrigir três respostas 500. Se ficar pronta antes do deploy, o deploy já a leva.

## O que depende do dono

Nenhum passo abaixo é executado pela IA. Os números `B-xxx` aparecem em comentários do código e não mudam.

### Bloqueios

| Bloqueio                                  | Estado em 02/12/2026                                                                                           | O que o dono faz                                                                                                                                                                                                                                                                                                                                                                           | O que devolver                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| B-001 Proxy residencial e guarda de proxy | aberto; `WA_REQUIRE_PROXY` ausente no Environment do servidor atual em 07/09/2026 (padrão `false`)             | com cada sessão em proxy residencial fixo, no Dokploy, gateway, Environment, `WA_REQUIRE_PROXY=true`, Save e Deploy (salvar sem Deploy não aplica)                                                                                                                                                                                                                                         | a data em que ligou                                                             |
| B-002 Build do WhatsApp Web no wwebjs     | fechado em 14/08/2026: build `2.3000.1045101284-alpha` com o patch, validada em produção                       | nada; a build fixada saiu depois do catálogo, e o que falta do motor está na P-115 (Fase 18 do PLANO)                                                                                                                                                                                                                                                                                      | nada                                                                            |
| B-003 Celulares dos chips deslogados      | aberto desde 07/09/2026                                                                                        | em cada aparelho: procurar aviso de conta restrita ou banida, "Your devices were logged out", pedido de passkey ou alerta de vinculação suspeita; ligar a verificação em duas etapas com e-mail; usar cada celular ao menos a cada 14 dias; anotar se a conta é pessoal ou Business                                                                                                        | o que cada aparelho mostra; pesa antes de qualquer volta ao whatsapp-web.js     |
| B-004 Stop-first no gateway               | aberto desde 23/09/2026                                                                                        | no Dokploy, gateway, Advanced, Swarm Settings: Update Config e Rollback Config com os valores de [MANUTENCAO.md](MANUTENCAO.md#deploy-e-volta-de-versão) (subseção Configuração do Dokploy), StopGracePeriod de 30 s e o campo Health Check do Swarm vazio; conferir como em [Conferências antes do deploy](#conferências-antes-do-deploy)                                                 | a data e a saída do `docker service inspect`                                    |
| B-005 Backup                              | aberto desde 23/09/2026                                                                                        | no Dokploy, Database Backups do PostgreSQL para um destino S3 fora do servidor; restaurar uma cópia num banco descartável, sem subir gateway em cima dela, e comparar as contagens                                                                                                                                                                                                         | destino, frequência e data do teste de restauração                              |
| B-006 MinIO de produção                   | aberto desde 23/09/2026; o storage de produção é MinIO community segundo esse registro, não verificado ao vivo | tirar snapshot do volume; trocar a imagem pela `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` (mesmo `/data`, mesmas variáveis `MINIO_*`) ou migrar para `pgsty/silo` pelo guia oficial; fechar só o console da porta 9001, sem tirar o domínio público da API; trocar a credencial root se ainda for a padrão do template e criar uma access key própria, de menor privilégio, para o gateway | imagem nova, `PutObject` OK e uma `mediaUrl` de mensagem nova baixando pelo n8n |
| B-007 Diagnóstico somente leitura         | aberto desde 23/09/2026                                                                                        | rodar os [Comandos do diagnóstico B-007](#comandos-do-diagnóstico-b-007) e decidir: atualizar o Traefik (mínimo v3.7.20) e o Dokploy (correções a partir da 0.31.1) ou reconhecer as pendências em `scripts/checar-advisories.config.json` com motivo e prazo                                                                                                                              | as respostas, com data                                                          |
| B-008 GitHub e Dokploy para a A5          | reservado; existe só na branch `feature/adocao-a5-deploy` (27/10/2026)                                         | nada enquanto a A5 não for retomada; os passos estão na Fase 6 do PLANO                                                                                                                                                                                                                                                                                                                    | nada                                                                            |

### Ordem recomendada

1. B-005, backup.
2. B-007, diagnóstico somente leitura.
3. B-006, MinIO.
4. B-004, stop-first, antes do primeiro deploy. Sem ele, o deploy abre as mesmas contas duas vezes.
5. Deploy manual da `main` (Fase 3 do PLANO). Antes: itens 1 e 4 feitos; trocar `senderJid` por `chatJid` nos fluxos n8n que tratam mensagens de grupo (D-029); medir a fila de campanhas (`wait` e `delayed`, P-099); rodar as [Conferências antes do deploy](#conferências-antes-do-deploy). Depois: Deploy do gateway no Dokploy, conferir no log de boot as migrations aplicadas e `Runtime: Node v26.13.1`, conferir `/health`; só então Deploy do painel. Com `GUARDRAIL_ENFORCE=true`, recalcular o reply-rate de 7 dias de cada sessão (`GET /api/observability/reply-rate/{sessao}?window=7`) ou esperar 24 h antes de confiar no primeiro veredito do guard-rail (D-047). Devolver: data, commit publicado e as medidas da fila. O passo a passo fica em [MANUTENCAO.md](MANUTENCAO.md#deploy-e-volta-de-versão).
6. Chave "Atendimento / IA" para cada agente, depois do deploy do gateway e do painel: no painel, card API keys (`/api-keys`), "+ Nova chave", um nome por agente, preset "Atendimento / IA (recomendado)", Criar. A chave aparece uma vez só. Até a Fase 5 do PLANO sair, essa chave ainda consegue declarar `cold:false` e enviar para grupos. Ela não lê a caixa única: `GET /api/inbox/*` responde 403 (P-128).
7. B-001, proxy residencial e guarda de proxy.
8. B-003, celulares dos chips deslogados.
9. Decisões pendentes: P-114 (aceitar os advisories transitivos com `revisarAte` 31/01/2027 ou pedir a etapa do puppeteer 25 e do Prisma 8) e as fases do [PLANO](PLANO.md#fases-pendentes) marcadas como "decisão do dono".

### Comandos do diagnóstico B-007

Somente leitura, no servidor de produção. São comandos padrão do Docker, do Node, do Chromium, do Redis e do PostgreSQL. O nome do container do Traefik (`dokploy-traefik`) vem do registro de 23/09/2026 e não é verificável neste repositório.

```bash
# Diagnóstico B-007, somente leitura, no servidor de produção
docker exec dokploy-traefik traefik version
# no container do gateway:
node -v
chromium --version
# no Redis de produção:
redis-cli INFO server
redis-cli CONFIG GET appendonly
redis-cli CONFIG GET maxmemory-policy
redis-cli CONFIG GET save
# no PostgreSQL de produção:
psql -c "SELECT version();"
```

Conferir também: painel do Dokploy em HTTPS com 2FA (e não em porta HTTP aberta), Daily Docker Cleanup ligado, `forwardedHeaders.trustedIPs` e `insecure` no entrypoint do Traefik, porta 3000 do gateway exposta ou não fora do Traefik, logs desde 17/09/2026 com `smax-invalid (479)`, `reachout timelock`, `message capping` e `Connection Failure` 403, 405 ou 440.

No Environment do gateway, anotar se existem `WA_REQUIRE_PROXY`, `WWEBJS_WEB_VERSION`, `RATE_LIMIT_MAX` e `GUARDRAIL_ENFORCE`, com que valor, e para qual provedor aponta `S3_ENDPOINT` (sem copiar segredos). Pelo `GET /api/sessions` com chave Completa, anotar quantas sessões há por `engine`. Testar o pareamento Baileys novo por QR e por código com um chip de teste.

### Conferências antes do deploy

Rodar antes do deploy e antes de qualquer volta de versão do gateway.

Stop-first (B-004), com o comando padrão do Docker:

```bash
# Conferência do B-004, no servidor de produção
docker service inspect <servico-do-gateway> --format '{{json .Spec.UpdateConfig}} {{json .Spec.RollbackConfig}} {{.Spec.TaskTemplate.ContainerSpec.StopGracePeriod}}'
```

Filas do BullMQ (D-043), na conexão autenticada do gateway ao Redis de produção. As filas são `campaigns` (`campaign-queue.ts`) e `webhooks` (`webhook-queue.ts`), com o prefixo padrão `bull:` do BullMQ:

```text
ZCARD bull:campaigns:repeat
ZCARD bull:webhooks:repeat
HEXISTS bull:campaigns:meta paused
HEXISTS bull:webhooks:meta paused
LLEN bull:campaigns:paused
LLEN bull:webhooks:paused
```

Esperado: `Order` igual a `stop-first` nos dois JSON e zero nas seis respostas do Redis. O deploy sobe o BullMQ de 5.81.4 para 6.7.10, e as duas versões tratam a pausa global de fila de jeitos diferentes. Com qualquer resposta diferente de zero, adiar o deploy e investigar, sem apagar chaves nem drenar filas.

## Produção e código

| Item                      | Valor                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Commit da `main`          | `2516b5b`, 01/12/2026                                                                                                                                  |
| Último deploy documentado | `768fb26`, 15/09/2026, não verificado ao vivo                                                                                                          |
| Diferença                 | PRs #5 a #51 (o #46 foi fechado sem merge), mesclados de 25/09/2026 a 01/12/2026; são as linhas "aguarda deploy" do [PLANO](PLANO.md#fases-concluídas) |
| Ordem do deploy           | gateway primeiro, painel depois: o painel novo chama rotas que só o gateway novo tem                                                                   |
| Antes do primeiro deploy  | stop-first configurado (B-004), backup feito (B-005) e filas do BullMQ conferidas (D-043)                                                              |

Migrations que entram no próximo deploy. Todas aditivas (colunas e tabelas novas; a `20260927013000_link_conexao_qr` também copia `meJid` para a coluna nova `lastMeJid`). O `apps/gateway/docker-entrypoint.sh` aplica com `prisma migrate deploy` no boot do gateway.

| Migration                                          | O que cria                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `20260925203458_reacoes_encaminhada`               | tabela `wa_message_reactions`; `isForwarded` e `forwardingScore` em `wa_messages`                       |
| `20260926052719_encaminhar_marcas_apagada_editada` | `revokedAt` e `editedAt` em `wa_messages`                                                               |
| `20260926123000_wwebjs_web_version_por_sessao`     | `wwebjsWebVersion` em `session_config`                                                                  |
| `20260926164000_restricao_temporaria`              | `restrictionUntil`, `restrictionSignal`, `restrictionSource` e `restrictionType` em `session_guardrail` |
| `20260926175800_baileys_disconnect_details`        | `lastErrorDetails` em `wa_sessions`                                                                     |
| `20260927013000_link_conexao_qr`                   | tabela `wa_connect_links`; `lastMeJid` em `wa_sessions`                                                 |
| `20260927100000_proxy_sugestao`                    | `releasedSessionName` e `releasedAt` em `session_proxy_assignments`                                     |
| `20260927124000_session_lease_fencing`             | `leaseOwner`, `leaseUntil` e `authEpoch` em `wa_sessions`                                               |
| `20260929053000_campaign_schedule_epoch`           | `scheduleEpoch` em `campaigns`                                                                          |
| `20260930163000_pending_message_acks`              | tabela `wa_pending_message_acks`                                                                        |

Voltar a versão do gateway depois desse deploy:

- O gateway anterior trata chave de API restrita como ADMIN (D-055). Revogar as chaves restritas antes de voltar a versão.
- As migrations não se desfazem (forward-only). A versão anterior ignora a lease por sessão (P-056); manter o stop-first.
- Repetir as [Conferências antes do deploy](#conferências-antes-do-deploy) antes de voltar ao BullMQ 5 (D-043).
- Com `GUARDRAIL_ENFORCE=true`, a versão anterior não lê `wa_message_reactions` (D-028): as reações recebidas entre o deploy e a volta deixam o reply-rate de 7 dias subestimado até saírem da janela. Nesse período, não chamar `GET /api/guardrail/{sessao}`, que aplica a transição; se alguma sessão estiver perto do corte, baixar `quarantineMult` e `throttleMult` com `PATCH /api/guardrail/config` ou desligar o enforce por 7 dias.

## Não verificado

Afirmações dos documentos antigos sobre produção que o código não confirma.

| Item                      | O que os documentos antigos diziam                                                                                                                                                                                     | Para verificar                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit em produção        | `768fb26` desde 15/09/2026                                                                                                                                                                                             | histórico de deploys de cada app no Dokploy; ou `GET /api/proxies/suggestion` sem chave na API de produção: 404 indica código anterior a 27/09/2026, 401 indica código mais novo |
| Frota                     | 100% Baileys desde 23/09/2026 (dono)                                                                                                                                                                                   | `GET /api/sessions` com chave Completa, contando o campo `engine`                                                                                                                |
| Enforce do guard-rail     | `GUARDRAIL_ENFORCE=true` lido no Environment do servidor Dokploy anterior em 13/08/2026 (ligado pelo dono nessa data ou antes) e no servidor atual em 07/09/2026; não reconferido depois. O padrão no código é `false` | ler a variável no Environment do gateway no Dokploy                                                                                                                              |
| Guarda de proxy           | `WA_REQUIRE_PROXY` ausente no Dokploy atual em 07/09/2026; o padrão no código é `false`                                                                                                                                | ler a variável no Environment do gateway                                                                                                                                         |
| Storage de mídia          | MinIO community no próprio servidor, com a API pública (registro do B-006, 23/09/2026); o `apps/gateway/env.production.example` sugere Cloudflare R2                                                                   | ler para qual provedor aponta `S3_ENDPOINT` no Environment do gateway (diagnóstico B-007)                                                                                        |
| Auto-deploy desligado     | desligado em 25/09/2026 (D-027), nunca conferido ao vivo                                                                                                                                                               | configuração de cada aplicação no Dokploy                                                                                                                                        |
| Comportamento do deploy   | Update Config vazio aplica start-first (código do Dokploy v0.30.2, D-020); versão do Dokploy de produção não conferida                                                                                                 | `docker service inspect` do gateway ([Conferências antes do deploy](#conferências-antes-do-deploy))                                                                              |
| Backup                    | inexistente em 23/09/2026                                                                                                                                                                                              | Database Backups do PostgreSQL no Dokploy                                                                                                                                        |
| Versões da infraestrutura | Traefik, Dokploy, PostgreSQL (18.6 esperado), Redis e MinIO community nunca lidos ao vivo                                                                                                                              | [Comandos do diagnóstico B-007](#comandos-do-diagnóstico-b-007)                                                                                                                  |
| Aceites com chip          | teste do encaminhar, link de conexão por QR, QR esgotado, canário do Baileys e conferência no Safari nunca registrados                                                                                                 | Fase 4 do [PLANO](PLANO.md#fases-pendentes), depois do deploy                                                                                                                    |
| Domínios                  | painel em `conexozenvo.com`, API em `api.conexozenvo.com`; o mesmo servidor responde em `api.conexozenvo.cloud` (dono, 31/08/2026)                                                                                     | o código não define domínio; conferir os domínios das aplicações no Dokploy                                                                                                      |
| Node n8n publicado        | `n8n-nodes-conexozenvo-gateway` no npm; versão não verificada neste repositório                                                                                                                                        | `npm view n8n-nodes-conexozenvo-gateway version`                                                                                                                                 |
| Chave exposta             | rotação de uma chave de API exposta em conversa, pedida em 16/08/2026, sem registro de conclusão                                                                                                                       | conferir na tela API keys do painel se a chave antiga foi revogada                                                                                                               |
