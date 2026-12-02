# CLAUDE.md ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Para a IA que trabalha neste repositório. Responde: que regras seguir aqui e o que ler antes de alterar qualquer coisa.

## Idioma

Responda sempre em português do Brasil, inclusive em perguntas, opções de escolha, status curtos e na descrição dos comandos que aparecem na tela do dono.

## O que é este projeto

ConexoZenvo é um gateway de WhatsApp com painel web. Está em produção, com sessões reais de WhatsApp conectadas, e tem um contrato de API público, usado pelo node n8n `n8n-nodes-conexozenvo-gateway` (publicado no npm) e por integradores.

O projeto está em modo manutenção. O sistema existe e funciona: o trabalho é alterar com cuidado, nunca refazer.

Regra número 1: não quebrar a produção nem o contrato da API.

## Stack e arquitetura

Monorepo de npm workspaces:

- `apps/gateway`: API em NestJS 12 com Fastify 5, Prisma 7 sobre PostgreSQL 18, filas em BullMQ 6 com Redis, motores Baileys e whatsapp-web.js.
- `apps/dashboard`: painel em React 19, React Router 8, Vite 8 e Tailwind 4.
- `packages/contracts`: tipos compartilhados entre o gateway e o painel.

TypeScript fixo em 5.9.3 por `overrides` no `package.json` da raiz. Deploy manual pelo dono no Dokploy.

Versões exatas, ambientes, pastas e comandos estão em [docs/MANUTENCAO.md](docs/MANUTENCAO.md). O motivo de cada escolha está em [docs/DECISOES_TECNICAS.md](docs/DECISOES_TECNICAS.md). Não sugira trocar a stack.

## Documentos do projeto

| Arquivo                                                    | Pergunta que responde                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| [README.md](README.md)                                     | O que é isto e por onde começo                                          |
| [docs/PRD.md](docs/PRD.md)                                 | O que o sistema deve fazer e para quem                                  |
| [docs/DESIGN.md](docs/DESIGN.md)                           | Como o painel se parece                                                 |
| [docs/DECISOES_TECNICAS.md](docs/DECISOES_TECNICAS.md)     | Por que a tecnologia é esta (decisões `D-xxx`)                          |
| [docs/FSD.md](docs/FSD.md)                                 | Como o sistema funciona, em detalhe                                     |
| [docs/INTEGRACAO.md](docs/INTEGRACAO.md)                   | Contrato da API para integradores                                       |
| [docs/ia/README.md](docs/ia/README.md)                     | Como ligar um agente de IA ao gateway                                   |
| [docs/INSUMOS.md](docs/INSUMOS.md)                         | O que foi lido para montar esta documentação                            |
| [docs/PLANO.md](docs/PLANO.md)                             | O que já foi feito e o que falta (pendências `P-xxx`)                   |
| [docs/STATUS.md](docs/STATUS.md)                           | Onde estamos, próximo passo e o que depende do dono (bloqueios `B-xxx`) |
| [docs/ERROS.md](docs/ERROS.md)                             | Que erros já aconteceram e como foram resolvidos                        |
| [docs/MANUTENCAO.md](docs/MANUTENCAO.md)                   | Como mexer nisto com segurança                                          |
| [docs/COMO-PEDIR-MUDANCAS.md](docs/COMO-PEDIR-MUDANCAS.md) | Como pedir uma alteração                                                |
| [CHANGELOG.md](CHANGELOG.md)                               | O que mudou em cada entrega                                             |

## Protocolo para qualquer alteração

Antes de qualquer alteração:

1. Ler `docs/MANUTENCAO.md`.
2. Ler `docs/FSD.md`.
3. Ler `docs/DESIGN.md`, se a alteração envolver interface.
4. Ler `docs/STATUS.md`.
5. Ler `docs/ERROS.md`.
6. Entender o pedido do usuário.
7. Explicar o plano antes de alterar arquivos.

Depois de qualquer alteração:

1. Testar o que foi alterado.
2. Atualizar `docs/STATUS.md`.
3. Registrar erro e solução em `docs/ERROS.md`, se houver.
4. Fazer commit ou entregar os comandos.
5. Explicar ao usuário como validar.

Além disso, neste projeto:

- Trabalhe em branch `feature/*`, nunca direto na `main`. Não faça push nem merge sem o dono pedir.
- Diga, ao entregar, o efeito no deploy: se há migration, variável de ambiente nova, ordem entre gateway e painel e como voltar atrás.
- Preserve o que funciona. Não mude a arquitetura, não renomeie rota, campo, tabela ou evento e não refatore além do que o pedido exige.

## O que nunca fazer

