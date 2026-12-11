import { useTranslation } from 'react-i18next';
import styles from './Stars.module.css';

/** Nível de 0,5 a 5 estrelas: cinco barras, meia barra para a metade. */
export function Stars({ value, muted = false }: { value: number; muted?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className={[styles.stars, muted && styles.muted].filter(Boolean).join(' ')} role="img" aria-label={t('common.stars', { value })}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = value >= i ? 'full' : value >= i - 0.5 ? 'half' : 'none';
        return <span key={i} className={styles[fill]} />;
      })}
    </span>
  );
}
