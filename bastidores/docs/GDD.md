# Bastidores — Documento de Design do Jogo


## 1. Visão geral

**Bastidores** é um jogo de gestão esportiva em que o jogador é o
**Diretor de Futebol** de um clube, não o técnico. Ele não escala o time
nem define a tática. O trabalho dele é montar o elenco, negociar
contratos, escolher e demitir o técnico, contratar funcionários, fechar
patrocínios, equilibrar as contas e sobreviver à política do clube.

**Frase de venda:** o Football Manager visto da sala da diretoria. O
resultado em campo é consequência das suas decisões fora dele.

### Pilares de design

1.  **Decisão, não microgerenciamento.** Toda tela termina numa escolha
    clara, como assinar, recusar, contrapropor, demitir ou renovar. O
    jogo é profundo nos números, mas cada ação leva poucos cliques.

2.  **Consequência com atraso.** Uma contratação ruim não pune na hora.
    Ela pesa na folha, no vestiário e na torcida ao longo de meses. Isso
    é o que torna o cargo de diretor interessante.

3.  **Pessoas, não planilhas.** Técnico, presidente, agentes, jogadores
    e torcida têm humor, memória e interesses próprios. Tudo o que você
    faz muda a relação com eles.

4.  **Futebol real.** Clubes, ligas, calendários e regras de mercado
    reais, com o futebol brasileiro como cidadão de primeira classe, ao
    lado da Europa.

5.  **Fluidez.** Interface rápida, com transições suaves, atalhos de
    teclado e nada de telas de carregamento entre menus.

### Loop principal

- **Dia a dia:** ler mensagens, responder a pedidos do técnico e de
  agentes, avançar o calendário.

- **Semana:** jogos simulados, súmula, reação da imprensa e da torcida,
  ajuste de moral.

- **Janela de transferências:** observar, negociar, vender e emprestar.
  É o pico de intensidade do jogo.

- **Temporada:** metas da diretoria, avaliação, renovação ou demissão,
  orçamento do próximo ano.

- **Carreira:** reputação do diretor, propostas de outros clubes, troca
  de emprego.

### Diferencial frente a FM e EA FC

| Aspecto            | Football Manager / EA FC  | Bastidores                                  |
|--------------------|---------------------------|---------------------------------------------|
| Papel do jogador   | Técnico (e às vezes tudo) | Diretor de futebol                          |
| Escalação e tática | Controle total            | Do técnico, que você contrata e cobra       |
| Foco               | Treino, tática, partida   | Mercado, contratos, finanças, política      |
| Partida            | Motor 2D/3D               | Resultado e súmula, rápido                  |
| Futebol brasileiro | Secundário                | Completo, com estaduais e calendário da CBF |

## 2. Plataforma e stack técnica

O jogo roda no navegador desde a primeira versão e é escrito de forma
que depois possa ser empacotado como app de desktop com Tauri, sem
reescrever nada. Toda a simulação roda no próprio computador do jogador.
Não há servidor.

| Camada                | Escolha                                       | Por quê                                          |
|-----------------------|-----------------------------------------------|--------------------------------------------------|
| Linguagem             | TypeScript (modo strict)                      | Regras complexas pedem tipos fortes              |
| Interface             | React 19 + Vite                               | Rápido, maduro, fácil de empacotar com Tauri     |
| Roteamento            | TanStack Router                               | Rotas tipadas, transições entre telas            |
| Estado da interface   | Zustand                                       | Simples, sem boilerplate                         |
| Motor do jogo         | TypeScript puro numa pasta engine/, sem React | Testável, roda num Web Worker sem travar a tela  |
| Execução do motor     | Web Worker + Comlink                          | Avançar 30 dias não congela a interface          |
| Saves                 | IndexedDB via Dexie                           | Aguenta centenas de MB; no desktop vira arquivo  |
| Estilo                | CSS Modules + variáveis CSS (tokens)          | Controle total do visual, sem cara de template   |
| Animação              | Motion (antigo Framer Motion)                 | Transições fluidas de painéis e listas           |
| Tabelas grandes       | TanStack Table + TanStack Virtual             | Listas de 50 mil jogadores sem travar            |
| Gráficos              | visx                                          | Gráficos sob medida no estilo do jogo            |
| Tradução              | i18next                                       | PT-BR padrão, inglês preparado                   |
| Testes                | Vitest                                        | Testes do motor (finanças, contratos, simulação) |
| Desktop (fase futura) | Tauri 2                                       | Instalador leve para Windows, Mac e Linux        |

### Regras de arquitetura

- O motor (engine/) nunca importa nada da interface. A interface só
  conversa com o motor por comandos (signPlayer, advanceDays, fireCoach)
  e consultas.

- Toda aleatoriedade usa um gerador com semente (seed) guardada no save.
  A mesma decisão no mesmo save dá o mesmo resultado, o que facilita
  testar e evita "recarregar até dar certo".

- Dinheiro é sempre guardado em **centavos de euro, como número
  inteiro**, para evitar erros de arredondamento.

- Datas do jogo são uma data fictícia própria (GameDate), nunca o
  relógio do computador.

### Estrutura de pastas sugerida

bastidores/  
src/  
engine/ motor do jogo (TS puro)  
sim/ simulação de partidas  
market/ transferências e contratos  
finance/ receitas, despesas, dívidas  
people/ técnico, staff, agentes, presidente  
calendar/ temporadas e competições  
ai/ decisões dos outros clubes  
data/ JSON de ligas, clubes, jogadores  
ui/  
screens/ uma pasta por tela  
components/ peças reutilizáveis  
tokens.css cores, espaçamentos, tipografia  
i18n/ pt-BR.json, en.json  
worker/ ponte entre UI e motor

## 3. Início de carreira

Uma carreira nova leva no máximo quatro telas: criar o diretor, escolher
a temporada, escolher o clube (ou começar desempregado) e confirmar as
opções.

### 3.1 Criação do diretor

