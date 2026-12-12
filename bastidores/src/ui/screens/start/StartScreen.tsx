import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GameDate } from '../../../engine';
import type { SaveMeta } from '../../../persistence/db';
import { engine } from '../../../worker/client';
import { Button, IconButton } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Crest } from '../../components/Crest';
import { EmptyState, Panel, Section } from '../../components/Screen';
import { iconProps } from '../../components/icons';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { formatDateMedium, formatPlayTime, formatTimestamp } from '../../format';
import styles from './StartScreen.module.css';

/** Ano de início das carreiras (dados de clubes da temporada 2025/26, GDD 4.3). */
const START_SEASON = 2027;
const REGIONS = ['bra', 'eur'] as const;
type Region = (typeof REGIONS)[number];

/** Tela de entrada: carreiras salvas e nova carreira. */
export function StartScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const openSession = useSession((s) => s.open);
  const toast = useToasts((s) => s.push);

  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [starting, setStarting] = useState(false);
  const [toDelete, setToDelete] = useState<SaveMeta | null>(null);
  const [region, setRegion] = useState<Region>('bra');
  const nameId = useId();
  const errorId = useId();

  const fail = useCallback((code: string) => toast(t(`errors.${code}`), 'neg'), [t, toast]);

  const refresh = useCallback(async () => {
    try {
      const list = await engine().listSaves();
      setSaves(list);
      setName((current) => current || t('start.saveNameDefault', { n: list.length + 1 }));
    } catch {
      setSaves([]);
      fail('storageUnavailable');
    }
  }, [t, fail]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nameInvalid = nameTouched && name.trim() === '';

  async function enterGame(saveId: string, saveName: string, summary: Parameters<typeof openSession>[2], chooseClub = false) {
    openSession(saveId, saveName, summary);
    if (chooseClub) await navigate({ to: '/game/club-select' });
    else await navigate({ to: '/game/$screen', params: { screen: 'home' } });
  }

  async function onStart(e: FormEvent) {
    e.preventDefault();
    setNameTouched(true);
    const saveName = name.trim();
    if (!saveName || starting) return;
    setStarting(true);
    try {
      const result = await engine().newCareer({ saveName, startYear: START_SEASON, region });
      if (!result.ok) return fail(result.error);
      const id = await engine().currentSaveId();
      if (id) await enterGame(id, saveName, result.value, true);
    } catch {
      fail('workerFailed');
    } finally {
      setStarting(false);
    }
  }

  async function onLoad(save: SaveMeta) {
    try {
      const result = await engine().loadSave(save.id);
      if (!result.ok) return fail(result.error);
      await enterGame(save.id, save.name, result.value);
    } catch {
      fail('workerFailed');
    }
  }

  async function onConfirmDelete() {
    const save = toDelete;
    setToDelete(null);
    if (!save) return;
    await engine().deleteSave(save.id);
    toast(t('toast.deleted', { name: save.name }));
    await refresh();
  }

  return (
    <div className={styles.page}>
      <header className={styles.band}>
        <h1 className={`${styles.wordmark} display`}>{t('app.name')}</h1>
      </header>
      <div className={styles.inner}>
          <Section id="new-career" label={t('start.newCareerTitle')}>
            <Panel>
              <form className={styles.form} onSubmit={onStart} noValidate>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={nameId}>
                    {t('start.saveNameLabel')}
                  </label>
                  <input
                    id={nameId}
                    className={styles.input}
                    value={name}
                    maxLength={60}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => setNameTouched(true)}
                    aria-invalid={nameInvalid}
                    aria-describedby={nameInvalid ? errorId : undefined}
                  />
                  {nameInvalid && (
                    <span id={errorId} className={styles.error}>
                      {t('start.saveNameRequired')}
                    </span>
                  )}
                </div>
                <fieldset className={styles.fieldset}>
                  <legend className={styles.fieldLabel}>{t('start.regionLabel')}</legend>
                  <div className={styles.regions}>
                    {REGIONS.map((r) => (
                      <label key={r} className={styles.region} data-checked={region === r}>
                        <input type="radio" name="region" value={r} checked={region === r} onChange={() => setRegion(r)} className={styles.radio} />
                        <span className={styles.regionName}>{t(`start.region.${r}.name`)}</span>
                        <span className={styles.regionMeta}>{t(`start.region.${r}.start`, { year: START_SEASON })}</span>
                        <span className={styles.regionMeta}>{t(`start.region.${r}.leagues`)}</span>
                      </label>
                    ))}
                  </div>
                  <span className={styles.hint}>{t('start.seasonHint')}</span>
                </fieldset>
                <Button type="submit" variant="primary" disabled={starting} aria-busy={starting}>
                  {starting ? t('start.starting') : t('start.startCareer')}
                </Button>
              </form>
            </Panel>
          </Section>

          <Section id="saved-careers" label={t('start.savesTitle')} aside={saves && saves.length > 0 ? String(saves.length) : undefined}>
            <Panel>
              {saves === null ? (
                <EmptyState text={t('start.loading')} />
              ) : saves.length === 0 ? (
                <EmptyState text={t('start.savesEmpty')} />
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">{t('start.col.name')}</th>
                        <th scope="col">{t('start.col.club')}</th>
                        <th scope="col" className={styles.right}>{t('start.col.gameDate')}</th>
                        <th scope="col" className={styles.right}>{t('start.col.playTime')}</th>
                        <th scope="col" className={styles.right}>{t('start.col.updated')}</th>
                        <th scope="col" className={styles.right}>
                          <span className="visually-hidden">{t('start.col.actions')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {saves.map((save) => (
                        <tr key={save.id}>
                          <td className={styles.saveName}>{save.name}</td>
                          <td>
                            <span className={styles.clubCell}>
                              <Crest initials={save.clubName ? save.clubName.slice(0, 3).toUpperCase() : undefined} color={save.clubColor ?? undefined} size={20} />
                              {save.clubName ?? t('shell.noClub')}
                            </span>
                          </td>
                          <td className={`${styles.right} num`}>{formatDateMedium(save.gameDate as GameDate, t)}</td>
                          <td className={`${styles.right} num ${styles.muted}`}>{formatPlayTime(save.playTimeMs, t)}</td>
                          <td className={`${styles.right} num ${styles.muted}`}>{formatTimestamp(save.updatedAt, i18n.language)}</td>
                          <td>
                            <div className={styles.actions}>
                              <Button onClick={() => void onLoad(save)}>{t('start.loadCareer')}</Button>
                              <IconButton
                                variant="ghost"
                                label={t('start.deleteCareerNamed', { name: save.name })}
                                icon={<Trash2 {...iconProps} />}
                                onClick={() => setToDelete(save)}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </Section>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title={t('start.confirmDeleteTitle', { name: toDelete?.name ?? '' })}
        body={t('start.confirmDeleteBody')}
        confirmLabel={t('start.deleteCareer')}
        cancelLabel={t('start.keepCareer')}
        onConfirm={() => void onConfirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
