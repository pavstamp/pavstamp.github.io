import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base relativo: o jogo funciona servido de qualquer subpasta (GitHub Pages) e,
// mais tarde, de dentro do Tauri.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
