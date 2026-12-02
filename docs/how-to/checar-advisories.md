# Checagem de advisories de repositório

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Guia para quem mantém o ConexoZenvo e precisa rodar, ler e decidir sobre o relatório de advisories de repositório, a parte que o `npm audit` não enxerga. Responde: o que o script checa, como rodar, como ler o resultado e quando aceitar um advisory.

## Por que existe

O `npm audit` consulta só o GitHub Advisory Database global. Um advisory publicado apenas no repositório do mantenedor fica invisível para ele. Exemplo: GHSA-9c5c-9qcx-q35q (nestjs/nest, `@nestjs/platform-fastify` abaixo de 11.2.4, campo `ecosystem` vazio, sem registro na base global).

O inverso também acontece: um advisory publicado só na base global não aparece neste script. Esse caso aparece no passo `npm audit` informativo do workflow `.github/workflows/ci.yml` (`npm audit --audit-level=high --omit=dev`, com `|| true`, portanto nunca quebra o CI). Numa rodada de atualização, rode os dois. O residual global sem correção dentro das regras fica registrado em [docs/PLANO.md](../PLANO.md). O roteiro da rodada de versões está em `.claude/skills/atualizar-dependencias/SKILL.md`.

## O que roda e quando

| Peça         | Arquivo                                 | Papel                                                                                                        |
| ------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Script       | `scripts/checar-advisories.mjs`         | Consulta, compara e imprime o relatório. Sem dependências: só Node (`fetch` e `fs`).                         |
| Configuração | `scripts/checar-advisories.config.json` | Lista de repositórios (campo `repos`), aceites (campo `aceitos`) e janela de infra (`janelaInfraDias`, 180). |
| Workflow     | `.github/workflows/advisories.yml`      | Roda o autoteste e depois o script.                                                                          |

O workflow dispara em três situações:

- Todo dia às 10:23 UTC (07:23 em Brasília), por `schedule`. Pendência sem aceite quebra o job.
- Manualmente, em Actions, workflow Advisories, Run workflow. Também quebra o job se houver pendência.
- Em pull request que mexe em `package-lock.json`, `apps/gateway/package.json`, `apps/gateway/Dockerfile`, `scripts/checar-advisories.*` ou no próprio workflow. Em PR o script roda com `--informativo`: só falha de consulta quebra.

O relatório sai no stdout e no resumo do job (Actions, execução, Summary).

## O que é checado

A lista do config tem três tipos de repositório (campo `tipo`).

| Tipo      | O que é avaliado                                                                                                                                                                                                                                                                                                                                                                                                 | Exemplo                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `npm`     | Cada pacote citado no advisory contra todas as cópias dele no `package-lock.json`. Casa pelo nome. Lista "a, b" vira um nome por item. Nome fora do lockfile é avaliado contra o único pacote do repositório ou vira aviso. O campo `ecosystem` só anota.                                                                                                                                                        | nestjs/nest, fastify, Baileys  |
| `runtime` | Componente embutido no Node, fora do lockfile: o undici do Node que o `fetch` do gateway usa. Com o campo `imagem`, vale o Node fixado no `FROM` do estágio final do Dockerfile (lido de `deps/undici` no repositório nodejs/node naquela tag) e as releases de segurança mais novas da mesma linha (`nodejs.org/dist/index.json`). Estágio final sem versão exata (tag móvel ou digest puro) termina em exit 2. | nodejs/undici                  |
| `infra`   | Com `producao` preenchida: as faixas contra essa versão. Sem ela: advisories high e critical dos últimos `janelaInfraDias` dias.                                                                                                                                                                                                                                                                                 | traefik, Dokploy, redis, MinIO |

