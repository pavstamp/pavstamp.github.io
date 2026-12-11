import { useRouter } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../components/Button';
import { Crest } from '../components/Crest';
import { iconProps } from '../components/icons';
import { useSession } from '../stores/session';
import { usePalette } from '../stores/palette';
import { formatDateLong, formatDateShort } from '../format';
import styles from './TopBar.module.css';

/** Barra superior (GDD 9.1): 56 px, clube, histórico, busca, data e Continuar. */
export function TopBar({ onContinue }: { onContinue: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const openPalette = usePalette((s) => s.setOpen);

  if (!summary) return null;
  const { club, date, nextCommitment, nextMatch } = summary;
  const nextLabel = nextMatch ? `${nextMatch.home.shortName} ${t('common.vs')} ${nextMatch.away.shortName}` : nextCommitment ? t(nextCommitment.labelKey) : '';

  return (
    <header className={styles.bar}>
      <div className={styles.club}>
        <Crest initials={club?.shortName} color={club?.primaryColor} secondary={club?.secondaryColor} />
        <div className={styles.clubText}>
          <span className={styles.clubName}>{club?.name ?? t('shell.noClub')}</span>
          {!club && <span className={styles.clubRole}>{t('shell.unemployed')}</span>}
        </div>
      </div>

      <div className={styles.history}>
        <IconButton label={t('shell.back')} shortcut={t('keys.altLeft')} icon={<ChevronLeft {...iconProps} />} onClick={() => router.history.back()} />
        <IconButton label={t('shell.forward')} shortcut={t('keys.altRight')} icon={<ChevronRight {...iconProps} />} onClick={() => router.history.forward()} />
      </div>

      <button type="button" className={styles.search} onClick={() => openPalette(true)} aria-label={t('shell.searchOpen')} aria-keyshortcuts="Control+K">
        <Search {...iconProps} size={14} />
        <span className={styles.searchText}>{t('shell.searchPlaceholder')}</span>
        <span className={`${styles.kbd} num`} aria-hidden="true">
          {t('keys.ctrlK')}
        </span>
      </button>

      <div className={styles.right}>
        <div className={styles.when}>
          <span className={styles.date}>{formatDateLong(date, t)}</span>
          <span className={styles.next}>
            {nextCommitment
              ? t('shell.next', { label: nextLabel, date: formatDateShort(nextCommitment.date, t) })
              : t('shell.nextNone')}
          </span>
        </div>
        <Button variant="primary" shortcut={t('keys.space')} onClick={onContinue} disabled={busy} aria-busy={busy} aria-keyshortcuts="Space">
          {t('shell.continue')}
        </Button>
      </div>
    </header>
  );
}
