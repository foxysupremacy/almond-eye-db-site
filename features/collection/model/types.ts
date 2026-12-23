export type SubTab = "cards" | "characters";

export type CardTypeKey =
  | "all"
  | "speed"
  | "stamina"
  | "power"
  | "guts"
  | "intelligence"
  | "friend"
  | "group";

export type OwnershipFilter = "all" | "owned" | "unowned" | "maxed";

export type SupportSortMode = "release" | "rarity" | "type";

export type CharacterSortMode = "release" | "distance" | "style";

export type CharacterAptitudeFilter =
  | "all"
  | "turf"
  | "dirt"
  | "short"
  | "mile"
  | "medium"
  | "long"
  | "runner"
  | "leader"
  | "betweener"
  | "chaser";

export const CARD_TYPES: CardTypeKey[] = [
  "all",
  "speed",
  "stamina",
  "power",
  "guts",
  "intelligence",
  "friend",
  "group",
];