- **Identidade:** nome, sobrenome, apelido opcional, data de nascimento,
  nacionalidade, foto ou avatar gerado.

- **Trajetória anterior** (define a reputação inicial e os atributos):

  - Ex-jogador profissional: começa conhecido pelo elenco e pela
    imprensa, mas fraco em finanças.

  - Ex-agente de jogadores: começa com rede de contatos e bom em
    negociação, mas é visto com desconfiança pela torcida.

  - Executivo de mercado/finanças: forte em orçamento e patrocínio,
    fraco em avaliar jogadores.

  - Analista de dados/scout: enxerga talento cedo, mas tem pouca
    reputação.

  - Sem experiência: começa do zero, com pontos livres para distribuir.

- **Atributos do diretor** (escala 1 a 20, como no FM):

| Atributo             | O que afeta                                      |
|----------------------|--------------------------------------------------|
| Negociação           | Valores pagos e recebidos, cláusulas conseguidas |
| Avaliação de talento | Precisão dos relatórios e do "potencial" exibido |
| Gestão financeira    | Juros de empréstimos, eficiência de custos       |
| Relacionamento       | Moral do técnico, do elenco e dos funcionários   |
| Comunicação          | Reação da imprensa e da torcida                  |
| Política             | Apoio do presidente e do conselho                |
| Rede de contatos     | Agentes que atendem, jogadores oferecidos        |

Os atributos sobem com o uso ao longo da carreira (negociar muito
melhora Negociação) e com cursos pagos (por exemplo, curso de gestão da
CBF Academy ou da UEFA).

### 3.2 Temporada inicial

O jogador escolhe o ano em que começa, dentro das temporadas disponíveis
nos dados. A data de início depende do país do clube:

| Região                  | Início padrão            | Motivo                                 |
|-------------------------|--------------------------|----------------------------------------|
| Brasil e América do Sul | 2 de janeiro             | Pré-temporada antes dos estaduais      |
| Europa                  | 1º de julho              | Abertura da janela de verão            |
| Desempregado            | O jogador escolhe a data | Pode esperar uma vaga em qualquer liga |

Todas as ligas do mundo rodam juntas no mesmo calendário, cada uma com o
seu formato.

### 3.3 Escolha do clube

- Grade de escudos por país e divisão, como na tela de carreira do FM24,
  com busca.

- Cada clube mostra: reputação, expectativa da diretoria, orçamento de
  transferências, folha salarial, dívida e dificuldade estimada.

- A reputação do diretor limita os clubes disponíveis. Um diretor sem
  experiência não começa no Flamengo, a menos que o jogador ative a
  opção "ignorar reputação".

- **Começar desempregado:** o diretor se candidata a vagas abertas.
  Clubes respondem com entrevista (sequência de perguntas sobre projeto,
  orçamento e técnico) e depois aprovam ou recusam.

### 3.4 Opções da carreira

- Ligas carregadas: escolher quais países simulam completo e quais só
  geram jogadores para o mercado (mais ligas = mais lento).

- Dificuldade: paciência do presidente, pressão da torcida e
  agressividade da IA no mercado.

- Nomes fictícios ou reais (para quando o jogo for compartilhado).

- Salvamento automático: frequência (diário, semanal, mensal).

## 4. Mundo do jogo

Na primeira versão, o Brasil completo e as cinco grandes ligas europeias
são jogáveis. O resto do mundo existe como fonte de jogadores para o
mercado. Todos os formatos de competição ficam em arquivos de dados,
então dá para ajustar quando a CBF ou a UEFA mudarem um regulamento.

### 4.1 Níveis de simulação

| Nível         | O que acontece                                                           | Exemplos                                                   |
|---------------|--------------------------------------------------------------------------|------------------------------------------------------------|
| Jogável       | Clubes, jogos, finanças e IA completos; você pode trabalhar nessas ligas | Brasil, Inglaterra, Espanha, Itália, Alemanha, França      |
| Simulado leve | Só resultados e tabela, sem finanças detalhadas                          | Portugal, Holanda, Argentina, EUA, Arábia Saudita (fase 2) |
| Mercado       | Sem jogos; jogadores envelhecem, evoluem e podem ser contratados         | Resto do mundo                                             |

### 4.2 Competições

**Brasil**

- Campeonato Brasileiro Séries A, B, C e D, com acesso e rebaixamento
  entre elas.

- Estaduais com primeira fase, mata-mata e as divisões inferiores dos
  principais estados (Carioca, Paulista, Mineiro, Gaúcho, Paranaense,
  Baiano, Pernambucano, Cearense, Goiano, Catarinense e os demais em
  formato simplificado).

- Copa do Brasil, Supercopa do Brasil, Copa do Nordeste e Copa Verde.

- CONMEBOL: Libertadores, Sul-Americana e Recopa.

**Europa**

- Premier League, Championship, League One e League Two; FA Cup e EFL
  Cup.

- LaLiga, LaLiga 2; Copa del Rey; Supercopa.

- Serie A, Serie B; Coppa Italia; Supercoppa.

- Bundesliga, 2. Bundesliga; DFB-Pokal.

- Ligue 1, Ligue 2; Coupe de France.

- UEFA: Champions League (fase de liga com 36 clubes), Europa League,
  Conference League e Supercopa.

**Mundial**

- Copa do Mundo de Clubes da FIFA no formato de 32 clubes, a cada quatro
  anos.

- Datas FIFA: convocações de seleções tiram jogadores do clube, o que
  afeta o calendário e gera risco de lesão.

### 4.3 Calendário

- Cada temporada é gerada a partir de um modelo por país: datas de
  rodadas, janelas de transferência, datas FIFA e pausas.

- Conflitos de data entre competições são resolvidos pelo gerador, como
  no print do Matchday27 ("encaixes e formatos adaptados ao motor").

- Janelas de transferência por país, por exemplo:

