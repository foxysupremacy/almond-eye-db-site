import type { AssumedClause, SkillAnalysis, SkillRating } from "@/lib/skill-rating/types";
import { Region, RegionList } from "@/lib/skill-engine/region";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";

/** Preserve trigger indices while projecting the canonical applicable paths. */
export function skillRatingZones(analysis: SkillAnalysis): SkillZoneResult[] {
  const paths = analysis.scenarios.flatMap((scenario) => scenario.paths);
  const count = Math.max(0, ...paths.map((path) => path.triggerIndex + 1));
  return Array.from({ length: count }, (_, triggerIndex) => {
    const matching = paths.filter((path) => path.triggerIndex === triggerIndex);
    let regions = new RegionList();
    for (const path of matching) {
      const next = new RegionList();
      next.push(...path.regions.map((region) => new Region(region.start, region.end)));
      regions = regions.union(next);
    }
    return {
      regions,
      isRandom: matching.some((path) => path.sampling !== "immediate"),
      earliestFire: regions.length ? regions[0].start : null,
    };
  });
}

/**
 * Assumed clauses for one trigger, from every analysed scenario rather than only the selected one (K1):
 * a branch the rating did not select still shows which of its conditions are assumed, not checked.
 */
export function assumptionsForTrigger(rating: Pick<SkillRating, "scenarios">, triggerIndex: number): AssumedClause[] {
  const seen = new Set<string>();
  return rating.scenarios
    .flatMap((scenario) => scenario.paths)
    .filter((path) => path.triggerIndex === triggerIndex)
    .flatMap((path) => path.assumptions)
    .filter((entry) => {
      const key = `${entry.source}|${entry.clause}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
