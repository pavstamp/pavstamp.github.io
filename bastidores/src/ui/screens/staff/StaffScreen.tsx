import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StaffRole, StaffSlot, StaffView } from '../../../engine';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Select } from '../../components/Field';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { useSession } from '../../stores/session';
import { formatMoney } from '../../format';
import { Level, StaffSlotRow } from './StaffSlotRow';
import styles from './StaffScreen.module.css';

const YEARS = [1, 2, 3] as const;

/** Staff (GDD 5.3): cada cargo tem efeito concreto no jogo. Vago, o trabalho sai mal feito. */
export function StaffScreen() {
  const { t, i18n } = useTranslation();
  const overview = useEngineQuery('staff', {});
  const { act } = useGameActions();
  const [openRole, setOpenRole] = useState<StaffRole | null>(null);
  const [firing, setFiring] = useState<StaffView | null>(null);
  const busy = useSession((s) => s.busy);
  if (overview === undefined) return null;
  if (overview === null) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.items.staff')} subtitle={t('staff.subtitle')} />
        <Panel>
          <EmptyState text={t('staff.noClub')} />
        </Panel>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.staff')} subtitle={t('staff.subtitle')} />
      <div className={styles.stack}>
        {overview.areas.map(({ area, slots }, i) => (
          <Section key={area} id={`staff-${area}`} label={t(`staff.areas.${area}`)} aside={i === 0 ? t('staff.wageBill', { value: t('common.perWeek', { value: formatMoney(overview.wageBillWeekly, t, i18n.language) }) }) : undefined}>
            <Panel>
              {slots.map((slot) => (
                <div key={slot.role}>
                  <StaffSlotRow
                    slot={slot}
                    action={
                      slot.holder ? (
                        <Button variant="ghost" disabled={busy} onClick={() => setFiring(slot.holder)}>
                          {t('staff.fire')}
                        </Button>
                      ) : (
                        <Button variant={openRole === slot.role ? 'secondary' : 'primary'} onClick={() => setOpenRole(openRole === slot.role ? null : slot.role)} aria-expanded={openRole === slot.role}>
                          {openRole === slot.role ? t('staff.close') : t('staff.hire')}
                        </Button>
                      )
                    }
                  />
                  {openRole === slot.role && !slot.holder && <Candidates slot={slot} onHired={() => setOpenRole(null)} />}
                </div>
              ))}
            </Panel>
          </Section>
        ))}
        <p className={styles.note}>{t('staff.later')}</p>
      </div>
      <ConfirmDialog
        open={firing !== null}
        title={firing ? t('staff.fireTitle', { name: firing.name }) : ''}
        body={firing ? t('staff.fireBody', { cost: formatMoney(firing.releaseCost, t, i18n.language) }) : ''}
        confirmLabel={firing ? t('staff.fireConfirm', { name: firing.name }) : ''}
        cancelLabel={firing ? t('staff.keep', { name: firing.name }) : ''}
        onCancel={() => setFiring(null)}
        onConfirm={() => {
          const target = firing;
          setFiring(null);
          if (target) void act({ type: 'fireStaff', staffId: target.id });
        }}
      />
    </Screen>
  );
}

function Candidates({ slot, onHired }: { slot: StaffSlot; onHired: () => void }) {
  const { t, i18n } = useTranslation();
  const list = useEngineQuery('staffCandidates', { role: slot.role });
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const [years, setYears] = useState<Record<string, number>>({});
  if (list === undefined) return null;
  return (
    <div className={styles.candidates}>
      <div className={styles.candidatesHead}>{t('staff.candidatesFor', { role: t(`staff.roles.${slot.role}`) })}</div>
      {list.length === 0 && <p className={styles.empty}>{t('staff.candidatesEmpty')}</p>}
      {list.map((c) => {
        const y = years[c.id] ?? 2;
        return (
          <div key={c.id} className={styles.candidate}>
            <div className={styles.holder}>
              <span className={styles.holderName}>{c.name}</span>
              <span className={styles.holderMeta}>
                <span>{t('player.age', { age: c.age })}</span>
                <span>{c.nationality}</span>
                <span>{t('agent.reputation', { value: c.reputation })}</span>
              </span>
            </div>
            <Level value={c.level} />
            <span className="num">{t('common.perWeek', { value: formatMoney(c.demand, t, i18n.language) })}</span>
            {c.wouldJoin ? (
              <div className={styles.hireForm}>
                <Select className={styles.years} value={y} aria-label={t('staff.years')} onChange={(e) => setYears({ ...years, [c.id]: Number(e.target.value) })}>
                  {YEARS.map((n) => (
                    <option key={n} value={n}>
                      {t('common.years', { count: n })}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={async () => {
                    const r = await act({ type: 'hireStaff', staffId: c.id, years: y });
                    if (r?.ok) onHired();
                  }}
                >
                  {t('staff.hireNamed', { name: c.name })}
                </Button>
              </div>
            ) : (
              <span className={styles.candidateNo}>{t('staff.wouldNotJoin')}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