| País           | Janela principal                   | Janela secundária |
|----------------|------------------------------------|-------------------|
| Brasil         | Janeiro a início de março          | Julho             |
| Europa (top 5) | 1º de julho a 1º de setembro       | Janeiro           |
| Fora de janela | Só jogadores livres (sem contrato) | —                 |

- Os números exatos (datas, número de clubes, vagas em copas) devem ser
  conferidos nos regulamentos atuais antes de montar os dados.

### 4.4 Regras que importam para o diretor

- **Limite de estrangeiros** por liga (no Brasil, limite de estrangeiros
  relacionados por jogo; na Inglaterra, regras de permissão de
  trabalho).

- **Inscrição de elenco:** listas da CONMEBOL e da UEFA, com prazos e
  limite de jogadores formados no clube (homegrown) na UEFA.

- **Jogadores por empréstimo** não podem enfrentar o clube dono, quando
  o regulamento proíbe.

- **Acesso e rebaixamento** mudam receita de TV, patrocínio e moral de
  uma temporada para a outra.

## 5. Sistemas principais do diretor

Estes são os sistemas que o jogador usa toda semana. Cada um tem uma
tela própria e aparece também como ação rápida na Home.

### 5.1 Mercado de transferências

**Encontrar jogadores**

- Busca com filtros: posição, idade, valor, salário, contrato até,
  nacionalidade, liga, atributos, "disponível para empréstimo", "pode
  sair de graça".