As faixas de versão dos advisories de repositório são texto livre (`>= 12.0.0 < 12.0.2 and < 11.2.4`, `< 12.0.3 || < 11.2.5`, `<7.0.0-rc12,<6.7.22`, `All`, `TBD`). O comparador do script devolve `afetada`, `nao-afetada` ou `indeterminada`. Na dúvida ele nunca diz `nao-afetada`. Faixa ambígua é desempatada por `patched_versions`: versão instalada maior ou igual à corrigida da mesma major.minor conta como não afetada. Sem desempate vira `indeterminada` e pede triagem humana. Os casos reais estão em `--autoteste`.

## Rodar localmente

Comandos do script, na raiz do repositório:

```bash
node scripts/checar-advisories.mjs                    # relatório markdown no stdout
node scripts/checar-advisories.mjs --json /tmp/a.json # também grava o resultado em JSON
node scripts/checar-advisories.mjs --autoteste        # testa o comparador, offline
node scripts/checar-advisories.mjs --informativo      # pendência não quebra (só exit 2)
node scripts/checar-advisories.mjs --config <cópia.json> --lockfile <outro-lock.json>  # simulação
```

A variável `CHECAR_ADVISORIES_CONFIG` troca o config padrão, como o `--config`.

O token vem de `GITHUB_TOKEN`, depois `GH_TOKEN`, depois `gh auth token`. Sem token o limite é de 60 requisições por hora e uma rodada faz uma requisição por repositório da lista (64 entradas no config em 02/12/2026), então faça `gh auth login` antes.

Códigos de saída:

| Código | Significado                                                                                                                  |
| ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `0`    | Nada pendente.                                                                                                               |
| `1`    | Pendência: advisory afetando ou indeterminado sem aceite válido, ou advisory de infra high/critical novo e não reconhecido.  |
| `2`    | Falha de consulta ou de config (API fora, rede, repositório renomeado sem config atualizado). Nunca fica verde por silêncio. |

O Node da sua máquina não conta. O runtime avaliado é o do `FROM node:26.13.1-bookworm-slim` do estágio final de `apps/gateway/Dockerfile`, que traz o undici 8.12.4. O script resolve `ARG`, espelho de registry (`mirror.gcr.io/library/node`) e estágio que herda de outro.

Quando sair advisory novo do undici ou release de segurança do Node (`security: true` em `nodejs.org/dist/index.json`) mais nova que a fixada, suba o `FROM` nos dois estágios do `apps/gateway/Dockerfile` (não existe aceite para isso) e confira `Runtime: Node ...` no log de boot depois do deploy. Release comum mais nova vira só aviso: a tag exata deixa de receber rebuild da base Debian.

Comando manual equivalente para um repositório, útil para conferir o script:

```bash
gh api 'repos/nestjs/nest/security-advisories?state=published&per_page=100' --paginate \
  --jq '.[] | [.ghsa_id, .severity, .published_at[0:10],
        (.vulnerabilities[]? | "\(.package.name) \(.vulnerable_version_range) → \(.patched_versions)")] | @tsv'
```

## Provar o binário nativo de sharp

O Baileys só carrega o sharp ao processar imagens, então o import sozinho não prova que o binário funciona. O script `scripts/smoke-sharp.cjs` exige sharp no mínimo 0.35.5 e librsvg no mínimo 2.63.2, processa PNG e SVG sintéticos e confere seis JPEGs por formato, dimensões e pixels. O `apps/gateway/Dockerfile` o executa depois do `npm prune`, como usuário `node` e com `--network=none`, e remove o script da imagem final.

Para repetir fora do Docker, rode a partir de `apps/gateway`, que resolve as dependências do workspace:

```bash
(cd apps/gateway && node ../../scripts/smoke-sharp.cjs)
```

## Ler o relatório

