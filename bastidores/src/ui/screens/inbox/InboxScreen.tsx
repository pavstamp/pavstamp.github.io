import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { MessageSender, MessageView } from '../../../engine';
import { Button } from '../../components/Button';
import { Tabs } from '../../components/Tabs';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { formatDateMedium, formatDateShort } from '../../format';
import { messageParams } from '../../messageParams';
import { SCREEN_IDS, type ScreenId } from '../../shell/nav';
import styles from './InboxScreen.module.css';

const FILTERS = ['all', 'coach', 'board', 'agents', 'squad', 'market'] as const;
type Filter = (typeof FILTERS)[number];

const SENDERS: Record<Exclude<Filter, 'all'>, readonly MessageSender[]> = {
  coach: ['coach', 'staff'],
  board: ['president', 'board'],
  agents: ['agent'],
  squad: ['player'],
  market: ['market'],
};

function inFilter(m: MessageView, filter: Filter): boolean {
  return filter === 'all' || SENDERS[filter].includes(m.from);
}

/** Caixa de entrada (GDD 9.2): lista à esquerda, mensagem e ação à direita. */
export function InboxScreen() {
  const { t } = useTranslation();
  const messages = useEngineQuery('inbox', {});
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = useMemo(() => (messages ?? []).filter((m) => inFilter(m, filter)), [messages, filter]);
  const selected = visible.find((m) => m.id === selectedId) ?? null;
  const unread = (messages ?? []).filter((m) => !m.read).length;

  // Abrir uma mensagem marca como lida.
  useEffect(() => {
    if (selected && !selected.read) void act({ type: 'markRead', messageId: selected.id });
  }, [selected?.id]);

  if (messages === undefined) return null;
  const counts = Object.fromEntries(FILTERS.map((f) => [f, messages.filter((m) => !m.read && inFilter(m, f)).length]));

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.inbox')}
        subtitle={t('inbox.subtitle')}
        actions={
          unread > 0 ? (
            <Button disabled={busy} onClick={() => void act({ type: 'markRead' })}>
              {t('inbox.markAll')}
            </Button>
          ) : undefined
        }
      />
      <Tabs label={t('inbox.filterLabel')} items={FILTERS.map((f) => ({ id: f, label: t(`inbox.filters.${f}`), count: counts[f] }))} value={filter} onChange={setFilter} />
      <Panel>
        {messages.length === 0 ? (
          <EmptyState text={t('inbox.empty')} />
        ) : (
          <div className={styles.split}>
            <ul className={styles.list} aria-label={t('inbox.listLabel')}>
              {visible.length === 0 && <li className={styles.listEmpty}>{t('inbox.emptyFilter')}</li>}
              {visible.map((m) => (
                <li key={m.id}>
                  <MessageRow message={m} selected={m.id === selected?.id} onSelect={() => setSelectedId(m.id)} />
                </li>
              ))}
            </ul>
            <div className={styles.detail}>{selected ? <MessageDetail message={selected} /> : <EmptyState text={t('inbox.select')} />}</div>
          </div>
        )}
      </Panel>
    </Screen>
  );
}

function useMessageText(m: MessageView) {
  const { t, i18n } = useTranslation();
  const params = messageParams(m.params, t, i18n.language);
  return { subject: t(`messages.${m.key}.subject`, params), body: t(`messages.${m.key}.body`, params) };
}

function MessageRow({ message: m, selected, onSelect }: { message: MessageView; selected: boolean; onSelect: () => void }) {
  const { t } = useTranslation();
  const { subject } = useMessageText(m);
  return (
    <button
      type="button"
      className={[styles.row, selected && styles.rowSelected, !m.read && styles.rowUnread].filter(Boolean).join(' ')}
      aria-current={selected || undefined}
      onClick={onSelect}
    >
      <span className={styles.rowTop}>
        <span className={styles.rowFrom}>{m.sender ?? t(`inbox.from.${m.from}`)}</span>
        <span className={`${styles.rowDate} num`}>{formatDateShort(m.date, t)}</span>
      </span>
      <span className={styles.rowSubject}>
        {!m.read && <span className={styles.dot} aria-label={t('inbox.unread')} role="img" />}
        {subject}
      </span>
      {m.open && <span className={styles.rowOpen}>{t('inbox.waiting')}</span>}
    </button>
  );
}

function MessageDetail({ message: m }: { message: MessageView }) {
  const { t } = useTranslation();
  const { subject, body } = useMessageText(m);
  return (
    <article className={styles.message}>
      <header className={styles.messageHead}>
        <h2 className={styles.subject}>{subject}</h2>
        <p className={styles.meta}>
          <span>{t(`inbox.from.${m.from}`)}</span>
          {m.sender && <span>{m.sender}</span>}
          <span className="num">{formatDateMedium(m.date, t)}</span>
        </p>
      </header>
      <p className={styles.body}>{body}</p>
      <MessageActions message={m} />
    </article>
  );
}

function MessageActions({ message: m }: { message: MessageView }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = usePanel((s) => s.open);
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const go = (screen: ScreenId) => void navigate({ to: '/game/$screen', params: { screen } });
  const link = m.link;
  if (!link) return null;

  let action: ReactNode = null;
  switch (link.kind) {
    case 'meeting':
      action = m.open ? (
        <Button variant="primary" onClick={() => open({ kind: 'meeting', id: link.id })}>
          {t('inbox.openMeeting')}
        </Button>
      ) : (
        <>
          <span className={styles.closed}>{t('inbox.meetingDone')}</span>
          <Button variant="ghost" onClick={() => open({ kind: 'meeting', id: link.id })}>
            {t('inbox.openMeeting')}
          </Button>
        </>
      );
      break;
    case 'request':
      action = m.open ? (
        <>
          <Button variant="primary" disabled={busy} onClick={() => void act({ type: 'respondRequest', requestId: link.id, action: 'accept' })}>
            {t('inbox.accept')}
          </Button>
          <Button disabled={busy} onClick={() => void act({ type: 'respondRequest', requestId: link.id, action: 'refuse' })}>
            {t('inbox.refuse')}
          </Button>
        </>
      ) : (
        <Button onClick={() => go('coach')}>{t('inbox.goTo.coach')}</Button>
      );
      break;
    case 'offer':
      action = <Button onClick={() => go('market')}>{t('inbox.viewOffer')}</Button>;
      break;
    case 'negotiation':
      action = <Button onClick={() => open({ kind: 'negotiation', id: link.id })}>{t('inbox.viewOffer')}</Button>;
      break;
    case 'player':
      action = <Button onClick={() => open({ kind: 'player', id: link.id })}>{t('inbox.viewPlayer')}</Button>;
      break;
    case 'agent':
      action = <Button onClick={() => open({ kind: 'agent', id: link.id })}>{t('inbox.viewAgent')}</Button>;
      break;
    case 'coach':
      action = <Button onClick={() => go('coach')}>{t('inbox.viewCoach')}</Button>;
      break;
    case 'screen': {
      const screen = (SCREEN_IDS as readonly string[]).includes(link.id) ? (link.id as ScreenId) : null;
      action = screen ? <Button onClick={() => go(screen)}>{t(`inbox.goTo.${screen}`)}</Button> : null;
      break;
    }
  }
  return <div className={styles.actions}>{action}</div>;
}
