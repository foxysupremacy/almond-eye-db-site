import { compareMinmax } from "@/lib/parenting/minmax";
import type { LegacyCandidate, LegacyUniqueEval } from "@/lib/parenting/types";
import type { VeteranPickerTab } from "./picker-state";

export type VeteranPickerSort = "minmax" | "affinity" | "rank_score" | "blue_stars" | "skill_effect" | "unique_tier";

export const SORT_LABELS: Record<VeteranPickerSort, string> = {
  minmax: "Minmax Genetics",
  affinity: "Compatibility Affinity",
  rank_score: "Evaluation Score",
  blue_stars: "Lineage Blue Stars",
  skill_effect: "Unique Skill Effect",
  unique_tier: "Unique Rating (S/A/B/C)",
};

export interface SortAvailabilityContext {
  minmaxEnabled: boolean;
  hasTarget: boolean;
  hasCourse: boolean;
}

/** Fallback order when the saved sort has no metric on the current tab. */
const SORT_FALLBACK_ORDER: readonly VeteranPickerSort[] = ["affinity", "skill_effect", "unique_tier"];

/**
 * Whether a sort has a real metric on this tab. Evaluation Score and Blue Stars come from
 * trained runs, so Owned Umas and All Character Templates have nothing to sort them by.
 */
export function isSortAvailable(sort: VeteranPickerSort, tab: VeteranPickerTab, context: SortAvailabilityContext): boolean {
  switch (sort) {
    case "minmax": return context.minmaxEnabled && tab === "recommended";
    case "affinity": return context.hasTarget;
    case "rank_score":
    case "blue_stars": return tab === "recommended" || tab === "veterans";
    case "skill_effect":
    case "unique_tier": return context.hasCourse;
  }
}

/** The sort actually applied: the saved one when available, otherwise the first available fallback. */
export function effectiveSort(sort: VeteranPickerSort, tab: VeteranPickerTab, context: SortAvailabilityContext): VeteranPickerSort {
  if (isSortAvailable(sort, tab, context)) return sort;
  return SORT_FALLBACK_ORDER.find((candidate) => isSortAvailable(candidate, tab, context)) ?? "affinity";
}

export interface WhiteUniqueInfo {
  skillId: number;
  nameEn: string;
  nameJp: string;
  rarity?: number;
  iconId: number | null;
}

const TIER_ORDER: Record<string, number> = {
  "S+": 0,
  S: 1,
  A: 2,
  B: 3,
  C: 4,
  D: 5,
  F: 6,
};

/** Order of a grade; an unrated (partial) unique fires but is not fully modelled, so it sits between D and F. */
function tierRank(tier: LegacyUniqueEval["tier"] | undefined): number {
  if (tier === null) return 5.5;
  return TIER_ORDER[tier ?? "F"] ?? 9;
}

/** Prioritize unique skills that can activate on the selected course/style. */
export function uniqueFireState(uniqueEval?: LegacyUniqueEval): number {
  if (!uniqueEval) return 1;
  return uniqueEval.tier === "F" ? 0 : 2;
}

/** Recommended tab search: English name, Japanese name or title. An empty query returns the list unchanged. */
export function searchRecommended(candidates: LegacyCandidate[], search: string): LegacyCandidate[] {
  const query = search.trim().toLowerCase();
  if (!query) return candidates;
  return candidates.filter((candidate) =>
    `${candidate.nameEn} ${candidate.nameJp} ${candidate.titleEn ?? ""}`.toLowerCase().includes(query));
}

/** Header count for the Recommended tab: one number per list, since a character can be in both. */
export function recommendedCountLabel(lists: { owned: LegacyCandidate[]; borrow: LegacyCandidate[] }, search: string): string {
  return `${searchRecommended(lists.owned, search).length} Yours · ${searchRecommended(lists.borrow, search).length} Borrow`;
}

/** Stable candidate ordering shared by the recommendation and owned tabs. */
export function sortRecommended(
  candidates: LegacyCandidate[],
  mode: VeteranPickerSort,
): LegacyCandidate[] {
  if (mode === "minmax") return [...candidates].sort((a, b) => compareMinmax(a.minmax, b.minmax) || b.totalScore - a.totalScore || a.nameEn.localeCompare(b.nameEn));
  // Uniques that activate first, then evolved succession uniques (the most a direct parent can pass).
  const lead = (a: LegacyCandidate, b: LegacyCandidate) =>
    uniqueFireState(b.uniqueEval) - uniqueFireState(a.uniqueEval) ||
    Number(Boolean(b.evolvedUnique)) - Number(Boolean(a.evolvedUnique));
  const metric = (a: LegacyCandidate, b: LegacyCandidate): number => {
    switch (mode) {
      case "rank_score": return (b.veteran?.rank_score ?? 0) - (a.veteran?.rank_score ?? 0);
      case "blue_stars": return (b.blueStarsTotal ?? 0) - (a.blueStarsTotal ?? 0);
      case "skill_effect": return (b.uniqueEval?.score ?? -1) - (a.uniqueEval?.score ?? -1);
      case "unique_tier": return tierRank(a.uniqueEval?.tier) - tierRank(b.uniqueEval?.tier);
      default: return 0;
    }
  };
  return [...candidates].sort((a, b) => lead(a, b) || metric(a, b) || b.totalScore - a.totalScore);
}

export function compareUniqueTier(a?: LegacyUniqueEval, b?: LegacyUniqueEval): number {
  return tierRank(a ? a.tier : undefined) - tierRank(b ? b.tier : undefined);
}