As regras abaixo são as que não podem esperar a leitura de outro arquivo. A lista completa, com o motivo de cada item, está em [docs/MANUTENCAO.md](docs/MANUTENCAO.md#o-que-não-fazer).

Produção e deploy:

- Nunca simule nem execute ação no Dokploy. Descreva o passo a passo para o dono executar.
- Nunca aponte ferramenta com acesso a banco para o banco de produção. Banco só o local.
- Nunca reinicie o gateway em rajada com sessão real de WhatsApp conectada: o WhatsApp derruba a sessão.
- Nunca rode `nest build` com o `nest start --watch` ativo: corrompe `dist/`.

Banco de dados:

- Nunca rode `prisma migrate reset`, `prisma db push` nem `prisma migrate dev` (o script `npm run gateway:migrate` roda este último e pode pedir para apagar o banco). Crie migration como em [docs/MANUTENCAO.md](docs/MANUTENCAO.md#banco-de-dados-e-persistência).
- Nunca edite migration já aplicada: correção é migration nova.
- Nunca remova nem renomeie coluna na mesma entrega em que o código para de usá-la. Primeiro a entrega que deixa de usar, depois a que remove.
- Índice novo em tabela com dados trava a escrita enquanto é criado. Siga o cuidado de `docs/MANUTENCAO.md` e teste no banco local antes.
- Coluna nova de data e hora usa `@db.Timestamptz`.
- Em produção, sempre `prisma migrate deploy`.

Contrato da API:

- Nenhuma mudança incompatível em rota ou payload de `/api` sem um plano de `/api/v1`. Mudança aditiva pode.
- Mudou payload, mudou `packages/contracts` no mesmo commit.
- Rota nova que uma chave de API restrita deva alcançar recebe `@RequiresScope`; sem isso, só chave sem escopo e sessão do painel entram.

Código:

- Nunca suba o TypeScript além de 5.9.3: o TypeScript 6 quebra o `nest build`.
- Nunca use `:` em `jobId` do BullMQ: é rejeitado. Use `-`.
- Nunca deixe efeito crítico (webhook, evento, job) em chamada sem `await` com `catch` silencioso e sem teste e2e que prove o efeito.
- Um módulo só fala com outro pelo que ele exporta ou por evento. Cada tabela tem um módulo dono. `npm run depcruise` confere as fronteiras.
- Antes de usar a API de uma biblioteca, consulte a documentação oficial da versão instalada. Os piores erros do projeto vieram de suposição (ver `docs/ERROS.md`).

Segredos e configuração:

- Nunca faça commit de `.env`, credencial, token ou chave. Nunca escreva segredo em documento, log ou teste.
- Variável de ambiente nova entra no mesmo commit em `apps/gateway/src/bootstrap/config.ts` (quando validada no boot), nos arquivos `env.example` e `env.production.example` do app e em `docs/MANUTENCAO.md`. Variável com prefixo `VITE_` é pública.
- Hoje nenhum segredo gravado no banco é cifrado (pendência P-035). Não crie coluna nova com segredo sem decidir a cifragem com o dono e registrar a decisão em `docs/DECISOES_TECNICAS.md`.
- Trava de segurança só afrouxa por variável de ambiente com padrão seguro.

## Comandos de verificação

No macOS os comandos rodam na raiz do repositório. Na máquina Windows, rodam dentro do WSL.

```bash
npm run lint                                          # package.json da raiz
npm run format:check                                  # package.json da raiz
npm run depcruise                                     # package.json da raiz
npx tsc --noEmit -p apps/gateway/tsconfig.json        # typecheck sem tocar dist/ (como no ci.yml)
npx tsc --noEmit -p apps/dashboard/tsconfig.json      # como no ci.yml
npx tsc --noEmit -p packages/contracts/tsconfig.json  # como no ci.yml
npm run test:unit                                     # package.json da raiz, sem infraestrutura
npm run test                                          # package.json da raiz, com infraestrutura
```

O `npm run test` precisa do `npm run infra:up` (PostgreSQL, Redis e MinIO), das migrations aplicadas e do gateway de desenvolvimento parado. Como rodar, criar migration, testar um arquivo só e os demais comandos: [docs/MANUTENCAO.md](docs/MANUTENCAO.md#como-testar-alterações).

## Convenções

- Commits em Conventional Commits, em pt-BR: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `perf:`.
- Melhoria nasce dentro do módulo dono, em `apps/gateway/src/modules/`.
- Identificadores `D-xxx`, `P-xxx` e `B-xxx` que aparecem em comentários do código continuam valendo. Decisão nova recebe o próximo `D-xxx` em `docs/DECISOES_TECNICAS.md`; pendência nova, o próximo `P-xxx` em `docs/PLANO.md`.
- Datas absolutas, no formato dd/mm/aaaa.

## Protocolo de documentação

- Todo documento começa com: `> Última revisão: dd/mm/aaaa · Responsável: <nome> · Vale para: <commit ou versão>`.
- Toda afirmação sobre o sistema tem evidência (arquivo, rota, tabela, comando, versão do lock). Sem evidência, escreva "não definido no projeto" e registre a dúvida em `docs/STATUS.md`.
- Nomes de tabelas, campos, rotas, arquivos e comandos: exatamente como existem no código.
- Comandos em bloco de código, com o arquivo de origem.
- Nenhum segredo e nenhum dado pessoal real nos documentos.
- Ao alterar o sistema, atualize no mesmo commit: `docs/FSD.md` (se mudou o funcionamento), `docs/INTEGRACAO.md` (se mudou rota, payload, erro ou evento), `docs/MANUTENCAO.md` (se mudou stack, estrutura, comandos, banco, segurança, variável de ambiente ou deploy), `docs/DECISOES_TECNICAS.md` (se houve decisão), `docs/STATUS.md` (sempre), `docs/ERROS.md` (se houve erro) e `CHANGELOG.md` (seção "Não lançado").
- Cada fato mora em um documento só; os outros apontam com link.
- Títulos sem travessão nem pontuação; nenhum título repetido no mesmo arquivo; links relativos.
- Bloco de código que contém outro bloco usa cerca externa com quatro crases.
- Antes de encerrar, rode `npm run format:check` e confira os links dos documentos alterados. Nunca altere texto só para a verificação passar sem avisar o que mudou.
