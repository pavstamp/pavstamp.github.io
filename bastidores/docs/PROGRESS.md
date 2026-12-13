# Bastidores · Progresso

Fonte da verdade: [GDD.md](GDD.md). Este arquivo registra o que foi feito, as
decisões tomadas onde o GDD deixa margem e o que falta.

## Estado atual

| Fase | Nome | Situação |
|------|------|----------|
| 0 | Fundação | **Concluída** |
| 1 | Mundo mínimo | **Concluída** |
| 2 | Mercado | **Concluída** |
| 3 | Técnico e pessoas | **Concluída** (primeira versão jogável) |
| 4 | Finanças | **Concluída** |
| 5 | Mundo real | **Concluída** (com elencos reais) |
| 6 | Clube vivo | **Concluída** |
| 7 | Carreira | **Concluída** |
| 8 | Polimento | Pendente |

## Fase 0 · Fundação

### Feito

- **Projeto**: Vite 8 + React 19 + TypeScript strict (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`), Vitest. Scripts `dev`, `build`, `test`, `typecheck`.
- **Tokens** (`src/ui/tokens.css`): todas as cores, fontes, espaços (grade de 4 px),
  cantos e durações da seção 10. Fontes servidas pelo próprio projeto (Fontsource).
- **Motor** (`src/engine/`, TS puro):
  - `GameDate`: inteiro de dias desde 1900-01-01, aritmética gregoriana própria
    (sem `Date`), soma de dias e meses, dia da semana, ISO.
  - Dinheiro: `Cents` inteiro, euros/milhares/milhões, percentual em pontos-base,
    parcelas que somam exatamente o total.
  - `Rng` (sfc32) com estado serializável de 4 inteiros, `fork` por subsistema,
    `int`, `chance`, `weighted`, `normal`, `poisson`, `shuffle`.
  - `Engine`: comandos tipados (`advanceDays`, `continue`) e consultas (`summary`),
    erros e eventos como códigos, nunca texto.
  - Save: envelope `{format, formatVersion, world}`, esquema Zod do mundo v1,
    registro de migrações versão a versão.
- **Worker** (`src/worker/`): `createEngineHost` mantém o motor vivo e os saves;
  exposto por Comlink. A interface só recebe resumos.
- **Persistência** (`src/persistence/`): Dexie com tabelas `saves` (metadados,
  lista rápida) e `saveBlobs` (mundo), gravação atômica.
- **Interface**: moldura fixa (faixa do clube 2 px, barra lateral 240/64 px com os
  4 grupos e as 18 telas do mapa 9.2, barra superior 56 px), busca global Ctrl+K
  (por enquanto encontra telas), avisos no canto inferior direito, confirmação
  nomeada para ações destrutivas, troca de tela com opacidade + 8 px e
  `prefers-reduced-motion`.
- **Atalhos**: Espaço = Continuar, Ctrl+K = busca, Alt+←/→ = voltar/avançar,
  1–9 = itens da barra lateral, Ctrl+S = salvar.
- **Saves**: tela inicial com nova carreira, lista (nome, clube, data no jogo,
  tempo jogado, última gravação), carregar e excluir.
- **i18n**: `pt-BR.json` completo e `en.json` com as mesmas chaves
  (`?lang=en` na URL troca o idioma). Dinheiro "€ 12,5 mi" / "€12.5m".
- **Testes** (52): datas, dinheiro, RNG, motor, formato/migração de save, host
  do worker com IndexedDB falso, formatação, paridade das chaves de idioma, e
  testes de arquitetura que falham se o motor importar React/UI/Dexie, usar
  `Math.random`, `Date` ou APIs do navegador; se houver cor literal fora de
  `tokens.css`; se houver gradiente/blur; ou texto fixo em JSX.

### Decisões

1. **Pasta `bastidores/`**: o repositório já publica outro site estático na raiz.
   O jogo vive numa subpasta; caminhos do GDD (`docs/`, `src/`) são relativos a ela.
2. **Roteamento por hash** (`#/game/home`): funciona em qualquer hospedagem
   estática e no Tauri, sem configurar o servidor. `base: './'` no Vite.
3. **Uma rota tipada `/game/$screen`** com o id validado contra a lista de telas,
   em vez de 18 rotas iguais. Telas reais substituem o marcador fase a fase.
4. **Dexie roda dentro do worker**: o estado do mundo nunca atravessa para a
   interface; só metadados e resumos.
5. **Semente inicial** vem de `crypto.randomUUID()` no host (fora do motor);
   depois disso tudo é determinístico e o estado do RNG vai no save.
6. **Fase 0 começa desempregado**, em 2 de janeiro de 2027 (início padrão do Brasil,
   GDD 3.2). A escolha de clube chega com a Série A fictícia (Fase 1).
7. **Barra lateral recolhe sozinha abaixo de 1280 px** (GDD 9.4); a preferência
   manual fica em `localStorage`.
8. **Contador de pendências em âmbar**: o GDD lista "pendências" como uso do
   `--accent`; a regra de um único âmbar vale para botões.
9. **Ícones**: Lucide, traço 1,5 px.
10. **Cores derivadas** (hover do âmbar, sombra e fundo de diálogo) usam
    `color-mix()` sobre os próprios tokens, sem valores novos.
11. **Datas reais** (`Date.now`) aparecem só nos carimbos da lista de saves, para
    ordenar e mostrar "última gravação"; nunca no motor.

### Ainda não feito (previsto no GDD, fora da Fase 0)

- TanStack Table + Virtual e visx: entram com o Elenco (Fase 1) e Finanças (Fase 4).
- Painel lateral de 480 px: entra com o perfil de jogador (Fase 1/2).
- Contagem animada de números (400 ms): entra quando houver saldo/placar.
- Salvamento automático configurável e rotação dos 3 últimos (GDD 11.2).
- Exportar/importar `.bastidores` (GDD 11.2).
- Troca de idioma pela interface (hoje: `?lang=en`).
- Bundle principal tem ~600 kB minificado; dividir por rota quando as telas crescerem.

## Revisão visual (após a Fase 0, a pedido)

Pedido: deixar a interface mais sólida, tirar sinais de "slop" e trocar a fonte.

- **Fonte**: Barlow Condensed + Geist Sans + Geist Mono → **Archivo** (variável,
  eixo de largura), uma família só. Títulos em largura 72% (tom de transmissão
  esportiva), texto em 100%, números com algarismos tabulares da própria família
  (`.num`), sem monoespaçada. *Desvio consciente da seção 10.2 do GDD, por pedido
  do jogador.*
- **Escala de tipo**: 32 (título) / 16 (cabeçalho de seção) / 14 (interface) /
  12 (meta). Nada abaixo de 12 px (antes havia rótulos de 11 px). Pesos 400/500/600.
- **Rótulos de seção** em caixa normal e 16 px, em vez de maiúsculas espaçadas
  de 11 px. As maiúsculas ficaram só nos grupos da barra lateral.
- **Superfícies sólidas**: botões secundários preenchidos (não só contorno),
  cabeçalhos de tabela sobre `--surface-2`, cantos de 4 px, escudo "sem clube"
  sólido.
- **Removido**: slogan da tela inicial, versão ao lado da marca, dica "Ctrl S"
  na barra lateral (foi para a dica de ferramenta), ponto colorido dos avisos,
  botão redundante "Voltar para a Mesa" nas telas futuras.
- **Mesa do diretor** sem caixas vazias empilhadas: faixa de relações com as 5
  pessoas/grupos e a escala de 5 níveis (vagas enquanto não há clube),
  pendências com cabeçalho de tabela e calendário do mês com o dia atual. O
  resumo do motor agora informa início e dias de carreira.

## Fase 1 · Mundo mínimo

### Feito

- **Dados** (`src/engine/data/`): esquemas Zod de país, clube, jogador, técnico,
  competição, parâmetros de simulação e modelo de calendário, com mensagens de
  erro que dizem arquivo, campo e motivo. Dinheiro em centavos (`…Cents`), datas
  ISO. Arquivos: 20 clubes fictícios da Série A (nome oficial, nome popular,
  sigla, cores, estádio, reputação, finanças, rivais), a competição, o calendário
  e os parâmetros da liga. Checagem de referências (ids únicos, rivais e países
  existentes, clubes suficientes).
- **Gerador** (`people/generate.ts`): elencos de 26 jogadores por clube com
  atributos coerentes com a posição (15 atributos de 1 a 20), habilidade atual
  (1 a 200) e potencial, idade, nacionalidade (bancos de nomes por país, sem
  pessoas reais), personalidade, contrato, salário e valor de mercado
  (`market/valuation.ts`). Técnico por clube com formação, qualidade e gosto por
  jovens. Cada clube usa seu próprio fluxo do RNG.
- **Calendário**: turno e returno pelo método do círculo (ninguém joga três
  vezes seguidas com o mesmo mando), datas a partir do modelo (sábado/domingo,
  quartas nas semanas indicadas, pausas). Série A de 10 de abril a dezembro.
- **Simulação** (`sim/`): o técnico escala pela formação dele (melhor por
  função, poupando cansados, sem lesionados ou suspensos, banco de 9). Partida em
  18 blocos de 5 minutos: finalizações por Poisson, xG por chute, gol com
  probabilidade do xG ajustada por finalizador e goleiro; pênaltis; amarelos,
  segundo amarelo e vermelho direto; lesões (mais prováveis com cansaço);
  substituições do técnico aos 60/70/80 e por lesão (até 5); desgaste por fôlego;
  notas de 3 a 10; melhor em campo; público e renda. Calibrada: ~2,4 gols por
  jogo, ~48% mandante / 26% empate / 26% visitante, ~0,25 vermelho por jogo,
  < 1 ms por partida.
- **Dia a dia do motor**: recuperação física, fim de lesões, jogos do dia,
  estatísticas da temporada, suspensões (3 amarelos = 1 jogo; vermelho direto =
  2; segundo amarelo = 1), moral por resultado e nota, renda no caixa do mandante.
- **Comandos**: `continue` (para logo depois do próximo jogo do seu clube; sem
  clube, no próximo dia com jogos; `seasonOver` quando acaba a temporada),
  `advanceTo` (simular até uma data), `advanceDays`, `takeJob`.
- **Consultas**: resumo da moldura (próximo jogo, relações, fim de temporada),
  opções de clube, elenco, jogador, competição com classificação (critérios:
  vitórias, saldo, gols pró, confronto direto), jogos, súmula, calendário e busca.
- **Save v2** com o mundo inteiro e **migração v1 → v2** (recria o mundo pela
  semente e avança até a data do save).
- **Interface**:
  - *Escolha de clube* ao criar a carreira: tabela dos 20 clubes (meta da
    diretoria, nível do elenco, verba, folha, dificuldade) e ficha ao lado;
    ou começar sem clube (fica como pendência na Mesa).
  - *Mesa do diretor*: relações (neutras ao assumir), pendências, próximo jogo,
    posição na tabela, últimos resultados, calendário do mês com dias de jogo.
  - *Elenco*: tabela densa (TanStack Table v9 + Virtual, linhas de 36 px,
    ordenação por coluna) com posição, nível em estrelas, condição, moral,
    números da temporada, salário, contrato e valor; lesões e suspensões.
  - *Partidas*: classificação com zonas e forma, rodadas navegáveis.
  - *Calendário*: mês em grade com os jogos do clube e "Simular até".
  - *Painel lateral de 480 px*: jogador (atributos, temporada, contrato, últimos
    jogos), súmula (placar, lances, estatísticas, escalações com notas) e clube.
    Depois de um jogo do seu clube a súmula abre sozinha.
  - *Busca Ctrl+K* encontra telas, clubes e jogadores.
  - Faixa de 2 px e escudos com as cores do clube.
- **Testes** (95): dados e esquemas, geração determinística, propriedades do
  turno/returno e das datas, calibração e regras da simulação, escalação,
  classificação e desempates, motor (continuar, simular até, temporada inteira,
  suspensões, renda, determinismo e retomada do snapshot), consultas e migração.

### Decisões

12. **Nome popular do clube** (`popularName`, ex.: "Aurora"): listas e tabelas
    usam esse nome; o oficial ("Sociedade Esportiva Aurora") aparece na ficha e na
    barra superior. O GDD não fala disso; sem ele as tabelas ficavam ilegíveis.
13. **Força do time na simulação** é relativa: o xG de cada lado vem da diferença
    entre (ataque − defesa adversária) e o duelo inverso, então o total de gols
    não depende da escala absoluta dos atributos, só a vantagem de um sobre o outro.
14. **Atributos 1–20 visíveis** no perfil do jogador do próprio mundo. Ocultar ou
    estimar atributos de quem não foi observado entra com o scouting (Fase 2).
15. **Expectativa e dificuldade** derivadas da posição do clube no ranking de
    reputação (meta) e de nível do elenco (dificuldade), em cinco e quatro faixas.
16. **Relações começam em 50** ao assumir o clube; quem as move é a Fase 3.
17. **Fim de temporada**: em dezembro o `continue` responde `seasonOver`; a virada
    de temporada (rebaixamento, novas datas, envelhecimento) é da Fase 7.
18. **TanStack Table v9** (a versão instalada) com `useTable` e recursos
    registrados uma vez (`tableFeatures`).
19. **Escudo genérico**: contorno na cor primária, miolo na secundária e iniciais
    na primária, para continuar legível com cores escuras.

### Ainda não feito

- Copas e estaduais (só a Série A por enquanto).
- Bundle principal ~750 kB minificado: dividir por rota.
- O mesmo pendente da Fase 0: salvamento automático, exportar/importar, idioma
  pela interface.

## Fase 2 · Mercado

### Feito

- **Janelas de transferência** no modelo de calendário (`transferWindows`, MM-DD):
  Brasil 1/1–7/3 e 1/7–31/7. A barra superior mostra janela aberta/fechada e
  quando fecha ou abre. Contratações fora da janela só como pré-contrato.
- **Negociação em duas etapas** (`market/negotiation.ts`, `market/service.ts`):
  - *Clube vendedor*: valor, parcelas (1–4, a cada 6 meses), percentual de
    revenda e, no empréstimo, parte do salário. O vendedor tem um preço pedido e
    um mínimo escondidos (contrato curto, caixa negativo e importância do jogador
    mudam os dois) e paciência. Oferta abaixo de metade do pedido ofende; cada
    contraproposta desce em direção ao mínimo; 3 rodadas no máximo. Multa
    rescisória paga à vista é aceita sempre.
  - *Jogador*: salário, luvas, anos (1–5) e multa. Interesse do jogador (reputação,
    tempo de jogo, salário) define o piso; abaixo de 25 de interesse ele recusa
    conversar.
  - Também: jogador livre (sem clube), pré-contrato (últimos 183 dias),
    renovação (espera de 30 dias após recusa), empréstimo até 31/12.
- **Propostas recebidas** pelos seus jogadores: aceitar, recusar ou pedir mais
  (a IA sobe uma vez até o teto dela, depois desiste). Prazo de validade.
- **Seus jogadores**: colocar à venda ou para empréstimo, rescindir (paga 50% do
  restante do contrato), elenco entre 22 e 30.
- **IA do mercado**: às segundas, durante a janela, clubes compram por
  necessidade de posição e fazem até 2 propostas por semana pelos seus jogadores.
- **Observação (scouting)**: conhecimento de 0 a 100 por jogador. Atributos e
  estrelas aparecem como faixas que estreitam com o conhecimento; jogos vistos
  somam 20 (até 60); missões de 7 dias (até 3, € 3 mil) levam a 100. Nota A–E
  comparando com o seu elenco.
- **Dinheiro**: parcelas pagas nas datas, revenda paga ao clube de origem,
  verba de transferências e teto salarial checados em cada etapa.
- **Telas**: Mercado (busca com filtros, observados, negociações, propostas,
  movimentações), painel de negociação (etapas, humor, histórico, desistir),
  Contratos (linha do tempo dos vencimentos), Observação. A Mesa mostra
  propostas, negociações abertas e contratos vencendo.
- **Continuar** para em proposta recebida, relatório de observação,
  transferência concluída e no último dia da janela.
- **Save v3** com o estado do mercado; migração v2 → v3.
- **Testes** (141): regras de negociação, contratos, scouting e janelas (24) e
  integração do mercado no motor (20), além dos anteriores.

### Decisões

20. **Respostas imediatas**: clube e jogador respondem na hora a cada oferta, sem
    esperar dias. Mais simples e mantém o ritmo; prazos entram só nas propostas
    recebidas.
21. **Venda devolve 50%** do valor à verba de transferências (o resto vai para o
    caixa). O caixa pode ficar negativo; finanças de verdade são a Fase 4.
22. **Teto salarial** = o maior entre o valor do arquivo e a folha atual × 1,1,
    para todo clube começar com alguma folga.
23. **60 jogadores livres** gerados no início do mundo.
24. **Contratos terminam sempre em 31/12**; assinar no segundo semestre conta um
    ano a mais. Empréstimos também vão até 31/12.
25. **IA semanal às segundas**, com chance de 35% por clube e até 6 negócios por
    semana no mundo, para não esvaziar elencos.
26. **Faixas de atributo** com deslocamento determinístico (hash do jogador), para
    a faixa não "pular" a cada consulta.

### Ainda não feito

- Exame médico e inscrição na competição, leilões entre clubes, jogador
  insatisfeito pedindo para sair, troca de jogadores e direitos parciais.
- Agentes e pedidos do técnico por posição: entram na Fase 3.
- Bundle principal cresceu (~900 kB): dividir por rota segue pendente.

## Fase 3 · Técnico e pessoas

### Feito

- **Save v4** com migração v3→v4 (`initPeople`): atributos do diretor, meta da
  temporada, estilo/rigidez do técnico, staff, agentes, mensagens, reuniões,
  pedidos, histórico de relações, promessas, ultimato e entrevistas.
- **Relações vivas** (presidente, técnico, vestiário, torcida, conselho), de 0 a
  100 em cinco faixas, com histórico semanal (8 semanas), o que cada um quer agora
  e o porquê da última mudança. Ganhos e perdas passam pelo atributo do diretor
  que conversa com aquele grupo (política, comunicação, relacionamento, rede).
  Presidente em 0 = demissão do diretor.
- **Gatilhos**: resultado de cada jogo (clássico vale o dobro para a torcida),
  posição contra a meta, humor do elenco, folha acima do teto, contratações e
  vendas grandes, troca de técnico, pedidos cumpridos ou não, promessas,
  revisão do fim da temporada.
- **Técnico**: perfil (qualidade, uso de jovens, temperamento, rigidez, estilo),
  confiança, pedidos (contratação por posição, venda, staff) com prazo, reunião
  (apoiar, dar tempo, cobrar em 3 jogos, ouvir), pressão após 3 derrotas,
  reclamação pública e pedido de demissão quando a confiança cai muito.
  Demissão com multa (50% do restante), interino do auxiliar ou da base,
  entrevista em 3 perguntas, proposta de salário e anos, multa ao clube de origem.
  IA também demite técnicos ao longo da temporada.
- **Staff**: 8 cargos em 4 áreas com efeito no jogo (qualidade do técnico,
  recuperação física, tempo de lesão, moral semanal, conhecimento por jogo
  visto, dias de missão do olheiro). Contratar entre livres, dispensar com multa.
- **Agentes**: 40 empresários (pequenos, médios, grandes), comissão sobre taxa e
  1º ano de salário, relação que muda o interesse dos clientes, oferta de
  jogadores e ameaça quando o contrato do cliente está no fim.
- **Reuniões** de presidente, jogador sem minutos (promessa favorece a
  escalação), empresário e entrevista de técnico, com prazo; ignorar custa.
- **Mensagens**: caixa de entrada com filtros, não lidas, ação ligada (abrir
  reunião, aceitar pedido, ver proposta, jogador, empresário). "Continuar" para
  em mensagem importante.
- **UI**: telas Mensagens, Técnico e comissão, Funcionários; painéis de Reunião e
  Empresário; Mesa do diretor com relações vivas, meta e novas pendências;
  empresário no painel do jogador e comissão na negociação.
- 46 testes novos (regras, integração e cobertura de textos): 187 no total.

### Decisões

1. **Atributos do diretor começam em 10** (de 1 a 20); crescer com a carreira é da Fase 7.
2. **Fator de habilidade** `0,75 + atributo/40`: ganhos multiplicam, perdas usam o inverso.
3. **Meta por expectativa**: título = 1º, vaga continental = 30% da tabela,
   primeira metade, meio (70%) e escapar = acima da zona de rebaixamento.
4. **Promessa de minutos** só vale com confiança do técnico ≥ 35: ele dá 12% de
   preferência na escalação ao prometido por 30 dias e 2 jogos.
5. **Interino** não pode ser cobrado nem demitido; entrevista só com interino no cargo.
6. **Aceite do técnico** com interesse ≥ 50 (reputações + respostas); aceita até
   10% abaixo do que pede.
7. **Cargo vago** conta como nível 4.
8. **Comissão** = 3 + ganância × 0,35 − (relação − 50)/10, entre 2% e 10%;
   empréstimos não pagam comissão.
9. **Texto do motor** só em chaves e parâmetros (`{date}`, `{money}`, `{key}`);
   a UI traduz. O interino da base recebe nome do pool fictício.
10. **Ritmo**: pedidos no máximo 2 abertos, reclamações com intervalo, ofertas de
    empresário 15% por semana; numa temporada simulada o "Continuar" para cerca
    de 70 vezes e um diretor passivo pode ser demitido.

### Ainda não feito

- IA tirando funcionários do seu clube; staff de base, comercial e comunicação.
- Imprensa, notícias e empresário plantando notícia (Fase 6).
- Crescimento dos atributos do diretor e entrevistas de emprego (Fase 7).
- Pedidos de estrutura (Fase 6) e efeitos financeiros completos da folha (Fase 4).
- Virada de temporada segue na Fase 7: a revisão do presidente acontece no fim.

## Fase 4 · Finanças

### Feito

- **Tesouraria e livro-caixa**: todo dinheiro passa por um único caminho
  (`finance/treasury.ts`) e fica registrado por mês e por tipo (8 receitas,
  11 despesas). Mercado (taxas, luvas, comissões, rescisões, olheiros,
  parcelas) e pessoas (multas e rescisões de técnico e staff) usam a tesouraria.
- **Ciclo do caixa**: salários de elenco, técnico e staff toda segunda; no dia 1,
  TV (fixa + variável pela posição), patrocínios, sócios, camisas (royalties),
  operação do clube, parcelas de empréstimo e juros do cheque especial;
  bilheteria a cada jogo em casa (procura pela reputação, adversário, humor da
  torcida, fase, clássico e preço) e viagem para o visitante; premiação e bônus
  de patrocínio no fim da liga.
- **Crise**: sem caixa, salário atrasa (moral, vestiário e conselho reagem);
  após 60 dias, penhora de 25% das receitas. Parcela de transferência sem caixa
  fica vencida e é cobrada todo dia; mais de 30 dias gera transfer ban.
- **Fair play** com três regimes: Brasil (salários e parcelas em dia), UEFA
  (custo do elenco ÷ receita) e Inglaterra (prejuízo de 3 temporadas). Violação
  gera transfer ban; regularizar libera.
- **Comandos do diretor**: preços de ingresso, sócio e camisa; remanejar verba
  entre transferências e salários; empréstimo bancário (limite e juros pela
  receita, dívida e atributo de finanças); quitação; antecipação de TV e
  patrocínios com desconto; propostas de patrocínio por espaço (aceitar, pedir
  10% a mais, recusar).
- **Mundo**: cada clube nasce com preços, sócios, patrocínios por espaço e
  dívida histórica (JSON de regras `finance-bra.json` e `ffp.json`, marcas
  fictícias). IA renova master e material esportivo sozinha.
- **Save v5** com migração v4 → v5 (finanças geradas da semente).
- **UI**: tela Finanças (faixa de indicadores, receitas × despesas dos últimos
  12 meses e saldo projetado em visx, temporada por tipo, dívidas, orçamento,
  preços, empréstimo, antecipações, fair play e avisos de restrição); tela
  Patrocínios (contratos, próximos contratos e propostas por espaço); Mesa do
  diretor com resumo financeiro e pendências de finanças e patrocínios.
- 30 testes novos (regras e integração): 217 no total.

### Decisões

1. **Salário é custo bruto** (já com encargos); não há folha separada de impostos.
2. **Ingresso com preço médio único**, sem setores nem preço por jogo.
3. **Receita recorrente** (TV, premiação esperada, patrocínios, sócios, camisas e
   bilheteria esperada, sem vendas) é a base da relação folha ÷ receita, do
   limite do banco (30%) e do cheque especial (8%).
4. **O banco debita as parcelas sozinho** no dia 1; não há inadimplência de empréstimo.
5. **Antecipação**: uma por fonte e por temporada, até dezembro.
6. **Pedir mais em patrocínio**: chance pela negociação do diretor e pela torcida;
   se a marca recusa, ela retira a proposta.
7. **Fora desta fase**: recuperação judicial, aportes de dono/SAF, exclusividade
   de patrocínio e perda de pontos. Parâmetros de UEFA e Inglaterra são
   aproximados e em euro.
8. **Calibração** (temporada simulada): o clube do jogador começa com folha ÷
   receita em ~80%; os clubes da IA fecham a temporada entre +€1 mi e +€45 mi,
   porque ainda gastam pouco no mercado. Revisar quando entrarem a virada de
   temporada e as copas, que mudam receitas e o calendário sem jogos.

### Ainda não feito

- Estrutura e obras (estádio, CT) e o custo delas (Fase 6).
- Virada de temporada com novas cotas de TV, premiação de copas e renovação de metas.
- Ligas de outros países com regras próprias de receita (Fase 5).

## Fase 5 · Mundo real

### Feito

- **258 clubes reais** em 13 ligas: Brasil (Séries A, B e C), Inglaterra
  (Premier League e Championship), Espanha (LaLiga e LaLiga 2), Itália (Serie A
  e Serie B), Alemanha (Bundesliga e 2. Bundesliga) e França (Ligue 1 e Ligue 2).
  Os dados ficam em `data/csv/clubs-*.csv`; `npm run data:import` valida cada
  linha no esquema Zod e gera `src/engine/data/real/clubs-*.json`.
- **Copas nacionais em mata-mata**: Copa do Brasil, FA Cup, Copa del Rey, Coppa
  Italia, DFB-Pokal e Coupe de France. Jogo único às quartas, pênaltis no
  empate, chave na próxima potência de dois com folga para os clubes de maior
  reputação, sorteio de cada fase quando a anterior termina e prêmio por fase
  ao vencedor.
- **Duas regiões de início**: no Brasil a carreira começa em janeiro, na Europa
  em julho. Cada competição usa a primeira temporada que começa a partir da
  data inicial; temporadas europeias aparecem como "2027/28".
- **Elencos reais** (complemento pedido depois da Fase 5): 6.525 jogadores dos
  258 clubes, com nome, nascimento, nacionalidade, posição, pé, contrato e
  empréstimos entre clubes do jogo. Ver a seção "Elencos reais" abaixo.
- **Pessoas geradas por país**: técnicos, funcionários, agentes, jogadores
  livres e quem completa elencos curtos têm nomes e nacionalidades do país
  (bancos de nomes de 14 países novos). Contratos europeus vencem em 30 de junho.
- **Finanças por país e divisão**: regras em `finance-{eng,esp,ita,ger,fra}.json`
  e escala por divisão (`tierScale`) aplicada a TV, premiação e custo de
  operação. Inglaterra e UEFA julgam o fair play no fim da temporada da liga.
- **O mundo fictício continua disponível** (é o padrão dos testes). Saves
  antigos migram para a **v6** como mundo fictício com início no Brasil.
- **UI**: escolha da região na tela inicial; escolha de clube com abas por
  país, seleção de liga e busca em todas as ligas; em Partidas, seletor de
  competição (as do clube primeiro, depois por país), legenda de acesso e vista
  de copa (fases, folgas, campeão e pênaltis).
- **Desempenho**: índices de emprestados, classificação em cache por
  competição e folha da comissão em lote. Um ano no mundo real leva cerca de 6 s
  de simulação.
- 22 testes novos (copas, dados reais, regiões, migração, geração por país,
  relatórios): 239 no total.

### Decisões

1. **Composições das ligas**: temporada europeia 2025/26 e brasileira 2026. A
   Série C está em parte aproximada e simplificada para pontos corridos;
   conferir os regulamentos.
2. **Fora desta fase**: Série D, estaduais, League One e League Two e as copas
   continentais.
3. **Copas em jogo único** às quartas-feiras, sem ida e volta.
4. **Técnicos e funcionários continuam gerados**; os jogadores são reais.
5. **Dinheiro na escala do jogo**: receitas e salários são proporcionais entre
   si, não cópias das receitas reais.
6. **Relatório completo de partida** só nas competições do clube do jogador
   (sem clube, em todas): o save do mundo real fica em ~9 MB por ano.
7. **Mercado** (janela e semana da IA) segue o calendário da liga do clube do
   jogador.
8. A meta "continental" passou a dizer "Vaga em torneio continental", porque
   vale para Brasil e Europa.
9. **Fair play com início na Europa**: clubes pequenos do Brasil podem levar
   punição durante a pausa da própria liga. Aceito por ora; rever com a virada
   de temporada.

### Ainda não feito

- Virada de temporada, com acesso e rebaixamento entre divisões (o roadmap não
  dá fase a ela; entra junto com a Fase 6 ou 7).
- Janela de transferências por país para os clubes da IA.
- Divisão do pacote JavaScript (o principal tem ~950 kB).

## Elencos reais (complemento da Fase 5)

O roadmap não tinha fase para jogadores reais (o GDD só diz "ir trocando por
dados reais aos poucos"); entraram a pedido, logo depois da Fase 5.

### Feito

- **Fonte**: export aberto do Transfermarkt em
  github.com/salimt/football-datasets, coletado em setembro de 2025 (elencos de
  2025/26). O repositório não declara licença; usamos só fatos (nome,
  nascimento, nacionalidade, posição, pé, contrato, empréstimo) e o valor de
  mercado para estimar a habilidade. Nenhuma foto, endereço ou texto do site.
- **Pipeline** (GDD 11.1): `data/csv/tm-clubs.csv` liga cada clube ao id do
  Transfermarkt; `node scripts/extract-squads.ts <datalake/transfermarkt>` gera
  `data/csv/players-<país>.csv`; `npm run data:import` valida e grava
  `src/engine/data/real/players-<país>.json`. As planilhas são editáveis à mão:
  habilidade e potencial são colunas.
- **Habilidade**: inversa da fórmula de valor do jogo, a partir do valor de
  mercado e da idade, com uma escala única (1 € real ≈ 0,63 € no jogo)
  calibrada para a média de cada elenco ficar perto da do gerador. Acima de 150
  a escala comprime, para as estrelas não encostarem no teto: Haaland e Mbappé
  ficam em 182, Saka em 181. Potencial = habilidade + margem pela idade.
- **No jogo**: atributos e personalidade são gerados em torno da habilidade e da
  posição; salário e valor seguem as fórmulas do jogo. Datas andam do ano da
  coleta para o ano de início (2025 → 2027): idades e anos de contrato ficam
  como na coleta. Contrato sem data vence no fim da temporada seguinte.
- **Elencos curtos** (Maranhão tem 3 jogadores na base, Confiança 10) são
  completados com jogadores gerados do nível médio do elenco: mínimo de 22, com
  3 goleiros e as posições básicas. Elenco máximo importado: 30.
- **Folha**: a de cada elenco real soma o mesmo que o elenco gerado somaria para
  o clube, porque as finanças da Fase 4 foram calibradas assim. Dentro do
  elenco, quem é melhor ganha mais.
- **Renovação da IA** (faltava desde a Fase 2): três semanas antes do fim, os
  clubes da IA renovam a maioria dos contratos (veteranos e reservas bem abaixo
  da média saem mais), com até 10% de aumento e a mesma data no ano. Sem isso,
  os contratos brasileiros que vencem juntos em dezembro esvaziavam os elencos.
- **Temporada simulada** com elencos reais: 2,4 a 3,0 gols por jogo; Arsenal,
  Barcelona e Milan no topo em um mundo, Flamengo e Corinthians no outro.
- 8 testes novos: 247 no total.

### Decisões

1. **Valores de mercado não são copiados**: viram habilidade, e o jogo calcula o
   próprio valor (o do Saka fica em € 32,9 mi).
2. **Agentes reais ficam de fora**: os jogadores recebem agentes gerados.
3. **Empréstimo**: o clube que recebe paga 100% do salário; empréstimo que já
   teria acabado na data de início devolve o jogador ao dono.
4. **Nomes**: o nome curto do site vira apelido quando tem uma palavra só
   (Pedri; "Vinicius Junior", com duas, não). Uns poucos registros sem nome usam o endereço
   do perfil, o que perde acentos e apóstrofos (Nico Oreilly).
5. **Jogadores emprestados para fora dos 258 clubes** não entram.

### Ainda não feito

- Técnicos, funcionários e agentes reais.
- Fotos e escudos.
- Atualizar a coleta quando sair um export mais novo (basta rodar os dois
  scripts).

## Fase 6 · Clube vivo

Política, imprensa, torcida, estrutura e base (GDD 7). Save passa para a
versão 7; saves da versão 6 migram sozinhos (o clube ganha estrutura, base
vazia e imprensa; a diretoria e a torcida nascem na carreira aberta).

### Feito

- **Estrutura** (`engine/life/facilities.ts`): CT, departamento médico, CT da
  base, análise e conforto do estádio, níveis 1 a 5, sorteados pela reputação
  do clube. Cada nível mexe numa coisa só: evolução dos jogadores (0,7× a
  1,3×), tempo de lesão (−12% a +12%), potencial das novas gerações (−14 a
  +14), informação vendo jogos, procura por ingressos e atração de agentes.
- **Obras**: custo cresce com o quadrado do nível e com a reputação do clube,
  pago em parcelas mensais; no máximo 2 ao mesmo tempo. Ampliação do estádio
  soma 10% dos lugares (mínimo 2.000) em 18 meses.
- **Evolução semanal** (`engine/life/development.ts`): toda segunda, cada
  jogador de cada clube pode ganhar ou perder um ponto de atributo, conforme
  idade, potencial, estrutura e minutos jogados. Calibrado numa temporada com
  o Arsenal: sub-19 ganha ~7 de habilidade por ano, 23 a 29 fica parado, a
  partir dos 31 cai, e cai rápido depois dos 33.
- **Base** (`engine/life/academy.ts`): 6 a 9 jovens por geração (15/jan no
  Brasil, 1/jul na Europa), crescimento mensal, Copinha em janeiro para clubes
  brasileiros (etapa alcançada pela força da base), olheiros europeus que
  assediam e às vezes levam joias brasileiras, dispensa automática aos 20.
  Promover cria contrato profissional de 3 anos; dispensar é imediato.
- **Diretoria** (`engine/life/politics.ts`): presidente com perfil (vaidoso,
  austero, ambicioso, populista), metas da temporada (obrigatória pela
  expectativa, mais duas desejadas), situação × oposição no conselho, eleições
  a cada 3 anos nos clubes associativos (campanha de 45 dias, o diretor pode
  apoiar um candidato e é demitido se o rival vencer, com chance). Compras
  acima de 40% do orçamento, obras acima de € 1 mi e todo empréstimo passam
  pelo conselho; a decisão vale para a negociação inteira. Conselho insatisfeito
  corta a autonomia (limites caem pela metade).
- **Torcida**: cinco perfis (organizada, fiel, família, ocasional,
  corporativa), três expectativas (vencer o rival, não vender o ídolo, ver um
  jovem da base em campo) e protestos quando o humor cai abaixo de 25.
- **Imprensa** (`engine/life/press.ts`): jornalistas com veículo, credibilidade
  e tom; notícias de jogo, contratação, venda, boato (alguns falsos, marcados
  "Não confirmado"), vazamento, crítica, protesto, política, base e obras; feed
  de redes sociais com posts de torcedores, jornalistas, jogadores e do clube.
  Vazamento de negociação encarece o jogador em 5%. Coletivas (contratação
  grande, fim de janela, três derrotas seguidas) mexem na reputação pública,
  pesada pela comunicação do diretor. Anunciar contratação até 21 dias depois
  rende curtidas e um pouco de receita.
- **Telas**: Notícias e redes, Base, Estrutura, Diretoria, Torcida; Mesa do
  diretor ganha "Últimas notícias".
- 22 testes novos em `engine/life/life.test.ts`; o teste de textos agora cobre
  notícias, posts e metas.

### Decisões

1. **Oferta de compra da SAF** (GDD 7) ficou de fora: depende de virada de
   temporada e de dono, que ainda não existem.
2. **Clubes da IA não fazem obras**: a estrutura deles fica no nível sorteado.
3. **Sem virada de temporada** ainda: metas e eleições correm por data, e as
   metas são cobradas no fim do campeonato do clube.
4. **Clubes satélite, empréstimo e venda de jovens da base** não entraram:
   promova e use o mercado.
5. **Veículos de imprensa** são fictícios, por país, em `engine/data/names.ts`.
6. **Sem assessor de imprensa**: o atributo comunicação do diretor define o
   risco de vazamento e o peso das coletivas.
7. **Perfis da torcida** não mudam o público além do conforto do estádio;
   servem à política e aos protestos.
8. **Elenco cheio (30)** bloqueia promover jovens: o botão fica desligado.

### Ainda não feito

- Virada de temporada (acesso e rebaixamento, nova geração de metas e
  orçamento).
- Oferta de compra da SAF e mudança de dono.
- Obras e evolução de base nos clubes da IA além da evolução semanal.
- Divisão do pacote JavaScript (o principal tem ~1 MB).

## Fase 7 · Carreira

Diretor criado pelo jogador, reputação, cursos, vagas, entrevistas,
propostas, demissão e virada de temporada (GDD 3). Save passa para a versão
8; saves da versão 7 migram sozinhos (o diretor ganha um perfil sorteado com
reputação 50 e a opção "ignorar reputação" ligada, para não travar quem já
jogava).

### Feito

- **Virada de temporada** (`engine/season/`): cada país vira no dia seguinte
  ao fim da sua liga (Brasil em 1º de janeiro, Europa em 1º de julho).
  Classificação final vai para o histórico; sobem e descem tantos clubes
  quanto o menor entre as vagas de rebaixamento de cima e de acesso de baixo;
  reputação dos clubes acompanha o resultado; tabelas e copas novas são
  montadas; estatísticas, cartões e suspensões zeram; jogadores a partir dos
  33 anos se aposentam (chance cresce com a idade, menor para craques);
  clubes da IA completam o elenco com jovens gerados até 24 jogadores; a verba
  de contratações é a base do clube mais 15% do caixa positivo.
- **Diretor** (`engine/career/director.ts`): nome, apelido, nascimento,
  nacionalidade e trajetória (ex-jogador, ex-agente, executivo, analista, sem
  experiência). A trajetória define os 7 atributos, a reputação inicial, as
  economias e como elenco, torcida e diretoria recebem o diretor; "sem
  experiência" distribui 14 pontos livres (cada atributo até 15).
- **Atributos sobem com o uso**: negociar, receber relatórios, conduzir
  reuniões e coletivas, aprovar no conselho, eleições, patrocínios,
  empréstimos, anúncios e trocas de técnico dão experiência ao atributo
  ligado; o próximo ponto pede 6 + nível. Seis cursos pagos do próprio bolso
  (€ 9 mil a € 25 mil, 30 a 75 dias, alguns exigem reputação) dão pontos
  fixos.
- **Reputação**: limita os clubes (até a reputação do diretor + 25); cumprir a
  meta da temporada dá +3, errar −1 ou −3; título +8 (primeira divisão) ou +4,
  copa +4, acesso +4, rebaixamento −6; demitido −5, pedir demissão −1.
- **Emprego**: salário semanal pelo tamanho do clube (para as economias),
  contrato de 2 anos com aviso de renovação 120 dias antes (renova se o
  presidente confia). Vagas abrem quando a IA demite (mais em quem ficou
  abaixo do esperado) e ao acaso; candidatura com entrevista de 3 perguntas
  cujas respostas pesam conforme o perfil do presidente, mais comunicação e
  folga de reputação; resposta em 3 a 7 dias; no máximo 3 candidaturas; um
  ano de espera para voltar a um clube que deixou. Clubes também convidam
  direto (mais quando desempregado). Entrevista com clube estando empregado
  pode vazar e irritar o presidente.
- **Telas**: nova carreira em duas etapas (diretor; temporada e opções),
  escolha de clube com coluna de acesso e bloqueio, Meu perfil (propostas,
  candidaturas com entrevista, vagas, currículo, atributos com experiência e
  cursos, pedir demissão). Botões "Escolher clube" levam às vagas depois do
  primeiro emprego; Mesa do diretor mostra propostas pendentes.
- 21 testes novos (`engine/career/career.test.ts`, `engine/season/season.test.ts`).
  Simulação de duas temporadas no mundo real: ~9 s por temporada no Node,
  elencos entre 18 e 36 jogadores, nenhum erro.

### Decisões

1. **Salário do diretor** não sai do caixa do clube: vai só para as economias
   dele, que pagam cursos.
2. **Nacionalidades do diretor**: só os 6 países jogáveis.
3. **Opções da GDD 3.4** além de "ignorar reputação" (dificuldade, ligas
   ativas, lesões, nomes fictícios) ficaram de fora.
4. **Oferta de compra da SAF** continua pendente.
5. **Jogos e súmulas da temporada anterior** são apagados na virada; fica o
   histórico de classificações.
6. **Aposentados** continuam no save marcados como aposentados (somem de
   buscas, mercado e agentes), para não quebrar históricos.
7. **`world.season`** acompanha o país do clube do diretor (ou o da região,
   quando desempregado).
8. **Primeiro emprego** é livre (dentro da reputação); depois, só por vagas e
   convites.

### Ainda não feito

- Oferta de compra da SAF e mudança de dono.
- Editor de dados, inglês completo e app desktop (Fase 8).
- Divisão do pacote JavaScript (o principal tem ~1 MB).
