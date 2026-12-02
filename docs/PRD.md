# PRD do ConexoZenvo

> Última revisão: 02/12/2026 · Responsável: Diogo · Vale para: main no commit 2516b5b

Documento de requisitos do produto, para o dono, para clientes e para quem aprova mudanças. Responde: o que o ConexoZenvo faz hoje, para quem e com quais regras. Não trata de tecnologia. O funcionamento em detalhe está em [FSD.md](FSD.md), o contrato da API em [INTEGRACAO.md](INTEGRACAO.md) e as escolhas técnicas em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md).

Este PRD descreve o código da `main` no commit `2516b5b`. Parte desse código ainda não foi publicada em produção; o que está no ar fica registrado em [STATUS.md](STATUS.md#produção-e-código).

## Visão geral do produto

O ConexoZenvo opera vários números de WhatsApp de uma empresa a partir de um só lugar. Ele tem duas portas de entrada: um painel web, usado pela equipe, e uma API, usada por outros sistemas, como fluxos do n8n, agentes de IA e CRMs. O sistema envia e recebe mensagens, avisa outros sistemas sobre o que acontece em cada número, junta as conversas de todos os números numa caixa única de atendimento, dispara campanhas e mede a saúde de cada número para reduzir o risco de banimento.

- **Nome:** ConexoZenvo. Cada instalação mostra o nome configurado na tela Marca; o padrão é "WhatsApp Gateway".
- **Público principal:** empresas que atendem e prospectam clientes por WhatsApp com mais de um número e querem automatizar parte desse trabalho.
- **Benefício esperado:** a equipe e as automações usam os mesmos números, com controle de acesso, sem perder conversas nem eventos, e com freio automático quando um número corre risco.
- **Contexto de uso:** o produto é instalado no servidor do cliente. Uma instalação atende uma empresa: tem uma licença, uma marca e uma equipe. A conexão com o WhatsApp não usa o canal oficial da Meta: o número é vinculado como um aparelho conectado, o mesmo mecanismo do WhatsApp Web. Por isso o WhatsApp pode restringir a conta, e a proteção do produto reduz esse risco sem eliminá-lo.
- **Motores de conexão:** cada número conecta por um de dois motores, o principal ou o alternativo. Este documento usa os nomes que o painel mostra: BAILEYS para o principal ("Baileys (recomendado)" na criação) e WWEBJS para o alternativo ("WhatsApp Web.js").

## Problema que o sistema resolve

Sem o sistema, uma empresa que usa vários números de WhatsApp enfrenta estes problemas:

- **Conversas espalhadas:** cada número fica num celular, e ninguém sabe quais clientes estão esperando resposta.
- **Sem porta para automação:** fluxos do n8n e agentes de IA não têm como enviar nem ler mensagens de um número comum.
- **Risco de banimento:** mensagens em volume para quem nunca falou com o número podem levar o WhatsApp a restringir a conta, e a empresa só percebe quando o número cai.
- **Mensagens duplicadas:** quando uma automação repete um envio depois de uma falha, o cliente recebe a mesma mensagem duas vezes.
- **Eventos perdidos:** se o sistema que recebe os avisos sai do ar, o que chegou nesse intervalo se perde.
- **Pouco controle:** não se sabe quem da equipe fez o quê, nem o que cada integração pode fazer.

## Objetivos do sistema

### Objetivo principal

Permitir que uma empresa opere vários números de WhatsApp, por pessoas e por automações, com controle de acesso, visão única do atendimento e proteção contra banimento.

### Objetivos específicos

1. Conectar e manter vários números, que voltam sozinhos depois de um reinício do servidor.
2. Oferecer uma API estável para automações e agentes de IA enviarem e lerem mensagens.
3. Avisar sistemas externos de cada evento, sem perder eventos quando o destino cai.
4. Juntar as conversas de todos os números numa caixa única, com triagem do que precisa de resposta.
5. Disparar campanhas com ritmo controlado e pausa automática quando o número corre risco.
6. Medir a saúde de cada número e barrar primeiros contatos quando ele está em risco.
7. Controlar o acesso: papéis no painel, chaves de API com permissão e trilha de auditoria.
8. Ser vendável como produto instalado: licença que limita usuários e números, e marca própria do cliente.

## Personas e perfis de usuário

Os quatro papéis do painel aparecem com o nome do sistema (OWNER, ADMIN, OPERATOR, VIEWER). Os demais perfis usam a API ou uma página pública.

| Perfil                | Descrição simples                                                                                            | Principais ações no sistema                                                                                | Permissões básicas                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| OWNER                 | Dono da instalação; o primeiro usuário, criado no primeiro início                                            | Gere equipe, licença e marca; faz tudo o que o ADMIN faz                                                   | Acesso total                                                                              |
| ADMIN                 | Administrador da operação                                                                                    | Cria e apaga números; configura webhooks, proxies e chaves de API; ajusta a proteção; lê a auditoria       | Tudo, menos equipe, licença e marca                                                       |
| OPERATOR              | Atendente ou operador do dia a dia                                                                           | Conecta números já criados, envia mensagens, atende na caixa única, roda campanhas, gere grupos e contatos | Consulta e altera a operação diária                                                       |
| VIEWER                | Quem só acompanha                                                                                            | Vê números, conversas, campanhas e saúde                                                                   | Só consulta                                                                               |
| Integrador            | Sistema externo que usa a API com uma chave                                                                  | Envia e lê mensagens, consulta a saúde dos números, recebe eventos por webhook                             | O que a chave permite                                                                     |
| Fluxo do n8n          | Automação no n8n com o node `n8n-nodes-conexozenvo-gateway`, publicado no npm e mantido em outro repositório | As mesmas do integrador                                                                                    | O que a chave permite                                                                     |
| Agente de IA          | Assistente automático que conversa pelo número                                                               | Lê conversas, responde, marca como lida, mostra "digitando", verifica números                              | Chave com o modelo "Atendimento / IA" (recomendado); guia em [ia/README.md](ia/README.md) |
| Cliente final do link | Pessoa de fora que recebe um link para conectar o próprio número                                             | Abre a página "Conectar WhatsApp" e lê o QR                                                                | Só aquela sessão, só durante a validade do link                                           |

## Escopo atual

Funcionalidades que existem no código. A marca "(painel)" indica que há tela; "(API)" indica que só a API oferece.

### Acesso e equipe

- Entrar no painel com usuário e senha; o acesso se renova sozinho enquanto o painel está em uso, e todas as telas têm o botão "Sair". (painel)
- Gerir a equipe na tela Usuários: criar, mudar o papel, redefinir a senha e remover. (painel)
- Ver, instalar e remover a licença na tela Licença. (painel)
- Trocar o nome do produto, a cor principal, o logo e o ícone da aba na tela Marca. (painel)
- Ver quem fez o quê na tela Auditoria, com data, autor, ação, resultado e endereço de origem. (painel)
- Criar, listar e revogar chaves de API na tela API keys, com três modelos prontos: "Atendimento / IA", "Somente leitura" e "Completo (acesso total, como hoje)". (painel)

### Números de WhatsApp

- Criar uma sessão (um número), escolhendo o motor BAILEYS ou WWEBJS e, se quiser, um proxy. (painel)
- Conectar lendo um QR ou digitando no celular um código de pareamento; pedir um QR novo. (painel)
- Gerar um link de conexão para uma pessoa de fora conectar o número sem entrar no painel. (painel)
- Iniciar, parar, reiniciar, desconectar e remover sessões; renomear; filtrar por nome, status e número; ordenar a lista. (painel)
- Mudar o recado, o nome e a foto do perfil da conta. (API)
- Consultar e ajustar a configuração de envio de cada sessão. (API; ver [Limitações atuais](#limitações-atuais))
- Saber se cada conta conectada é pessoal ou Business. (API)

### Mensagens

- Enviar texto e arquivo. (painel e API)
- Enviar texto com menções, mídia a partir de um endereço da internet, localização e enquete; reagir; marcar como lida; mostrar "digitando". (API)
- Encaminhar uma mensagem para até 5 destinos. (painel e API)
- Ler conversas e histórico e baixar a mídia recebida. (painel e API)
- Buscar mensagens por termo. (API)
- Importar conversas anteriores à conexão e arquivar, fixar, silenciar ou marcar conversa como não lida. (API, só no motor WWEBJS)

### Atendimento e Inbox

- Atendimento: caixa única com as conversas de todos os números, semáforo "Precisa responder", "Respondido" e "Não preciso responder", filtro por aparelho, resposta em texto e atualização ao vivo. (painel)
- Inbox: conversas de um número conectado, com envio de texto e arquivo. (painel)
- As mesmas listas e contadores pela API, para painéis externos. (API)

### Campanhas

- Criar campanha na tela Campanhas: sessão, nome, tipo, mídia por endereço da internet, mensagem, destinatários, atraso mínimo e máximo, "digitando…", "1º contato (guard-rail)" e "iniciar já". (painel)
- Definir teto diário e agendamento; enviar até 100.000 destinatários por campanha. (API)
- Iniciar, pausar, retomar, cancelar e remover; acompanhar o progresso. (painel e API)
- Consultar cada destinatário e o resultado do envio. (API)

### Proteção contra banimento

- Ver o estado de saúde de cada número, com taxa de resposta, entrega, leitura e uma nota de 0 a 100. (API)
- Mudar o estado à mão para quarentena, aquecimento, ativa ou pausa. (API)
- Ajustar os limiares da avaliação sem publicar nova versão. (API)
- Receber aviso quando o estado muda, quando um envio é barrado e quando o WhatsApp impõe pausa temporária. (webhook)

### Contatos e canais

- Verificar se números têm WhatsApp, ver o diretório de contatos e a foto de perfil, bloquear e desbloquear. (painel e API)
- Salvar e remover contato na agenda da conta. (API)
- Criar canal, consultar, seguir e deixar de seguir. (painel e API)

### Grupos

- Listar e criar grupos, gerir participantes, gerar e revogar convite, sair do grupo. (painel)
- Mudar assunto, descrição, foto e travas; aprovar ou recusar pedidos de entrada. (API)
- Extrair leads: membros do grupo com nome e telefone, quando o telefone é conhecido. (API)

### Proxies

- Cadastrar proxies um a um ou em lote, apagar em lote, ativar, desativar e testar um ou todos. (painel)
- Importar os proxies da conta Webshare, fornecedor de proxies. (painel)
- Atribuir proxy a cada sessão e ver quais proxies estão em uso. (painel)
- Atribuir proxy fixo, faixa do pool ou rodízio global, com estratégia fixa, rodízio, menor latência ou aleatória. (painel e API)

### Integrações

- Webhooks: cadastrar destinos, escolher eventos, ativar, desativar, testar e remover. (painel)
- Ver e reenviar os eventos que esgotaram as tentativas de entrega. (API)
- Node `n8n-nodes-conexozenvo-gateway` para o n8n, publicado no npm. A versão publicada não é verificável neste repositório.
- Guia e definições de ferramentas para agentes de IA em [ia/README.md](ia/README.md).

### Acompanhamento

- Tela inicial com um cartão para cada área e o cartão "Saúde do sistema", atualizado a cada 5 segundos. (painel)
- Logs & saúde: métricas do servidor, sessões por status e linha do tempo de cada sessão. (painel)
- Event Monitor: fluxo ao vivo dos últimos 200 eventos, com filtro de texto. (painel)
- Taxa de resposta por sessão em 7 e 30 dias e contagem de destinatários novos em 30 dias. (API)
- Métricas para uma ferramenta de monitoramento externa, protegidas por token. (API)

## Fora do escopo

O que o produto não faz hoje:

- Não usa o canal oficial da Meta: não há modelos de mensagem aprovados, janela de 24 horas nem indicador oficial de qualidade.
- Não registra autorização nem descadastro de contatos; quem integra responde por isso.
- Não detecta quando um contato bloqueia ou denuncia o número, porque o WhatsApp não informa.
- Não atende várias empresas isoladas na mesma instalação.
- Não personaliza o texto da campanha com variáveis nem varia o texto entre destinatários.
- Não captura votos de enquete.
- Não troca o motor de uma sessão já criada.
- Não convida usuários por e-mail: o OWNER cria o usuário com senha.
- Não oferece fluxo ao vivo para integradores com chave; para eles, o tempo real é o webhook.

Já estão planejados, sem código hoje: o canal oficial da Meta, a governança de autorização de contatos, o uso por várias empresas na mesma instalação e uma versão nova da API para mudanças incompatíveis. O que cada um inclui, a ordem e o estado estão em [PLANO.md](PLANO.md#fases-pendentes).

## Regras de negócio

Detalhe de cada regra, com os valores exatos e onde o código a aplica: [FSD.md](FSD.md). Valores marcados "padrão" podem ser mudados: a maioria na configuração da instalação ([variáveis de ambiente](MANUTENCAO.md#variáveis-de-ambiente)); a validade do link, o atraso da campanha e as tentativas do webhook, em cada cadastro.

### Regras do contrato da API

1. A API está em produção e é usada por integrações, inclusive o node n8n publicado. Mudança na API só pode acrescentar; remover, renomear ou mudar o significado de rota, campo ou resposta exige uma versão nova da API, com a atual mantida.

### Regras de acesso

2. Só entra no painel quem tem usuário e senha. O login aceita até 10 tentativas por minuto por endereço de origem.
3. Os papéis, do menor para o maior, são VIEWER, OPERATOR, ADMIN e OWNER. Cada papel pode tudo o que o anterior pode.
4. Sem regra própria da ação, consultar exige VIEWER e alterar exige OPERATOR.
5. Criar, renomear e apagar sessão, gerir webhooks, proxies e chaves de API, ajustar os limiares da proteção e ler a auditoria exigem ADMIN.
6. Gerir usuários, licença e marca exige OWNER.
7. Sempre existe ao menos um OWNER: o sistema recusa rebaixar ou remover o último.
8. Trocar o papel de um usuário ou redefinir a senha dele encerra as sessões abertas desse usuário; o acesso já emitido vale no máximo 15 minutos (padrão).
9. No primeiro início, sem usuários, o sistema cria um OWNER com o usuário e a senha definidos na configuração da instalação.

### Regras das chaves de API

10. Só quem tem papel ADMIN ou superior, logado no painel, cria chave. O texto da chave aparece uma única vez. Chave revogada é recusada.
11. Chave Completa, sem escopo, age como ADMIN em toda rota que aceita chave. Toda chave criada antes da versão com escopos é Completa. Essa versão está na `main` desde 01/12/2026 e ainda não foi publicada; na versão em produção, toda chave age como Completa ([STATUS.md](STATUS.md#produção-e-código)).
12. Chave com escopo age como OPERATOR e só alcança as ações dos seus escopos; qualquer outra rota é recusada com o motivo da recusa.
13. A gestão de usuários, licença, marca, auditoria, chaves e links de conexão, e o fluxo ao vivo, aceitam só o login do painel, nunca uma chave.

### Regras da licença

14. Sem licença válida, a instalação funciona em modo comunidade, com limites de usuários e de sessões definidos na configuração (padrão: 1 usuário e 1 sessão).
15. A licença é conferida no próprio servidor, sem consulta pela internet. Ela pode ser perpétua ou ter validade; vencida ou adulterada, a instalação volta ao modo comunidade. A validade é conferida quando o servidor inicia e quando a licença é instalada ou removida: licença que vence com o servidor no ar continua valendo até o próximo reinício.
16. Criar usuário ou sessão além do limite é recusado com uma mensagem que cita o limite. O limite de sessões conta todas as sessões cadastradas, conectadas ou não.

### Regras das sessões

17. O nome da sessão é único e tem de 1 a 64 caracteres: letras sem acento, números, `_` e `-`. O nome não pode ser igual ao identificador de outra sessão. A sessão pode ser chamada pelo nome ou pelo identificador.
18. O motor é escolhido na criação, BAILEYS (padrão) ou WWEBJS, e não muda depois.
19. Depois de um reinício do servidor, voltam sozinhas as sessões com início automático (ligado por padrão na criação) que estavam conectadas, iniciando, aguardando QR ou código, ou degradadas. Sessão parada ou com falha não volta. Conta que já estava conectada volta sem novo QR.
20. Iniciar, parar, reiniciar, desconectar, remover, pedir QR novo e pedir código de pareamento na mesma sessão acontecem um de cada vez: o segundo pedido espera o primeiro terminar e não é recusado por isso. Só o pedido de QR novo feito pela página pública do link é recusado enquanto outra operação estiver em andamento.

### Regras do link de conexão

21. O link serve só para sessão BAILEYS parada e sem conta conectada; ele nunca derruba uma conta conectada.
22. A validade padrão é de 24 horas, de 10 minutos a 72 horas. Cada link permite até 5 pedidos de QR novo, com 30 segundos entre eles. O link é consumido quando a conta conecta.
23. Se o número esperado foi informado e outro número conecta, o sistema desfaz a conexão e revoga o link.

### Regras de envio

24. Só se envia por sessão com status "Conectado"; fora disso, o envio é recusado.
25. Contato frio é o primeiro contato com quem ainda não conversou com o número. No envio pela API, quem envia declara se é frio. Na campanha com "1º contato (guard-rail)" marcado, todo envio é frio. No encaminhamento, destino sem mensagem recebida vira frio mesmo que o pedido diga o contrário.
26. Repetir um envio com a mesma chave de idempotência não envia de novo e devolve o resultado anterior. A mesma chave com outro destino ou outro conteúdo é recusada. A chave vale por 90 dias (padrão).
27. Encaminhar aceita de 1 a 5 destinos por pedido, sem repetir. Mensagem já "encaminhada com frequência" vai para 1 destino só. Os destinos recebem um por vez, com 1 a 3 segundos entre eles.
28. Limites de mídia: até 64 MB por endereço da internet (padrão) e 100 MB por arquivo enviado; no motor WWEBJS, até 24 MB.
29. Cada mensagem enviada registra a origem, API ou celular, para que uma automação saiba quando um humano assumiu a conversa. Reação feita pelo celular não conta como resposta humana.

### Regras da proteção contra banimento

30. Cada sessão tem um estado de saúde: `ativa`, `throttled` (desacelerada), `aquecimento`, `quarentena`, `banida` ou `pausa_manual`.
31. Em `quarentena`, `banida` ou `pausa_manual`, todo envio frio é recusado com o aviso de sessão em quarentena, e o sistema publica um aviso de envio bloqueado. Envio que não é frio continua permitido.
32. Quando o WhatsApp sinaliza restrição temporária, todos os envios da sessão param até o prazo, frios ou não, e voltam sozinhos quando o prazo vence. Só o motor BAILEYS recebe esse sinal.
33. A amostra da avaliação são os primeiros contatos com mais de 72 horas; conta como resposta o retorno do contato em até 72 horas.
34. A avaliação compara a taxa de resposta da sessão com a mediana das sessões da instalação, ou com 35% quando não há mediana (padrão). Abaixo de 60% dessa base, `quarentena`; abaixo de 75%, `throttled`; com amostra menor que 20, `aquecimento`; na base ou acima, `ativa`; entre os limites, o estado não muda. Um ADMIN ajusta esses números sem nova versão.
35. A avaliação só grava o novo estado com a proteção automática ligada na configuração da instalação. O padrão de instalação nova é o modo observação, que mede e não aplica. Em produção, a proteção ligada é o estado oficial desde 18/08/2026 (D-017, em [DECISOES_TECNICAS.md](DECISOES_TECNICAS.md)); a conferência ao vivo está em [STATUS.md](STATUS.md#não-verificado).
36. A `quarentena` dura no mínimo o período de espera (padrão: 48 horas). Quarentena aplicada à mão só sai à mão.
37. `banida` e `pausa_manual` não mudam pela avaliação automática: saem só por mudança manual. A restrição temporária do WhatsApp não leva a `banida` (D-022). O sistema só aplicaria `banida` diante de um sinal de banimento sem prazo vindo do WhatsApp, com a proteção automática ligada; hoje nenhuma parte do sistema capta esse sinal, e a mudança manual não oferece esse estado. Na prática, nenhuma sessão passa a `banida`.
38. Um OPERATOR pode mudar o estado à mão para `quarentena`, `aquecimento`, `ativa` ou `pausa_manual` a qualquer momento, com a proteção automática ligada ou não.
39. Desconexão da conta não conta como banimento.
40. Hoje `throttled` e `aquecimento` não limitam o volume de envio; o limite diário e a curva de aquecimento da sessão são só informativos.
41. O produto reduz o risco de restrição; não garante que o WhatsApp não restrinja a conta.

### Regras das campanhas

42. O intervalo entre envios é sorteado entre o atraso mínimo e o máximo da campanha (padrão: 8 e 25 segundos). Somando todas as campanhas, a instalação faz no máximo um envio de campanha a cada 8 segundos.
43. Campanha com "1º contato (guard-rail)" em sessão em `quarentena`, `banida` ou `pausa_manual` é pausada, sem marcar os destinatários como falha.
44. Sob restrição temporária do WhatsApp, a campanha reprograma os envios para depois do prazo, sem mudar de estado.
45. O teto diário conta o dia no fuso da sessão. Atingido o teto, a campanha pausa e só volta quando alguém a retoma.

### Regras dos webhooks

46. Um webhook ouve uma sessão ou todas, e escolhe os eventos que recebe, ou todos.
47. Com segredo cadastrado, cada entrega vai assinada, e o destino pode conferir a origem.
48. Se o destino não confirma, o sistema tenta de novo (padrão: 5 tentativas; máximo: 20). Esgotadas as tentativas, o evento vai para a lista de falhas e pode ser reentregue.
49. Endereço de rede interna é recusado no cadastro e na entrega, salvo liberação na configuração da instalação. Redirecionamento do destino não é seguido.
50. Status de sessão repetido não gera novo evento; só a mudança gera.

### Regras do Atendimento

51. O semáforo de cada conversa: "Precisa responder" quando a última mensagem é do contato; "Respondido" quando a última é da empresa, inclusive pelo celular; "Não preciso responder" quando alguém marcou à mão.
52. Mensagem nova do contato devolve a conversa para "Precisa responder".
53. Se chegou mensagem mais nova enquanto alguém marcava "Não preciso responder", nada é gravado.
54. Grupos, listas de transmissão, status e canais não entram na caixa única.
55. Reação não muda o semáforo.
56. A caixa única mostra o que passou pelo sistema desde a conexão; conversa anterior só aparece depois de importada, o que só o motor WWEBJS faz.

### Regras de contatos e proxies

57. A verificação de números aceita até 50 números por pedido.
58. Os leads de grupo trazem por padrão só os membros com telefone conhecido; os demais podem ser incluídos sem telefone.
59. Proxy fixo é de uma sessão só. Usar o mesmo proxy fixo em outra sessão exige escolher compartilhar de forma explícita: no painel, escolher na lista um proxy marcado em vermelho. Proxy desativado ou morto não pode ser atribuído como fixo. Faixa do pool e rodízio global podem dividir proxies entre sessões.
60. Sessão com proxy atribuído (fixo, faixa do pool ou rodízio global) não conecta direto quando não há proxy utilizável: fica em falha. O proxy fixo nunca é trocado sozinho. Conexão direta só acontece em sessão sem proxy e com a exigência de proxy desligada na configuração da instalação (padrão: desligada). Com a exigência ligada, sessão sem proxy também não conecta.
61. Proxy ainda não testado é utilizável; proxy morto (reprovado no teste ou numa falha de uso) ou desativado não é. O sistema testa os proxies de novo a cada 30 minutos (padrão).
62. Ao criar sessão com o nome de uma sessão apagada, o sistema sugere o proxy que ela usava.

### Regras de auditoria e retenção

63. Toda alteração pedida pela API ou pelo painel fica na auditoria, com autor, data, ação, resultado e endereço de origem, inclusive as que falham e as tentativas de login. Pedido recusado antes de chegar à ação (sem credencial, sem permissão ou acima do limite de tentativas) não fica registrado. As ações sobre mensagens (enviar, reagir, marcar como lida, encaminhar) ficam de fora.
64. O sistema apaga dados antigos sozinho (padrões): mensagens, reações e intenções de envio após 90 dias; conteúdo bruto das mensagens após 7 dias; linha do tempo das sessões após 30 dias; auditoria após 180 dias.

## Informações que o sistema controla

| Informação                | Para que serve no sistema                                                                                        | Observações importantes                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Usuários                  | Quem entra no painel e com qual papel                                                                            | A senha é guardada só em forma irreversível                                                                                              |
| Chaves de API             | Acesso de sistemas externos                                                                                      | Guardada só em forma irreversível; tem escopos, último uso e revogação                                                                   |
| Licença                   | Limites de usuários e de sessões                                                                                 | Uma por instalação                                                                                                                       |
| Marca                     | Nome, cor principal, logo e ícone exibidos                                                                       | Uma por instalação; aparece também na tela de login                                                                                      |
| Auditoria                 | Quem fez o quê                                                                                                   | Apagada após 180 dias (padrão)                                                                                                           |
| Sessões                   | Cada número: nome, motor, status, conta conectada                                                                | Guarda as credenciais da conta para reconectar sem QR                                                                                    |
| Configuração de envio     | Limite base, curva de aquecimento, região, modo, janela de horário, fuso e versão do WhatsApp Web de cada sessão | Hoje não barra envios. São usados o fuso, no teto diário da campanha, e a versão do WhatsApp Web escolhida para a sessão no motor WWEBJS |
| Estado de saúde           | Estado, motivo, início da quarentena, fim da espera, restrição temporária                                        | Um por sessão                                                                                                                            |
| Limiares da proteção      | Amostra mínima, multiplicadores, taxa alvo e período de espera                                                   | Um conjunto por instalação; vale sobre a configuração da instalação                                                                      |
| Mensagens                 | Texto, tipo, mídia, origem, contato frio, recibos, reações, encaminhamento                                       | Apagadas após 90 dias; conteúdo bruto após 7 dias (padrões)                                                                              |
| Intenções de envio        | Evitar envio duplicado                                                                                           | Apagadas após 90 dias (padrão)                                                                                                           |
| Triagem                   | Marca "Não preciso responder" de cada conversa                                                                   | Presa à última mensagem recebida                                                                                                         |
| Diretório de contatos     | Nome, telefone, identificador oculto e foto de quem falou com cada número                                        | Dados pessoais dos contatos                                                                                                              |
| Links de conexão          | Link público de cada sessão                                                                                      | Guardado só em forma irreversível; links inativos com mais de 30 dias são apagados quando se cria outro para a mesma sessão              |
| Webhooks                  | Destinos dos eventos                                                                                             | Segredo, cabeçalhos extras e número de tentativas                                                                                        |
| Falhas de entrega         | Eventos que esgotaram as tentativas                                                                              | Reentrega manual                                                                                                                         |
| Proxies                   | Pool de proxies com estado, latência, país e endereço de saída                                                   | A senha do proxy não aparece no painel                                                                                                   |
| Atribuição de proxy       | Qual proxy cada sessão usa                                                                                       | Lembra o proxy de sessão apagada, para sugerir                                                                                           |
| Campanhas e destinatários | Mensagem, ritmo, teto, agendamento e resultado de cada destinatário                                              | Estados da campanha: rascunho, em andamento, pausada, concluída, cancelada                                                               |
| Linha do tempo da sessão  | Mudanças de status e erros                                                                                       | Apagada após 30 dias (padrão)                                                                                                            |
| Métricas de resposta      | Taxa de resposta, entrega, leitura e nota de cada sessão                                                         | Por sessão, em janelas de 7 e 30 dias                                                                                                    |

## Fluxos principais de uso

### Fluxo de conexão de um número pelo painel

1. O ADMIN abre Sessões e cria a sessão: nome, motor, proxy opcional e forma de conexão, por QR ou por código de pareamento com o número do telefone.
2. O sistema confere se o nome é único e se cabe no limite da licença, e cria a sessão.
3. O painel mostra o QR, ou o código, e atualiza a tela até a leitura.
4. A pessoa lê o QR ou digita o código no celular.
5. A sessão passa a "Conectado" e começa a receber mensagens.

### Fluxo de conexão pelo link

1. O OPERATOR abre uma sessão BAILEYS parada e sem conta, e gera o link de conexão, com validade e, se quiser, o número esperado.
2. O OPERATOR envia o link à pessoa que tem o celular.
3. A pessoa abre a página "Conectar WhatsApp", sem login.
4. A página mostra o QR; se ele expirar, a pessoa pede outro.
5. A pessoa lê o QR, a sessão conecta e o link é consumido.
6. Se o número não é o esperado, o sistema desfaz a conexão e revoga o link.

### Fluxo de primeiro contato por integração

1. O ADMIN cria uma chave na tela API keys e a entrega ao integrador.
2. O integrador envia a mensagem marcando contato frio e uma chave de idempotência.
3. O sistema confere a chave, o escopo, se a sessão está conectada e o estado de saúde.
4. Se a sessão está em `quarentena`, `banida` ou `pausa_manual`, o sistema recusa com o aviso de sessão em quarentena, e o integrador reprograma o envio.
5. Se não, o sistema envia e devolve o identificador da mensagem.
6. Os recibos de enviada, entregue e lida chegam ao integrador por webhook.

### Fluxo de atendimento na caixa única

1. Um contato escreve para qualquer número da empresa.
2. A conversa aparece ao vivo no Atendimento como "Precisa responder".
3. O atendente abre a conversa, lê o histórico e responde; ou alguém responde pelo celular.
4. A conversa passa para "Respondido".
5. Se a mensagem não pede resposta, o atendente marca "Não preciso responder".
6. Uma nova mensagem do contato devolve a conversa para "Precisa responder".

### Fluxo de passagem da IA para um humano

1. Um agente de IA responde ao contato pela API; a mensagem fica com origem API.
2. Um humano responde pelo celular do número.
3. O sistema publica o evento da mensagem com origem celular.
4. A automação que recebe o evento, por exemplo um fluxo do n8n, pausa a IA naquela conversa. Essa pausa é feita pela automação, não pelo ConexoZenvo.

### Fluxo de campanha

1. O OPERATOR cria a campanha na tela Campanhas.
2. O OPERATOR inicia a campanha, ou marca "iniciar já" na criação.
3. O sistema envia a cada destinatário com intervalo sorteado e mostra "digitando…" antes, se marcado.
4. Se a campanha é de primeiro contato e a sessão está em `quarentena`, `banida` ou `pausa_manual`, a campanha pausa.
5. Se o WhatsApp impõe pausa temporária, os envios voltam depois do prazo.
6. Se o teto diário é atingido, a campanha pausa até alguém retomar.
7. O painel mostra o progresso; ao fim, a campanha fica concluída.

### Fluxo de proteção de um número

1. Os primeiros contatos com mais de 72 horas entram na amostra da sessão.
2. Quando alguém chama, pela API, a consulta de avaliação da proteção, o sistema calcula a taxa de resposta e compara com a base. A consulta de saúde da sessão só lê o estado e não avalia.
3. Com a proteção automática ligada, o sistema grava o novo estado e publica um evento.
4. Em `quarentena`, os primeiros contatos são recusados por no mínimo 48 horas (padrão).
5. Um OPERATOR pode mudar o estado à mão a qualquer momento.

## Histórias de usuário

- Como ADMIN, eu quero criar uma sessão e conectar o número por QR, para pôr um novo número em operação.
- Como OPERATOR, eu quero enviar um link de conexão ao cliente, para que ele conecte o número sem acessar o painel.
- Como atendente (OPERATOR), eu quero ver numa lista só as conversas que precisam de resposta em todos os números, para não deixar cliente esperando.
- Como atendente (OPERATOR), eu quero marcar uma conversa como "Não preciso responder", para limpar a fila sem responder mensagens que não pedem resposta.
- Como integrador, eu quero enviar mensagens com uma chave de idempotência, para que uma nova tentativa não duplique a mensagem.
- Como integrador, eu quero receber cada mensagem e cada recibo por webhook, sem perder eventos quando meu sistema cai, para manter meu fluxo em dia.
- Como responsável por um agente de IA, eu quero uma chave que só lê e responde mensagens, para que um erro do agente não apague números nem mude configurações.
- Como automação do n8n, eu quero saber quando um humano respondeu pelo celular, para pausar a IA naquela conversa.
- Como OPERATOR, eu quero disparar uma campanha com intervalo sorteado e pausa automática, para reduzir o risco de banimento do número.
- Como ADMIN, eu quero que primeiros contatos sejam barrados quando o número está em quarentena, para não piorar a situação da conta.
- Como OWNER, eu quero limitar a equipe por papel e ver quem fez o quê, para controlar o acesso à operação.
- Como OWNER, eu quero aplicar a marca do meu cliente ao painel, para vender o produto com outro nome.
- Como ADMIN, eu quero distribuir proxies entre as sessões e testar cada um, para que cada número saia por um endereço próprio.

## Critérios de aceitação

### Aceite de sessões e conexão

- [ ] Criar sessão com nome já usado é recusado.
- [ ] Criar sessão além do limite da licença é recusado com uma mensagem que cita o limite.
- [ ] Depois de um reinício do servidor, uma sessão conectada com início automático volta a "Conectado" sem novo QR.
- [ ] Link de conexão vencido, revogado ou já usado não mostra QR.
- [ ] Um link permite no máximo 5 pedidos de QR novo, com 30 segundos entre eles.
- [ ] Conectar pelo link um número diferente do esperado desfaz a conexão e revoga o link.

### Aceite de envio

- [ ] Repetir um envio com a mesma chave de idempotência não envia de novo e devolve o resultado anterior.
- [ ] A mesma chave de idempotência com outro conteúdo é recusada.
- [ ] Envio por sessão que não está "Conectado" é recusado.
- [ ] Encaminhar para mais de 5 destinos é recusado.

### Aceite da proteção

- [ ] Envio frio em sessão `quarentena`, `banida` ou `pausa_manual` é recusado com o aviso de sessão em quarentena; envio não frio passa, se não houver restrição temporária.
- [ ] Sob restrição temporária, todo envio da sessão é recusado até o prazo; depois do prazo, o envio passa sem ação manual.
- [ ] Com a proteção automática desligada, a avaliação calcula o estado e não o grava.
- [ ] Quarentena aplicada à mão não sai pela avaliação automática.

### Aceite de campanhas

- [ ] O intervalo entre dois envios da mesma campanha fica entre o atraso mínimo e o máximo.
- [ ] Campanha de primeiro contato em sessão em quarentena fica pausada, e nenhum destinatário vira falha por isso.
- [ ] Ao atingir o teto diário, a campanha pausa e não volta sozinha.

### Aceite do Atendimento

- [ ] Conversa cuja última mensagem é do contato aparece como "Precisa responder".
- [ ] Resposta dada pelo celular leva a conversa para "Respondido".
- [ ] Conversa marcada "Não preciso responder" volta para "Precisa responder" quando chega mensagem nova.
- [ ] Grupos, listas de transmissão e canais não aparecem.

### Aceite de webhooks

- [ ] Com segredo cadastrado, toda entrega chega assinada.
- [ ] Com o destino fora do ar, o sistema tenta até o máximo cadastrado e depois guarda o evento na lista de falhas, de onde ele pode ser reentregue.
- [ ] Endereço de rede interna é recusado no cadastro.

### Aceite de acesso e chaves

- [ ] O texto da chave aparece uma única vez, na criação.
- [ ] Chave "Somente leitura" não consegue enviar mensagem e recebe o motivo da recusa.
- [ ] Chave revogada é recusada.
- [ ] Rebaixar ou remover o último OWNER é recusado.
- [ ] Criar usuário além do limite de assentos é recusado.
- [ ] Depois de redefinir a senha de um usuário, a próxima renovação de acesso dele exige novo login.

### Aceite da auditoria

- [ ] Toda alteração pedida pela API ou pelo painel que passa pela checagem de acesso, fora as ações sobre mensagens, aparece na tela Auditoria com autor, ação, resultado e endereço de origem.

## Consultas e indicadores

| Consulta                                                         | O que mostra                                                             | Quem acessa                                     | Decisão que apoia                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------- |
| Cartão "Saúde do sistema" (tela inicial)                         | Estado geral do servidor e das dependências internas, tempo no ar        | Usuário logado                                  | Saber se o sistema está de pé                     |
| Logs & saúde                                                     | Métricas do servidor, sessões por status, linha do tempo por sessão      | Usuário logado                                  | Entender quedas e reconexões                      |
| Event Monitor                                                    | Últimos 200 eventos ao vivo, com filtro de texto                         | Usuário logado                                  | Acompanhar o que está acontecendo agora           |
| Sessões                                                          | Status de cada número, com filtro por nome, status e número              | Usuário logado                                  | Ver quais números precisam de ação                |
| Atendimento                                                      | Contadores e lista de conversas por estado do semáforo e por aparelho    | Usuário logado                                  | Priorizar o atendimento                           |
| Campanhas                                                        | Progresso de cada campanha                                               | Usuário logado                                  | Pausar, retomar ou cancelar                       |
| Auditoria                                                        | Data, autor, ação, resultado e endereço de origem, paginados             | ADMIN e OWNER                                   | Investigar quem fez o quê                         |
| Saúde da sessão                                                  | Estado, taxa de resposta, entrega, leitura, nota, amostra, fim da espera | Pela API, VIEWER ou chave com escopo de saúde   | Decidir se o número pode fazer primeiros contatos |
| Taxa de resposta em 7 e 30 dias e destinatários novos em 30 dias | Tendência de cada número                                                 | Pela API                                        | Ajustar o ritmo de prospecção                     |
| Cota de verificação de números                                   | Quantas verificações cada sessão fez na janela                           | Pela API; desligada por padrão e só informativa | Evitar excesso de consultas                       |

## Permissões e segurança funcional

| Perfil                   | Pode fazer                                                                                                                                                                                                         | Não pode fazer                                                                                                        | Observações                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| VIEWER                   | Ver sessões, conversas, caixa única, campanhas, grupos, contatos, saúde e eventos ao vivo                                                                                                                          | Enviar ou alterar qualquer coisa; ver webhooks, proxies, chaves e auditoria                                           | Os cartões Webhooks, API keys e Proxies aparecem, mas a API recusa o acesso                                                         |
| OPERATOR                 | O que o VIEWER faz, mais enviar, conectar, iniciar, parar, reiniciar e desconectar sessões, gerar link de conexão, rodar campanhas, gerir grupos, contatos e canais, marcar triagem, mudar o estado de saúde à mão | Criar, renomear ou apagar sessão; webhooks, proxies, chaves, auditoria, limiares da proteção; equipe, licença e marca | Mesma observação dos cartões                                                                                                        |
| ADMIN                    | O que o OPERATOR faz, mais criar, renomear e apagar sessão, gerir webhooks, falhas de entrega, proxies e chaves, ajustar limiares, ler a auditoria                                                                 | Gerir equipe, licença e marca                                                                                         | O cartão Auditoria aparece para ADMIN e OWNER                                                                                       |
| OWNER                    | Tudo                                                                                                                                                                                                               | Rebaixar ou remover o último OWNER                                                                                    | Os cartões Usuários, Licença e Marca aparecem só para ele; mesmo abrindo o endereço direto, a API recusa as ações dos outros papéis |
| Chave Completa           | Tudo o que um ADMIN faz pelas rotas que aceitam chave                                                                                                                                                              | Rotas exclusivas do painel                                                                                            | Modelo "Completo (acesso total, como hoje)"                                                                                         |
| Chave "Atendimento / IA" | Ler sessões e saúde, ler e enviar mensagens, marcar como lida, mostrar "digitando", ler e verificar contatos                                                                                                       | Caixa única, grupos, canais, campanhas, iniciar ou parar sessão e qualquer outra rota fora dos seus escopos           | Modelo recomendado para agentes de IA                                                                                               |
| Chave "Somente leitura"  | Ler sessões, saúde, mensagens, contatos e caixa única                                                                                                                                                              | Enviar, alterar ou consultar o WhatsApp                                                                               | Para painéis e relatórios                                                                                                           |
| Link de conexão          | Ver o estado e o QR da sessão do link; pedir QR novo                                                                                                                                                               | Qualquer outra ação                                                                                                   | Vale só durante a validade                                                                                                          |
| Sem login                | Ver a tela de login com a marca; abrir a página "Conectar WhatsApp" com um link; consultar a saúde geral do sistema                                                                                                | Todo o resto                                                                                                          |                                                                                                                                     |

## Limitações atuais

Limitações que mudam o que o cliente recebe. A lista técnica completa está em [FSD.md](FSD.md), seção "Limites conhecidos".

- A avaliação automática da proteção não roda sozinha: só acontece quando alguém chama, pela API, a consulta de avaliação da proteção (detalhe em [INTEGRACAO.md](INTEGRACAO.md)). A consulta de saúde da sessão, usada pelas chaves com escopo de saúde, só lê o estado e não avalia.
- A configuração de envio de cada sessão (limite base, curva de aquecimento, região, modo e janela de horário) é guardada, mas nenhum envio é barrado por ela.
- A licença não liga nem desliga funções: ela só limita usuários e sessões. A marca própria funciona com ou sem licença.
- Algumas funções existem só pela API, sem tela: mudar o estado de saúde e os limiares da proteção, reenviar falhas de webhook, extrair leads, mudar o perfil da conta, teto diário e agendamento de campanha.
- A restrição temporária do WhatsApp só é detectada no motor BAILEYS.
- Importar histórico e marcar conversas existe só no motor WWEBJS. A frota de produção roda 100% no motor BAILEYS desde 23/09/2026, segundo o dono; o código não permite verificar isso.
- Nos leads de grupo, o motor WWEBJS descobre mais nomes e telefones; no BAILEYS, os nomes vêm do diretório de contatos da sessão.
- Os cartões Webhooks, API keys e Proxies aparecem para todos os usuários logados, mas só ADMIN e OWNER conseguem usar essas telas.

## Pontos em aberto

Perguntas que ainda dependem de decisão do dono. As pendências já planejadas estão em [PLANO.md](PLANO.md#fases-pendentes) e não se repetem aqui.

- **Outros motores não oficiais:** documentos antigos divergem entre integrar outros motores e não integrar; não há decisão registrada.
- **Métricas de sucesso do produto:** não definidas no projeto.

## Resumo final

O ConexoZenvo é um sistema instalado no servidor do cliente para operar vários números de WhatsApp de uma empresa, pela equipe no painel e por automações na API. É usado por OWNER, ADMIN, OPERATOR e VIEWER no painel, e por integradores, fluxos do n8n e agentes de IA pela API. As funções principais são conexão de números, envio e leitura de mensagens, caixa única de atendimento, campanhas, webhooks, chaves de API com permissão, proxies e proteção contra banimento. Ficam fora hoje o canal oficial da Meta, a governança de autorização de contatos e o uso por várias empresas na mesma instalação, que já constam como fases pendentes em [PLANO.md](PLANO.md#fases-pendentes). As decisões pendentes sobre a proteção e a política de contato estão em [PLANO.md](PLANO.md#fases-pendentes); os pontos em aberto deste documento não impedem descrever o sistema em detalhe no [FSD.md](FSD.md).
