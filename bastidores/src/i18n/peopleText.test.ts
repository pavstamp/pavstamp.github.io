import { describe, expect, it } from 'vitest';
import { Engine, createWorld, type MessageParams } from '../engine';
import ptBR from './pt-BR.json';
import en from './en.json';

/** Resolve uma chave como o i18next: caminho com pontos, índices de lista e plural. */
function has(dict: unknown, key: string): boolean {
  let node: unknown = dict;
  const parts = key.split('.');
  for (const [i, part] of parts.entries()) {
    if (node === null || typeof node !== 'object') return false;
    const obj = node as Record<string, unknown>;
    if (part in obj) node = obj[part];
    else if (i === parts.length - 1 && `${part}_other` in obj) return true;
    else return false;
  }
  return typeof node === 'string';
}

function paramKeys(params: MessageParams): string[] {
  return Object.values(params).flatMap((v) => (typeof v === 'object' && 'key' in v ? [v.key] : []));
}

/**
 * Joga meia temporada respondendo às reuniões e confere que todo texto que o
 * motor produz (mensagens, motivos, desejos, desfechos) existe nos dois idiomas.
 */
describe('textos das pessoas', () => {
  it('mensagens, motivos, desejos e reuniões têm texto em pt-BR e en', () => {
    const engine = new Engine(createWorld({ seed: 'textos', startYear: 2027 }));
    expect(engine.execute({ type: 'takeJob', clubId: 'riacho-grande' }).ok).toBe(true);
    const wants = new Set<string>();
    for (let i = 0; i < 120; i++) {
      for (const m of engine.snapshot().people.meetings.filter((x) => x.status === 'open')) {
        const view = engine.query('meeting', { meetingId: m.id });
        const option = view?.options[i % Math.max(1, view.options.length)];
        if (option) engine.execute({ type: 'chooseOption', meetingId: m.id, option });
      }
      for (const r of engine.query('relations')) if (r.want) wants.add(`relations.want.${r.key}.${r.want.key}`);
      if (!engine.execute({ type: 'continue' }).ok) break;
    }

    const w = engine.snapshot();
    const needed = new Set<string>(wants);
    for (const m of w.people.messages) {
      needed.add(`messages.${m.key}.subject`);
      needed.add(`messages.${m.key}.body`);
      paramKeys(m.params).forEach((k) => needed.add(k));
    }
    for (const log of w.people.relationLog) {
      needed.add(`relations.reasons.${log.reason}`);
      paramKeys(log.params).forEach((k) => needed.add(k));
    }
    for (const m of w.people.meetings) {
      needed.add(`meetings.${m.topic}.title`);
      if (m.outcome) needed.add(`meetings.outcome.${m.outcome}`);
    }
    // Fase 6: notícias, redes, coletivas e metas.
    for (const n of w.life.press.news) {
      needed.add(`news.items.${n.key}`);
      needed.add(`news.kinds.${n.kind}`);
      paramKeys(n.params).forEach((k) => needed.add(k));
    }
    for (const s of w.life.press.feed) {
      needed.add(`news.posts.${s.key}`);
      paramKeys(s.params).forEach((k) => needed.add(k));
    }
    for (const g of w.life.politics?.goals ?? []) needed.add(`board.goalsLong.${g.kind}`);
    expect(w.life.press.news.length).toBeGreaterThan(5);
    expect(w.people.messages.length).toBeGreaterThan(10);
    for (const key of needed) {
      expect(has(ptBR, key), `pt-BR: ${key}`).toBe(true);
      expect(has(en, key), `en: ${key}`).toBe(true);
    }
  });
});
