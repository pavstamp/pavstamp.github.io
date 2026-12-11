import { useTranslation } from 'react-i18next';
import { SidePanel } from '../components/SidePanel';
import { usePanel } from '../stores/panel';
import { PlayerPanel } from './PlayerPanel';
import { MatchPanel } from './MatchPanel';
import { ClubPanel } from './ClubPanel';

/** Um painel lateral por vez, aberto de qualquer tela pela store. */
export function PanelHost() {
  const { t } = useTranslation();
  const target = usePanel((s) => s.target);
  const close = usePanel((s) => s.close);
  const title = target ? t(target.kind === 'player' ? 'player.title' : target.kind === 'match' ? 'match.title' : 'clubPanel.title') : '';
  return (
    <SidePanel open={target !== null} title={title} onClose={close}>
      {target?.kind === 'player' && <PlayerPanel key={target.id} id={target.id} />}
      {target?.kind === 'match' && <MatchPanel key={target.id} id={target.id} />}
      {target?.kind === 'club' && <ClubPanel key={target.id} id={target.id} />}
    </SidePanel>
  );
}
