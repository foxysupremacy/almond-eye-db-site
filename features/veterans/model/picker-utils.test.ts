import { describe, expect, test } from "bun:test";
import type { LegacyCandidate, LegacyUniqueEval } from "@/lib/parenting/types";
import { SORT_LABELS, compareUniqueTier, effectiveSort, isSortAvailable, recommendedCountLabel, searchRecommended, sortRecommended, uniqueFireState, type VeteranPickerSort } from "./picker-utils";

function candidate(cardId: number, totalScore: number, tier?: string, score = 0): LegacyCandidate {
  return {
    charId: cardId,
    cardId,
    nameEn: `Uma ${cardId}`,
    nameJp: "",
    avatarUrl: "",
    isVeteran: false,
    affinityScore: totalScore,
    totalScore,
    uniqueEval: tier ? ({ tier, score } as NonNullable<LegacyCandidate["uniqueEval"]>) : undefined,
    reasons: [],
  };
}

describe("veteran picker candidate ordering", () => {
  const rows = [candidate(1, 100, "F"), candidate(2, 10, "A"), candidate(3, 50)];

  test("Minmax order survives the picker while manual affinity and blue sorting stay available", () => {
    const clean = { ...candidate(1, 10, "A"), blueStarsTotal: 1, minmax: { aptitudeGaps: 0, actualJunk: 0, guaranteed: 0, frequent: 0, unknown: 0, g1: 1 } };
    const dirty = { ...candidate(2, 100, "S"), blueStarsTotal: 18, minmax: { ...clean.minmax, actualJunk: 1, g1: 50 } };
    const input = [dirty, clean];
    expect(sortRecommended(input, "minmax")).toEqual([clean, dirty]);
    expect(sortRecommended(input, "affinity")).toEqual([dirty, clean]);
    expect(sortRecommended(input, "blue_stars")).toEqual([dirty, clean]);
    expect(input).toEqual([dirty, clean]);
  });

  test("prioritizes fireable uniques, then affinity", () => {
    expect(sortRecommended(rows, "affinity").map((row) => row.cardId)).toEqual([2, 3, 1]);
  });

  test("uses unique tier or skill score after activation state", () => {
    const byTier = sortRecommended([candidate(1, 40, "B"), candidate(2, 10, "S")], "unique_tier");
    const byEffect = sortRecommended([candidate(1, 40, "A", 1), candidate(2, 10, "A", 8)], "skill_effect");
    expect(byTier.map((row) => row.cardId)).toEqual([2, 1]);
    expect(byEffect.map((row) => row.cardId)).toEqual([2, 1]);
  });

  test("does not mutate the source array", () => {
    const source = [...rows];
    sortRecommended(source, "affinity" satisfies VeteranPickerSort);
    expect(source.map((row) => row.cardId)).toEqual([1, 2, 3]);
  });

  test("classifies missing and unactivatable uniques", () => {
    expect(uniqueFireState()).toBe(1);
    expect(uniqueFireState({ tier: "F" } as NonNullable<LegacyCandidate["uniqueEval"]>)).toBe(0);
  });
});

