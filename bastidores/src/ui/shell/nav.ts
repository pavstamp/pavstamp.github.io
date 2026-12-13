import {
  ArrowLeftRight,
  Binoculars,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  Handshake,
  House,
  IdCard,
  Inbox,
  Landmark,
  Megaphone,
  Newspaper,
  Sprout,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

/** Mapa de telas (GDD 9.2). A ordem define os atalhos 1 a 9. */
export const NAV_GROUPS = ['club', 'football', 'business', 'career'] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const SCREEN_IDS = [
  'home',
  'inbox',
  'calendar',
  'news',
  'squad',
  'coach',
  'matches',
  'youth',
  'market',
  'contracts',
  'scouting',
  'finances',
  'sponsors',
  'facilities',
  'staff',
  'profile',
  'board',
  'fans',
] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

export interface NavItem {
  readonly id: ScreenId;
  readonly group: NavGroup;
  readonly icon: LucideIcon;
  /** Fase do roadmap (GDD 12) em que a tela ganha conteúdo. */
  readonly phase: number;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'home', group: 'club', icon: House, phase: 1 },
  { id: 'inbox', group: 'club', icon: Inbox, phase: 3 },
  { id: 'calendar', group: 'club', icon: CalendarDays, phase: 1 },
  { id: 'news', group: 'club', icon: Newspaper, phase: 6 },
  { id: 'squad', group: 'football', icon: Users, phase: 1 },
  { id: 'coach', group: 'football', icon: ClipboardList, phase: 3 },
  { id: 'matches', group: 'football', icon: Trophy, phase: 1 },
  { id: 'youth', group: 'football', icon: Sprout, phase: 6 },
  { id: 'market', group: 'business', icon: ArrowLeftRight, phase: 2 },
  { id: 'contracts', group: 'business', icon: FileText, phase: 2 },
  { id: 'scouting', group: 'business', icon: Binoculars, phase: 2 },
  { id: 'finances', group: 'business', icon: Wallet, phase: 4 },
  { id: 'sponsors', group: 'business', icon: Handshake, phase: 4 },
  { id: 'facilities', group: 'business', icon: Building2, phase: 6 },
  { id: 'staff', group: 'business', icon: BriefcaseBusiness, phase: 3 },
  { id: 'profile', group: 'career', icon: IdCard, phase: 7 },
  { id: 'board', group: 'career', icon: Landmark, phase: 6 },
  { id: 'fans', group: 'career', icon: Megaphone, phase: 6 },
];

export function screenPath(id: ScreenId): `/game/${ScreenId}` {
  return `/game/${id}`;
}

export function navItem(id: ScreenId): NavItem {
  const item = NAV_ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`unknown screen ${id}`);
  return item;
}
