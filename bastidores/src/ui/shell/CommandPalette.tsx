import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Search, Shield, User, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NAV_ITEMS, type ScreenId } from './nav';
import { usePalette } from '../stores/palette';
import { usePanel } from '../stores/panel';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { iconProps } from '../components/icons';
import styles from './CommandPalette.module.css';

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

interface Option {
  readonly key: string;
  readonly group: 'screens' | 'players' | 'clubs';
  readonly icon: LucideIcon;
  readonly label: string;
  readonly detail: string;
  readonly run: () => void;
}

/**
 * Busca global (Ctrl+K): telas, jogadores e clubes. Agentes entram com o
 * mercado (Fase 2).
 */
export function CommandPalette() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = usePalette((s) => s.open);
  const setOpen = usePalette((s) => s.setOpen);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      setActive(0);
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const openPanel = usePanel((s) => s.open);
  const trimmed = query.trim();
  const hits = useEngineQuery('search', { text: trimmed }, open && trimmed.length >= 2);

  const results = useMemo<Option[]>(() => {
    const q = normalize(trimmed);
    const go = (id: ScreenId) => () => {
      setOpen(false);
      void navigate({ to: '/game/$screen', params: { screen: id } });
    };
    const screens: Option[] = NAV_ITEMS.map((item) => ({
      key: `s-${item.id}`,
      group: 'screens' as const,
      icon: item.icon,
      label: t(`nav.items.${item.id}`),
      detail: t(`nav.groups.${item.group}`),
      run: go(item.id),
    })).filter((r) => !q || normalize(r.label).includes(q) || normalize(r.detail).includes(q));
    const found: Option[] = (q.length >= 2 ? (hits ?? []) : []).map((h) => ({
      key: `${h.kind}-${h.id}`,
      group: h.kind === 'player' ? ('players' as const) : ('clubs' as const),
      icon: h.kind === 'player' ? User : Shield,
      label: h.label,
      detail: h.detail,
      run: () => {
        setOpen(false);
        openPanel({ kind: h.kind, id: h.id });
      },
    }));
    return [...screens, ...found.filter((o) => o.group === 'clubs'), ...found.filter((o) => o.group === 'players')];
  }, [trimmed, hits, t, navigate, setOpen, openPanel]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[active]?.run();
    }
  }

  const activeId = results[active] ? `${listId}-${results[active].key}` : undefined;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label={t('palette.label')}
      onCancel={(e) => {
        e.preventDefault();
        setOpen(false);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) setOpen(false);
      }}
    >
      <div className={styles.field}>
        <Search {...iconProps} />
        <input
          className={styles.input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t('shell.searchPlaceholder')}
          aria-label={t('palette.inputLabel')}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
      </div>
      {results.length === 0 ? (
        <p className={styles.empty}>{t('palette.empty', { query })}</p>
      ) : (
        <ul className={styles.list} id={listId} role="listbox" aria-label={t('palette.label')}>
          {results.map((r, i) => {
            const Icon = r.icon;
            const first = i === 0 || results[i - 1]?.group !== r.group;
            return (
              <li key={r.key} role="presentation">
                {first && (
                  <span className={styles.groupLabel} role="presentation">
                    {t(`palette.${r.group}Group`)}
                  </span>
                )}
                <div
                  id={`${listId}-${r.key}`}
                  role="option"
                  aria-selected={i === active}
                  className={styles.option}
                  onMouseMove={() => setActive(i)}
                  onClick={r.run}
                >
                  <Icon {...iconProps} />
                  <span>{r.label}</span>
                  <span className={styles.optionGroup}>{r.detail}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.hint}>{t('palette.hint')}</p>
    </dialog>
  );
}
