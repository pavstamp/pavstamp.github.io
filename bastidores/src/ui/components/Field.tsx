import { useEffect, useId, useState, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { money as coins, type Cents } from '../../engine';
import styles from './Field.module.css';

/** Campo com rótulo visível sempre (nunca só placeholder). */
export function Field({ label, hint, children, className }: { label: string; hint?: string | undefined; children: (id: string) => ReactNode; className?: string | undefined }) {
  const id = useId();
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children(id)}
      {hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={[styles.input, className].filter(Boolean).join(' ')} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={[styles.input, styles.select, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </select>
  );
}

/**
 * Valor em euros inteiros digitado pelo usuário; o motor recebe centavos.
 * Aceita "1.500.000", "1500000" e "1,5" (milhões não: só euros).
 */
export function MoneyInput({
  id,
  value,
  onChange,
  locale,
  invalid,
}: {
  id: string;
  value: Cents | null;
  onChange: (value: Cents | null) => void;
  locale: string;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const format = (v: Cents | null) => (v === null ? '' : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(v / 100)));
  const [text, setText] = useState(format(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(format(value));
  }, [value, focused, locale]);
  return (
    <span className={styles.money}>
      <span className={styles.currency} aria-hidden="true">
        {t('format.currency')}
      </span>
      <input
        id={id}
        className={`${styles.input} ${styles.moneyInput} num`}
        inputMode="numeric"
        value={text}
        aria-invalid={invalid || undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          const digits = e.target.value.replace(/[^\d]/g, '');
          onChange(digits ? coins.cents(Number(digits) * 100) : null);
        }}
      />
    </span>
  );
}
