# ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para quem abre o repositório pela primeira vez, pessoa ou IA. Responde: o que é o sistema, como rodar e onde está cada documento.

## O que é

Gateway de WhatsApp self-hosted e multi-sessão, em produção como produto comercial. Atende integradores, que usam a API REST com chave `X-Api-Key`, recebem webhooks assinados e usam o node n8n `n8n-nodes-conexozenvo-gateway` (publicado no npm), e operadores, que usam o painel web para conectar sessões, atender conversas, disparar campanhas e cuidar de proxies, webhooks e usuários.

O monorepo tem três partes: `apps/gateway` (API NestJS com os motores Baileys e whatsapp-web.js), `apps/dashboard` (painel React) e `packages/contracts` (tipos compartilhados). Objetivo e público estão no [PRD](docs/PRD.md).

## Como rodar

Precisa de Node 26 (`.nvmrc`) e Docker. O passo a passo, com os comandos e os avisos (o modo watch reinicia o gateway a cada arquivo salvo e derruba sessão real conectada), está em [como rodar localmente](docs/MANUTENCAO.md#como-rodar-localmente). Com tudo de pé, o painel abre em `http://localhost:5173` e a API em `http://localhost:3000`.

## Documentos

| Arquivo                                                                                              | Para que serve                                                                                      |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                                                                               | regras que a IA segue neste projeto                                                                 |
| [CHANGELOG.md](CHANGELOG.md)                                                                         | o que mudou em cada entrega                                                                         |
| [docs/PRD.md](docs/PRD.md)                                                                           | o que o produto faz e para quem                                                                     |
| [docs/FSD.md](docs/FSD.md)                                                                           | como o sistema funciona em detalhe: telas, rotas, tabelas e regras                                  |
| [docs/DESIGN.md](docs/DESIGN.md)                                                                     | padrão visual do painel                                                                             |
| [docs/DECISOES_TECNICAS.md](docs/DECISOES_TECNICAS.md)                                               | por que a tecnologia é esta (decisões D-xxx)                                                        |
| [docs/INSUMOS.md](docs/INSUMOS.md)                                                                   | o que foi lido para montar a documentação e o que faltou                                            |
| [docs/PLANO.md](docs/PLANO.md)                                                                       | fases concluídas e pendentes (pendências P-xxx)                                                     |
| [docs/STATUS.md](docs/STATUS.md)                                                                     | onde o projeto está, próximo passo e o que depende do dono                                          |
| [docs/ERROS.md](docs/ERROS.md)                                                                       | erros já vividos, com causa, solução e prevenção                                                    |
| [docs/MANUTENCAO.md](docs/MANUTENCAO.md)                                                             | como mexer no sistema com segurança: comandos, pastas, banco, variáveis, testes e deploy            |
| [docs/COMO-PEDIR-MUDANCAS.md](docs/COMO-PEDIR-MUDANCAS.md)                                           | pedidos prontos para alterar o sistema com IA                                                       |
| [docs/INTEGRACAO.md](docs/INTEGRACAO.md)                                                             | contrato da API para integradores e para o node n8n                                                 |
| [docs/ia/](docs/ia/README.md)                                                                        | como ligar agentes de IA ao produto com segurança                                                   |
| [integracoes/hermes/conexozenvo-whatsapp/SKILL.md](integracoes/hermes/conexozenvo-whatsapp/SKILL.md) | instruções que um agente de IA instala para operar o produto                                        |
| [docs/how-to/checar-advisories.md](docs/how-to/checar-advisories.md)                                 | como rodar e decidir sobre a checagem diária de advisories                                          |
| `docs/observacao/guardrail-m2.jsonl`                                                                 | histórico da coleta do guard-rail de 07/2026; não editar (os scripts de coleta recusam gravar nele) |

## Versão

Versão atual: `0.1.0`, do campo `version` do `package.json` da raiz. O repositório não tem tags. Esse número não muda a cada entrega: o [CHANGELOG](CHANGELOG.md) registra as mudanças na seção Não lançado e, a cada deploy, move esse bloco para uma seção com a data do deploy. O estado da produção está no [STATUS](docs/STATUS.md#produção-e-código).

## Quem mantém

Mantido por Diogo, dono do produto. Para pedir uma mudança, use os modelos de [como pedir mudanças](docs/COMO-PEDIR-MUDANCAS.md). O deploy em produção é manual e feito pelo dono.
