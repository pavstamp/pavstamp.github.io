import styles from './Meter.module.css';

/**
 * Barra fina de 0 a 100 com o número ao lado. A cor só muda quando o valor
 * pede atenção: abaixo de `warnBelow` vira alerta, abaixo de `badBelow`,
 * negativo.
 */
export function Meter({ value, label, warnBelow = 70, badBelow = 50 }: { value: number; label: string; warnBelow?: number; badBelow?: number }) {
  const tone = value < badBelow ? styles.bad : value < warnBelow ? styles.warn : undefined;
  return (
    <span className={[styles.meter, tone].filter(Boolean).join(' ')}>
      <span className={styles.track} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}>
        <span className={styles.fill} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </span>
      <span className={`${styles.value} num`}>{value}</span>
    </span>
  );
}
