import { useTranslation } from 'react-i18next';
import styles from './Stars.module.css';

/**
 * Nível de 0,5 a 5 estrelas: cinco barras, meia barra para a metade.
 * Com `max`, mostra uma faixa (jogador pouco observado): o trecho entre
 * `value` e `max` aparece apagado.
 */
export function Stars({ value, max, muted = false }: { value: number; max?: number; muted?: boolean }) {
  const { t } = useTranslation();
  const top = max ?? value;
  const label = top > value ? t('common.starsRange', { lo: value, hi: top }) : t('common.stars', { value });
  return (
    <span className={[styles.stars, muted && styles.muted].filter(Boolean).join(' ')} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = value >= i ? 'full' : value >= i - 0.5 ? 'half' : top >= i - 0.5 ? 'range' : 'none';
        return <span key={i} className={styles[fill]} />;
      })}
    </span>
  );
}
