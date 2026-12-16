import { DatabaseIcon, DeckIcon, LineageIcon, LibraryIcon, TargetIcon, FlagIcon, TrophyIcon, type IconProps } from "@/app/common/ui/primitives/icons";
import type { ComponentType } from "react";

export type RootAppRoute = "main" | "parent-deck" | "parenting" | "rankings" | "visualizer" | "stamina" | "veterans";
export type AppShellRoute = RootAppRoute | "supports" | "characters";
export type Tab = RootAppRoute;

// Visible desktop navigation, in order (v1 root shell compatibility).
export const TABS: { id: AppShellRoute; label: string; badge?: string }[] = [
  { id: "main", label: "Main Deck" },
  { id: "parent-deck", label: "Parent Deck", badge: "Deck & Skills" },
  { id: "parenting", label: "Parenting", badge: "Inheritance" },
  { id: "veterans", label: "Trained Umas" },
  { id: "rankings", label: "Rankings" },
  { id: "visualizer", label: "Visualizer" },
  { id: "stamina", label: "Stamina" },
  { id: "supports", label: "Supports" },
  { id: "characters", label: "Characters" },
];

export const MOBILE_TABS = [
  { id: "main", label: "Deck", icon: DeckIcon },
  { id: "parent-deck", label: "Parents", icon: TargetIcon },
  { id: "parenting", label: "Lineage", icon: LineageIcon },
  { id: "rankings", label: "Ranks", icon: TrophyIcon },
  { id: "visualizer", label: "Race", icon: FlagIcon },
  { id: "library", label: "Library", icon: LibraryIcon },
] as const;

// Trained Umas and Stamina have no bottom-bar slot; phones reach them from the Library sheet.
export const LIBRARY_ITEMS = (["veterans", "supports", "characters", "stamina"] as const).map((id) => TABS.find((tab) => tab.id === id)!);

export function isRootAppRoute(route: string): route is RootAppRoute {
  return route === "main" || route === "parent-deck" || route === "parenting" || route === "rankings" || route === "visualizer" || route === "stamina" || route === "veterans";
}

export function appRouteHref(route: AppShellRoute): string {
  return isRootAppRoute(route) ? `/#${route}` : `/${route}`;
}

/* -------------------------------------------------------------------------- */
/* v2 Persistent 5-Item Navigation Model                                      */
/* -------------------------------------------------------------------------- */

export type V2PrimaryRoute = "deck" | "parenting" | "race-lab" | "rankings" | "database";

export interface V2SubTab {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

export interface V2NavItem {
  readonly id: V2PrimaryRoute;
  readonly label: string;
  readonly href: string;
  readonly icon: ComponentType<IconProps>;
  readonly matchPaths: readonly string[];
  readonly subTabs?: readonly V2SubTab[];
  readonly autoCollapseSidebar?: boolean;
}

/** 5-item sidebar & 1-to-1 mobile bottom navigation for v2. */
export const V2_NAV_ITEMS: readonly V2NavItem[] = [
  {
    id: "deck",
    label: "Deck",
    href: "/deck",
    icon: DeckIcon,
    matchPaths: ["/deck", "/deck/parent"],
    subTabs: [
      { id: "main", label: "Main", href: "/deck" },
      { id: "parent", label: "Parent", href: "/deck/parent" },
    ],
  },
  {
    id: "parenting",
    label: "Parenting",
    href: "/parenting",
    icon: LineageIcon,
    matchPaths: ["/parenting"],
    autoCollapseSidebar: true,
  },
  {
    id: "race-lab",
    label: "Race Lab",
    href: "/race-lab",
    icon: FlagIcon,
    matchPaths: ["/race-lab", "/race-lab/stamina"],
    subTabs: [
      { id: "visualizer", label: "Visualizer", href: "/race-lab" },
      { id: "stamina", label: "Stamina", href: "/race-lab/stamina" },
    ],
  },
  {
    id: "rankings",
    label: "Rankings",
    href: "/rankings",
    icon: TrophyIcon,
    matchPaths: ["/rankings"],
  },
  {
    id: "database",
    label: "Database",
    href: "/database",
    icon: DatabaseIcon,
    matchPaths: ["/database", "/supports", "/characters", "/veterans"],
    subTabs: [
      { id: "supports", label: "Supports", href: "/supports" },
      { id: "characters", label: "Characters", href: "/characters" },
      { id: "veterans", label: "Trained Umas", href: "/veterans" },
    ],
  },
] as const;

export const V2_MOBILE_NAV_ITEMS = V2_NAV_ITEMS;

export const LEGACY_HASH_TO_V2_ROUTE: Record<string, string> = {
  main: "/deck",
  "parent-deck": "/deck/parent",
  parenting: "/parenting",
  visualizer: "/race-lab",
  stamina: "/race-lab/stamina",
  rankings: "/rankings",
  veterans: "/veterans",
  collection: "/supports",
};

export function resolveV2RouteFromPathname(pathname: string): V2PrimaryRoute {
  for (const item of V2_NAV_ITEMS) {
    if (item.matchPaths.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return item.id;
    }
  }
  return "deck";
}