- Resultado, no topo: `nada pendente`, `N pendência(s)` ou `falha de consulta`.
- Runtime: qual Node e qual undici entraram na conta. É o do `FROM` do Dockerfile. A imagem em produção só segue esse pin depois do deploy que o levar: confira `Runtime: Node ...` no log de boot ou `node -p process.versions` no container.
- Achados: linha `PENDENTE` é afetada ou indeterminada sem aceite válido. `aceito até ...` é aceite vigente, com o motivo. A coluna `onde` mostra o caminho no lockfile, `N cópias` ou `(só dev)`.
- Infra sem versão de produção: as `Novas` falham (publicadas ou atualizadas depois do reconhecimento, marcadas como atualizadas após o reconhecimento). As `Reconhecidas` ficam recolhidas, pendentes da B-007 em [docs/STATUS.md](../STATUS.md).
- Cobertura: dependência direta de runtime de `apps/gateway/package.json` sem repositório no config.
- Avisos: aceite vencido, inválido ou sem uso; repositório redirecionado (renomeado); token recusado; advisories de pacote fora do lockfile (por exemplo `@nestjs/microservices`); Node fixado atrás da linha corrente.

## Aceitar um advisory

A decisão é do dono. Só aceite quando o advisory não se aplica ao uso do gateway ou quando a correção exige uma major fora do escopo. A entrada vai no campo `aceitos` do config. O campo está vazio em 02/12/2026.

Formato da entrada (valores de exemplo, sem aceite vigente):

```json
{
  "ghsa": "GHSA-p68q-wchp-6fh7",
  "pacote": "fastify",
  "motivo": "por que não se aplica AQUI (com arquivo e grep) e o que libera a correção",
  "revisarAte": "2026-11-30"
}
```

- `pacote` é o nome npm. No runtime é `undici`. Em infra com `producao`, é `owner/repo`.
- `revisarAte` (AAAA-MM-DD) vale o dia inteiro. Aceite vencido ou inválido volta a falhar. Use prazo curto, de até cerca de dois meses: o objetivo é revisar, não esquecer.
- O motivo precisa ser técnico e verificável, não "baixo risco".
- Aceite sem achado correspondente aparece em Avisos: remova do config.

Antes de propor aceite, veja se existe correção patch ou minor do pacote transitivo que o pai fixa. Um override escopado no `package.json` da raiz resolve sem esperar o mantenedor. Armadilha registrada como P-112 em [docs/PLANO.md](../PLANO.md): o npm 11.12.1 não aplica um override novo a dependência de workspace quando o lock já existe, e apagar a entrada do lock re-resolve a versão velha. Confira sempre com `npm ls <pacote>`. Se o override não pegou:

1. Edite a entrada do lock (`version`, `resolved` e `integrity` do registry), só se as dependências forem iguais.
2. Prove com `npm ci` e depois `npm install`: a versão não pode voltar.
3. Ponha um piso na guarda `scripts/verificar-deps-runtime.cjs`.

O `npm ls` passa a acusar `invalid` nessa entrada. As decisões de dependência estão em [docs/DECISOES_TECNICAS.md](../DECISOES_TECNICAS.md).

## Infra e reconhecimento das versões de produção

Cada repositório `infra` tem `producao` (versão ou `null`), `devCi` (informativo), `reconhecidoEm` e `motivoReconhecimento`. Em 02/12/2026 os cinco repositórios de infra do config (traefik, Dokploy, redis, MinIO e o fork do MinIO do dev) têm `producao: null`.

Com `producao: null`, a regra é esta:

- Aparecem os advisories high e critical dos últimos 180 dias.
- `reconhecidoEm` é o instante (ISO em UTC) em que a lista foi lida. Advisories publicados ou atualizados até esse instante ficam em "Reconhecidas" sem falhar. Os publicados ou atualizados depois falham, mesmo no mesmo dia. Data no futuro é erro de config.

### Como reconhecer a lista de infra

1. Rode o script e leia as linhas `Novas` do relatório.
2. Copie o instante da linha Rodada do relatório lido para `reconhecidoEm`.
3. Atualize `motivoReconhecimento`.

### Como preencher a versão de produção

