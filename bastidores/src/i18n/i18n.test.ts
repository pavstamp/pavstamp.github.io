import { describe, expect, it } from 'vitest';
import ptBR from './pt-BR.json';
import en from './en.json';

function keys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('arquivos de idioma', () => {
  it('en.json tem exatamente as mesmas chaves que pt-BR.json', () => {
    expect(keys(en).sort()).toEqual(keys(ptBR).sort());
  });

  it('nenhum texto vazio', () => {
    const walk = (o: unknown): void => {
      if (typeof o === 'string') expect(o.trim()).not.toBe('');
      else if (o && typeof o === 'object') Object.values(o).forEach(walk);
    };
    walk(ptBR);
    walk(en);
  });

  it('textos de interface não usam frases genéricas proibidas (GDD 10.5)', () => {
    const banned = [/bem-vindo de volta/i, /algo deu errado/i, /something went wrong/i, /welcome back/i, /^ok$/i, /^enviar$/i, /^submit$/i];
    const walk = (o: unknown): void => {
      if (typeof o === 'string') for (const re of banned) expect(o).not.toMatch(re);
      else if (o && typeof o === 'object') Object.values(o).forEach(walk);
    };
    walk(ptBR);
    walk(en);
  });
});
