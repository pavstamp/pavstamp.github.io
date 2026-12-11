import type { CSSProperties } from 'react';
import styles from './Crest.module.css';

export interface CrestProps {
  /** Até 3 letras. Sem valor: escudo vazio (diretor sem clube). */
  initials?: string | undefined;
  /** Cores vindas dos dados do clube. */
  color?: string | undefined;
  secondary?: string | undefined;
  size?: number;
}

export function Crest({ initials, color, secondary, size = 28 }: CrestProps) {
  const style = color ? ({ '--crest-primary': color, ...(secondary ? { '--crest-secondary': secondary } : {}) } as CSSProperties) : undefined;
  return (
    <svg
      className={[styles.crest, !initials && styles.empty].filter(Boolean).join(' ')}
      width={size * (30 / 34)}
      height={size}
      viewBox="0 0 30 34"
      style={style}
      aria-hidden="true"
    >
      <path className={styles.outer} d="M15 1 L28 5 V16 C28 24 22 30 15 33 C8 30 2 24 2 16 V5 Z" />
      {!initials && <path className={styles.dash} d="M11 17 H19" />}
      {initials && (
        <>
          <path className={styles.inner} d="M15 4 L25 7 V16 C25 22 20 27 15 30 C10 27 5 22 5 16 V7 Z" />
          <text className={styles.initials} x="15" y="20" textAnchor="middle" fontSize="10">
            {initials.slice(0, 3)}
          </text>
        </>
      )}
    </svg>
  );
}
