import type { TFunction } from 'i18next';
import { Eye, Handshake } from 'lucide-react';
import { toYmd, type Cents, type MarketPlayerRow } from '../../../engine';
import { columnHelper, type Columns } from '../../components/DataTable';
import { PositionTag } from '../../components/PositionTag';
import { Stars } from '../../components/Stars';
import { iconProps } from '../../components/icons';
import styles from './Market.module.css';

const col = columnHelper<MarketPlayerRow>();
export const POSITION_ORDER = ['GK', 'RB', 'CB', 'LB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];

/** Colunas de jogador de mercado: usadas na busca, na lista e nos relatórios. */
export function playerColumns(t: TFunction, money: (v: Cents) => string): Columns<MarketPlayerRow> {
  return [
    col.accessor((r) => POSITION_ORDER.indexOf(r.positions[0] ?? 'CM'), {
      id: 'pos',
      header: () => t('squad.col.pos'),
      cell: (c) => <PositionTag position={c.row.original.positions[0] ?? 'CM'} />,
      meta: { width: '44px' },
    }),
    col.accessor('name', {
      header: () => t('squad.col.name'),
      cell: (c) => (
        <span className={styles.name}>
          <span className={styles.nameText}>{c.getValue()}</span>
          <span className={styles.meta}>{c.row.original.nationality}</span>
          {c.row.original.shortlisted && (
            <span className={styles.flag} title={t('market.flags.shortlisted')} role="img" aria-label={t('market.flags.shortlisted')}>
              <Eye {...iconProps} size={14} />
            </span>
          )}
          {c.row.original.negotiating && (
            <span className={styles.flagHot} title={t('market.flags.negotiating')} role="img" aria-label={t('market.flags.negotiating')}>
              <Handshake {...iconProps} size={14} />
            </span>
          )}
        </span>
      ),
      meta: { width: 'minmax(180px, 1.6fr)' },
      sortFn: 'text',
    }),
    col.accessor((r) => r.club?.popularName ?? '', {
      id: 'club',
      header: () => t('market.col.club'),
      cell: (c) => {
        const r = c.row.original;
        return <span className={r.club ? styles.club : styles.meta}>{r.club ? r.club.popularName : t('player.free')}</span>;
      },
      meta: { width: 'minmax(120px, 1fr)' },
      sortFn: 'text',
    }),
    col.accessor('age', { header: () => t('squad.col.age'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '48px', align: 'end' } }),
    col.accessor((r) => r.stars[0] + r.stars[1], {
      id: 'level',
      header: () => t('squad.col.level'),
      cell: (c) => <Stars value={c.row.original.stars[0]} max={c.row.original.stars[1]} />,
      meta: { width: '72px' },
    }),
    col.accessor((r) => r.potentialStars[0] + r.potentialStars[1], {
      id: 'potential',
      header: () => t('market.col.potential'),
      cell: (c) => <Stars value={c.row.original.potentialStars[0]} max={c.row.original.potentialStars[1]} muted />,
      meta: { width: '72px' },
    }),
    col.accessor('wageWeekly', {
      header: () => t('squad.col.wage'),
      cell: (c) => <span className="num">{c.row.original.club ? money(c.getValue()) : t('common.none')}</span>,
      meta: { width: '88px', align: 'end' },
    }),
    col.accessor((r) => r.contractEnd ?? 0, {
      id: 'contract',
      header: () => t('squad.col.contract'),
      cell: (c) => <span className="num">{c.row.original.contractEnd ? toYmd(c.row.original.contractEnd).year : t('common.none')}</span>,
      meta: { width: '64px', align: 'end' },
    }),
    col.accessor('value', { header: () => t('squad.col.value'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '88px', align: 'end' } }),
  ];
}