Quando o dono trouxer as versões de produção (B-007, em [docs/STATUS.md](../STATUS.md): `traefik version`, versão do painel Dokploy, `INFO server` do Redis, imagem do MinIO):

1. Preencha `"producao": "3.6.7"` (formato de exemplo, sem o `v`).
2. A partir daí o repositório é avaliado como `npm`: toda faixa que pega a versão falha até atualizar a infra ou aceitar (`"pacote": "traefik/traefik"`).
3. O `reconhecidoEm` deixa de ser usado.

O MinIO de produção é o community arquivado (`minio/minio`, B-006). O fork do dev e do CI (`pgsty/minio`, redirecionado para `pgsty/silo`) não publica advisories: as correções saem nas release notes.

## Node e undici

O repositório `nodejs/node` não publica advisories de repositório. A fonte oficial de segurança do Node é <https://nodejs.org/en/blog/vulnerability>, que tem feed RSS. O undici embutido é coberto pelo tipo `runtime` (advisories de `nodejs/undici`), na versão que acompanha o Node fixado no Dockerfile. As releases de segurança do próprio Node são lidas de `nodejs.org/dist/index.json` (campo `security`).

O Node de produção não sobe mais sozinho com o cache do build (decisão D-023 em [docs/DECISOES_TECNICAS.md](../DECISOES_TECNICAS.md)): o gatilho para subir o `FROM` é o alerta deste script. Relação conferida entre a tag do Node e o undici embutido (arquivo `deps/undici/src/package.json` de cada tag):

| Node                     | undici |
| ------------------------ | ------ |
| 26.8.0 e 26.8.1          | 8.10.0 |
| 26.8.2, 26.9.0 e 26.10.0 | 8.10.2 |
| 26.13.1                  | 8.12.4 |

## Quando revisar a lista de repositórios

- Entrou dependência de runtime nova em `apps/gateway/package.json`: a seção Cobertura avisa. Inclua `{ "repo": "owner/repo", "tipo": "npm", "pacotes": ["nome"] }`. O owner e o repositório estão no campo `repository` de `node_modules/<pacote>/package.json`. Confira com `gh api repos/<owner>/<repo>`, porque o campo às vezes aponta nome antigo (`prisma/prisma` virou `prisma/orm`; `siimon/prom-client` virou `prometheus/client_js`).
- Aviso de redirecionamento (HTTP 301): o repositório foi renomeado ou transferido. Troque pelo nome novo.
- Peça nova de infra em produção: inclua um repositório `infra`.

## Notificação de falha do cron

- O e-mail de falha de workflow agendado vai para quem criou o workflow ou alterou o `cron` por último. Quem reativar um workflow desativado passa a receber.
- Só chega se essa pessoa ligou o e-mail de Actions (o padrão é não notificar). No GitHub: Settings, Notifications, System, Actions, marcar "Email" e "Only notify for failed workflows", Save.
- Em repositório público, o GitHub desativa o workflow agendado após 60 dias sem atividade no repositório.
- `schedule` e `workflow_dispatch` só funcionam com o arquivo na branch padrão (`main`).

## Fontes

- REST, List repository security advisories (parâmetros `state` e `per_page`, campos `vulnerable_version_range` e `patched_versions`; `ecosystem` documentado como enum, mas os dados reais trazem vazio e `typescript`): <https://docs.github.com/en/rest/security-advisories/repository-advisories>
- Paginação pelo header `link`: <https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api>
- Rate limit (60 por hora sem token; 1.000 por hora por repositório com `GITHUB_TOKEN`): <https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api>
- `gh api` (`--paginate`, `--jq`): <https://cli.github.com/manual/gh_api>
- `schedule` e `workflow_dispatch`: <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows>
- Notificações de workflow: <https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs>
- Resumo do job (`GITHUB_STEP_SUMMARY`, 1 MiB por step): <https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands>
- Segurança do Node: <https://nodejs.org/en/blog/vulnerability>