- Lista de observação (shortlist) com etiquetas próprias ("alvo de
  janeiro", "plano B lateral").

- **Pedidos do técnico** aparecem como vagas abertas: "Preciso de um
  volante de marcação, até 28 anos". Atender ou ignorar muda a relação
  com ele.

- **Ofertas de agentes**: agentes oferecem clientes por mensagem, com
  interesse real ou só para inflar o preço em outro clube.

**Tipos de negócio**

| Tipo                         | Detalhes                                                                        |
|------------------------------|---------------------------------------------------------------------------------|
| Compra definitiva            | Valor fixo, à vista ou parcelado (2 a 4 parcelas)                               |
| Bônus por metas              | Por jogos, gols, título, classificação para a Libertadores/Champions            |
| Porcentagem de revenda       | O clube vendedor fica com X% da próxima venda                                   |
| Empréstimo                   | Com ou sem taxa, % do salário pago por cada clube, opção ou obrigação de compra |
| Troca                        | Jogador + dinheiro por jogador                                                  |
| Direitos econômicos parciais | Comprar 50%, 70% etc. dos direitos (comum no Brasil)                            |
| Jogador livre                | Sem taxa; luvas e salário mais altos                                            |
| Pré-contrato                 | Jogador com 6 meses ou menos de contrato assina para a próxima temporada        |
| Cláusula de rescisão         | Pagou, levou; o clube vendedor não pode recusar                                 |

**Negociação**

1.  Proposta ao clube: valor, parcelas, bônus, revenda. O clube aceita,
    recusa ou contrapropõe (até 3 rodadas antes de encerrar a conversa).

2.  Proposta ao jogador e ao agente: salário, luvas, duração, bônus,
    cláusula de rescisão, comissão do agente, promessas ("titular",
    "vender se vier proposta da Europa").

3.  Exames médicos: podem revelar uma lesão e permitir renegociar ou
    desistir.

4.  Inscrição: só joga depois de registrado na competição.

- Cada lado tem um **limite secreto** e uma **paciência**. Propostas
  muito baixas irritam o clube e encerram a conversa.

- Promessas feitas ficam registradas. Quebrar uma promessa derruba a
  moral do jogador e a reputação do diretor com agentes.

- **Leilões:** quando dois ou mais clubes querem o mesmo jogador, o
  jogador escolhe pelo pacote, pelo projeto esportivo e pelo tamanho do
  clube.

**Vendas**

- Colocar jogador na lista de transferências ou de empréstimo.

- Receber propostas e negociar o contrário: você é o lado que segura o
  preço.

- Jogadores insatisfeitos pedem para sair. Segurar contra a vontade
  derruba a moral do vestiário.

- Venda de jovens da base cria receita e pode gerar % de revenda.

### 5.2 Contratos do elenco

- Painel de contratos com linha do tempo: quem vence em 6, 12 e 24
  meses.

- Renovação: salário, duração, cláusulas, promessas. Jogador com
  contrato perto do fim pode recusar e sair de graça.

- Cláusulas possíveis: rescisão (nacional e internacional separadas,
  como é comum no Brasil), aumento automático por jogos, renovação
  automática, redução por rebaixamento, bônus por título, luvas,
  direitos de imagem.

- Rescisão: pagar o restante do contrato ou negociar um acordo menor.
  Afeta a moral de quem fica.

- Afastamento: mandar treinar separado (gera conflito com o agente e
  risco de processo).

- Teto salarial interno: a diretoria define um máximo por jogador, que
  pode ser furado com aprovação do presidente.

### 5.3 Técnico e comissão técnica

O técnico decide escalação, tática, substituições e treino. O diretor
contrata, avalia e demite.

- **Perfil do técnico:** estilo de jogo, formação preferida, uso de
  jovens, rigidez, temperamento, reputação, exigência salarial, comissão
  que traz junto.

- **Contratar:** buscar livres ou empregados (pagando multa ao outro
  clube). Entrevista com perguntas sobre projeto, elenco e metas.

- **Relacionamento:** confiança mútua de 0 a 100. Sobe com reforços
  pedidos e apoio público. Cai com vendas não combinadas e declarações
  na imprensa.

- **Pedidos do técnico:** reforços, saída de jogadores, melhoria de CT,
  funcionário específico, mais prazo. Ignorar muitos pedidos faz o
  técnico reclamar na imprensa ou pedir demissão.

- **Reuniões:** conversas com escolhas de resposta ("Dar mais tempo",
  "Cobrar resultado em 3 jogos", "Garantir o cargo publicamente"). O
  efeito depende do atributo Relacionamento do diretor e do temperamento
  do técnico.

- **Demissão:** paga multa contratual. Escolher interino (da base ou
  auxiliar) enquanto busca outro. A diretoria e a torcida avaliam a
  troca.

### 5.4 Funcionários (staff)

| Área             | Cargos                                              | Efeito no jogo                      |
|------------------|-----------------------------------------------------|-------------------------------------|
| Comissão técnica | Auxiliar, preparador físico, preparador de goleiros | Desempenho em campo (via técnico)   |
| Saúde            | Médico, fisioterapeuta, nutricionista, psicólogo    | Lesões, recuperação, moral          |
| Análise          | Analista de desempenho, cientista de dados          | Precisão das estatísticas mostradas |
| Scouting         | Chefe de scouting, observadores por região          | Alcance e qualidade dos relatórios  |
| Base             | Coordenador da base, técnicos sub-17/sub-20         | Qualidade e evolução dos jovens     |
| Negócios         | Diretor comercial, marketing, jurídico              | Patrocínio, receita, processos      |
| Comunicação      | Assessor de imprensa, social media                  | Reação da imprensa e das redes      |

Cada funcionário tem atributos, salário, contrato e reputação. Bons
profissionais também recebem propostas de outros clubes.

### 5.5 Agentes e empresários

- Cada jogador tem um agente (ou nenhum). Agentes grandes controlam
  vários jogadores.

- Relação com cada agente de 0 a 100: afeta quem atende, quem oferece
  jogadores e o tamanho da comissão.

- Agentes podem ameaçar levar o cliente embora, plantar notícias e pedir
  comissão em vendas.

- Ética: aceitar "comissões por fora" está fora do jogo. Conflitos
  aparecem como eventos de reputação e investigação.

### 5.6 Scouting e informação

- Atributos de jogadores fora do clube aparecem como faixas ("12 a 16")
  até serem observados.

- Missões de observação: por região, por liga, por jogador. Têm custo e
  duração.

- Relatório final com nota de A a E, pontos fortes, riscos e
  recomendação do chefe de scouting.

- O atributo Avaliação de talento do diretor e a qualidade dos
  observadores estreitam as faixas.

## 6. Finanças

Todo valor no jogo é mostrado em **euro (€)**, inclusive no Brasil. As
finanças são o principal limite do diretor: gastar mal hoje gera dívida,
bloqueio de mercado e demissão amanhã.

### 6.1 Receitas

| Fonte                   | Como funciona                                                           | O que o diretor controla                     |
|-------------------------|-------------------------------------------------------------------------|----------------------------------------------|
| Direitos de TV          | Cota fixa por liga + parte variável por posição e jogos transmitidos    | Nada direto; depende de desempenho e divisão |
| Premiação               | Valores por fase em copas e por posição na liga                         | Indireto, via elenco                         |
| Bilheteria              | Público × preço médio por setor                                         | Preço de ingresso por setor e por jogo       |
| Sócio-torcedor          | Planos mensais com benefícios (prioridade, desconto)                    | Preço e benefícios de cada plano             |
| Patrocínio master       | Contrato anual com bônus por metas                                      | Negociação, duração, exclusividade           |
| Patrocínios secundários | Manga, costas, calção, naming rights do estádio/CT                      | Negociação                                   |
| Material esportivo      | Fornecedora paga valor fixo + royalties                                 | Escolha da marca, duração                    |
| Loja e licenciamento    | Camisas e produtos; sobe com contratação de estrelas                    | Preço da camisa, lançamento de uniformes     |
| Vendas de jogadores     | Taxa de transferência, % de revenda, mecanismo de solidariedade da FIFA | Total                                        |
| Aportes                 | Investidor/SAF, empréstimo do presidente, mecenas                       | Via política do clube                        |

### 6.2 Despesas

- Folha salarial do elenco e de todos os funcionários (com encargos).

- Luvas, comissões de agentes, bônus por metas.

- Parcelas de compras de jogadores.

- Manutenção de estádio e CT, viagens, base.

- Juros de empréstimos e de dívidas antigas.

- Multas (rescisões, punições, processos trabalhistas).

### 6.3 Orçamento

- No início da temporada a diretoria define **orçamento de
  transferências** e **teto da folha salarial**.

- O diretor pode remanejar entre os dois (ex.: abrir mão de €5 mi em
  transferências para ganhar €100 mil/semana de folha).

- Vender jogadores devolve uma parte do valor ao orçamento (percentual
  definido pela diretoria, ex.: 50%).

### 6.4 Dívidas, empréstimos e penhoras

- Empréstimos bancários com prazo e juros, que dependem da saúde
  financeira e do atributo Gestão financeira.

- Antecipação de receitas (cotas de TV e patrocínio) com desconto.

- Dívidas com outros clubes por parcelas atrasadas podem virar
  **transfer ban da FIFA**: o clube fica proibido de registrar novos
  jogadores até pagar.

- Dívidas trabalhistas e fiscais podem gerar **penhoras**: parte da
  receita de TV ou de bilheteria é bloqueada pela Justiça.

- Recuperação judicial como caso extremo, com plano de pagamento e
  restrições pesadas.

### 6.5 Fair play financeiro

| Região     | Regra aplicada no jogo                                                          | Punição                                        |
|------------|---------------------------------------------------------------------------------|------------------------------------------------|
| UEFA       | Limite de gasto com elenco em relação à receita (custo do elenco ÷ receita)     | Multa, limite de inscritos, exclusão das copas |
| Inglaterra | Limite de prejuízo acumulado em 3 temporadas                                    | Perda de pontos                                |
| Brasil     | Sistema de sustentabilidade financeira da CBF (exige salários e acordos em dia) | Transfer ban, perda de pontos em casos graves  |

Os parâmetros exatos de cada regra ficam em arquivo de dados e devem ser
conferidos nos regulamentos vigentes antes da implementação.

### 6.6 Indicadores na tela

- Saldo em caixa e projeção de 12 meses.

- Folha salarial ÷ receita (cor de alerta acima de 70%).

- Dívida total e próxima parcela a vencer.

- Gráfico de receitas e despesas por mês.

## 7. Política, imprensa, torcida, estrutura e base

Estes sistemas dão contexto às decisões: o mesmo negócio pode ser ótimo
num clube calmo e fatal num clube em crise política.

### 7.1 Política do clube

- **Modelo de gestão:** associação tradicional (presidente eleito pelos
  sócios) ou SAF (dono/investidor). Muda quem manda e o que é cobrado.

- **Presidente:** perfil (vaidoso, austero, ambicioso, populista),
  paciência e confiança no diretor de 0 a 100.

- **Conselho deliberativo:** aprova gastos grandes, empréstimos e venda
  de patrimônio. Tem grupos de oposição e situação.

- **Eleições:** a cada 3 anos nos clubes associativos. Um novo
  presidente pode manter ou demitir o diretor. O diretor pode apoiar um
  candidato (com risco).

- **SAF/investidor:** proposta de compra do clube pode surgir em crise
  financeira. Traz dinheiro e metas mais duras.

- **Metas da diretoria:** obrigatórias, desejadas e de longo prazo
  ("subir de divisão", "reduzir a folha em 15%", "revelar 2 jogadores da
  base por ano").

- **Demissão do diretor:** ocorre quando a confiança do presidente zera.
  Sinais visíveis antes: reuniões tensas, notícias de "diretor balança",
  corte de autonomia.

### 7.2 Torcida

- Perfis de torcida (como no Club Vision do FM): organizada, fiel,
  família, ocasional, corporativa. A soma muda o público e a pressão.

- Humor da torcida de 0 a 100, afetado por resultados, contratações,
  vendas de ídolos, preço de ingresso e rivais.

- Expectativas da torcida: "vencer o rival", "não vender o camisa 10",
  "usar a base".

- Reações: protestos, faixas, vaias ao diretor, cobrança no CT.
  Organizadas têm peso político em clubes associativos.

### 7.3 Imprensa e redes sociais

- **Coletivas:** apresentação de reforços, fim de janela, crise.
  Perguntas com 3 ou 4 respostas, cada uma com efeito em torcida,
  técnico e elenco.

- **Notícias:** jornalistas com credibilidade diferente publicam
  rumores, vazamentos e críticas. Rumores podem ser falsos.

- **Vazamentos:** negociações podem vazar e mudar o preço ou atrair
  concorrentes. Um bom assessor reduz o risco.

- **Redes sociais:** feed com reações de torcedores, jornalistas e
  jogadores. O clube pode anunciar contratações ("Here we go") e o
  anúncio gera engajamento e receita de marketing.

- **Reputação pública do diretor:** separada da reputação profissional.
  Afeta propostas de outros clubes.

### 7.4 Estrutura

| Estrutura                     | Níveis                          | Efeito                                      |
|-------------------------------|---------------------------------|---------------------------------------------|
| Centro de treinamento         | 1 a 5                           | Evolução dos jogadores, atração de reforços |
| Departamento médico           | 1 a 5                           | Tempo de lesão, prevenção                   |
| Estádio                       | Capacidade, conforto, camarotes | Bilheteria, receita de dia de jogo          |
| Base (CT da base, alojamento) | 1 a 5                           | Qualidade dos jovens gerados                |
| Análise e dados               | 1 a 5                           | Qualidade de scouting e relatórios          |

- Obras têm custo, prazo (meses ou anos) e precisam de aprovação do
  conselho acima de um valor.

- Estádio pode ser reformado, ampliado ou trocado (arena nova), com
  financiamento e naming rights.

### 7.5 Categorias de base

- Todo ano chega uma nova geração (sub-15 a sub-20), com qualidade
  definida pela estrutura, pelo coordenador e pela reputação da base.

- Copa São Paulo de Futebol Júnior em janeiro, como vitrine (resultado
  simulado).

- Decisões: promover ao profissional, emprestar para ganhar minutos,
  vender, liberar.

- Contrato profissional a partir dos 16 anos; risco de perder jovens de
  graça para clubes europeus.

- Parcerias com clubes menores (clube-satélite) para empréstimos em
  massa.

### 7.6 Como as relações aparecem na tela

Nenhuma relação é mostrada só como número ou barra. Cada pessoa ou grupo
(presidente, técnico, vestiário, torcida, conselho) mostra:

- **Estado em palavra própria** ("Impaciente", "Confiante", "Dividido",
  "Irritada") e a posição numa escala de 5 níveis: hostil, frio, neutro,
  cordial, aliado.

- **Variação e período** ("−9 desde 04/01") com uma linha das últimas 8
  semanas.

- **O que quer agora** ("Um volante até a 5ª rodada"), que vira meta
  implícita.

- **Por que mudou**, em uma frase ligada a uma decisão do diretor.

- **Ação direta** (marcar reunião, conversar, falar com o capitão).

O valor de 0 a 100 continua existindo no motor, mas só aparece no perfil
detalhado.

## 8. Simulação

A partida é simulada em menos de 50 ms e o diretor vê só o resultado e a
súmula. O realismo vem da qualidade do modelo estatístico, não de
animação.

### 8.1 Modelo de partida

1.  Calcular a força de cada time: média ponderada dos atributos dos 11
    titulares por setor (defesa, meio, ataque), ajustada por moral,
    entrosamento, condição física, qualidade do técnico e fator casa.

2.  Converter a diferença de força em **gols esperados (xG)** de cada
    lado.

3.  Simular o jogo em blocos de 5 minutos, sorteando chances e gols a
    partir do xG (distribuição de Poisson), com cartões, lesões e
    substituições feitas pelo técnico (IA).

4.  Gerar súmula: placar, autores dos gols e assistências, minuto a
    minuto dos eventos, posse, finalizações, xG, cartões, notas dos
    jogadores (0 a 10), craque do jogo, público e renda.

Calibração: a média de gols, a taxa de empates e a vantagem do mandante
de cada liga devem ficar próximas das reais (por exemplo, por volta de
2,5 gols por jogo). Os parâmetros ficam num arquivo por liga.

### 8.2 O técnico (IA) escala e decide

- Escolhe a formação preferida e os melhores jogadores para ela,
  considerando forma, condição e o perfil do técnico (um técnico que
  gosta de base dá minutos a jovens).

- Faz rodízio quando a condição física cai abaixo de um limite.

- Jogadores sem minutos perdem moral e reclamam ao diretor.

### 8.3 Jogadores

- Atributos técnicos, mentais e físicos (1 a 20), habilidade atual e
  potencial (escala oculta de 1 a 200, mostrada em estrelas).

- Evolução semanal conforme idade, minutos jogados, CT, técnico e
  personalidade. Declínio a partir dos 30 a 32 anos.

- Personalidade: profissionalismo, ambição, lealdade, temperamento.
  Afeta renovações e vestiário.

- Valor de mercado recalculado mensalmente a partir de idade, qualidade,
  contrato, liga e desempenho recente.

- Lesões com tipo, duração e chance de recaída.

### 8.4 Dinâmica do elenco

- Moral individual e do grupo, hierarquia (líderes, influentes,
  recém-chegados), panelinhas por idioma ou nacionalidade.

- Eventos: briga no treino, jogador pede aumento, capitão cobra
  reforços, atraso de salário gera greve de entrevistas.

### 8.5 IA dos outros clubes

- Cada clube tem um diretor virtual com orçamento, necessidades por
  posição e perfil (vendedor, comprador, formador).

- Fazem propostas pelos seus jogadores, disputam os mesmos alvos e
  trocam de técnico quando vão mal.

- Clubes grandes da Europa compram os destaques do Brasil, e isso mantém
  o mercado realista.

- Para desempenho: clubes de ligas "mercado" só tomam decisões uma vez
  por semana.

### 8.6 Avanço do tempo

- Botão **Continuar** avança até o próximo evento que pede atenção
  (mensagem importante, proposta, jogo).

- **Simular até uma data** e **simular temporada**, como no Matchday27,
  param só em decisões obrigatórias.

- Meta de desempenho: avançar um dia com todas as ligas carregadas em
  menos de 300 ms num notebook comum.

## 9. Telas e navegação

A estrutura segue a do FM: barra lateral fixa à esquerda, barra superior
com data e botão Continuar, e conteúdo ao centro. A diferença é que
detalhes abrem em **painéis laterais deslizantes** em vez de trocar de
tela, para manter o contexto.

### 9.1 Moldura fixa

- **Barra lateral (240 px, recolhível para 64 px):** grupos Clube,
  Futebol, Negócios, Carreira. Ícones de linha fina com rótulo; contador
  de pendências só onde há ação a tomar.

- **Barra superior (56 px):** escudo e nome do clube, navegação
  voltar/avançar, busca global (Ctrl+K), data do jogo, próximo
  compromisso e botão **Continuar** à direita.

- **Faixa do clube:** 2 px na cor primária do clube no topo da tela. É o
  único lugar em que a cor do clube aparece fora dos escudos.

### 9.2 Mapa de telas

| Grupo    | Tela               | Conteúdo principal                                                                                              |
|----------|--------------------|-----------------------------------------------------------------------------------------------------------------|
| Clube    | Home               | Pendências, próximo jogo, resumo de finanças, humor de presidente/técnico/torcida, últimas notícias             |
| Clube    | Mensagens          | Caixa de entrada com filtros (técnico, agentes, diretoria, staff) e respostas com opções                        |
| Clube    | Calendário         | Mês em grade, janelas, jogos, eventos; simular até a data                                                       |
| Clube    | Notícias e redes   | Feed de imprensa e redes sociais                                                                                |
| Futebol  | Elenco             | Tabela do elenco com contrato, salário, valor, moral, minutos; abas por grupo (profissional, base, emprestados) |
| Futebol  | Técnico e comissão | Perfil do técnico, confiança, pedidos abertos, reuniões, comissão                                               |
| Futebol  | Partidas           | Resultados, súmulas, tabela das competições                                                                     |
| Futebol  | Base               | Gerações, jovens em destaque, decisões de promoção                                                              |
| Negócios | Mercado            | Busca, lista de observação, negociações em andamento, propostas recebidas                                       |
| Negócios | Contratos          | Linha do tempo de vencimentos, renovações, cláusulas                                                            |
| Negócios | Scouting           | Missões, observadores, relatórios                                                                               |
| Negócios | Finanças           | Caixa, receitas, despesas, dívidas, orçamento, fair play                                                        |
| Negócios | Patrocínios        | Contratos atuais, propostas, metas                                                                              |
| Negócios | Estrutura          | Estádio, CT, obras                                                                                              |
| Negócios | Funcionários       | Staff por área, vagas, contratação                                                                              |
| Carreira | Diretoria          | Presidente, conselho, metas, eleições                                                                           |
| Carreira | Torcida            | Perfis, humor, expectativas, rivais                                                                             |
| Carreira | Meu perfil         | Atributos do diretor, histórico, reputação, propostas de emprego                                                |

### 9.3 Padrões de interação

- **Painel lateral** (480 px, desliza da direita): perfil de jogador, de
  agente, de clube. A tela de fundo continua visível e o Esc fecha.

- **Negociação** em painel de altura total, com a proposta à esquerda e
  a reação do outro lado à direita (barra de humor e falas curtas).

- **Reuniões e coletivas** em tela de conversa: fala do outro lado no
  alto, 3 ou 4 respostas abaixo, efeitos revelados depois da escolha.

- **Tabelas** densas como no FM: 36 px por linha, cabeçalho fixo,
  ordenar por qualquer coluna, colunas configuráveis, filtros em
  pílulas.

- **Confirmação** só para ações destrutivas (demitir, rescindir,
  vender), nomeando a ação: "Demitir Tite", nunca "OK".

- **Atalhos:** Espaço = Continuar, Ctrl+K = busca, Alt+←/→ =
  voltar/avançar, 1 a 9 = itens da barra lateral.

- **Notificações** discretas (canto inferior direito) para eventos
  menores; eventos maiores param o Continuar e vão para Mensagens.

### 9.4 Responsividade

O alvo é desktop de 1280 a 2560 px. Abaixo de 1280 px a barra lateral
recolhe sozinha. Celular não é alvo da primeira versão.

## 10. Identidade visual

O conceito é **"sala da diretoria à noite"**: grafite profundo, papel e
caneta, placar de estádio. A base é escura e densa como no FM, mas com
menos molduras, menos gradiente e mais respiro, e um único acento
quente, o **âmbar**, que marca o que exige decisão. O âmbar lembra a
caneta que assina contratos e a luz do placar, e diferencia o jogo do
roxo do FM e do verde-limão do Matchday27.

### 10.1 Cores

| Token        | Valor        | Uso                                                 |
|--------------|--------------|-----------------------------------------------------|
| --bg         | \#0D0F12     | Fundo da aplicação                                  |
| --surface-1  | \#14171C     | Painéis e cartões                                   |
| --surface-2  | \#1A1E24     | Linhas em destaque, hover, campos                   |
| --surface-3  | \#22272E     | Elementos elevados, menus                           |
| --line       | \#262B33     | Bordas e divisórias (1 px)                          |
| --text       | \#E7E9EC     | Texto principal                                     |
| --text-2     | \#9BA3AE     | Texto secundário, rótulos                           |
| --text-3     | \#7D8592     | Texto terciário, desabilitado                       |
| --accent     | \#F2B544     | Ação principal, seleção, pendências                 |
| --accent-ink | \#1A1405     | Texto sobre o âmbar                                 |
| --pos        | \#4FBF85     | Ganho, alta, aprovado                               |
| --neg        | \#E5574F     | Perda, queda, alerta grave                          |
| --warn       | \#E8853B     | Atenção (contrato vencendo, folha alta)             |
| --info       | \#6FA8E8     | Informação neutra, links                            |
| --club       | cor do clube | Só na faixa de 2 px do topo e em detalhes do escudo |

Regra 60-30-10: 60% fundo e superfícies, 30% texto e linhas, no máximo
10% de cor (âmbar + estados). Nunca mais de um botão âmbar por tela.

**Cores de posição** (como no EA FC, mas dessaturadas): goleiro
\#D9A441, defesa \#5B8FD9, meio \#4FBF85, ataque \#D9645B, em etiquetas
de 18 px de altura com texto escuro.

### 10.2 Tipografia

| Papel                                  | Fonte            | Tamanho / peso                                             |
|----------------------------------------|------------------|------------------------------------------------------------|
| Títulos de tela                        | Barlow Condensed | 28 px / 600, maiúsculas só em rótulos curtos               |
| Interface e texto                      | Geist Sans       | 13 a 15 px / 400 e 500                                     |
| Números (valores, atributos, placares) | Geist Mono       | Algarismos tabulares, alinhados à direita                  |
| Rótulos de seção                       | Geist Sans       | 11 px / 600, maiúsculas, espaçamento +0,06em, cor --text-2 |

No máximo 3 tamanhos e 2 pesos por tela. Barlow Condensed dá o tom de
transmissão esportiva; Geist mantém as tabelas limpas.

### 10.3 Espaço, forma e profundidade

- Grade de 4 px; espaçamentos 4, 8, 12, 16, 24, 32, 48.

- Cantos: 6 px em cartões e campos, 4 px em etiquetas, nada de cápsulas
  exageradas.

- Profundidade por **cor de superfície e borda de 1 px**, não por
  sombra. Sombra só em painéis flutuantes (menus, painel lateral).

- Escudos sempre sobre fundo neutro, nunca recortados em círculo.

### 10.4 Movimento

- Durações: 120 ms (hover, foco), 200 ms (abrir menu, trocar aba), 280
  ms (painel lateral, troca de tela).

- Curva: cubic-bezier(0.2, 0, 0, 1) para entrar, saída 30% mais rápida.

- Troca de tela: conteúdo novo entra com opacidade 0 → 1 e deslocamento
  de 8 px. A moldura não se mexe.

- Números que mudam (saldo, placar) contam até o valor novo em 400 ms.

- Respeitar prefers-reduced-motion: só opacidade.

### 10.5 Regras anti-slop (o que NÃO fazer)

- Sem glassmorphism, sem blur de fundo, sem gradientes coloridos em
  botões ou cartões.

- Sem emojis na interface; ícones de linha de 1,5 px de uma única
  biblioteca (Lucide ou Phosphor).

- Sem cartões dentro de cartões dentro de cartões. Uma superfície por
  nível.

- Sem "dashboard de SaaS": nada de quatro cartões de KPI com ícone
  colorido e "+12%" no topo de toda tela.

- Sem textos genéricos ("Bem-vindo de volta!", "Algo deu errado").
  Textos falam como o futebol fala: "Proposta recusada pelo Palmeiras",
  "Janela fecha em 3 dias".

- Sem bordas de destaque coloridas na lateral de cartões.

- Sem ilustrações de desenho animado em estados vazios: frase curta +
  ação.

- Botões começam com verbo: "Enviar proposta", "Renovar contrato",
  "Demitir técnico". Nunca "OK" ou "Enviar".

- Fotos e escudos são os protagonistas visuais; a interface fica quieta
  ao redor deles.

### 10.6 Protótipo visual

As telas Home, Elenco, Mercado (negociação) e Finanças estão desenhadas
no protótipo [Bastidores — Protótipo de
telas](https://claude.ai/artifact/WSsdhpz4MYvwHyqe9VT3EB), com esses
tokens aplicados. Ele serve de referência visual para o Claude Code. Os
jogadores, o técnico e os valores do protótipo são fictícios; os escudos
são genéricos, com as iniciais do clube.

## 11. Dados, saves e idiomas

Os dados reais ficam em arquivos JSON dentro do projeto, editáveis à
mão. Um editor dentro do jogo entra numa fase posterior.

### 11.1 Arquivos de dados

| Arquivo              | Conteúdo                                                                                                                |
|----------------------|-------------------------------------------------------------------------------------------------------------------------|
| nations.json         | Países, confederação, regras de estrangeiros                                                                            |
| competitions/\*.json | Formato, número de clubes, acesso/rebaixamento, premiação, calendário-base                                              |
| clubs/\*.json        | Nome, apelido, cores, escudo, estádio, reputação, finanças iniciais, modelo (associação/SAF), rivais, perfil de torcida |
| players/\*.json      | Dados pessoais, posições, atributos, potencial, contrato, salário, agente, personalidade                                |
| staff/\*.json        | Técnicos e funcionários com atributos e contrato                                                                        |
| agents.json          | Agentes e seus clientes                                                                                                 |
| sponsors.json        | Marcas por país, valor e perfil                                                                                         |
| rules/\*.json        | Fair play, janelas, inscrição, parâmetros de simulação por liga                                                         |

- Todo arquivo é validado por um esquema (Zod) ao carregar, com mensagem
  clara do erro e da linha.

- **Fonte dos dados:** começar com um gerador de jogadores fictícios por
  clube (para testar rápido) e ir trocando por dados reais aos poucos.
  Um script de importação converte planilhas CSV no formato do jogo.

- Escudos e fotos ficam numa pasta assets/ com o mesmo ID do
  clube/jogador. Se faltar, o jogo gera um escudo neutro com as iniciais
  e as cores do clube.

### 11.2 Saves

- Vários saves por carreira, com nome, clube, data do jogo, tempo jogado
  e miniatura do escudo.

- Salvamento automático configurável (diário, semanal, mensal) mantendo
  os 3 últimos.

- Save = estado do mundo + semente do aleatório + versão do formato. Ao
  abrir um save antigo, migrações atualizam o formato.

- Exportar e importar save como arquivo .bastidores (JSON compactado)
  para backup.

- Histórico enxuto: o save guarda temporadas antigas resumidas (tabelas
  finais, artilheiros, transferências), não cada partida.

### 11.3 Idiomas

- Nenhum texto escrito direto no código: tudo em i18n/pt-BR.json, com
  en.json preparado.

- Números e datas formatados pelo idioma: € 12,5 mi em português, €12.5m
  em inglês.

- Nomes de competições seguem o original (Premier League, LaLiga), com
  tradução só quando o português consagrou outra forma (Copa do Rei).

## 12. Roadmap por fases

O jogo cresce em 9 fases. Cada uma termina com algo testável no
navegador, e a partir da Fase 3 já dá para jogar uma temporada inteira
como diretor.

![Roadmap · 9 fases](img/roadmap.png)

roadmap · 9 fases

Cada fase só começa quando a anterior passa nos testes e no build. As
Fases 0 a 3 usam dados fictícios gerados; os dados reais entram na Fase
5, quando os sistemas já estão estáveis.

## 13. Prompt para o Claude Code

Cole o prompt abaixo no Claude Code numa pasta vazia, junto com este
documento exportado como arquivo (Exportar → Markdown, salvo como
docs/GDD.md). Ele pede uma fase por vez, com testes, para o projeto não
virar uma bola de neve.

Você vai construir "Bastidores", um jogo de gestão de futebol para
navegador em que o jogador é o DIRETOR DE FUTEBOL de um clube (não o
técnico). O documento de design completo está em docs/GDD.md. Leia-o
inteiro antes de começar e trate-o como a fonte da verdade.  
  
REGRAS GERAIS  
- Stack: TypeScript strict, React 19, Vite, TanStack Router, Zustand,
Dexie (IndexedDB), Comlink + Web Worker, CSS Modules com variáveis CSS,
Motion, TanStack Table + Virtual, visx, i18next, Zod, Vitest.  
- O motor do jogo fica em src/engine/, em TypeScript puro, sem importar
nada de React ou da interface. A interface conversa com o motor só por
comandos e consultas tipados, através do Web Worker.  
- Dinheiro sempre em centavos de euro, como inteiro. Datas do jogo usam
um tipo GameDate próprio. Toda aleatoriedade usa um gerador com semente
salva no save.  
- Nenhum texto fixo no código: tudo em src/i18n/pt-BR.json (e en.json
preparado).  
- Visual: siga à risca a seção 10 do GDD (tokens de cor, tipografia
Barlow Condensed + Geist Sans + Geist Mono, grade de 4 px, movimento e
regras anti-slop). Crie src/ui/tokens.css primeiro e nunca use cores
fora dos tokens.  
- Escreva testes Vitest para toda regra do motor (finanças, contratos,
negociação, simulação, calendário).  
  
COMO TRABALHAR  
- Trabalhe por fases, na ordem da seção 12 do GDD. Comece pela Fase 0.  
- No início de cada fase, liste o que vai fazer e os arquivos que vai
criar. No fim, rode os testes e o build, e me mostre como testar no
navegador.  
- Mantenha um arquivo docs/PROGRESS.md com o que foi feito, decisões
tomadas e o que falta.  
- Se algo no GDD estiver ambíguo, escolha a opção mais simples que
respeite os pilares (seção 1), anote em PROGRESS.md e siga em frente.  
- Use dados fictícios gerados até a fase de dados reais; mas deixe os
esquemas Zod de clubes, jogadores e competições prontos desde a Fase
1.  
  
COMECE AGORA PELA FASE 0.

**Prompts curtos para as fases seguintes:**

- "Leia docs/GDD.md e docs/PROGRESS.md. Faça a Fase N do roadmap, com
  testes."

- "Revise a tela X contra a seção 10 do GDD e corrija tudo que fugir das
  regras visuais."

- "Simule 5 temporadas e me mostre as médias de gols, empates e vitórias
  do mandante por liga; ajuste os parâmetros até ficarem realistas."
