import {
  Outlet,
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router';
import { AppShell } from '../ui/shell/AppShell';
import { SCREEN_IDS, type ScreenId } from '../ui/shell/nav';
import { StartScreen } from '../ui/screens/start/StartScreen';
import { HomeScreen } from '../ui/screens/home/HomeScreen';
import { PlaceholderScreen } from '../ui/screens/placeholder/PlaceholderScreen';
import { ClubSelectScreen } from '../ui/screens/clubs/ClubSelectScreen';
import { SquadScreen } from '../ui/screens/squad/SquadScreen';
import { MatchesScreen } from '../ui/screens/matches/MatchesScreen';
import { CalendarScreen } from '../ui/screens/calendar/CalendarScreen';
import { MarketScreen } from '../ui/screens/market/MarketScreen';
import { ContractsScreen } from '../ui/screens/contracts/ContractsScreen';
import { ScoutingScreen } from '../ui/screens/scouting/ScoutingScreen';
import { InboxScreen } from '../ui/screens/inbox/InboxScreen';
import { CoachScreen } from '../ui/screens/coach/CoachScreen';
import { StaffScreen } from '../ui/screens/staff/StaffScreen';
import { FinancesScreen } from '../ui/screens/finances/FinancesScreen';
import { SponsorsScreen } from '../ui/screens/sponsors/SponsorsScreen';
import { NewsScreen } from '../ui/screens/news/NewsScreen';
import { YouthScreen } from '../ui/screens/youth/YouthScreen';
import { FacilitiesScreen } from '../ui/screens/facilities/FacilitiesScreen';
import { BoardScreen } from '../ui/screens/board/BoardScreen';
import { FansScreen } from '../ui/screens/fans/FansScreen';
import { ProfileScreen } from '../ui/screens/profile/ProfileScreen';
import { NewCareerScreen } from '../ui/screens/newCareer/NewCareerScreen';
import { Toaster } from '../ui/components/Toaster';
import { useSession } from '../ui/stores/session';

function isScreenId(value: string): value is ScreenId {
  return (SCREEN_IDS as readonly string[]).includes(value);
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster />
    </>
  ),
});

const startRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: StartScreen });
/** Criação do diretor e opções da nova carreira. */
const newCareerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/new', component: NewCareerScreen });

/** Área do jogo: exige carreira aberta no worker. */
const gameRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/game',
  component: AppShell,
  beforeLoad: () => {
    if (!useSession.getState().summary) throw redirect({ to: '/' });
  },
});

const gameIndexRoute = createRoute({
  getParentRoute: () => gameRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/game/$screen', params: { screen: 'home' } });
  },
});

/** Escolha de clube: fora da navegação lateral, aberta ao criar a carreira. */
const clubSelectRoute = createRoute({ getParentRoute: () => gameRoute, path: 'club-select', component: ClubSelectScreen });

const screenRoute = createRoute({
  getParentRoute: () => gameRoute,
  path: '$screen',
  params: {
    parse: (raw: { screen: string }): { screen: ScreenId } => ({ screen: isScreenId(raw.screen) ? raw.screen : 'home' }),
    stringify: (p: { screen: ScreenId }) => ({ screen: p.screen }),
  },
  component: function ScreenRoute() {
    const { screen } = screenRoute.useParams();
    // Fases seguintes trocam os marcadores pelas telas reais.
    switch (screen) {
      case 'home':
        return <HomeScreen />;
      case 'squad':
        return <SquadScreen />;
      case 'matches':
        return <MatchesScreen />;
      case 'calendar':
        return <CalendarScreen />;
      case 'market':
        return <MarketScreen />;
      case 'contracts':
        return <ContractsScreen />;
      case 'scouting':
        return <ScoutingScreen />;
      case 'inbox':
        return <InboxScreen />;
      case 'coach':
        return <CoachScreen />;
      case 'staff':
        return <StaffScreen />;
      case 'finances':
        return <FinancesScreen />;
      case 'sponsors':
        return <SponsorsScreen />;
      case 'news':
        return <NewsScreen />;
      case 'youth':
        return <YouthScreen />;
      case 'facilities':
        return <FacilitiesScreen />;
      case 'board':
        return <BoardScreen />;
      case 'fans':
        return <FansScreen />;
      case 'profile':
        return <ProfileScreen />;
      default:
        return <PlaceholderScreen key={screen} id={screen} />;
    }
  },
});

const routeTree = rootRoute.addChildren([startRoute, newCareerRoute, gameRoute.addChildren([gameIndexRoute, clubSelectRoute, screenRoute])]);

// Hash: funciona servido de qualquer pasta estática e, depois, no Tauri.
export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