describe("sort availability per tab", () => {
  const full = { minmaxEnabled: true, hasTarget: true, hasCourse: true };

  test("Evaluation Score and Blue Stars need trained runs: Recommended and Hall of Fame only", () => {
    for (const tab of ["recommended", "veterans"] as const) {
      expect(isSortAvailable("rank_score", tab, full)).toBe(true);
      expect(isSortAvailable("blue_stars", tab, full)).toBe(true);
    }
    for (const tab of ["owned", "templates"] as const) {
      expect(isSortAvailable("rank_score", tab, full)).toBe(false);
      expect(isSortAvailable("blue_stars", tab, full)).toBe(false);
    }
  });

  test("existing gates: Minmax on Recommended only, affinity needs a trainee, unique sorts need a course", () => {
    expect(isSortAvailable("minmax", "recommended", full)).toBe(true);
    expect(isSortAvailable("minmax", "veterans", full)).toBe(false);
    expect(isSortAvailable("minmax", "recommended", { ...full, minmaxEnabled: false })).toBe(false);
    expect(isSortAvailable("affinity", "templates", { ...full, hasTarget: false })).toBe(false);
    expect(isSortAvailable("skill_effect", "owned", { ...full, hasCourse: false })).toBe(false);
    expect(isSortAvailable("unique_tier", "owned", { ...full, hasCourse: false })).toBe(false);
  });

  test("an unavailable saved sort falls back to the first available one; an available one is kept", () => {
    expect(effectiveSort("rank_score", "veterans", full)).toBe("rank_score");
    expect(effectiveSort("rank_score", "templates", full)).toBe("affinity");
    expect(effectiveSort("blue_stars", "owned", { ...full, hasTarget: false })).toBe("skill_effect");
    expect(effectiveSort("minmax", "templates", { ...full, hasTarget: false, hasCourse: false })).toBe("affinity");
  });
});

describe("Recommended tab search", () => {
  const kitasan = { ...candidate(106801, 10), nameEn: "Kitasan Black", nameJp: "キタサンブラック", titleEn: "Gilded Shrine to Glory" };
  const almond = { ...candidate(101291, 20), nameEn: "Almond Eye", nameJp: "アーモンドアイ" };

  test("filters by English name, Japanese name or title, ignoring case and spaces at the ends", () => {
    expect(searchRecommended([kitasan, almond], "  kitasan ").map((c) => c.cardId)).toEqual([106801]);
    expect(searchRecommended([kitasan, almond], "アーモンド").map((c) => c.cardId)).toEqual([101291]);
    expect(searchRecommended([kitasan, almond], "shrine").map((c) => c.cardId)).toEqual([106801]);
  });

  test("an empty query keeps every candidate", () => {
    const list = [kitasan, almond];
    expect(searchRecommended(list, "")).toBe(list);
  });

  test("the picker's count covers both lists and follows the search", () => {
    const lists = { owned: [kitasan, almond], borrow: [almond] };
    expect(recommendedCountLabel(lists, "")).toBe("2 Yours · 1 Borrow");
    expect(recommendedCountLabel(lists, "kitasan")).toBe("1 Yours · 0 Borrow");
  });
});

describe("Recommended display order puts evolved uniques first", () => {
  const plain = candidate(1, 50, "S", 120);
  const evolved = { ...candidate(2, 10, "A", 80), evolvedUnique: true };

  test("every sort except Minmax lists evolved uniques first", () => {
    for (const mode of ["affinity", "rank_score", "blue_stars", "skill_effect", "unique_tier"] as const) {
      expect(sortRecommended([plain, evolved], mode).map((c) => c.cardId)).toEqual([2, 1]);
    }
  });

  test("an evolved unique that does not activate is not lifted above one that does", () => {
    const deadEvolved = { ...candidate(3, 10, "F", 0), evolvedUnique: true };
    expect(sortRecommended([deadEvolved, plain], "skill_effect").map((c) => c.cardId)).toEqual([1, 3]);
  });
});

describe("unrated uniques in the Unique Rating order", () => {
  const ev = (tier: LegacyUniqueEval["tier"]): LegacyUniqueEval => ({ category: "late_speed", tier, badge: "", badgeClass: "", explanation: "" });
  test("a partial (unrated) unique sorts after D and before F: it fires, part of it is just not modelled", () => {
    expect(compareUniqueTier(ev(null), ev("D"))).toBeGreaterThan(0);
    expect(compareUniqueTier(ev(null), ev("F"))).toBeLessThan(0);
  });
});

test("every sort has a label, used by both the menu and the picker's subtitle", () => {
  const sorts: VeteranPickerSort[] = ["minmax", "affinity", "rank_score", "blue_stars", "skill_effect", "unique_tier"];
  expect(sorts.map((sort) => SORT_LABELS[sort]).every((label) => label.length > 0)).toBe(true);
});
