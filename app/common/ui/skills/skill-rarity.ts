import { getRarityCategory } from "@/lib/skills/rarity";

export interface RarityStyleMeta {
  key: "white" | "gold" | "unique" | "evolved";
  label: string;
  badgeLabel: string;
  badgeClass: string;
  borderClass: string;
  bgClass?: string;
}

/** Shared presentation tokens for skill rarity surfaces and badges. */
export const RARITY_STYLES: Record<"white" | "gold" | "unique" | "evolved", RarityStyleMeta> = {
  white: {
    key: "white",
    label: "White",
    badgeLabel: "White",
    badgeClass: "bg-[var(--bg-subtle)] text-[var(--ink-1)] border border-[var(--line)]",
    borderClass: "border-[var(--line)]",
    bgClass: "bg-[var(--bg-panel)]",
  },
  gold: {
    key: "gold",
    label: "Gold",
    badgeLabel: "Gold",
    badgeClass: "bg-[var(--gold-soft)] text-[var(--gold-dark)] dark:text-amber-200 font-semibold border border-[var(--gold)]/50",
    borderClass: "border-[var(--gold)]/60",
    bgClass: "skill-surface-gold",
  },
  unique: {
    key: "unique",
    label: "Unique",
    badgeLabel: "Unique",
    badgeClass: "bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-pink-200 font-semibold border border-[var(--game-pink-line)]",
    borderClass: "border-[var(--game-pink-line)]",
    bgClass: "skill-surface-unique",
  },
  evolved: {
    key: "evolved",
    label: "Evolved",
    badgeLabel: "Evo",
    badgeClass: "bg-purple-100 dark:bg-purple-950/70 text-purple-900 dark:text-purple-100 font-semibold border border-purple-300 dark:border-purple-700/80",
    borderClass: "border-purple-300/80 dark:border-purple-700/80",
    bgClass: "skill-surface-evolved",
  },
};

export function getSkillRarityStyle(rarity?: number): RarityStyleMeta {
  return RARITY_STYLES[getRarityCategory(rarity)];
}

/** Shared left-edge rarity stripe class for flat skill ledger rows. */
export function getSkillRarityStripeClass(rarity?: number): string {
  switch (getRarityCategory(rarity)) {
    case "gold":
      return "border-l-amber-500";
    case "unique":
      return "border-l-[var(--game-pink)]";
    case "evolved":
      return "border-l-purple-500";
    default:
      return "border-l-[var(--line-strong)]";
  }
}

/** Support-card rarity chips shared by feature screens. */
export const RARITY_META: Record<number, { label: string; chip: string }> = {
  1: { label: "R", chip: "bg-[var(--bg-subtle)] text-[var(--ink-2)] border border-[var(--line)]" },
  2: { label: "SR", chip: "bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 border border-sky-300/60 dark:border-sky-800" },
  3: { label: "SSR", chip: "bg-[var(--gold-soft)] text-[var(--gold-dark)] dark:text-amber-200 font-bold border border-[var(--gold)]/50" },
};
