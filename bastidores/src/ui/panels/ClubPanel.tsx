import { useTranslation } from 'react-i18next';
import { Crest } from '../components/Crest';
import { PositionTag } from '../components/PositionTag';
import { Stars } from '../components/Stars';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { usePanel } from '../stores/panel';
import styles from './Panel.module.css';

export function ClubPanel({ id }: { id: string }) {
  const { t } = useTranslation();
  const squad = useEngineQuery('squad', { clubId: id });
  const competition = useEngineQuery('competition', {});
  const open = usePanel((s) => s.open);
  if (!squad) return null;
  const row = competition?.standings.find((r) => r.club.id === id);
  return (
    <>
      <div className={styles.hero}>
        <Crest initials={squad.club.shortName} color={squad.club.primaryColor} secondary={squad.club.secondaryColor} size={44} />
        <div className={styles.heroText}>
          <p className={`${styles.heroName} display`}>{squad.club.name}</p>
          <p className={styles.heroMeta}>
            {row && <span>{t('screens.home.tablePosition', { position: row.position })}</span>}
            {row && <span>{t('screens.home.tablePoints', { count: row.points })}</span>}
          </p>
        </div>
      </div>
      <div className={styles.block}>
        <dl className={styles.kv}>
          <div>
            <dt>{t('clubPanel.coach')}</dt>
            <dd>{squad.coach ? `${squad.coach.name} · ${squad.coach.formation}` : t('squad.noCoach')}</dd>
          </div>
        </dl>
      </div>
      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('clubPanel.squad')}</h3>
        <ul className={styles.list}>
          {squad.rows.map((p) => (
            <li key={p.id} className={styles.listRow}>
              <PositionTag position={p.positions[0] ?? 'CM'} />
              <button type="button" className={styles.linkButton} onClick={() => open({ kind: 'player', id: p.id })}>
                {p.name}
              </button>
              <span className={`${styles.muted} num`}>{p.age}</span>
              <Stars value={p.stars} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
