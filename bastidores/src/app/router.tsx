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
    if (screen === 'home') return <HomeScreen />;
    return <PlaceholderScreen key={screen} id={screen} />;
  },
});

const routeTree = rootRoute.addChildren([startRoute, gameRoute.addChildren([gameIndexRoute, screenRoute])]);

// Hash: funciona servido de qualquer pasta estática e, depois, no Tauri.
export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
