import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '.');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const files = walk(SRC);
const importsOf = (file: string) => [...readFileSync(file, 'utf8').matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2] ?? '');

describe('regras de arquitetura (GDD 2)', () => {
  it('o motor (src/engine) não importa React, interface, worker, persistência nem APIs do navegador', () => {
    const engineFiles = files.filter((f) => f.includes(`${join(SRC, 'engine')}`) && /\.tsx?$/.test(f));
    expect(engineFiles.length).toBeGreaterThan(0);
    const forbidden = /^(react|react-dom|@tanstack|zustand|dexie|comlink|motion|i18next|react-i18next|lucide-react)(\/|$)|\/(ui|worker|persistence|app|i18n)\//;
    for (const file of engineFiles) {
      for (const spec of importsOf(file)) {
        expect(spec, `${relative(SRC, file)} importa ${spec}`).not.toMatch(forbidden);
      }
      if (!file.endsWith('.test.ts')) {
        const code = readFileSync(file, 'utf8');
        expect(code, `${relative(SRC, file)} usa Math.random`).not.toMatch(/Math\.random\(/);
        expect(code, `${relative(SRC, file)} usa o relógio do computador`).not.toMatch(/new Date\(|Date\.now\(/);
        expect(code, `${relative(SRC, file)} usa APIs do navegador`).not.toMatch(/\b(window|document|localStorage|indexedDB)\./);
      }
    }
  });

  it('nenhuma cor literal fora de src/ui/tokens.css (GDD 10.1)', () => {
    const colorLiteral = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/;
    const styleFiles = files.filter((f) => /\.(css|tsx)$/.test(f) && !f.endsWith(join('ui', 'tokens.css')));
    for (const file of styleFiles) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        expect(line, `${relative(SRC, file)}:${i + 1}`).not.toMatch(colorLiteral);
      });
    }
  });

  it('sem blur, glassmorphism ou gradientes (GDD 10.5)', () => {
    for (const file of files.filter((f) => /\.(css|tsx)$/.test(f))) {
      const code = readFileSync(file, 'utf8');
      expect(code, relative(SRC, file)).not.toMatch(/backdrop-filter|filter:\s*blur|linear-gradient|radial-gradient|conic-gradient/);
    }
  });

  it('componentes da interface não têm texto fixo em JSX', () => {
    // Texto literal entre tags (ex.: <span>Salvar</span>) deve vir do i18n.
    for (const file of files.filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))) {
      const code = readFileSync(file, 'utf8');
      const matches = [...code.matchAll(/(?<![=-])>\s*([A-Za-zÀ-ú][^<>{}();=\n]*?)\s*<\//g)].map((m) => m[1]);
      expect(matches, relative(SRC, file)).toEqual([]);
      const attrs = [...code.matchAll(/\b(aria-label|title|placeholder|alt)="([^"]+)"/g)].map((m) => m[0]);
      expect(attrs, relative(SRC, file)).toEqual([]);
    }
  });
});
