# Como pedir mudanças

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Guia para o dono, que não programa e pede alterações a uma IA (Claude Code, aberto na pasta do projeto). Responde: como peço uma mudança no ConexoZenvo sem quebrar a produção, o contrato da API nem a documentação. Traz pedidos prontos para copiar, com os nomes reais das telas e das áreas do sistema.

## Três cuidados deste projeto

1. **Produção com números reais.** O sistema está em produção, e cada sessão é um número de WhatsApp real. Não existe ambiente de homologação: qualquer teste "em produção" atinge a frota real. Peça sempre teste local. Nunca peça para reiniciar o servidor de produção, desconectar ou deslogar uma sessão real "para ver se resolve": o WhatsApp pode derrubar a conta, e um novo login exige o celular de quem tem o número.
2. **Contrato da API.** O node n8n `n8n-nodes-conexozenvo-gateway`, publicado no npm, e outras integrações usam a API hoje. Mudança na API só pode acrescentar. Remover ou renomear um campo, mudar uma resposta ou um código de erro quebra quem já usa e exige uma versão nova da API, que é decisão sua. O node n8n fica em outro repositório: se ele também precisar mudar, é outro pedido.
3. **Deploy manual feito por você.** Juntar a alteração na `main` não publica nada. Quem publica é você, no painel do Dokploy: primeiro o gateway (a API), depois o painel. As mudanças de banco rodam sozinhas quando o gateway sobe. A IA nunca executa nada no Dokploy: ela descreve os passos para você seguir. O processo está em [Deploy e volta de versão](MANUTENCAO.md#deploy-e-volta-de-versão), e o que está no ar agora, em [Produção e código](STATUS.md#produção-e-código).

A lista completa do que a IA não deve fazer neste projeto está em [O que não fazer](MANUTENCAO.md#o-que-não-fazer).

## Como montar um bom pedido

1. Comece cada pedido num chat novo.
2. Diga quais documentos a IA deve ler (veja [Documentos que a IA deve ler](#documentos-que-a-ia-deve-ler)).
3. Explique o objetivo em uma frase, com o nome real da tela ou da área (veja [Nomes das telas do painel](#nomes-das-telas-do-painel) e [Áreas do sistema](#áreas-do-sistema)).
4. Diga o tipo da mudança: visual, funcional, regra de negócio, correção de erro ou mudança na API.
5. Liste as instruções específicas.
6. Diga o que não deve mudar.
7. Peça um plano antes de mexer nos arquivos e espere para aprovar.
8. Nomeie os documentos que devem ser atualizados (veja [Documentos a atualizar em cada mudança](#documentos-a-atualizar-em-cada-mudança)). "Atualize a documentação", sem dizer quais, é o mesmo que não pedir.
9. Peça teste local, o roteiro para você testar e a verificação do commit.

## O ciclo de uma alteração

1. Você faz o pedido com um dos [modelos de pedido](#modelos-de-pedido).
2. A IA apresenta o plano; você aprova ou pede ajuste.
3. A IA trabalha numa branch `feature/...`, nunca direto na `main`.
4. A IA testa localmente e roda as verificações de [Como testar alterações](MANUTENCAO.md#como-testar-alterações).
5. Você testa localmente com o roteiro que a IA entregar.
6. A IA atualiza os documentos, registra a mudança em `CHANGELOG.md`, seção Não lançado, no tipo que couber, e prepara o commit.
7. A alteração entra na `main` por pull request, depois que o CI passa.
8. Quando quiser publicar, você faz o deploy no Dokploy, com o passo a passo do modelo [Preparar o deploy manual](#preparar-o-deploy-manual).
9. Depois do deploy, a IA atualiza o que está em produção em `docs/STATUS.md` e move o bloco "Não lançado" do `CHANGELOG.md` para uma seção com a data do deploy ("AAAA-MM-DD Deploy").

## Quando pedir plano antes

Peça plano antes de qualquer alteração quando a mudança:

- mexe em mais de uma tela;
- muda a API, inclusive só para acrescentar;
- mexe no banco de dados;
- muda papéis, permissões ou chaves de API;
- mexe na proteção contra banimento, em campanhas, em sessões ou nos motores de WhatsApp;
- envolve deploy;
- pode quebrar algo que já funciona;
- deixa você em dúvida sobre o melhor caminho.

Para trocar um texto simples numa tela, o plano pode ser dispensado. Na dúvida, peça o plano.

## Documentos que a IA deve ler

| Documento                   | O que a IA encontra                                                | Quando pedir para ler                                  |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------ |
| `CLAUDE.md`                 | Regras de trabalho da IA neste projeto                             | Sempre                                                 |
| `docs/STATUS.md`            | Onde o projeto está, o que depende de você, o que está em produção | Sempre                                                 |
| `docs/MANUTENCAO.md`        | Como mexer com segurança: pastas, comandos, testes, deploy         | Sempre                                                 |
| `docs/FSD.md`               | Como o sistema funciona em detalhe: telas, regras, dados           | Sempre                                                 |
| `docs/ERROS.md`             | Erros que já aconteceram e como foram resolvidos                   | Sempre                                                 |
| `docs/DESIGN.md`            | Padrão visual do painel                                            | Mudança em tela                                        |
| `docs/PRD.md`               | O que o produto faz e as regras de negócio                         | Mudança de regra ou de escopo                          |
| `docs/INTEGRACAO.md`        | Contrato da API para integradores e para o node n8n                | Mudança na API                                         |
| `docs/ia/README.md`         | Guia para agentes de IA que usam a API                             | Mudança em rota usada por agentes de IA                |
| `docs/DECISOES_TECNICAS.md` | Por que cada tecnologia foi escolhida                              | Troca de biblioteca, de versão ou da forma de publicar |
| `docs/PLANO.md`             | O que já está planejado e o que está pendente                      | Pedido que talvez já esteja no plano                   |

## Documentos a atualizar em cada mudança

Peça que a IA atualize estes documentos no mesmo commit da alteração.

| O que a mudança mexe                      | Documentos a atualizar                                                                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campo, tela ou regra nova                 | `docs/FSD.md`; `docs/STATUS.md`; `CHANGELOG.md` (seção Não lançado, no tipo que couber); `docs/MANUTENCAO.md` se mudou o jeito de adicionar; `docs/COMO-PEDIR-MUDANCAS.md` se uma tela nasceu ou mudou de nome |
| Regra de negócio ou escopo do produto     | `docs/PRD.md`, além dos da linha acima                                                                                                                                                                         |
| Rota, campo ou resposta da API            | `docs/INTEGRACAO.md`; `docs/ia/` se a rota é usada por agentes de IA; `CHANGELOG.md` (seção Não lançado, no tipo que couber); o código de `packages/contracts` muda no mesmo commit                            |
| Padrão visual                             | `docs/DESIGN.md`                                                                                                                                                                                               |
| Dependência ou versão de biblioteca       | `docs/MANUTENCAO.md` (Stack e ambientes, onde ficam as versões); `docs/DECISOES_TECNICAS.md` se trocou a tecnologia ou houve decisão                                                                           |
| Variável de ambiente                      | `docs/MANUTENCAO.md` (nome e onde é lida, nunca o valor); `README.md` se muda o jeito de rodar                                                                                                                 |
| Banco de dados (tabela, campo, migration) | `docs/FSD.md` (modelo de dados); `docs/MANUTENCAO.md` (Banco de dados e persistência)                                                                                                                          |
| Forma de publicar ou servidor             | `docs/MANUTENCAO.md` (Deploy e volta de versão); `docs/DECISOES_TECNICAS.md` se foi uma decisão                                                                                                                |
| Erro encontrado e resolvido               | `docs/ERROS.md` (sintoma, causa, solução, prevenção); `docs/MANUTENCAO.md` se virou cuidado permanente                                                                                                         |
| Pendência nova ou resolvida               | `docs/PLANO.md`; `docs/STATUS.md`                                                                                                                                                                              |
| Deploy feito                              | `docs/STATUS.md` (Produção e código); `CHANGELOG.md` (o bloco Não lançado vira a seção "AAAA-MM-DD Deploy"); "Vale para" dos documentos tocados                                                                |
| Regra de trabalho da IA                   | `CLAUDE.md`                                                                                                                                                                                                    |

No `CHANGELOG.md`, toda mudança entra na seção "Não lançado", sob o tipo que couber: Adicionado, Modificado, Obsoleto, Removido, Corrigido ou Segurança. O projeto não numera versões e não cria tags: quando você faz o deploy, a IA move o bloco "Não lançado" para uma seção com a data do deploy.

O arquivo `docs/ia/ferramentas.json` é lido por um teste do CI: se uma rota usada pelos agentes de IA mudar e ele não for atualizado, o CI pode falhar.

## Nomes das telas do painel

O painel não tem menu lateral: a tela inicial mostra um cartão para cada área. Use no pedido o nome do cartão ou o título da tela.

| Cartão na tela inicial                     | Título no topo da tela                         | Endereço       | Arquivo no painel                           |
| ------------------------------------------ | ---------------------------------------------- | -------------- | ------------------------------------------- |
| (entrada)                                  | nome do produto, com "Entrar no painel" abaixo | `/login`       | `apps/dashboard/src/routes/Login.tsx`       |
| (página pública, sem login)                | "Conectar WhatsApp"                            | `/conectar`    | `apps/dashboard/src/routes/Conectar.tsx`    |
| (tela inicial)                             | "nome do produto · painel"                     | `/`            | `apps/dashboard/src/routes/Dashboard.tsx`   |
| Saúde do sistema (cartão sem tela própria) | não se aplica                                  | `/`            | `apps/dashboard/src/routes/Dashboard.tsx`   |
| Sessões                                    | "Sessões · WhatsApp"                           | `/sessions`    | `apps/dashboard/src/routes/Sessions.tsx`    |
| Atendimento                                | "Atendimento · todos os aparelhos"             | `/atendimento` | `apps/dashboard/src/routes/Atendimento.tsx` |
| Inbox                                      | "Inbox · mensagens"                            | `/inbox`       | `apps/dashboard/src/routes/Inbox.tsx`       |
| Event Monitor                              | "Event Monitor · tempo real"                   | `/monitor`     | `apps/dashboard/src/routes/Monitor.tsx`     |
| Webhooks                                   | "Webhooks · integrações"                       | `/webhooks`    | `apps/dashboard/src/routes/Webhooks.tsx`    |
| API keys                                   | "API keys · integrações"                       | `/api-keys`    | `apps/dashboard/src/routes/ApiKeys.tsx`     |
| Usuários (só OWNER vê)                     | "Usuários · equipe"                            | `/users`       | `apps/dashboard/src/routes/Users.tsx`       |
| Licença (só OWNER vê)                      | "Licença · licenciamento"                      | `/license`     | `apps/dashboard/src/routes/License.tsx`     |
| Marca (só OWNER vê)                        | "Marca · white-label"                          | `/branding`    | `apps/dashboard/src/routes/Branding.tsx`    |
| Auditoria (OWNER e ADMIN veem)             | "Auditoria · quem fez o quê"                   | `/audit`       | `apps/dashboard/src/routes/Audit.tsx`       |
| Proxies                                    | "Proxies · pool & rotação"                     | `/proxies`     | `apps/dashboard/src/routes/Proxies.tsx`     |
| Grupos                                     | "Grupos · gestão"                              | `/groups`      | `apps/dashboard/src/routes/Groups.tsx`      |
| Contatos                                   | "Contatos · verificar & canais"                | `/contacts`    | `apps/dashboard/src/routes/Contacts.tsx`    |
| Campanhas                                  | "Campanhas · disparo + anti-ban"               | `/campaigns`   | `apps/dashboard/src/routes/Campaigns.tsx`   |
| Logs & saúde                               | "Logs & saúde · observability"                 | `/health`      | `apps/dashboard/src/routes/Health.tsx`      |

Outros textos que aparecem nas telas e servem para descrever o pedido:

- Status de sessão: "Conectado", "Aguardando QR", "Código de pareamento", "Iniciando", "Parado", "Falhou", "Degradado".
- Semáforo do Atendimento: "Precisa responder", "Respondido", "Não preciso responder"; filtros "Precisa responder", "Não preciso", "Respondidas" e "Todos os aparelhos".
- Modelos de chave na tela API keys: "Atendimento / IA", "Somente leitura", "Completo (acesso total, como hoje)".
- Opções da campanha: "Atraso mín (s)", "Atraso máx (s)", "digitando…", "1º contato (guard-rail)", "iniciar já".

## Áreas do sistema

O sistema tem duas partes: o gateway (a API, em `apps/gateway`) e o painel (as telas, em `apps/dashboard`). Os tipos que as duas partes compartilham ficam em `packages/contracts`. Para pedidos que não são de tela, cite a área.

| Como chamar no pedido     | Pasta no código                                                              | O que cobre                                                                             |
| ------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Sessões                   | `apps/gateway/src/modules/sessions`                                          | Números conectados, QR, código de pareamento, link de conexão, motores BAILEYS e WWEBJS |
| Mensagens e caixa única   | `apps/gateway/src/modules/messaging`                                         | Envio, histórico, encaminhamento, Inbox e Atendimento                                   |
| Proteção contra banimento | `apps/gateway/src/modules/guardrail`                                         | Estado de saúde, quarentena, limiares, envio a contato frio                             |
| Campanhas                 | `apps/gateway/src/modules/campaigns`                                         | Disparo em massa, ritmo, teto diário, pausa                                             |
| Webhooks                  | `apps/gateway/src/modules/webhooks`                                          | Avisos para sistemas externos, tentativas, falhas de entrega                            |
| Proxies                   | `apps/gateway/src/modules/proxies`                                           | Pool de proxies, testes, Webshare, atribuição por sessão                                |
| Grupos                    | `apps/gateway/src/modules/groups`                                            | Grupos e leads                                                                          |
| Contatos                  | `apps/gateway/src/modules/contacts`                                          | Verificação de números, diretório, bloqueio, agenda                                     |
| Canais                    | `apps/gateway/src/modules/channels`                                          | Canais do WhatsApp                                                                      |
| Acesso                    | `apps/gateway/src/modules/iam`                                               | Login, usuários, papéis, chaves de API, licença, marca, auditoria                       |
| Saúde e métricas          | `apps/gateway/src/modules/health` e `apps/gateway/src/modules/observability` | Saúde do sistema, métricas, linha do tempo, taxa de resposta, limpeza de dados antigos  |
| Tempo real                | `apps/gateway/src/modules/events`                                            | Fluxo ao vivo do painel (Event Monitor e Atendimento)                                   |
| Banco de dados            | `apps/gateway/prisma`                                                        | Tabelas e migrations                                                                    |

## Modelos de pedido

Copie o modelo, troque o que está entre colchetes e apague o exemplo. Os exemplos mostram como pedir; não são funções planejadas.

### Adicionar um campo

Use quando quiser guardar e mostrar uma informação nova num cadastro que já existe.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md, docs/ERROS.md e docs/INTEGRACAO.md.

Objetivo: quero um campo novo [nome do campo] em [cadastro], mostrado na tela [nome da tela].
Exemplo: quero um campo "rótulo" (texto curto, opcional) em cada webhook, para saber para que serve cada um. Ele aparece na criação e na lista da tela Webhooks.

Tipo: funcional, com mudança no banco e na API.

Cuidados:
- O campo é opcional. Quem cria pela API sem ele, inclusive o node n8n, continua funcionando igual.
- Banco: crie uma migration nova. Não edite migration antiga nem apague ou recrie o banco.
- Se o tipo desse cadastro está em packages/contracts, atualize no mesmo commit.
- Valide o campo na API, com limite de tamanho.
- Não mude nenhum outro campo, rota ou resposta.

Antes de alterar qualquer arquivo, me apresente o plano: arquivos do gateway e do painel, a migration e os testes. Aguarde minha aprovação.

Depois de aplicar:
- teste localmente e me diga como conferir na tela;
- atualize no mesmo commit: docs/FSD.md (modelo de dados e tela), docs/MANUTENCAO.md se mudou o jeito de adicionar campo, docs/INTEGRACAO.md (cadastro na API), docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Adicionado);
- registre em docs/ERROS.md qualquer erro que aparecer e como resolveu;
- me diga se o deploy envolve gateway e painel e se tem migration.
```

### Criar uma tela nova

Use quando quiser uma tela que ainda não existe.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md, docs/DESIGN.md e docs/ERROS.md.

Objetivo: quero uma tela [nome da tela] para [o que fazer nela].
Exemplo: quero uma tela "Falhas de webhook" para ver os eventos que esgotaram as tentativas de entrega e reenviá-los com um botão. Hoje isso só existe pela API.

Tipo: funcional, só no painel. Se a API já tem o que a tela precisa, não crie rota nova; se faltar algo, pare e me pergunte.

Instruções:
- Siga o padrão das telas que já existem e o docs/DESIGN.md: cabeçalho com "←" e "Sair", estados de carregando, vazio e erro em texto.
- Adicione um cartão na tela inicial, visível só para os papéis que a API aceita nessa função.
- Peça confirmação antes de qualquer ação que não dá para desfazer.

Antes de alterar qualquer arquivo, me apresente o plano com os arquivos que vai criar e mudar. Aguarde minha aprovação.

Depois de aplicar:
- teste localmente e me passe um roteiro de teste;
- atualize no mesmo commit: docs/FSD.md (telas), docs/COMO-PEDIR-MUDANCAS.md (tabela de telas), docs/DESIGN.md se criou padrão visual novo, docs/MANUTENCAO.md se mudou o jeito de adicionar tela, docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Adicionado);
- me diga se o deploy é só do painel.
```

### Corrigir um erro

Use quando algo não funciona como deveria.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md e docs/ERROS.md.

Erro: [o que aconteceu, em uma frase].
Onde: tela [nome da tela] ou rota da API [rota], sessão [nome da sessão, se houver].
Quando: [data e hora aproximada].
Como reproduzir: [passos].
O que eu esperava: [resultado certo].
O que aconteceu: [resultado errado e a mensagem de erro exata].
Exemplo fictício: "Na tela Atendimento, uma conversa respondida pelo celular continua em 'Precisa responder' depois de 5 minutos."

Cuidados:
- Primeiro procure em docs/ERROS.md se isso já aconteceu.
- Descubra a causa antes de mudar código e me explique em linguagem simples.
- Reproduza localmente. Não reinicie o gateway de produção, não desconecte nem deslogue sessões reais e não mande mensagem de teste para números de clientes.
- Se precisar de log de produção, me diga o que procurar e onde (docs/MANUTENCAO.md, seção Diagnóstico em produção).
- Corrija só a causa; não aproveite para mexer em outras partes.
- Crie um teste que falha sem a correção e passa com ela.

Antes de corrigir, me apresente a causa e o plano. Aguarde minha aprovação.

Depois de corrigir:
- registre em docs/ERROS.md: sintoma, causa, solução e como evitar;
- atualize docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Corrigido);
- se a regra estava descrita errado, corrija docs/FSD.md; se virou cuidado permanente, atualize docs/MANUTENCAO.md;
- me diga como testar.
```

### Alterar uma regra de negócio

Use quando o sistema funciona, mas a regra precisa ser outra.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/PRD.md, docs/FSD.md, docs/INTEGRACAO.md e docs/ERROS.md.

Objetivo: mudar a regra [regra de hoje] para [regra nova].
Exemplo: hoje o atraso mínimo padrão entre os envios de uma campanha é 8 segundos; quero 15 segundos.

Tipo: regra de negócio.

Cuidados:
- Antes de mudar código, confira se a regra já é ajustável sem programar: configuração da instalação ou ajuste pela API, como os limiares da proteção contra banimento. Se for, me diga como ajustar e não mude código.
- Mudar um valor padrão da API muda o comportamento de quem não manda o campo, inclusive o node n8n. Me avise desse impacto antes.
- Me mostre onde a regra é aplicada e quais testes a cobrem.
- Não mude outras regras.

Antes de alterar, me apresente o plano e o impacto. Aguarde minha aprovação.

Depois de aplicar:
- teste o caso normal e os casos de erro;
- atualize no mesmo commit: docs/PRD.md (Regras de negócio), docs/FSD.md, docs/INTEGRACAO.md se a API mudou de comportamento, docs/ia/ se a regra muda o que um agente de IA pode fazer, docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Modificado);
- me diga como testar.
```

### Ajustar o visual

Use quando a mudança é só de aparência numa tela.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md, docs/DESIGN.md e docs/ERROS.md.

Objetivo: na tela [nome da tela], quero [o que ver diferente].
Exemplo: na tela Webhooks, quero uma coluna "Criado em" com a data de criação de cada webhook. A API já entrega essa data; a tela ainda não mostra.

Tipo: só visual, no painel. Não mude a API, o banco nem as regras de negócio. Se precisar de um dado que a API não entrega, pare e me pergunte.

Instruções:
- Siga docs/DESIGN.md: tema escuro, cor principal da marca nos destaques, estados de carregando, vazio e erro em texto.
- Não adicione biblioteca nova sem me perguntar.
- Mantenha os textos e nomes que já existem, salvo o que eu pedi.

Antes de alterar, me apresente o plano com os arquivos que vai mudar e, se possível, um desenho simples do resultado. Aguarde minha aprovação.

Depois de aplicar:
- me passe um roteiro de teste com o que mudou e o que não deveria ter mudado;
- atualize no mesmo commit: docs/DESIGN.md se criou padrão novo, docs/COMO-PEDIR-MUDANCAS.md se mudou o nome de uma tela, docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Modificado).
```

### Criar um filtro ou relatório

Use quando quiser achar ou resumir informações que o sistema já guarda.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md, docs/DESIGN.md e docs/ERROS.md.

Objetivo: na tela [nome da tela], quero filtrar ou resumir [o quê].
Exemplo: na tela Auditoria, quero filtrar por autor e por período (data inicial e data final).

Tipo: funcional, no painel e, se preciso, na API.

Cuidados:
- Na API, filtro novo entra como parâmetro opcional; sem ele, a resposta continua igual à de hoje.
- Mantenha a paginação que já existe.
- Mantenha o papel exigido hoje para ver a tela.

Antes de alterar, me apresente o plano. Aguarde minha aprovação.

Depois de aplicar:
- teste com filtro e sem filtro;
- atualize no mesmo commit: docs/FSD.md (tela e rota), docs/INTEGRACAO.md se a rota é usada por integradores, docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Adicionado).
```

### Mudar a API usada pelo n8n

Use quando uma integração, o node n8n ou um agente de IA precisa de algo novo da API.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md, docs/FSD.md, docs/INTEGRACAO.md, docs/ia/README.md e docs/ERROS.md.

Objetivo: quero que a API [o que deve passar a fazer].
Exemplo: quero que a lista de sessões traga também [informação].

Tipo: mudança no contrato da API.

Regras:
- Só acréscimo. Não remova, não renomeie e não mude o significado de rota, campo, código de erro ou status que já existe.
- Se não der para fazer só acrescentando, pare e me explique. Isso exige uma versão nova da API e a decisão é minha.
- Atualize packages/contracts no mesmo commit.
- Se a rota é usada pelas ferramentas de IA (docs/ia/ferramentas.json, que um teste do CI lê), atualize junto.
- Me diga se o node n8n, que fica em outro repositório, precisa mudar para usar o recurso novo. Não mexa nele aqui.

Antes de alterar, me apresente o plano. Aguarde minha aprovação.

Depois de aplicar:
- crie ou ajuste os testes da rota;
- atualize no mesmo commit: docs/INTEGRACAO.md, docs/ia/ se afetado, docs/FSD.md, docs/STATUS.md e CHANGELOG.md (seção Não lançado, tipo Adicionado);
- me diga como testar com uma chamada local.
```

### Revisar a segurança depois de uma mudança

Use depois de qualquer alteração que mexa em login, permissões, chaves, envio, upload ou endereços externos.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md (seção Cuidados de segurança), docs/FSD.md e docs/ERROS.md.

Revise a segurança da alteração [descreva a alteração ou cite a branch]. Não altere nada ainda: primeiro me entregue a lista de achados, do mais grave para o menos grave.

Confira pelo menos:
- nenhuma senha, chave, token ou dado pessoal real entrou em código, teste, log ou documento;
- toda rota nova exige login ou chave e tem o papel mínimo certo;
- chave de API com escopo não alcança a rota nova sem um escopo que a libere;
- dados que vêm de fora (corpo, parâmetros, arquivos) são validados e têm limite de tamanho;
- endereço externo informado por usuário (webhook, mídia, foto) passa pela regra que recusa rede interna;
- os logs não gravam segredo;
- ações feitas com o login do painel continuam protegidas contra pedido forjado vindo de outro site;
- a auditoria continua registrando as alterações.

Para cada achado: onde está, o risco em linguagem simples e a correção proposta.

Depois que eu aprovar as correções:
- registre em docs/STATUS.md os achados e o que foi corrigido;
- registre em docs/ERROS.md cada problema corrigido;
- se virou cuidado permanente, atualize docs/MANUTENCAO.md (Cuidados de segurança);
- o que ficar para depois vai para docs/PLANO.md;
- registre em CHANGELOG.md (seção Não lançado, tipo Segurança).
```

### Preparar a alteração para commit

Use quando a alteração está pronta e testada.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md (seção Como testar alterações), docs/FSD.md e docs/ERROS.md.

Prepare a alteração para commit:
1. Confira que estamos numa branch feature/..., não na main.
2. Rode git status e me mostre os arquivos alterados. Nenhum .env nem credencial pode entrar.
3. Rode as verificações de docs/MANUTENCAO.md (Como testar alterações) e me mostre o resultado.
4. Confira a tabela "Documentos a atualizar em cada mudança" de docs/COMO-PEDIR-MUDANCAS.md, diga quais documentos esta alteração exige e confirme que estão atualizados.
5. Se mudou payload da API, confirme que packages/contracts está no mesmo commit.
6. Proponha a mensagem de commit no padrão do CLAUDE.md e só faça o commit depois do meu ok.
7. Me diga se a alteração exige deploy do gateway, do painel ou dos dois, e se tem migration.
```

### Preparar o deploy manual

Use quando quiser publicar em produção o que já está na `main`.

```text
Leia CLAUDE.md, docs/STATUS.md (seções O que depende do dono e Produção e código), docs/MANUTENCAO.md (seção Deploy e volta de versão), docs/FSD.md e docs/ERROS.md.

Quero publicar a main atual em produção. Não execute nada no Dokploy nem no servidor: só me prepare o passo a passo.

Me entregue:
1. O que mudou desde o último deploy documentado, em linguagem simples.
2. Se há migration nova e o que ela faz com os dados.
3. Se há variável de ambiente nova ou alterada: só o nome e onde configurar, nunca o valor.
4. A ordem: gateway primeiro, depois o painel, e o que conferir entre um e outro.
5. O que pode afetar as sessões conectadas durante a troca e como reduzir o risco.
6. Como conferir que deu certo: saúde do sistema, sessões conectadas e um envio de teste para um número meu.
7. Como voltar para a versão anterior se algo der errado.
8. Pendências em docs/STATUS.md que eu devo resolver antes.

Depois que eu confirmar que o deploy foi feito:
- atualize docs/STATUS.md (Produção e código) com o commit e a data;
- mova o bloco "Não lançado" do CHANGELOG.md para uma seção com a data do deploy ("AAAA-MM-DD Deploy");
- atualize o "Vale para" dos documentos tocados.
```

### Investigar um problema em produção

Use quando algo está errado no sistema publicado e você quer entender antes de agir.

```text
Leia CLAUDE.md, docs/STATUS.md, docs/MANUTENCAO.md (seção Diagnóstico em produção), docs/FSD.md e docs/ERROS.md.

Problema em produção: [o que está acontecendo]. Sessão: [nome]. Desde: [data e hora].
Exemplo fictício: "A sessão vendas2 está em 'Aguardando QR' desde as 8h e ninguém mexeu nela."

Regras:
- Só diagnóstico. Não reinicie o gateway, não desconecte, não deslogue, não apague a sessão e não peça QR novo sem me consultar.
- Me diga quais telas e logs devo olhar (Logs & saúde, Event Monitor, linha do tempo da sessão) e o que procurar.
- Separe as causas possíveis: credencial perdida, falha de rede ou de proxy, restrição do WhatsApp e falha do sistema.
- Proponha a ação de menor risco e espere a minha decisão.

Depois:
- se achar a causa e corrigir, registre em docs/ERROS.md;
- atualize docs/STATUS.md;
- o que ficar pendente vai para docs/PLANO.md.
```

### Testar a alteração

Use depois que a IA aplicar a mudança, antes do commit.

```text
Crie um roteiro de teste manual, para eu fazer localmente, que valide esta alteração.

Considere:
- o que mudou na tela ou na API;
- o que não deveria ter mudado;
- quais telas preciso abrir;
- quais ações preciso fazer;
- o resultado esperado de cada passo;
- como perceber se algo quebrou.

Não use números de clientes no teste. Explique em linguagem simples.
```

### Conferir a documentação

Use no fim de qualquer alteração, antes do commit.

```text
Com a alteração aplicada, verifique quais documentos precisam mudar. Use a tabela "Documentos a atualizar em cada mudança" de docs/COMO-PEDIR-MUDANCAS.md.

Para cada documento da tabela, diga se precisa mudar e por quê. Atualize só os que precisam. Não escreva no documento algo que o código não faz.
```

## Checklist antes de aceitar uma alteração

```text
[ ] A IA leu os documentos e apresentou o plano antes de mexer.
[ ] A mudança ficou dentro do que eu pedi.
[ ] A API não perdeu nem mudou rota, campo, resposta ou código de erro; só ganhou coisas novas.
[ ] Se a API mudou, packages/contracts mudou no mesmo commit.
[ ] Se o banco mudou, foi por migration nova; nenhuma migration antiga foi editada.
[ ] As verificações de docs/MANUTENCAO.md (Como testar alterações) passaram.
[ ] Eu testei localmente com o roteiro da IA.
[ ] Os documentos da tabela "Documentos a atualizar em cada mudança" estão no mesmo commit.
[ ] Nenhuma senha, chave, token ou dado pessoal real entrou em código ou documento.
[ ] O trabalho está numa branch feature/..., não na main.
[ ] A IA disse se o deploy é do gateway, do painel ou dos dois, e se tem migration.
[ ] Nada foi executado no Dokploy nem em produção sem a minha ordem.
```
