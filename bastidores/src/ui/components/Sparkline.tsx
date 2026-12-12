import styles from './Sparkline.module.css';

/** Linha curta da evolução (0 a 100), na cor do texto ao redor. Decorativa: o valor vem escrito ao lado. */
export function Sparkline({ values, width = 96, height = 24 }: { values: readonly number[]; width?: number; height?: number }) {
  if (values.length < 2) return <span className={styles.empty} style={{ width, height }} aria-hidden="true" />;
  const step = width / (values.length - 1);
  const y = (v: number) => height - 2 - (Math.max(0, Math.min(100, v)) / 100) * (height - 4);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values[values.length - 1] ?? 0;
  return (
    <svg className={styles.spark} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <line className={styles.mid} x1={0} x2={width} y1={y(50)} y2={y(50)} />
      <polyline className={styles.line} points={points} />
      <circle className={styles.dot} cx={width} cy={y(last)} r={2} />
    </svg>
  );
}
