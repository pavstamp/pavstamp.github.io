# Bastidores

Jogo de gestão de futebol para navegador em que você é o **diretor de futebol**,
não o técnico. Design completo em [docs/GDD.md](docs/GDD.md); andamento em
[docs/PROGRESS.md](docs/PROGRESS.md).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes do motor e regras de arquitetura
npm run build      # typecheck + build de produção em dist/
npm run preview    # serve dist/ em http://localhost:4173
```

Estrutura: `src/engine` (motor em TS puro), `src/worker` (ponte Comlink),
`src/persistence` (saves no IndexedDB), `src/ui` (interface), `src/i18n` (textos).
