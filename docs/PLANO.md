# Plano de trabalho

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para o dono e para quem for mexer no código. Responde três perguntas: o que já foi entregue, o que falta e em que ordem fazer, e o que foi decidido não fazer. O estado do dia (o que está em produção, o que depende do dono agora) fica em [STATUS.md](STATUS.md).

Os números `P-xxx` (pendência) e `B-xxx` (bloqueio que só o dono resolve) aparecem em comentários do código. Eles não mudam de número. Toda pendência, aberta ou fechada, está neste arquivo.

## Fases concluídas

Registro das entregas, uma linha por entrega. A coluna Etapa usa os nomes que o código cita em comentários:

- `W1` a `W8`: ondas de trabalho no motor whatsapp-web.js, em 12 e 13/08/2026.
- `E1` a `E32`: etapas do roteiro executado de 25/09/2026 a 01/12/2026, uma por conversa. A `E29` foi a A5 (deploy por imagem pronta), que não entrou na `main` (ver [Fase 6](#fase-6-p-109-a5-deploy-por-imagem-pronta)).

A coluna Produção diz se a entrega consta como publicada. "Aguarda deploy" quer dizer que o código está na `main`, mas o último deploy documentado (commit `768fb26`, 15/09/2026) é anterior a ele.

| Data                    | Etapa     | Entrega                                                                                                                                                                                                | Referências                                                     | Produção                                   |
| ----------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------ |
| 03/07/2026              | —         | Download dos bytes da mídia recebida pelo gateway (`GET /api/sessions/{sessao}/messages/{msgId}/media`, contrato CP-149); último item de código da auditoria de 07/2026                                | —                                                               | sim, documentado                           |
| 10/07/2026              | —         | Documentação viva inicial e produção destravada (ondas M0 e M1 do processo anterior)                                                                                                                   | —                                                               | sim, documentado                           |
| 11/07/2026              | —         | Escolha de proxy livre na criação de sessão (`GET /api/proxies/available`)                                                                                                                             | D-008                                                           | sim, documentado                           |
| 19/07/2026              | —         | Rotação de refresh token no login do painel                                                                                                                                                            | D-009                                                           | sim, documentado                           |
| 21/07/2026              | —         | Estabilidade de sessão, primeira parte: mutex no Baileys, credenciais limpas no logout, `POST /api/sessions/{sessao}/new-qr`                                                                           | P-001 (parte)                                                   | sim, documentado                           |
| 22/07/2026              | —         | Fingerprint por sessão, log de conexão sem proxy e guarda `WA_REQUIRE_PROXY` (padrão `false`)                                                                                                          | B-001                                                           | sim, documentado                           |
| 12/08/2026 a 13/08/2026 | W1 a W8   | Motor whatsapp-web.js: reconexão, mídia no S3, ciclo de vida, paridade de métodos com o Baileys, reações, menções, localização, enquete, perfil, administração de grupo, backfill e busca de mensagens | P-007 a P-010, P-011 (parte)                                    | sim, documentado                           |
| 14/08/2026              | —         | whatsapp-web.js estável: build do WhatsApp Web fixada com patch, página sem travar, volume do perfil montado, teto de mídia                                                                            | B-002, P-014 a P-017                                            | sim, documentado                           |
| 16/08/2026              | —         | Fim do alerta repetido de status, watchdog de sincronização do wwebjs e atualização de dependências                                                                                                    | P-019, P-020, D-015, D-016                                      | sim, documentado                           |
| 18/08/2026              | —         | Guard-rail com enforce ligado e qualidade no CI: fronteiras, testes de domínio, cobertura (ondas M2 e M3)                                                                                              | D-017, D-018, P-004                                             | sim, documentado                           |
| 31/08/2026              | —         | Produção no servidor Dokploy atual e envio Baileys sem consulta de existência do número                                                                                                                | —                                                               | sim, documentado                           |
| 09/09/2026              | —         | Primeira rodada de correções da auditoria de 09/2026, teto no `initialize` do wwebjs, logs sem erro escondido, shutdown do Baileys sem gravar `STOPPED`                                                | P-025, P-030 a P-032, P-041 a P-043                             | sim, documentado                           |
| 15/09/2026              | —         | Caixa única de triagem (`/atendimento`, `/api/inbox/*`)                                                                                                                                                | —                                                               | sim, último deploy documentado (`768fb26`) |
| 23/09/2026              | —         | Frota passa a 100% Baileys (informado pelo dono) e análise de atualizações abre B-004 a B-007                                                                                                          | D-021                                                           | não se aplica                              |
| 25/09/2026              | E1        | Reconciliação documental e decisões de stop-first e das duas engines                                                                                                                                   | P-063, D-020 a D-022                                            | não se aplica                              |
| 25/09/2026              | E2 a E4   | Guardas de build e imagem no CI, patches de segurança, checagem diária de advisories, borda pela rota resolvida, egress com `net.BlockList`                                                            | P-053 a P-055, P-065, P-070, P-071, D-023 a D-026               | aguarda deploy                             |
| 25/09/2026              | —         | Deploy manual nos dois apps; merge na `main` não publica nada                                                                                                                                          | D-027                                                           | não se aplica                              |
| 25/09/2026 a 26/09/2026 | E22 a E25 | Conversas fiéis ao WhatsApp Web: conteúdo de todos os tipos, reações, balões e mídia no painel, tiques, encaminhar (API e painel)                                                                      | P-066 a P-068, P-072, P-074, P-076, P-077, D-028 a D-031        | aguarda deploy                             |
| 26/09/2026              | E5 e E6   | wwebjs pronto para canário e perfil leve de memória                                                                                                                                                    | P-059, P-060, P-073, D-032, D-033                               | aguarda deploy                             |
| 26/09/2026              | E7 a E12  | Baileys: recebidas durante queda, sinais de restrição pausam envios, matriz por código de desconexão, mídia com teto de tempo, patch da rc14, pairing com guarda                                       | P-047 a P-052, P-075, D-022, D-034 a D-036                      | aguarda deploy                             |
| 27/09/2026              | E27       | Link público de conexão por QR e filtro da tela de Sessões                                                                                                                                             | P-086, P-089, D-037                                             | aguarda deploy                             |
| 27/09/2026              | E26       | Sugestão do proxy da sessão apagada ao recriar com o mesmo nome                                                                                                                                        | P-084, D-038                                                    | aguarda deploy                             |
| 27/09/2026 a 29/09/2026 | E13 a E15 | Lease e fencing por sessão, campanhas sem rajada ao retomar, afinidade de proxy                                                                                                                        | P-056 a P-058, P-096, P-097, D-039 a D-041                      | aguarda deploy                             |
| 29/09/2026              | E16 a E19 | Manutenção de versões: pins, BullMQ 6, Nest 12 no runtime, Vitest 5                                                                                                                                    | P-062, D-042 a D-045                                            | aguarda deploy                             |
| 29/09/2026              | E20       | Métricas de produto: novas relações em 30 dias, cota informativa em `/contacts/check`, inventário pessoal × Business, A/B de leads                                                                     | P-061 (parte), P-064 (parte), D-046                             | aguarda deploy                             |
| 30/09/2026 a 04/10/2026 | E21       | Triagem do backlog: reply-rate por identidade, QR esgotado, ACK durável, tipos de contrato, purge de refresh tokens, testes de domínio, correções de dependências                                      | P-005, P-013, P-018, P-078, P-091, P-103 a P-105, D-047 a D-050 | aguarda deploy                             |
| 11/10/2026              | E28       | Proxies em lote e uso visível nos seletores                                                                                                                                                            | P-107, D-051                                                    | aguarda deploy                             |
| 07/11/2026              | E30       | Renomear sessão sem excluir e recriar (`PATCH /api/sessions/{sessao}`)                                                                                                                                 | P-110, D-053                                                    | aguarda deploy                             |
| 07/11/2026              | E30b      | Ordenar a tabela de Sessões pelo cabeçalho                                                                                                                                                             | P-111                                                           | aguarda deploy                             |
| 01/12/2026              | E31       | Atualização geral de versões (Nest 12.6.3, Prisma 7.10.1, BullMQ 6.7.10, whatsapp-web.js 1.34.8, Node 26.13.1 nas imagens e no CI)                                                                     | P-112, D-054                                                    | aguarda deploy                             |
| 01/12/2026              | —         | Guia para agentes de IA (`docs/ia/`)                                                                                                                                                                   | —                                                               | não se aplica                              |
| 01/12/2026              | E32       | Chave de API com escopo e presets (Atendimento / IA, Somente leitura, Completo)                                                                                                                        | P-121, D-055                                                    | aguarda deploy                             |

### Índice de pendências fechadas

Uma linha por pendência ou bloqueio fechado. Serve para achar o número citado no código. O porquê de cada solução está na decisão citada, em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md).

| Número | O que era                                                                                   | Fechada em | Situação                                                                                       |
| ------ | ------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| B-002  | Build do WhatsApp Web que esconde o telefone dos participantes; fixada com patch e validada | 14/08/2026 | em produção, documentado                                                                       |
| P-004  | Arquivos de runtime no lint e no Prettier; `format:check` no CI                             | 18/08/2026 | em produção, documentado                                                                       |
| P-005  | Purge de refresh tokens expirados (D-050)                                                   | 30/09/2026 | aguarda deploy                                                                                 |
| P-007  | Revalidar e fixar `WWEBJS_WEB_VERSION`                                                      | 14/08/2026 | em produção, documentado                                                                       |
| P-008  | Mídia do wwebjs no S3 e engine real no envelope do webhook                                  | 12/08/2026 | em produção, documentado                                                                       |
| P-009  | Ciclo de vida do wwebjs: limpar o perfil no logout, `new-qr` e exclusão                     | 12/08/2026 | em produção, documentado                                                                       |
| P-010  | Métodos do wwebjs que respondiam 501; paridade com o Baileys                                | 12/08/2026 | em produção, documentado                                                                       |
| P-013  | `mentions` e `SendReactionRequest` em `packages/contracts`                                  | 30/09/2026 | aguarda deploy                                                                                 |
| P-014  | Página do WhatsApp Web travando chamadas por 240 s                                          | 14/08/2026 | em produção, documentado                                                                       |
| P-015  | QR exigido a cada troca de container no wwebjs (volume ausente)                             | 14/08/2026 | em produção, documentado                                                                       |
| P-016  | Envio no wwebjs pendurado com a página travada                                              | 14/08/2026 | em produção, documentado                                                                       |
| P-017  | Mídia pesada derrubando o renderer do wwebjs                                                | 14/08/2026 | em produção, documentado                                                                       |
| P-018  | QR inicial esgotado deixa a sessão em `STOPPED` (D-048)                                     | 30/09/2026 | aguarda deploy e aceite ([Fase 4](#fase-4-aceites-e-canários-em-produção))                     |
| P-019  | Watchdog de sincronização do wwebjs                                                         | 16/08/2026 | em produção, documentado                                                                       |
| P-020  | Alerta repetido de `session.status` sem mudança (D-015)                                     | 16/08/2026 | em produção, documentado                                                                       |
| P-021  | Majors de dependências adiados (D-016)                                                      | 29/09/2026 | substituída pela P-062                                                                         |
| P-025  | `initialize()` do wwebjs sem teto prendendo o ciclo de vida                                 | 09/09/2026 | em produção, documentado                                                                       |
| P-030  | Semântica do guard-rail: cooldown, mediana zero, Nmin, transição atômica                    | 09/09/2026 | em produção, documentado                                                                       |
| P-031  | Egress e SSRF em webhook, campanha e media-url; download com teto                           | 09/09/2026 | em produção, documentado; limite conhecido: rebinding de DNS                                   |
| P-032  | Segredos e pairing code fora dos logs                                                       | 09/09/2026 | em produção, documentado                                                                       |
| P-041  | Log de requisição com `statusCode` nulo                                                     | 09/09/2026 | em produção, documentado                                                                       |
| P-042  | Erros escondidos nos logs (catch mudo, `console.*`, erro vazio)                             | 09/09/2026 | em produção, documentado                                                                       |
| P-043  | Baileys gravando `STOPPED` no shutdown                                                      | 09/09/2026 | em produção, documentado                                                                       |
| P-047  | Mensagens recebidas durante queda ou deploy descartadas no Baileys                          | 26/09/2026 | aguarda deploy                                                                                 |
| P-048  | Sinais nativos de restrição do Baileys pausam os envios (D-022)                             | 26/09/2026 | aguarda deploy                                                                                 |
| P-049  | Tratamento por código de desconexão e versão do protocolo                                   | 26/09/2026 | aguarda deploy                                                                                 |
| P-050  | Download de mídia recebida com teto de tempo e o mesmo proxy                                | 26/09/2026 | aguarda deploy                                                                                 |
| P-051  | Patch mínimo da rc14 (`Curve.verify`, `domainType`, stream de mídia)                        | 26/09/2026 | aguarda deploy                                                                                 |
| P-052  | Pairing com guarda, LID do roster, medição de caches                                        | 26/09/2026 | aguarda deploy                                                                                 |
| P-053  | Rate-limit, log e auditoria decidindo por `req.url` (D-025)                                 | 25/09/2026 | aguarda deploy                                                                                 |
| P-054  | Patches de segurança sem major e checagem diária de advisories (D-023)                      | 25/09/2026 | aguarda deploy                                                                                 |
| P-055  | Guardas de build e build das imagens no CI                                                  | 25/09/2026 | aguarda deploy                                                                                 |
| P-056  | Exclusividade de sessão entre processos: lease e fencing (D-039)                            | 27/09/2026 | aguarda deploy                                                                                 |
| P-057  | Campanhas sem rajada ao retomar e sem `FAILED` no boot (D-040)                              | 29/09/2026 | aguarda deploy                                                                                 |
| P-058  | Afinidade de proxy por conta e recusa de saída direta (D-041)                               | 29/09/2026 | aguarda deploy                                                                                 |
| P-059  | wwebjs pronto para canário: patch, override de build por sessão, estados terminais (D-032)  | 26/09/2026 | aguarda deploy; canário na [Fase 18](#fase-18-p-115-motor-wwebjs-sob-demanda)                  |
| P-060  | wwebjs com perfil leve de memória (D-033)                                                   | 26/09/2026 | aguarda deploy; canário na [Fase 18](#fase-18-p-115-motor-wwebjs-sob-demanda)                  |
| P-062  | Atualizações de 29/09/2026: pins, BullMQ 6, Nest 12, Vitest 5 (D-042 a D-045)               | 29/09/2026 | aguarda deploy; resíduos movidos para P-114 e P-116 em 30/11/2026                              |
| P-063  | Reconciliação documental de 25/09/2026                                                      | 25/09/2026 | resíduos levados para P-050, P-052, P-059 e P-062                                              |
| P-065  | Bypass do egress por IPv6 v4-mapeado em hexadecimal (D-026)                                 | 25/09/2026 | aguarda deploy                                                                                 |
| P-066  | Conteúdo fiel das mensagens e reações em tabela própria (D-028)                             | 25/09/2026 | aguarda deploy                                                                                 |
| P-067  | Balões e mídia no painel                                                                    | 25/09/2026 | aguarda deploy; conferência no Safari na [Fase 4](#fase-4-aceites-e-canários-em-produção)      |
| P-068  | Encaminhar mensagem, API e painel (D-030, D-031)                                            | 26/09/2026 | aguarda deploy; teste com chip na P-083                                                        |
| P-070  | Fotos de grupo e de perfil por URL sem política de egress                                   | 25/09/2026 | aguarda deploy                                                                                 |
| P-071  | Alvo em forma absoluta com `?` ou `#` antes do caminho                                      | 25/09/2026 | aguarda deploy                                                                                 |
| P-072  | Tiques de entrega e leitura no painel                                                       | 25/09/2026 | aguarda deploy                                                                                 |
| P-073  | Teste instável do wwebjs no CI                                                              | 26/09/2026 | não se aplica (teste)                                                                          |
| P-074  | Remetente de mensagem de grupo gravado como o próprio grupo (D-029)                         | 25/09/2026 | aguarda deploy                                                                                 |
| P-075  | Reupload de mídia expirada no Baileys                                                       | 26/09/2026 | aguarda deploy                                                                                 |
| P-076  | Download de mídia com nome fora do Latin-1 respondendo 500                                  | 25/09/2026 | aguarda deploy                                                                                 |
| P-077  | Ecos de localização e enquete sem o conteúdo completo                                       | 26/09/2026 | aguarda deploy                                                                                 |
| P-078  | ACK que chega antes da mensagem ser gravada (D-049)                                         | 30/09/2026 | aguarda deploy                                                                                 |
| P-084  | Sugerir o proxy da sessão apagada (D-038)                                                   | 27/09/2026 | aguarda deploy                                                                                 |
| P-086  | Link público de conexão por QR (D-037)                                                      | 27/09/2026 | aguarda deploy e aceite com chip ([Fase 4](#fase-4-aceites-e-canários-em-produção))            |
| P-089  | Filtro da tela de Sessões por nome, status e número                                         | 27/09/2026 | aguarda deploy                                                                                 |
| P-091  | Link expirado com QR esgotado (resolvida pela P-018)                                        | 30/09/2026 | aguarda deploy                                                                                 |
| P-096  | `new-qr` do wwebjs purgando o perfil antes de o stop terminar                               | 27/09/2026 | aguarda deploy                                                                                 |
| P-097  | `GET` e `PUT` do proxy da sessão por ID ou nome                                             | 29/09/2026 | aguarda deploy; conferir atribuições no deploy ([Fase 3](#fase-3-b-004-deploy-manual-da-main)) |
| P-103  | Reply-rate atribuindo reação à conversa errada (D-047)                                      | 30/09/2026 | aguarda deploy                                                                                 |
| P-104  | Bootstrap do guard-rail e retorno efetivo da avaliação                                      | 01/10/2026 | aguarda deploy                                                                                 |
| P-105  | Advisory da biblioteca sharp e libvips                                                      | 02/10/2026 | aguarda deploy                                                                                 |
| P-107  | Proxies em lote e uso visível nos seletores (D-051)                                         | 11/10/2026 | aguarda deploy                                                                                 |
| P-110  | Renomear sessão (D-053)                                                                     | 07/11/2026 | aguarda deploy                                                                                 |
| P-111  | Ordenar a tabela de Sessões                                                                 | 07/11/2026 | aguarda deploy                                                                                 |
| P-121  | Chave de API com escopo (D-055)                                                             | 01/12/2026 | aguarda deploy                                                                                 |

### Citados no código sem registro

O comando abaixo, rodado na raiz do repositório em 02/12/2026, lista os números `P-xxx` citados no código:

```bash
grep -rhoE "P-[0-9]{3}" apps packages scripts .github | sort -u
```

Todos os números da saída estão neste arquivo, menos um:

| Número | Onde aparece                                                                                                                                    | O que é                                                                                                                                                                                                       |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-149  | `apps/gateway/src/infra/storage/media-storage.service.ts`, `messaging/domain/message.repository.ts`, `packages/contracts/src/index.ts` e outros | Não é pendência. O comando casa o trecho final de `CP-149`, código do contrato com um consumidor externo para o download dos bytes da mídia recebida (entregue em 03/07/2026, primeira linha da tabela acima) |

## Fases pendentes

Cada fase tem um número pela ordem recomendada de execução. As Fases 1 a 4 dependem do dono. As fases de código podem andar em paralelo a elas, mas só chegam à produção por um deploy manual ([Fase 3](#fase-3-b-004-deploy-manual-da-main)). Os passos de deploy, comandos e variáveis de ambiente ficam em [MANUTENCAO.md](MANUTENCAO.md); o contrato da API fica em [INTEGRACAO.md](INTEGRACAO.md).

### Fase 1 B-005 Backup com restauração testada

- **O que é:** backup automático do PostgreSQL de produção para um destino fora do servidor, mais uma restauração testada. No processo anterior era a onda A1.
- **Por que importa:** as credenciais e chaves Signal de todas as sessões Baileys vivem só no PostgreSQL (`wa_sessions`, `wa_auth_keys`). Perder o disco ou o servidor obriga a parear a frota inteira de novo por QR. Repareamento em massa é padrão de risco para as contas.
- **Pronto:** nada. O último registro (23/09/2026) diz que a produção não tem backup. Não verificado ao vivo.
- **Falta:**
  - [ ] Backup diário do PostgreSQL, cifrado, para um destino S3 fora do servidor, com aviso de sucesso e de falha. Um MinIO no mesmo servidor não protege contra a perda dele.
  - [ ] Restaurar num banco descartável, sem subir um gateway em cima das credenciais restauradas (subir abriria conexões reais duplicadas).
  - [ ] Comparar contagens de linhas entre origem e cópia e medir o tempo da restauração.
  - [ ] Combinar a frequência do teste de restauração; ele nunca foi feito.
- **Evidência no código:** não há rotina de backup no repositório; o tema é configuração do servidor.
- **Depende de:** B-005 (dono).
- **Pronto quando:** existe backup diário fora do servidor e uma restauração registrada com data e contagens iguais.

### Fase 2 B-007 B-006 Diagnóstico e atualização da infraestrutura

- **O que é:** levantar, sem alterar nada, as versões e configurações reais da produção, e então atualizar o que tem advisory aberto.
- **Por que importa:** a checagem diária de advisories (`advisories.yml`) segue vermelha só pela infraestrutura. Em 01/12/2026 eram 75 pendências: Dokploy com 30 critical e 28 high (corrigidos a partir da versão 0.31.1) e Traefik com 17 high (faixa até a v3.7.19). Segundo o registro do B-006 (23/09/2026), o storage de produção é um MinIO da edição community, arquivada, com a CVE-2026-41145 (escrita de objeto sem assinatura conhecendo a access key) e sem versão corrigida. Não verificado ao vivo: o código só lê `S3_ENDPOINT`, e o `apps/gateway/env.production.example` sugere Cloudflare R2.
- **Pronto:** o código e o lockfile estão sem pendência na checagem desde 01/12/2026 (D-054). Dev e CI já usam `pgsty/minio:RELEASE.2026-08-04T00-00-00Z`.
- **Falta:**
  - [ ] Diagnóstico somente leitura (B-007), com a lista de comandos em [STATUS.md](STATUS.md#o-que-depende-do-dono).
  - [ ] Atualizar o Traefik para a v3.7.20 ou mais nova e o Dokploy para a 0.31.1 ou mais nova, ou registrar o reconhecimento das pendências em `scripts/checar-advisories.config.json` com motivo e prazo.
  - [ ] Trocar a imagem do MinIO de produção (B-006) e fechar o console da porta 9001, sem tirar o domínio público da API: a `mediaUrl` vai nos webhooks e é assinada contra `S3_ENDPOINT` (`MediaStorage.presignedGetUrl`), então esse endereço precisa ser alcançável por quem a recebe.
  - [ ] Ligar o AOF do Redis de produção, se o diagnóstico mostrar desligado. No Dokploy, o Custom Command substitui o comando padrão, que é o que passa a senha. Ele precisa ser a linha completa `redis-server --requirepass <senha> --appendonly yes --appendfsync everysec`, nunca só a opção nova.
  - [ ] Ao subir o PostgreSQL de produção para 18.7 (dev e CI já estão): REINDEX dos índices afetados e backup completo novo, conforme as notas de versão 18.7 do PostgreSQL.
- **Evidência no código:** `scripts/checar-advisories.mjs` e `scripts/checar-advisories.config.json` (entradas de infraestrutura); `docker-compose.yml` fixa as versões de dev.
- **Depende de:** B-007 e B-006 (dono). A troca do MinIO pede snapshot do volume antes.
- **Pronto quando:** a checagem diária volta a ficar verde, ou cada pendência de infraestrutura tem reconhecimento com prazo.

### Fase 3 B-004 Deploy manual da main

- **O que é:** publicar em produção tudo o que entrou na `main` depois do último deploy documentado (`768fb26`, 15/09/2026): os PRs #5 a #51, menos o #46, que foi fechado sem merge.
- **Por que importa:** as entregas de 25/09/2026 a 01/12/2026 só existem no código. Os documentos antigos planejavam um deploy por onda (deploys A a G e W); como a `main` já contém todas, o próximo deploy leva tudo de uma vez.
- **Pronto:** o CI prova o build das duas imagens e os smokes (`ci.yml`, job `imagens`). As 10 migrations pendentes são aditivas; a lista está em [STATUS.md](STATUS.md#produção-e-código).
- **Falta:**
  - [ ] Backup feito ([Fase 1](#fase-1-b-005-backup-com-restauração-testada)).
  - [ ] Stop-first configurado no gateway (B-004). Sem ele, o Dokploy sobe o container novo antes de parar o antigo e as mesmas contas abrem duas vezes. A versão anterior ignora a lease da P-056, então só o stop-first evita dois processos na mesma sessão.
  - [ ] Trocar `senderJid` por `chatJid` nos fluxos n8n que tratam mensagens de grupo (D-029: `senderJid` passa a ser o participante).
  - [ ] Medir a fila de campanhas (`wait` e `delayed`) antes e depois (P-099).
  - [ ] Antes do deploy e antes de qualquer volta de versão, no Redis de produção: repeat vazio, flag `paused` ausente em `meta` e lista `:paused` vazia nas duas filas (`campaigns` e `webhooks`). O deploy sobe o BullMQ de 5.81.4 (lockfile do `768fb26`) para 6.7.10; com qualquer valor diferente de zero, adiar e investigar, sem apagar chaves (D-043). Comandos em [STATUS.md](STATUS.md#o-que-depende-do-dono).
  - [ ] Deploy do gateway, conferência do boot e da saúde, e só então deploy do painel.
  - [ ] Com `GUARDRAIL_ENFORCE=true`, recalcular o reply-rate de 7 dias de cada sessão (`GET /api/observability/reply-rate/{sessao}?window=7`, que só mede) ou esperar 24 h antes de confiar no primeiro veredito do guard-rail: snapshots anteriores à D-047 podem ficar na mediana por 24 h.
  - [ ] Conferir as atribuições de proxy pelo ID da sessão (P-097).
  - [ ] Registrar em [STATUS.md](STATUS.md) o commit no ar e a data.
- **P-099 Backlog legado de campanha no primeiro deploy:** a versão anterior reenfileirava jobs `PAUSED` a cada 30 s. A versão nova os descarta numa passagem, sem envio, mas cada job antigo ocupa um slot do limitador global de 8 s. Se o volume atrasar campanhas ativas, definir limpeza seletiva que preserve os jobs da época zero de campanhas `RUNNING`. Não drenar a fila inteira.
- **Evidência no código:** `apps/gateway/docker-entrypoint.sh` roda `prisma migrate deploy` no boot; `apps/gateway/src/main.ts` loga `Runtime: Node ...` no boot.
- **Depende de:** B-004 e B-005. B-007 antes é recomendado.
- **Pronto quando:** uma rota nova da `main` (por exemplo `GET /api/proxies/suggestion`) responde 401 sem credencial em vez de 404, o painel novo está no ar e o STATUS registra o commit publicado.

### Fase 4 Aceites e canários em produção

- **O que é:** os testes com chip e conta reais que os documentos antigos deixaram para depois do deploy e que nunca foram registrados.
- **Por que importa:** os testes automáticos usam engine e socket falsos. O comportamento com o WhatsApp real (selos, pareamento, limites do servidor) só se prova com chip. Não existe homologação: o teste é na frota de produção, com chip de teste.
- **Pronto:** os roteiros existiam nos documentos antigos; o essencial está nesta lista.
- **Falta:**
  - [ ] **P-083 Teste do encaminhar com chip:** o selo "Encaminhada" e "Encaminhada com frequência" no aparelho de quem recebe, nas duas engines; se o encaminhar do WhatsApp Web gera eco e aceita destino sem conversa; `rawData.isViewOnce` e `isLive` na mensagem recebida do wwebjs. Resíduos aceitos: dois encaminhamentos seguidos da mesma mensagem ao mesmo destino, sem eco do primeiro, podem trocar a chave; teto de 30 s seguido de nova tentativa antes do eco tardio pode duplicar; a retenção reescreve `raw = NULL` de toda recebida aos 7 dias (observar WAL e autovacuum).
  - [ ] Aceite do link público de conexão por QR com chip (P-086, D-037): gerar o link, conectar de outro aparelho, conferir que expira ao conectar.
  - [ ] Aceite do QR esgotado (P-018, D-048): sessão nova sem leitura do QR para em `STOPPED` e não volta no boot.
  - [ ] Canário do Baileys com as mudanças de 26/09/2026 (P-047 a P-052): observar 48 h os códigos 403, 405 e 440 nos logs, mensagens recebidas durante o deploy chegando ao webhook, medidas de cache da P-052, mídia saindo pelo IP do proxy (P-050). Os itens upstream do Baileys que a P-051 deixou de fora só entram se o canário reproduzir o problema: #2789 só depois de reprodução, #2765 só se o pareamento falhar, #2781 só com `smax-invalid` 479.
  - [ ] Pareamento Baileys novo por QR e por código de pareamento com chip de teste (B-007).
  - [ ] Conferir o painel no Safari: áudio Ogg/Opus, imagem, vídeo, botão Baixar (P-067).
  - [ ] **P-061 A/B de leads com grupo real:** a comparação Baileys × wwebjs foi entregue com transporte falso (E20, D-046); falta rodar num grupo real, inclusive um grupo em modo LID sem ser admin.
  - [ ] **P-101 Evidência de conta pessoal ou Business:** validar com chip de teste os marcadores que o inventário usa e achar uma fonte negativa inequívoca para conta pessoal antes de ampliar a inferência. Não consultar `getBusinessProfile` pela rede só para inventariar.
  - [ ] Ligar `WA_REQUIRE_PROXY=true` (B-001) depois do deploy, com proxy residencial atribuído a cada sessão.
  - [ ] Observar o shutdown do gateway no deploy (P-100).
- **Depende de:** [Fase 3](#fase-3-b-004-deploy-manual-da-main); B-001, B-003 e B-007 (dono).
- **Pronto quando:** cada item tem resultado registrado com data.

### Fase 5 P-125 P-126 P-122 P-108 Chave restrita e respostas 500 indevidas

- **O que é:** fechar o que a revisão da chave com escopo (PR #51) achou antes que uma chave "Atendimento / IA" seja usada em produção, e corrigir respostas 500 que deveriam ser 400.
- **Por que importa:** a chave "Atendimento / IA" é a recomendada para agentes de IA. Hoje ela consegue abrir conversa nova sem passar pela quarentena de primeiro contato e enviar para grupo, canal e status.
- **Falta:**
  - [ ] **P-125 Cold declarado pelo cliente:** `POST .../messages/text`, `.../media` e `.../media-url` aceitam `cold` do corpo; com `cold:false` o envio pula o gate G5 (`assertColdAllowed`). Para chave restrita, derivar o cold no servidor como o encaminhar já faz (destino sem conversa recebida é cold). A chave Completa, usada pelo node n8n, não muda. Exige teste e2e de efeito.
  - [ ] **P-126 Destino com `@`:** `toJid` passa adiante qualquer `to` com `@`, então `@g.us`, `@newsletter` e `status@broadcast` saem pelos envios. Para chave restrita, aceitar só destino 1:1 (`@s.whatsapp.net`, `@lid` ou número), com 400 claro.
  - [ ] **P-122 Presença e leitura respondem 500 fora de `WORKING`:** `SessionNotWorkingError` e `LeaseLostError` estendem `Error`; os envios convertem em 400, mas `POST .../presence` e `POST .../messages/{msgId}/read` não, e o filtro global devolve 500. Mapear para o mesmo 400 dos envios (ou 409 na posse perdida), com e2e. Achado em leitura de código, sem reprodução HTTP.
  - [ ] **P-108 `proxyId` com byte NUL:** `PUT /api/sessions/{sessao}/proxy` com `proxyId` igual a `\u0000` dá 500 (erro 22021 do PostgreSQL) e o `POST /api/sessions` devolve 400 com a mensagem crua do banco. Aplicar nos dois schemas o formato de ID do lote da E28 (`^[0-9A-Za-z_-]{1,64}$`).
- **Evidência no código:** `coldField` opcional em `apps/gateway/src/modules/messaging/interface/messages.controller.ts`; `toJid` em `sessions/infrastructure/baileys/baileys.engine.ts`; `SessionNotWorkingError` em `sessions/application/session-manager.service.ts`; `proxyId: z.string().min(1)` em `sessions/interface/dto.ts` e `proxies/interface/dto.ts`.
- **Depende de:** nada. Se ficar pronta antes da Fase 3, o deploy já a leva.
- **Pronto quando:** e2e provam que a chave restrita não pula o G5 nem envia para grupo, e que as três rotas devolvem 400.

### Fase 6 P-109 A5 Deploy por imagem pronta

- **O que é:** trocar o build no servidor por imagem montada uma vez no CI, publicada no GHCR e promovida por etiqueta (`producao`, `producao-anterior`). No processo anterior chamava-se A5 e virou a etapa E29 e a decisão D-052.
- **Por que importa:** hoje o Dokploy monta a imagem a partir do Dockerfile no próprio servidor a cada deploy. Voltar de versão exige novo build. A imagem que vai para produção não é a que o CI testou: o servidor monta outra a partir do mesmo Dockerfile.
- **Pronto:** o trabalho existe só na branch `feature/adocao-a5-deploy` (commit `461253a`, 27/10/2026): job `imagens` com envio `sha-` no push da `main` e portão `ci-completo` em `ci.yml`, workflows novos `deploy-production.yml` (promoção) e `limpeza-ghcr.yml` (guarda as 11 imagens mais novas). O PR #46 foi aberto em 27/10/2026 e fechado sem merge em 24/11/2026; o motivo não está registrado. A D-052 está reservada para esta fase e não existe na `main`.
- **Falta:**
  - [ ] Decisão do dono de retomar a A5.
  - [ ] Refazer a branch sobre a `main` atual. Ela nasceu do commit `c937a60` (PR #45) e não tem os PRs #47 a #51; o `ci.yml` dela tem versões e pins anteriores à E31.
  - [ ] **B-008 Configuração no GitHub e no Dokploy** (dono): criar a variável de repositório `VITE_API_URL` com o mesmo valor do Build Time Argument atual do painel; dar ao repositório acesso Admin a cada pacote do GHCR; rodar a limpeza à mão sem apagar e conferir a lista; fazer a primeira promoção; trocar cada aplicação do Dokploy para imagem Docker com a etiqueta `producao`, mantendo no gateway o volume, 1 réplica e o stop-first.
  - [ ] Ligar o agendamento semanal da limpeza depois da conferência.
  - [ ] Retry com espera do banco no `docker-entrypoint.sh` (hoje `set -e` derruba o container se o PostgreSQL demorar no `migrate deploy`).
  - [ ] Auditar o shutdown: workers BullMQ, engines e o tempo de espera do Swarm contra os tetos internos.
  - [ ] Primeira tag git (`v0.2.0`) no commit da primeira promoção.
  - [ ] Ensaiar a volta de versão em produção numa janela calma (promover `producao-anterior` e fazer Deploy). Nunca foi feito.
  - [ ] Escrever a regra de expand e contract das migrations, condição para voltar de versão com segurança.
- **Evidência no código:** a `main` não tem workflow que publique imagem (`.github/workflows/` só tem `ci.yml` e `advisories.yml`).
- **Depende de:** decisão do dono, B-004 e B-008. Faz sentido depois da [Fase 3](#fase-3-b-004-deploy-manual-da-main), para trocar o método com a produção já atualizada.
- **Pronto quando:** a produção roda a imagem promovida e uma volta de versão foi ensaiada.

### Fase 7 P-022 Cobertura de testes restante

- **O que é:** continuar os testes de domínio e definir um piso de cobertura.
- **Por que importa:** a cobertura não tem piso (D-018 manda medir a baseline antes de decidir). Sem piso, um PR pode reduzir a cobertura sem aviso.
- **Pronto:** testes de licença, parser de cgroup, `withDeadline`, probes de saúde, agendamento de campanha, `GuardrailService.getState` e `apply` (C10) e bootstrap do guard-rail (P-104). Em 02/12/2026 há 75 arquivos de teste unitário no gateway, 53 arquivos e2e e 19 arquivos de teste no painel.
- **Falta:**
  - [ ] Rodar a suíte completa com cobertura e registrar a baseline agregada.
  - [ ] Escolher uma lacuna de comportamento demonstrada (não só a ausência de um arquivo de teste) e cobri-la.
  - [ ] Propor o piso de cobertura ao dono, depois da baseline.
  - [ ] **P-127 Higiene do e2e:** `api-key-scopes.e2e-spec.ts` deixa cerca de 13 linhas em `wa_audit_logs` e 1 em `refresh_tokens` a cada execução. Limpar no `afterAll` as linhas do próprio teste ou criar um helper comum de limpeza.
- **Evidência no código:** `apps/gateway/vitest.config.mts` (bloco `coverage` sem thresholds).
- **Depende de:** nada.
- **Pronto quando:** a baseline está registrada, uma lacuna demonstrada foi coberta e o piso foi decidido.

### Fase 8 P-113 P-114 P-106 Dependências com advisory sem correção

- **O que é:** tratar os advisories que não têm correção dentro das regras do projeto e acompanhar as versões adiadas.
- **Por que importa:** `npm audit` de 01/12/2026: 20 achados (14 high, 6 moderate). O passo de `npm audit` do CI é informativo (`|| true` em `ci.yml`) e a checagem diária não vê advisories globais como o do zod.
- **Falta:**
  - [ ] **P-113 zod 3.25.76 (GHSA-mrhx-c7xc-m3w5, high):** esgotamento de memória ao validar array sem limite. Dos 9 `z.array(` do gateway, 4 não limitam o tamanho do array: `events` em `webhooks/interface/dto.ts` e os três `participants` de `groups/interface/groups.controller.ts` (`createGroupSchema`, `participantsSchema` e `membershipSchema`; o `.max(40)` deles limita cada elemento, não o array). `headers` em `webhooks/interface/dto.ts` e `device` em `sessions/interface/dto.ts` usam `z.record(...)` sem limite de chaves. Mitigação barata: `.max()` nesses quatro arrays e limite de chaves nos dois registros. Migração para zod 4 é major, mexe nas mensagens de erro do contrato e pede etapa própria. Reavaliar até 31/01/2027.
  - [ ] **P-114 HIGHs transitivos (decisão do dono):** cadeia do puppeteer 24.38.0, pin exato do whatsapp-web.js 1.34.8 (`basic-ftp` 5.3.1, `extract-zip` 2.0.1, zod 3 do `chromium-bidi`); `effect` 3.20.0 via `@prisma/config` 7.10.1 (high); e, moderate, `glob` e `minimatch` via `@nestjs/cli` 11 (dev) e `archiver-utils` (opcional do whatsapp-web.js). Na imagem, o download de navegador do puppeteer não roda (`PUPPETEER_SKIP_DOWNLOAD=true`, Chromium do sistema). Aceitar com `revisarAte` 31/01/2027 ou pedir a etapa do puppeteer 25 e do Prisma 8. O `fixAvailable` do `npm audit` propõe downgrade de major e não deve ser seguido.
  - [ ] **P-106 braces e basic-ftp:** `braces` 3.0.3 (dev, via `patch-package`) e `basic-ftp` 5.3.1 seguem afetados, sem versão corrigida compatível. A reavaliação marcada para 02/11/2026 não foi registrada. Gatilhos para reavaliar antes: release corrigida compatível, merge do PR #72 do `braces` (limite de profundidade) ou um pai compatível que mude a cadeia; no `basic-ftp`, a correção existe só na 6.2.1, fora da faixa `^5.0.2`.
  - [ ] **P-112 Overrides feitos à mão:** `@fastify/middie` 9.3.10 por override, com a entrada do lockfile editada à mão (o npm 11.12.1 não aplica override novo a dependência de workspace com lockfile existente). Remover o override e refazer o lockfile pelo npm quando sair Nest com middie 9.3.10 ou mais novo; senão o override rebaixa a versão. O override de `find-my-way` 9.10.2 sai quando o Prisma trouxer `@prisma/dev` com `find-my-way` 9.10.1 ou mais novo. Até lá, `npm ls` acusar `invalid` nessas duas entradas é esperado.
  - [ ] **P-116 Versões adiadas, cada uma com gatilho:** Node 26.14.0 (próximo ciclo ou release de segurança); ioredis 6 (RESP3 por padrão; antes, recaracterizar a P-100 e refazer a prova N-1 da D-043); Prisma 8 (só release candidate em 30/11/2026); puppeteer 25 e Debian trixie; Redis 8 (major e licença, depois da B-007); MinIO para `pgsty/silo` (troca no dev e no CI recria a infraestrutura local); `@cacheable/node-cache` 3, `@hapi/boom` 10, protobufjs 8 e `whatsapp-rust-bridge` 0.5.5 (o Baileys rc14 pede as linhas atuais); alias `bullmq-v5` 5.81.5 enquanto houver prova N-1. TypeScript 6 e 7 e `@nestjs/cli` 12 estão em [Fora do plano](#fora-do-plano).
  - [ ] **P-117 itens 2 e 3:** incluir o undici direto do gateway em `pacotes` de `scripts/checar-advisories.config.json` (hoje só o undici embutido no Node é avaliado); corrigir os comentários que ainda citam whatsapp-web.js 1.34.7 em `wwebjs-content.ts`, `wwebjs.engine.ts`, `wwebjs.forward-echo.ts` e três specs. O item 4 (texto da base antiga) deixou de valer com a D-056.
  - [ ] **P-038 resíduo:** SBOM das imagens.
- **Depende de:** P-114 depende de decisão do dono.
- **Pronto quando:** cada advisory tem correção, mitigação ou aceite com prazo.

### Fase 9 P-034 P-120 Entrega durável e assinatura de webhooks

- **O que é:** garantir que evento gravado vire webhook entregue mesmo com queda, e assinar o webhook com timestamp.
- **Por que importa:** entre gravar o evento e enfileirar o webhook não há outbox; uma queda nesse intervalo perde a entrega. A assinatura atual cobre só o corpo, então uma entrega capturada continua válida para sempre, e consumidores que exigem timestamp, como os que seguem o padrão Standard Webhooks, recusam o webhook.
- **Pronto:** headers reservados, redirect não seguido, reentrega da DLQ com `jobId`, egress na entrega (P-034, 09/09/2026).
- **Falta:**
  - [ ] **P-034 resíduo:** outbox durável e respeito a 429 com `Retry-After`.
  - [ ] **P-120 Assinatura com timestamp:** par de headers com timestamp (HMAC de `<timestamp>.<corpo>`), opt-in por webhook, mantendo `x-webhook-signature` para o node n8n. Muda o contrato de webhook: [INTEGRACAO.md](INTEGRACAO.md) e `packages/contracts` no mesmo PR.
- **Evidência no código:** `x-webhook-signature: sha512=<hex>` em `apps/gateway/src/modules/webhooks/infrastructure/webhook-queue.ts`.
- **Depende de:** nada.
- **Pronto quando:** e2e provam a entrega após queda entre gravação e fila, e a assinatura nova é verificável com tolerância de tempo.

### Fase 10 P-040 P-119 P-118 Contrato tipado e integrações

- **O que é:** deixar `packages/contracts` fiel ao HTTP, gerar a especificação OpenAPI do `/api` e, depois, um servidor MCP próprio.
- **Por que importa:** um GPT com Actions exige OpenAPI e o gateway não publica nenhum. Clientes MCP não têm como usar o gateway sem servidor próprio. Os dois dependem de um contrato tipado fiel.
- **Falta:**
  - [ ] **P-040 Contratos residuais:** `SendTextRequest` sem `cold` e `idempotencyKey`, `SendTextResponse` sem `deduped`, tipos de media-url, localização e enquete, envelope de evento com `sessionId`. `WEBHOOK_EVENTS` lista 7 valores (`*` e seis eventos), enquanto o tipo de evento do gateway (`sessions/application/engine.port.ts`) também tem os eventos do guard-rail (`session.recovered`, `session.throttled`, `session.quarantined`, `session.warming`, `session.banned` e `signal.restriction`). Também o manifesto de versões engine, WhatsApp Web e Chromium. A parte documental da P-040 deixou de valer com a D-056.
  - [ ] **P-119 OpenAPI:** gerar a especificação a partir dos schemas zod reais (nunca à mão), começando pelo recorte de `docs/ia/ferramentas.json`; arquivo versionado e conferido no CI contra os controllers; rotas de administração fora do recorte exposto a IA.
  - [ ] **P-118 Servidor MCP (decisão do dono antes do código):** pacote separado do gateway, consumindo só o HTTP de `/api`, expondo as 11 ferramentas de `docs/ia/ferramentas.json` com o mesmo `body_fixed` (o modelo nunca escolhe `cold`), sem rotas de ciclo de vida, guard-rail, webhooks ou campanhas; a chave fica no processo do servidor; transporte stdio primeiro e Streamable HTTP depois, com autenticação e validação do header `Origin`. O dono decide onde publicar e se o pacote mora neste repositório. Desenho em [ia/outros-agentes.md](ia/outros-agentes.md).
  - [ ] **P-003 Node n8n:** parâmetro `proxyId` opcional na criação de sessão e seletor de `/api/proxies/available`. Fica no repositório do node, não neste.
  - [ ] **P-135 SSE só com o login do painel (decisão do dono):** `GET /api/events/stream` usa o `SseAuthGuard`, que aceita só o JWT do painel (cookie `token` ou `?token=`); `X-Api-Key` recebe 401. Integrações recebem eventos por webhook. Decidir se o SSE passa a aceitar chave de API ou se fica só para o painel.
  - [ ] **P-136 Timeline da sessão só por ID:** `GET /api/observability/timeline/:sessionId` consulta `wa_session_events` direto pelo ID; com o nome da sessão devolve lista vazia, sem erro. A rota vizinha `reply-rate/:sessionId` aceita ID ou nome. Resolver o nome como as outras rotas de sessão.
- **Evidência no código:** `SendTextRequest`, `SendTextResponse` e `WEBHOOK_EVENTS` em `packages/contracts/src/index.ts`; `SseAuthGuard` em `apps/gateway/src/modules/events/interface/sse-auth.guard.ts`; `MetricsService.timeline` em `apps/gateway/src/modules/observability/metrics.service.ts`.
- **Depende de:** P-119 depende da P-040; P-118 depende de decisão do dono e deve nascer usando a chave "Atendimento / IA" (P-123); P-135 depende de decisão do dono.
- **Pronto quando:** o CI falha se a especificação OpenAPI divergir dos controllers, e a timeline responde igual por ID e por nome.

### Fase 11 P-001 P-023 Conexão e envio na engine Baileys

- **O que é:** os resíduos de estabilidade de conexão e de entrega da engine principal.
- **Por que importa:** a frota roda no Baileys. Número móvel brasileiro gravado sem o nono dígito pode não entregar (o ACK para em `sent`), e a base de campanha usa números de 13 dígitos.
- **Pronto:** matriz por código de desconexão (E9), retry lento para 408, 428 e 503 (E13), timer de reconexão único e cancelável (09/09/2026).
- **Falta:**
  - [ ] **P-001 resíduo:** histerese entre `DEGRADED` e `WORKING` e casos inconclusivos de pairing.
  - [ ] **P-023 Nono dígito:** normalização determinística, local e sem rede em `toJid`, com casos brasileiros e internacionais, JIDs de grupo e aliases LID antes de mudar o normalizador. Acompanhar o achado WA-14 (LID é identidade; telefone desconhecido segue `null`). No motor wwebjs, `toChatId` repassa sem mudança qualquer destino com `@`, e o reroteio para LID (`canRetryViaLid`, em `wwebjs.lid-outbound.ts`) só vale para `@c.us`: destino em `@s.whatsapp.net` não ganha o reroteio quando a página responde "No LID for user".
  - [ ] **P-002 Teste de proxy:** o health-tester prova conectividade do túnel (consulta a um serviço de eco de IP), não reputação junto ao WhatsApp. Tratar o resultado como conectividade e remover o contorno do B-001 quando ele fechar.
  - [ ] **P-087 Listener do reupload:** `sock.updateMediaMessage` da rc14 espera `messages.media-update` sem teto interno; o teto externo de 20 s não cancela essa espera e o listener pode ficar até o socket fechar. Avaliar cancelamento seguro na biblioteca em patch separado. Sem ocorrência em produção.
  - [ ] **P-100 Duas esperas no shutdown com Redis caído:** reproduzidas em BullMQ 5.81.5 e 6.3.10 com ioredis 5.11.1; `disconnect`/`close` ficam pendentes na janela observada. Não usar `close(true)` nem reduzir retries. Recaracterizar antes do ioredis 6. Sem ocorrência em produção.
  - [ ] **P-102 `contacts/check` em um USync por lote:** a rc14 devolve só `{jid, exists}` sem o número original; antes do lote, provar a correlação com fixtures (não existente, ordem diferente, nono dígito) e canário manual. Nunca devolver `exists:false` só por falta de correlação.
- **Evidência no código:** `toJid` em `apps/gateway/src/modules/sessions/infrastructure/baileys/baileys.engine.ts` só remove pontuação e acrescenta `@s.whatsapp.net`; `clearReconnectTimer` no mesmo arquivo; `disconnect-policy.ts`; `toChatId` em `sessions/infrastructure/wwebjs/wwebjs.engine.ts`.
- **Depende de:** P-002 depende de B-001.
- **Pronto quando:** cada item tem teste de efeito ou decisão registrada.

### Fase 12 P-027 P-028 Política de contato e quotas

- **O que é:** política de contato verificável pelo gateway: autorização, supressão, quotas por destinatário e por empresa.
- **Por que importa:** os controles atuais são por sessão. Duas campanhas podem abordar a mesma pessoa, e o gateway não guarda autorização nem lista de supressão.
- **Pronto:** campanhas com `firstContact` passam pelo gate cold (09/09/2026); intenção de envio durável `wa_send_intents`, cap por dia local e revalidação de pausa (P-029, 09/09/2026).
- **Falta:**
  - [ ] **P-027 Autorização, supressão e exportações:** achados CON-01 a CON-04 e WA-02 da auditoria de 09/09/2026. CON-01: autorização de contato e lista de supressão verificáveis pelo gateway, não só pelo n8n; o descadastro vale em todas as sessões da mesma empresa e é conferido logo antes de cada envio de campanha. CON-02: estar no mesmo grupo ou constar da extração de leads não torna o participante elegível para campanha; exportar para prospecção exige finalidade e autorização, e a consulta tem permissão própria, auditoria e limite. CON-03: limite por destinatário e por empresa (P-028). CON-04: dar nome e limites ao score local do reply-rate (hoje 0,6 resposta, 0,25 leitura, 0,15 entrega, e qualquer mensagem recebida conta como resposta). WA-02: a mesma política de contato aplicada no servidor. Migrar evidências externas de autorização antes de bloquear.
  - [ ] **P-028 Quotas:** por destinatário e por empresa e janela de envio no gateway (CON-03, WA-06), cobrindo API, painel e campanhas.
  - [ ] **P-029 resíduo:** conciliação de resultado indeterminado além de 2 tentativas.
  - [ ] **P-081 Cold derivado também em `/text` e `/media` (decisão do dono):** hoje só o encaminhar deriva o cold no servidor. Estender muda o comportamento para o n8n: envio que hoje passa passaria a dar 423.
  - [ ] **P-024 Renomear `cold` para `firstContact` (cosmético):** só aditivo primeiro (gateway aceita os dois, depois o node, depois os fluxos, por fim sai o nome velho). Nunca começar pelo gateway.
  - [ ] **P-130 Avaliação do guard-rail sob demanda (decisão do dono):** o veredito só é calculado quando alguém chama `GET /api/guardrail/:sessionId` (`GuardrailController.evaluate`); não há agendador. Com `GUARDRAIL_ENFORCE=true`, essa leitura aplica a transição de estado. A rota exige só VIEWER: qualquer usuário do painel e a chave Completa alcançam; chave restrita recebe 403, porque a rota não tem escopo. Decidir entre avaliação agendada com GET sem efeito, ou exigir papel maior na rota que aplica. Muda o contrato só se o GET deixar de aplicar.
  - [ ] **P-131 Pausar e cancelar campanha sem conferir o estado:** `CampaignService.pause` grava `PAUSED` em qualquer estado, e `resume` aceita qualquer `PAUSED`. Uma campanha `DONE` ou `CANCELLED` pausada e retomada volta a `RUNNING` sem destinatário pendente, e nada a devolve a `DONE` (`refreshCounts` só roda ao fim de um job). `cancel` também regrava `CANCELLED` e `finishedAt` numa campanha `DONE`. Não reproduzido em execução. Corrigir com teste de efeito; recusar a operação muda a resposta para o n8n e é decisão do dono.
  - [ ] **P-132 Campos aceitos sem efeito:** em `session_config`, `modo`, `janelaInicio`, `janelaFim`, `regiaoDdd` e `device` são gravados e devolvidos, mas nenhum envio os lê; `capBase` e `warmupCurve` só calculam o `cap_atual` exibido na saúde e na configuração, sem barrar envio. Na licença, `features` só aparece em `GET /api/license` e não trava nada. Decidir o destino de cada um junto da P-028: aplicar, marcar como informativo no contrato ou remover (remover campo do payload quebra o contrato e pede o plano da Fase 26).
- **Evidência no código:** fórmula do score em `apps/gateway/src/modules/observability/reply-rate.service.ts`; `SessionConfig` por sessão em `apps/gateway/prisma/schema.prisma`; `sessionConfigSchema` em `sessions/interface/dto.ts` e `SessionConfigService` em `sessions/application/session-config.service.ts`; `guardrail/guardrail.controller.ts`; `pause`, `resume` e `cancel` em `campaigns/application/campaign.service.ts`; `features` em `iam/domain/license.ts`.
- **Depende de:** decisões do dono sobre política, sobre a P-081 e sobre a P-130.
- **Pronto quando:** duas campanhas concorrentes não enviam ao mesmo destinatário fora da política, o operador vê o motivo da retenção, a avaliação do guard-rail tem gatilho decidido e campanha encerrada não volta a `RUNNING`.

### Fase 13 P-036 P-046 Retenção completa e fuso horário

- **O que é:** retenção para tudo o que cresce e datas com fuso explícito.
- **Por que importa:** mídia no S3, DLQ e campanhas não têm retenção; os deletes atuais apagam tudo de uma vez, sem lotes. Das 63 colunas `DateTime` do `schema.prisma`, 10 usam `@db.Timestamptz`; as outras gravam sem fuso, e os containers não definem `TZ`.
- **Pronto:** `RetentionService.sweep` cobre `raw`, mensagens, reações, eventos, audit logs e `wa_send_intents`.
- **Falta:**
  - [ ] **P-036 resíduo:** retenção de mídia S3, DLQ e campanhas; trilha de recusas 401 e 403 sem guardar conteúdo demais (ABE-18); deletes em lotes (ABE-24). Nunca apagar a memória de proxy das sessões apagadas (D-038).
  - [ ] **P-046 Triagem sem retenção:** `wa_conversation_triage` não tem índice temporal nem rotina por idade. Há exclusão manual (`clearTriage`) e cascade ao excluir a sessão. Volume mínimo hoje.
  - [ ] Fuso (ABE-25; onda A3 do processo anterior): `TZ` nos containers; toda coluna nova de data já com `@db.Timestamptz`; migration forward-only das colunas antigas, medindo antes o custo de reescrita por tabela.
- **Evidência no código:** `apps/gateway/src/modules/observability/retention.service.ts`; `ConversationTriage` em `apps/gateway/prisma/schema.prisma`.
- **Depende de:** backup ([Fase 1](#fase-1-b-005-backup-com-restauração-testada)) antes da migration de fuso.
- **Pronto quando:** toda tabela que cresce tem retenção em lotes e as datas novas têm fuso.

### Fase 14 P-033 P-035 P-037 Autenticação segredos e capacidade

- **O que é:** os resíduos de segurança e capacidade da auditoria de 09/2026.
- **Pronto:** revogação no reset de senha e no rebaixamento, senha de 8 a 128 caracteres com scrypt versionado, CSRF por cookie, escopos de chave de API (P-033); `rediss://`, `REDIS_TLS` e `DB_SSL_CA` (P-035); saúde com prazo por probe e 503 quando o storage falha, contador de erros engolidos em `/metrics` (P-037); lease por sessão (P-056).
- **Falta:**
  - [ ] **P-033 resíduo:** MFA para o painel (ABE-11).
  - [ ] **P-035 resíduo:** envelope encryption dos segredos guardados no banco e nas filas (ABE-16). Verificar se a transação do auth store entregue pela P-056 fecha o achado WA-13.
  - [ ] **P-037 resíduo (ABE-20, ABE-21):** invalidação distribuída antes de rodar mais de uma réplica do gateway. Exemplo: a lista de webhooks fica em cache em cada processo e só recarrega no processo que atendeu a mudança.
  - [ ] **P-037 resíduo (ABE-19):** hoje `uncaughtException` e `unhandledRejection` em `apps/gateway/src/main.ts` só logam e contam em `/metrics` (`recordProcessError`), e o processo segue enviando. Erro esperado se trata na fronteira de cada sessão ou tarefa; exceção não capturada deve suspender novos envios, alertar e encerrar de forma coordenada, sem tempestade de reinício nem repareamento.
- **Evidência no código:** `process.on('uncaughtException')` em `apps/gateway/src/main.ts`; cache de webhooks em `webhooks/application/webhook-dispatcher.service.ts`.
- **Depende de:** nada.
- **Pronto quando:** cada item tem teste de efeito.

### Fase 15 P-090 P-094 Link de conexão e QR

- **O que é:** completar o link público de conexão para quem só tem o celular e mostrar no modal autenticado se o QR ainda vale.
- **Falta:**
  - [ ] **P-090 Pareamento por número pelo link:** para quem só tem o celular (o QR não pode ser lido pelo aparelho que o exibe). Número fixado pelo operador na criação do link, nunca digitado pelo visitante; 1 a 2 pedidos por link; nunca em `WORKING`. Só depois de o canário provar o pareamento por código na rc14 ([Fase 4](#fase-4-aceites-e-canários-em-produção)). Contorno hoje: o operador usa "Ou parear por número" no modal e passa o código à pessoa.
  - [ ] **P-094 Fase do QR no modal autenticado:** o Baileys mantém em memória o último QR depois de expirado ou lido; o modal mostra QR morto por até cerca de 30 s. A página pública já usa o estado vivo. Pede campo aditivo no `GET /api/sessions/{sessao}/qr`.
  - [ ] **P-093 Criar link por chave de API (sem consumidor hoje):** se o dono quiser, opt-in por variável de ambiente, teto de criação por ator, variável com a URL pública do painel (validada contra `CORS_ORIGIN`) e aviso de que o token fica no histórico do n8n.
- **Evidência no código:** `apps/gateway/src/modules/sessions/application/connect-link.service.ts`; `GET /api/sessions/{sessao}/qr` em `sessions/interface/sessions.controller.ts`.
- **Depende de:** P-090 depende do canário de pareamento por código.
- **Pronto quando:** o link pareia por código com o número fixado pelo operador, provado com chip, e o modal autenticado não mostra QR expirado.

### Fase 16 P-039 P-079 Painel e caixa única

- **O que é:** os resíduos de uso do painel e da caixa única de triagem.
- **Falta:**
  - [ ] **P-039 resíduo:** paginação e ACK no histórico (UP-06); distinguir indisponibilidade do gateway de sessão expirada e logout que falha em silêncio (UP-08).
  - [ ] **P-079 SSE sem heartbeat nem replay:** `/api/events/stream` não manda comentário periódico e não lê `Last-Event-ID`. Um proxy com timeout de ociosidade pode derrubar o stream (não verificado em produção). O painel reconecta e relê a tela. Sugestão: `: ping` a cada cerca de 25 s.
  - [ ] **P-044 Nome no fluxo ao vivo:** o item ao vivo da caixa única nasce com `name: null` (`apps/dashboard/src/lib/live-events.ts`). Cosmético.
  - [ ] **P-045 Aviso de mensagem nova (decisão do dono):** som curto, `Notification` do navegador e contador no título, com botão de ligar e desligar.
  - [ ] **P-133 Cartões do menu para quem a API nega:** em `apps/dashboard/src/routes/Dashboard.tsx`, os cartões Webhooks, API keys e Proxies aparecem para qualquer usuário logado, mas as três APIs exigem ADMIN (`@MinRole('ADMIN')` nos controllers), e VIEWER e OPERATOR recebem 403 ao abrir a tela. Esconder por papel, como os cartões de OWNER e ADMIN já fazem.
  - [ ] **P-134 Padrões de interface:** modais em dois jeitos (`div` com `role="dialog"` em `routes/Sessions.tsx`; `<dialog>` nativo em `ForwardDialog`, `ConnectLinkDialog` e `MediaView`); `Dot` definido duas vezes (`routes/Dashboard.tsx` e `routes/Health.tsx`); mensagem de erro sem componente próprio; foco visível próprio em poucos controles, o resto com o padrão do navegador. O estado atual e a regra para código novo estão em [DESIGN.md](DESIGN.md).
- **Evidência no código:** `apps/dashboard/src/lib/live-events.ts`; `apps/gateway/src/modules/events/`; `apps/dashboard/src/routes/Dashboard.tsx`.
- **Depende de:** P-045 depende do dono.
- **Pronto quando:** o histórico pagina, o stream sobrevive a proxy com timeout de ociosidade e o menu só mostra o que o papel do usuário abre.

### Fase 17 P-080 P-085 Encaminhar e conversas restantes

- **O que é:** os limites conhecidos do encaminhar e das conversas que ficaram para depois da entrega de 25 e 26/09/2026.
- **Falta:**
  - [ ] **P-080 Encaminhar mídia antiga no Baileys (decisão do dono):** sem a mensagem original (mais de 7 dias ou anterior à E24) a resposta é 400 `FORWARD_SOURCE_UNAVAILABLE`. O caminho pelo S3 exige antes marcar na linha se a mídia era de visualização única. Alternativa: aumentar `RETENTION_MESSAGE_RAW_DAYS`, com custo de disco.
  - [ ] **P-082 Marca para o fallback de texto:** sem a original, resposta de botão, lista e mensagem de empresa saem como texto simples com o selo. Gravar um marcador de origem interativa na linha e recusar no fallback.
  - [ ] **P-085 Regra "encaminhada vai a um grupo só" na API (decisão do dono):** o painel aplica a regra oficial; a rota `POST .../messages/{msgId}/forward` aceita 5 grupos. Aplicar deixa o contrato mais restritivo (400 novo para o n8n).
  - [ ] **P-069 Opcional:** exibir editadas e apagadas (o Baileys já marca `revokedAt` e `editedAt`), citação de resposta, separador de data, paginação de mensagens antigas.
- **Evidência no código:** `apps/gateway/src/modules/messaging/application/forward.service.ts`.
- **Depende de:** decisões do dono; P-083 ([Fase 4](#fase-4-aceites-e-canários-em-produção)) informa a P-085.
- **Pronto quando:** cada item tem decisão do dono registrada e, quando implementado, teste de efeito.

### Fase 18 P-115 Motor wwebjs sob demanda

- **O que é:** manter o motor whatsapp-web.js utilizável, como decidido na D-021 (as duas engines ficam vivas). Só importa se ele voltar a ser usado.
- **Por que importa:** desde a build do WhatsApp Web `2.3000.1055852612` (23/11/2026), sessão deslogada vai para `/login/` e o QR nunca sai. A build fixa padrão (`2.3000.1045101284-alpha`) saiu do catálogo; só funciona se estiver no cache do volume, o que não foi verificado.
- **Falta:**
  - [ ] **P-115 Build e redirect:** canário com chip usando override por sessão com `2.3000.1055837054-alpha`, a build mais nova do catálogo antes do redirect (expira em 27/01/2027). Acompanhar a correção upstream, ainda sem release em 30/11/2026.
  - [ ] Canário das entregas de 26/09/2026 (P-059, P-060): build efetiva no log, memória por sessão, mídia de grupo sem download automático, teto de 24 MB.
  - [ ] **P-026 resíduo:** rotina de revalidação da build, avaliação do modo automático com validação antes de promover, registro da build em vigor. Depende de B-003.
  - [ ] **P-012 resíduo:** o wwebjs não tem sinal nativo de restrição ligado ao guard-rail.
  - [ ] **P-011 Recursos restantes:** edição, revogação, votos, `change_state`, eventos de grupo, vCard, reply e quote. Confirmar o que falta em cada engine antes de abrir; manter 501 quando não suportado.
  - [ ] **P-088 Alerta de não-entrega (decisão do dono):** o observador existe desligado (`UNDELIVERED_SWEEP_MIN=0`), só com WARN. Antes de alertar ou pausar, colher evidência em sessão de teste e distinguir atraso de restrição.
  - [ ] **P-092 Link de conexão para wwebjs (decisão do dono):** fora da primeira versão (D-037). Exige sinal de leitura do QR validado em log real, parar o Chromium quando o link expira e o pareamento do wwebjs voltando a funcionar.
  - [ ] **P-098 Resíduos de perfil descartado:** renomes `session-<id>.discard-<uuid>` que falham depois do rename podem deixar centenas de MB no volume. Criar coleta com idade mínima e métrica; até lá, o dono inspeciona o volume na manutenção.
  - [ ] **P-117 item 1:** e2e do proxy-chain 3 com CONNECT autenticado (hoje só coberto em teste avulso).
- **Evidência no código:** `DEFAULT_WEB_VERSION` em `apps/gateway/src/modules/sessions/infrastructure/wwebjs/wwebjs.engine.ts`; `wwebjsWebVersion` em `session_config`.
- **Depende de:** decisão de voltar a usar o wwebjs; B-003 e o canário da [Fase 4](#fase-4-aceites-e-canários-em-produção).
- **Pronto quando:** um canário com chip prova QR, envio e mídia numa build do catálogo, e a build em vigor está registrada.

### Fase 19 P-123 P-124 Ampliações da chave de API

- **O que é:** ampliar a chave com escopo (D-055) quando houver uso real. Decisão do dono; nenhum item tem ocorrência de produção.
- **Falta:**
  - [ ] **P-123:** escopo por sessão (hoje uma chave restrita alcança todas as sessões; exige coluna nova); expiração opcional; editar escopos de uma chave existente; mais rotas em escopos (incluir é aditivo, tirar quebra quem usa); presença global por chave restrita aceitar só `composing`, `recording` e `paused`.
  - [ ] **P-124 Marcador explícito de acesso total:** hoje `scopes` vazio é Completa (ADMIN) e a coluna `wa_api_keys.scopes` aceita NULL; uma falha que zere a lista vira acesso total. Proposta: escopo `*` com migration de dados nas chaves antigas, e vazio passa a significar nenhum acesso. Não criar `SET NOT NULL` isolado (geraria drift com o DDL que o Prisma espera para `String[]`). Exige plano de volta de versão: o gateway antigo leria `['*']` como restrita e negaria tudo.
  - [ ] **P-128 Caixa única na chave "Atendimento / IA" (decisão do dono):** o preset `atendimento-ia` não tem o escopo `inbox:ler`, então `GET /api/inbox/conversations` e `GET /api/inbox/messages` respondem 403 para essa chave (o e2e `api-key-scopes.e2e-spec.ts` prova o caso de `conversations`). Os guias de [ia/](ia/README.md) usam a leitura por sessão. Decidir se o preset ganha `inbox:ler`: incluir é aditivo, mas muda o que a chave alcança, e o espelho do catálogo em `packages/contracts` muda no mesmo commit.
- **Evidência no código:** normalização `scopes ?? []` em `apps/gateway/src/modules/iam/infrastructure/prisma-api-key.repository.ts`; `API_KEY_PRESETS` em `apps/gateway/src/modules/iam/domain/api-key-scope.ts`.
- **Depende de:** decisão do dono.
- **Pronto quando:** cada ampliação decidida tem e2e de escopo e o catálogo de `packages/contracts` espelha o do gateway.

### Fase 20 Gates rotinas e higiene de código

- **O que é:** barreiras e rotinas planejadas no processo anterior que nunca foram instaladas ou executadas, mais a limpeza de configuração e de comentários que não batem com o código.
- **Pronto:** lint, `format:check`, depcruise, typecheck do gateway, do painel e dos contratos, testes com cobertura, build e smoke das imagens no CI; checagem diária de advisories.
- **Falta:**
  - [ ] Varredura de segredos no CI (gitleaks ou equivalente). Não existe.
  - [ ] Hooks de Git antes do commit. Não definidos no projeto.
  - [ ] Script agregado que roda todas as verificações de uma vez. Não existe no `package.json` da raiz.
  - [ ] Gate de divergência entre as variáveis lidas em `apps/gateway/src/bootstrap/config.ts` e os arquivos `apps/gateway/env.example` e `apps/gateway/env.production.example`. Não existe. O `scripts/check-env.sh` não serve para isso: ele só informa se `WEBSHARE_API_KEY` está no `.env` local e o tamanho do valor.
  - [ ] **P-095 Acessibilidade no CI do painel:** axe ou Playwright. Os testes do painel rodam em ambiente `node`, sem DOM.
  - [ ] Varredura de código morto, duplicação e complexidade (knip, jscpd). Nunca executada.
  - [ ] Revisão de índices e queries lentas no PostgreSQL de produção. Última revisão parcial na auditoria de 07/2026.
  - [ ] Decidir se continuam as rotinas da agenda antiga e, se sim, levá-las para a seção [Rotinas periódicas](MANUTENCAO.md#rotinas-periódicas) do MANUTENCAO: revisão ampla de código, melhorias e atualizações (semestral; a última foi em 09/09/2026 e a próxima prevista era 03/2027); inventário de dados e proteção de segredos (semestral); conferência de compatibilidade a cada upgrade major ou release candidate (NestJS, Prisma, Baileys, whatsapp-web.js); revisão de índices e queries lentas (trimestral).
  - [ ] **P-129 Variáveis obsoletas nos exemplos e no código:** `apps/gateway/env.production.example` ainda apresenta `API_KEY` como "API pública (header X-Api-Key) para integrações" e manda preencher a linha, mas o código só valida a variável no boot (`config.ts`) e nunca a lê; as chaves reais são as `cz_*`. `apps/gateway/env.example` traz `JWT_EXPIRES_IN=43200` ativa como validade do token, mas ela é obsoleta: `iam.module.ts` ainda a passa ao `JwtModule` como padrão, e o único `signAsync` (`token.service.ts`) usa `JWT_ACCESS_TTL`. Comentar as duas linhas nos exemplos com o motivo e tirar `JWT_EXPIRES_IN` do `JwtModule`, mantendo-a no schema para não quebrar o boot de quem ainda a define.
  - [ ] **P-137 Comentários e manifestos que não batem com o código:** `apps/dashboard/src/App.tsx` fala em 16 rotas (são 18 telas com `page(...)`); o comentário de `CampaignService.start` mostra o `jobId` sem a época (o código monta `campaign-<id>-e<epoca>-<destinatario>`); `channels.controller.ts` e `groups.controller.ts` dizem que o whatsapp-web.js cai em 501 em canais e grupos de escrita, mas o motor implementa os dois; o cabeçalho de `observability.controller.ts` diz que `/metrics` não tem autenticação, e o `MetricsController` exige `METRICS_TOKEN`. `engines.node` diverge: `>=22.22.0` no `package.json` da raiz e `>=22.12.0` em `apps/gateway/package.json`.
- **Evidência no código:** `scripts/check-env.sh`; `JwtModule.registerAsync` em `apps/gateway/src/modules/iam/iam.module.ts`; `TokenService` em `iam/application/token.service.ts`; os arquivos citados em cada item.
- **Depende de:** nada.
- **Pronto quando:** cada gate existe no CI ou tem decisão registrada de não existir, e os arquivos de exemplo e os comentários citados batem com o código.

### Fase 21 Achados da auditoria de 09/2026 sem pendência registrada

O inventário da edição de 02/12/2026 apontou 24 achados da auditoria de 09/09/2026 cujo código (por exemplo `ABE-05`) não aparecia em nenhum outro documento. A conferência mostrou que quase todos estão dentro de pacotes P-027 a P-040, que citam faixas (por exemplo "ABE-03..05"). A tabela classifica cada um. A revisão de 02/12/2026 acrescentou o ABE-19, que só aparecia na faixa da P-037 e ganhou item próprio na [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade). Os dois sem pendência própria e ainda abertos são o WA-14 e o WA-17.

| Achado | Assunto                                                     | Situação em 02/12/2026                                                                                                                        | Onde está                                                                         |
| ------ | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| ABE-01 | Backup e restauração sem evidência                          | aberto                                                                                                                                        | [Fase 1](#fase-1-b-005-backup-com-restauração-testada), B-005                     |
| ABE-05 | Cap diário de campanha mede o total acumulado               | resolvido em código (cap por dia local, 09/09/2026)                                                                                           | P-029                                                                             |
| ABE-07 | Limite de download verificado depois de alocar tudo         | resolvido em código (teto em fluxo, 09/09/2026)                                                                                               | P-031                                                                             |
| ABE-11 | Autenticação forte, custo de senha, limite por IP           | parcial: senha e scrypt versionado (09/09/2026), teto de login por rota (D-025); MFA aberto                                                   | [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade), P-033   |
| ABE-14 | Máquina de estados da entrega de webhook                    | parcial: outbox e 429 com `Retry-After` abertos                                                                                               | [Fase 9](#fase-9-p-034-p-120-entrega-durável-e-assinatura-de-webhooks), P-034     |
| ABE-16 | Segredos recuperáveis no banco e nas filas                  | aberto                                                                                                                                        | [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade), P-035   |
| ABE-18 | Auditoria de perdas e recusas                               | aberto                                                                                                                                        | [Fase 13](#fase-13-p-036-p-046-retenção-completa-e-fuso-horário), P-036           |
| ABE-19 | Exceção não capturada não é isolamento de sessão            | aberto: o processo loga, conta em `/metrics` e continua enviando                                                                              | [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade), P-037   |
| ABE-20 | Réplicas sem posse exclusiva de sessão                      | parcial: lease entregue (P-056, 27/09/2026); invalidação distribuída aberta                                                                   | [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade), P-037   |
| ABE-21 | Saúde mostrar capacidade de entregar                        | parcial: prazo por probe e 503 de storage (09/09/2026); prontidão por sessão não verificada                                                   | [Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade), P-037   |
| ABE-23 | Reprodutibilidade, privilégio de CI, proteção de deploy     | parcial: actions por SHA e permissões mínimas no CI; SBOM aberto; proteção da branch `main` não verificada                                    | [Fase 8](#fase-8-p-113-p-114-p-106-dependências-com-advisory-sem-correção), P-038 |
| ABE-25 | Instantes, fuso e dias comerciais                           | aberto: 53 de 63 colunas `DateTime` sem fuso                                                                                                  | [Fase 13](#fase-13-p-036-p-046-retenção-completa-e-fuso-horário), P-036           |
| CON-03 | Limite por destinatário e por empresa                       | aberto                                                                                                                                        | [Fase 12](#fase-12-p-027-p-028-política-de-contato-e-quotas), P-027 e P-028       |
| CON-04 | Nome e limites do score local                               | aberto: fórmula inalterada em `reply-rate.service.ts`                                                                                         | [Fase 12](#fase-12-p-027-p-028-política-de-contato-e-quotas), P-027               |
| WA-05  | Baseline relativo normaliza frota ruim                      | resolvido em código (mediana zero ou velha, 09/09/2026)                                                                                       | P-030                                                                             |
| WA-11  | Classificar falhas e cancelar tentativas antigas no Baileys | resolvido em código (timer único em 09/09/2026, matriz por código na E9); histerese segue aberta                                              | [Fase 11](#fase-11-p-001-p-023-conexão-e-envio-na-engine-baileys), P-001          |
| WA-12  | Cache de metadados de grupo                                 | resolvido em código (`cachedGroupMetadata` em `baileys.engine.ts`, 09/09/2026)                                                                | —                                                                                 |
| WA-14  | LID é identidade; telefone desconhecido explícito           | parcial: par LID e telefone local (P-052); sem pendência própria; não verificado item a item                                                  | [Fase 11](#fase-11-p-001-p-023-conexão-e-envio-na-engine-baileys), junto da P-023 |
| WA-16  | Proxy "ALIVE" não é reputação                               | parcial: SINGLE desabilitado ou morto falha explícito e afinidade persistida (P-058); teste segue só de conectividade                         | [Fase 11](#fase-11-p-001-p-023-conexão-e-envio-na-engine-baileys), P-002          |
| WA-17  | Afirmações de causa anti-ban sem prova                      | aberto, sem pendência: comentário "gatilho nº 1 de flag" segue em `wwebjs.engine.ts`                                                          | esta fase                                                                         |
| WA-20  | Versão do protocolo reprodutível e homologada               | resolvido em código (P-049: consulta única, log da versão efetiva por conexão, variáveis para sessão canário); homologação depende do canário | [Fase 4](#fase-4-aceites-e-canários-em-produção)                                  |
| UP-05  | Ciclo de QR mostrar operação real e impedir rajadas         | resolvido em código (09/09/2026)                                                                                                              | P-039                                                                             |
| UP-07  | Lacunas de acessibilidade                                   | resolvido em código (09/09/2026); acessibilidade no CI aberta                                                                                 | [Fase 20](#fase-20-gates-rotinas-e-higiene-de-código), P-095                      |
| UP-10  | Endurecer a cadeia de build                                 | parcial: pins, Node por digest, instalação estrita (P-062)                                                                                    | [Fase 8](#fase-8-p-113-p-114-p-106-dependências-com-advisory-sem-correção), P-038 |
| UP-11  | Advisory do `extract-zip`                                   | aberto, sem correção upstream                                                                                                                 | [Fase 8](#fase-8-p-113-p-114-p-106-dependências-com-advisory-sem-correção), P-114 |

- **Falta nesta fase:**
  - [ ] WA-17: trocar afirmações de causa anti-ban sem prova (comentários sobre IP de datacenter, rótulo de navegador e user agent) por fato observado ou hipótese marcada como tal.

### Fase 22 Segurança de longo prazo

- **O que é:** procedimentos de segurança além do backup ([Fase 1](#fase-1-b-005-backup-com-restauração-testada)). Parte da onda M4 do processo anterior.
- **Falta:**
  - [ ] Procedimento de rotação de segredos (`JWT_SECRET`, chaves `cz_*`, credenciais de banco, Redis e S3), com passo a passo testado.
  - [ ] Decidir se o `npm audit` do CI passa a bloquear (hoje é informativo).
  - [ ] MFA para o painel ([Fase 14](#fase-14-p-033-p-035-p-037-autenticação-segredos-e-capacidade)).
  - [ ] **P-138 Acesso do único OWNER:** não há procedimento para recuperar o acesso quando o único OWNER perde a senha. O `AdminSeeder` só cria o OWNER com a tabela `users` vazia, e mudar `DASHBOARD_PASSWORD` depois não altera o usuário existente. Definir e testar o caminho, sem apagar a tabela.
- **Evidência no código:** passo "Auditoria npm" com `|| true` em `.github/workflows/ci.yml`; `AdminSeeder` em `apps/gateway/src/modules/iam/infrastructure/admin-seeder.ts`.
- **Depende de:** nada.
- **Pronto quando:** a rotação e a recuperação do OWNER têm passo a passo testado, e a decisão sobre o `npm audit` está registrada.

### Fase 23 Observabilidade com alertas

- **O que é:** alertas que avisem o dono sem depender de alguém olhar o painel. Onda M5 do processo anterior.
- **Pronto:** logs JSON com redação, `/health` com banco, Redis e storage, métricas Prometheus em `/metrics` e os eventos do guard-rail entregues ao n8n por webhook.
- **Falta:**
  - [ ] Canal único de alertas.
  - [ ] Monitor de disponibilidade externo ao servidor.
  - [ ] Decisão sobre rastreamento de erros (Sentry ou equivalente).
  - [ ] Revisar os níveis de log depois da P-042 (ruído de 401 do painel). Nunca registrada.
- **Depende de:** nada.
- **Pronto quando:** uma queda do gateway ou do storage gera alerta num canal fora do servidor, no prazo de aviso combinado com o dono.

### Fase 24 P-064 Canal oficial da Meta

- **O que é:** canal oficial (número na API oficial da Meta, ou coexistência via provedor) para fluxos críticos. Onda M6 do processo anterior. Decisão estrutural do dono.
- **Pronto:** métrica de novas relações em 30 dias, cota informativa em `/contacts/check` e inventário pessoal × Business (E20, D-046).
- **Falta:**
  - [ ] Decisão do dono sobre o canal oficial. Antes, revalidar a regra de cobrança na documentação oficial (a afirmação "serviço pago desde 01/10/2026" não se confirmou na leitura de 25/09/2026). Nunca usar engine não oficial no mesmo número depois de migrar.
  - [ ] Política de produto: adicionar participante ou criar grupo (`add`, `createGroup`) só com relação prévia ou convite.
  - [ ] Piloto de whatsmeow só como microserviço Go e só se a escala exigir (D-057). O registro antigo também pedia antes as ondas 1 a 3 do roteiro de 09/2026 (guardas de segurança, Baileys e posse por sessão, etapas E2 a E4 e E7 a E15), entregues em código e ainda sem deploy.
- **Depende de:** decisão do dono.
- **Pronto quando:** a decisão está registrada em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md) e, se for adotar, o canal tem módulo próprio com templates, opt-in e janela de 24 h.

### Fase 25 Multiempresa

- **O que é:** separar dados e operação por empresa. Onda M6 do processo anterior, que previa isolamento no banco com RLS do PostgreSQL. Não iniciada.
- **Por que importa:** o sistema hoje é de uma empresa só; papel de usuário (RBAC) não é separação por empresa.
- **Falta:**
  - [ ] Decisão do dono de seguir com multiempresa.
  - [ ] Escopo por sessão da chave de API (P-123), passo intermediário.
  - [ ] Desenho do isolamento no banco (RLS) e da posse de sessões por empresa.
- **Depende de:** decisão do dono.
- **Pronto quando:** uma empresa não lê nem altera dado de outra, provado por teste.

### Fase 26 Contrato da API versão 1

- **O que é:** um plano de `/api/v1` para mudanças que quebram o contrato. Onda M6 do processo anterior. O contrato `/api` atual é a versão 1 de fato, consumida pelo node n8n `n8n-nodes-conexozenvo-gateway`.
- **Falta:**
  - [ ] Plano de `/api/v1` quando houver a primeira mudança que quebra rota ou payload. Candidatos: P-024 (nome `cold`), P-085 (regra de grupo no encaminhar) e a remoção de campos da P-132.
- **Depende de:** uma mudança que quebre o contrato ser aprovada pelo dono.
- **Pronto quando:** as duas versões convivem, com prazo de desligamento comunicado aos integradores.

## Fora do plano

O que foi decidido não fazer, ou só fazer com nova decisão.

| Item                                                                                                                                          | Decisão                                                                                                                                         | Data       |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| P-006 Ondas de adoção da base universal v4.3 (projeção de configuração de IA, gates de documentação, bateria única, reorganização de `docs/`) | Substituídas pela D-056: a documentação segue o conjunto do curso e deixa o processo anterior (base v4.3, regras R0 a R21, registros de sessão) | 02/12/2026 |
| Tirar o whatsapp-web.js e o Chromium da imagem                                                                                                | As duas engines ficam vivas; o wwebjs é usado sob demanda (D-021)                                                                               | 25/09/2026 |
| Painel mandar recibo de leitura ao abrir a conversa                                                                                           | Só exibir os tiques, sem efeito no WhatsApp (decisão do dono na P-072)                                                                          | 25/09/2026 |
| Encaminhar várias mensagens de uma vez no painel                                                                                              | Uma mensagem por vez (D-031)                                                                                                                    | 26/09/2026 |
| Marcar a sessão como banida por sinal de restrição                                                                                            | Pausar os envios até o fim informado pelo WhatsApp e alertar (D-022)                                                                            | 25/09/2026 |
| TypeScript 6 ou 7 e `@nestjs/cli` 12                                                                                                          | Proibido enquanto quebrar o `nest build`; o override fica em 5.9.3 e só muda com prova documentada (D-045; reafirmado na P-116 em 30/11/2026)   | 29/09/2026 |
| Seguir o `fixAvailable` do `npm audit` ou `npm audit fix --force`                                                                             | Propõe downgrade de major (whatsapp-web.js e Prisma)                                                                                            | 01/12/2026 |
| Auto-deploy a cada merge na `main`                                                                                                            | Desligado pelo dono nos dois apps, "por enquanto" (D-027)                                                                                       | 25/09/2026 |
| Renomear sessão com papel OPERATOR e resolver nomes antigos                                                                                   | Fora do recorte da E30 (D-053)                                                                                                                  | 07/11/2026 |
| Ordenar por mais de uma coluna e nas outras tabelas do painel                                                                                 | Fora do recorte da E30b; o dono pede se quiser                                                                                                  | 07/11/2026 |
