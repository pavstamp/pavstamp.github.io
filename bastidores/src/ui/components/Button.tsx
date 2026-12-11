import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** Atalho exibido dentro do botão (ex.: "Espaço"). */
  shortcut?: string;
  children: ReactNode;
}

/** Botão com texto. O rótulo sempre começa com verbo (GDD 10.5). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', shortcut, className, children, type = 'button', ...rest },
  ref,
) {
  const cls = [styles.button, variant !== 'secondary' && styles[variant], className].filter(Boolean).join(' ');
  return (
    <button ref={ref} type={type} className={cls} {...rest}>
      {children}
      {shortcut && <span className={styles.kbd} aria-hidden="true">{shortcut}</span>}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Rótulo obrigatório: vira aria-label e dica de ferramenta. */
  label: string;
  shortcut?: string;
  icon: ReactNode;
  variant?: 'secondary' | 'ghost';
}

export function IconButton({ label, shortcut, icon, variant = 'secondary', className, type = 'button', ...rest }: IconButtonProps) {
  const cls = [styles.button, styles.icon, variant === 'ghost' && styles.ghost, className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-label={label} title={shortcut ? `${label} (${shortcut})` : label} {...rest}>
      {icon}
    </button>
  );
}
