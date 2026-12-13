import { useCallback, useEffect, useState } from 'react';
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

/** Tela de entrada: carreiras salvas e nova carreira. */
export function StartScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const openSession = useSession((s) => s.open);
  const toast = useToasts((s) => s.push);

  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [toDelete, setToDelete] = useState<SaveMeta | null>(null);

  const fail = useCallback((code: string) => toast(t(`errors.${code}`), 'neg'), [t, toast]);

  const refresh = useCallback(async () => {
    try {
      const list = await engine().listSaves();
      setSaves(list);
    } catch {
      setSaves([]);
      fail('storageUnavailable');
    }
  }, [t, fail]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function enterGame(saveId: string, saveName: string, summary: Parameters<typeof openSession>[2]) {
    openSession(saveId, saveName, summary);
    await navigate({ to: '/game/$screen', params: { screen: 'home' } });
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
              <div className={styles.form}>
                <p className={styles.muted}>{t('start.newCareerText')}</p>
                <Button variant="primary" onClick={() => void navigate({ to: '/new' })}>
                  {t('start.newCareerCta')}
                </Button>
              </div>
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
