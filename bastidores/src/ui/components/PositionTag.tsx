import { useTranslation } from 'react-i18next';
import { sectorOf, type Position } from '../../engine';
import styles from './PositionTag.module.css';

/** Etiqueta de posição de 18 px, cor por setor (GDD 10.1). */
export function PositionTag({ position }: { position: Position }) {
  const { t } = useTranslation();
  return (
    <abbr className={`${styles.tag} ${styles[sectorOf(position)]}`} title={t(`positions.long.${position}`)}>
      {t(`positions.short.${position}`)}
    </abbr>
  );
}
