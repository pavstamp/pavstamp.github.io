# Bastidores · Progresso

Fonte da verdade: [GDD.md](GDD.md). Este arquivo registra o que foi feito, as
decisões tomadas onde o GDD deixa margem e o que falta.

## Estado atual

| Fase | Nome | Situação |
|------|------|----------|
| 0 | Fundação | **Concluída** |
| 1 | Mundo mínimo | Próxima |
| 2–8 | — | Pendentes |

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

## Próximo: Fase 1 · Mundo mínimo

Série A fictícia (gerador de clubes e jogadores), esquemas Zod de clubes,
jogadores e competições, calendário da temporada, simulação de partidas com
súmula, Elenco e Partidas com tabelas densas, escolha de clube.
