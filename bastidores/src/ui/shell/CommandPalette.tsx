import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NAV_ITEMS, type ScreenId } from './nav';
import { usePalette } from '../stores/palette';
import { iconProps } from '../components/icons';
import styles from './CommandPalette.module.css';

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/**
 * Busca global (Ctrl+K). Na Fase 0 encontra telas; jogadores, clubes e
 * agentes entram quando o mundo tiver dados (Fase 1 em diante).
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

  const results = useMemo(() => {
    const q = normalize(query.trim());
    return NAV_ITEMS.map((item) => ({ item, label: t(`nav.items.${item.id}`), group: t(`nav.groups.${item.group}`) })).filter(
      (r) => !q || normalize(r.label).includes(q) || normalize(r.group).includes(q),
    );
  }, [query, t]);

  function go(id: ScreenId) {
    setOpen(false);
    void navigate({ to: '/game/$screen', params: { screen: id } });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = results[active];
      if (r) go(r.item.id);
    }
  }

  const activeId = results[active] ? `${listId}-${results[active].item.id}` : undefined;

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
        <ul className={styles.list} id={listId} role="listbox" aria-label={t('palette.screensGroup')}>
          <li className={styles.groupLabel} role="presentation">
            {t('palette.screensGroup')}
          </li>
          {results.map((r, i) => {
            const Icon = r.item.icon;
            return (
              <li
                key={r.item.id}
                id={`${listId}-${r.item.id}`}
                role="option"
                aria-selected={i === active}
                className={styles.option}
                onMouseMove={() => setActive(i)}
                onClick={() => go(r.item.id)}
              >
                <Icon {...iconProps} />
                <span>{r.label}</span>
                <span className={styles.optionGroup}>{r.group}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.hint}>{t('palette.hint')}</p>
    </dialog>
  );
}
