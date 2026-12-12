import { useTranslation } from 'react-i18next';
import { PositionTag } from '../components/PositionTag';
import { Stars } from '../components/Stars';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { usePanel } from '../stores/panel';
import styles from './Panel.module.css';
import home from '../screens/home/HomeScreen.module.css';

/** Empresário (GDD 5.4): tamanho, relação com você, comissão e carteira de clientes. */
export function AgentPanel({ id }: { id: string }) {
  const { t } = useTranslation();
  const agent = useEngineQuery('agent', { agentId: id });
  const open = usePanel((s) => s.open);
  if (!agent) return null;
  return (
    <>
      <div className={styles.hero}>
        <div className={styles.heroText}>
          <p className={`${styles.heroName} display`}>{agent.name}</p>
          <p className={styles.heroMeta}>
            <span>{t(`agent.size.${agent.size}`)}</span>
            <span>{agent.nationality}</span>
            <span>{t('agent.reputation', { value: agent.reputation })}</span>
          </p>
        </div>
      </div>
      <div className={styles.block}>
        <dl className={styles.kv}>
          <div>
            <dt>{t('agent.relation')}</dt>
            <dd>{t(`relations.bands.${agent.band}`)}</dd>
          </div>
          <div>
            <dt>{t('relations.valueLabel', { value: agent.relation })}</dt>
            <dd>
              <span className={home.scale} role="img" aria-label={t('screens.home.relationsScale')}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={i === agent.band ? home.scaleOn : undefined} />
                ))}
              </span>
            </dd>
          </div>
        </dl>
        <p>{t('agent.commission', { pct: agent.commissionPct })}</p>
        <p className={styles.muted}>{t('agent.note')}</p>
      </div>
      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('agent.clients', { count: agent.clientCount })}</h3>
        <ul className={styles.list}>
          {agent.clients.map((c) => (
            <li key={c.id} className={styles.listRow}>
              <PositionTag position={c.positions[0] ?? 'CM'} />
              <button type="button" className={styles.linkButton} onClick={() => open({ kind: 'player', id: c.id })}>
                {c.name}
              </button>
              <span className={styles.muted}>{c.club ? c.club.popularName : t('player.free')}</span>
              <Stars value={c.stars[0]} max={c.stars[1]} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
