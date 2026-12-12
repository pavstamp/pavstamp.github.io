import { useTranslation } from 'react-i18next';
import type { MessageParams, RelationView } from '../../../engine';
import { Sparkline } from '../../components/Sparkline';
import { formatDateShort } from '../../format';
import { messageParams } from '../../messageParams';
import styles from './HomeScreen.module.css';

const SIGNED = new Intl.NumberFormat('en', { signDisplay: 'exceptZero' });

/** Uma relação viva (GDD 6): palavra, escala, variação, evolução, o que quer e por que mudou. */
export function RelationCard({ relation }: { relation: RelationView }) {
  const { t, i18n } = useTranslation();
  const r = relation;
  const params = (p: MessageParams) => messageParams(p, t, i18n.language);
  const deltaClass = r.delta > 0 ? styles.up : r.delta < 0 ? styles.down : styles.flat;
  return (
    <div className={styles.person}>
      <span className={styles.role}>{t(`screens.home.roles.${r.key}`)}</span>
      <span className={`${styles.state} ${styles.stateOn}`}>{t(`relations.words.${r.key}.${r.band}`)}</span>
      <div className={styles.scale} role="img" aria-label={`${t('screens.home.relationsScale')} · ${t('relations.valueLabel', { value: r.value })}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={i === r.band ? styles.scaleOn : undefined} />
        ))}
      </div>
      <div className={styles.trend}>
        <span className={`${styles.delta} ${deltaClass} num`}>
          {r.delta !== 0 && r.since ? t('relations.since', { delta: SIGNED.format(r.delta), date: formatDateShort(r.since, t) }) : t('relations.stable')}
        </span>
        <Sparkline values={r.history} width={64} height={20} />
      </div>
      {r.want && (
        <p className={styles.note}>
          <span className={styles.noteLabel}>{t('relations.wantLabel')}</span>
          {t(`relations.want.${r.key}.${r.want.key}`, params(r.want.params))}
        </p>
      )}
      {r.why && (
        <p className={styles.note}>
          <span className={styles.noteLabel}>{t('relations.whyLabel')}</span>
          <span>
            {t(`relations.reasons.${r.why.reason}`, params(r.why.params))}{' '}
            <span className={`${r.why.delta > 0 ? styles.up : styles.down} num`}>{SIGNED.format(r.why.delta)}</span>
          </span>
        </p>
      )}
    </div>
  );
}
