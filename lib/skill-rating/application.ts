import { goldToWhiteMap, uniqueInheritMap, skillsById, skillRatingBenchmarks, successionEvolvedSkillByParentCardId } from "../data/registry";
import type { SkillDetailInput } from "../evaluator/types";
import type { RatingContext, RatingEnvironment, SkillRatingSession, SkillVariant } from "./types";
import { createSkillRatingSession } from "./index";
import { getCachedRatingSession, isRatingSkillAllowed, setDefaultRatingEnvironment, type WorkerRatingData } from "./environment";

// Inherited uniques plus their evolved succession versions (rarity 6, still inherited skills).
// Built on first use, not at import: in the browser the registry fills these maps after the
// data shards load, so an import-time set would stay empty.
let inheritedSkillIds: Set<number> | null = null;
let inheritedSkillIdsSource = -1;
function isInheritedSkillId(skillId: number): boolean {
  const size = Object.keys(uniqueInheritMap).length + successionEvolvedSkillByParentCardId.size;
  if (!inheritedSkillIds || size !== inheritedSkillIdsSource) {
    inheritedSkillIds = new Set<number>([
      ...Object.values(uniqueInheritMap),
      ...[...successionEvolvedSkillByParentCardId.values()].map((skill) => skill.id),
    ]);
    inheritedSkillIdsSource = size;
  }
  return inheritedSkillIds.has(skillId);
}

/** Application data dependencies stay outside the rating algorithm. */
export const applicationRatingEnvironment: RatingEnvironment = {
  benchmarks: skillRatingBenchmarks,
  isSkillAllowed: isRatingSkillAllowed,
  isInheritedSkill: (skillId) => isInheritedSkillId(skillId),
  resolveVariant(skill: SkillDetailInput, variant: SkillVariant): SkillDetailInput | null {
    if (variant === "original") return skill;
    if (variant === "parent-factor") {
      if (skill.rarity !== 2) return skill;
      const id = goldToWhiteMap[String(skill.id)]?.whiteId;
      return id == null ? null : skillsById.get(id) ?? null;
    }
    // Already inherited data is idempotent. Uniques of every star level (rarity 3, 4, 5) map to their
    // inherited version; a missing mapping returns null. Never substitute the stronger unique.
    if (isInheritedSkillId(skill.id) || skill.rarity === 1 || skill.rarity === 6) return skill;
    const id = uniqueInheritMap[String(skill.id)];
    return id == null ? null : skillsById.get(id) ?? null;
  },
};

export function createApplicationRatingSession(context: RatingContext) {
  return createSkillRatingSession(context, applicationRatingEnvironment);
}

/** Shared session for a rating context on the main thread (cached; see getCachedRatingSession). */
export function getApplicationRatingSession(context: RatingContext): SkillRatingSession {
  return getCachedRatingSession(context, applicationRatingEnvironment);
}

/** What a Web Worker needs to rate skills the way the main thread does (workers cannot read the registry). */
export function workerRatingData(): WorkerRatingData {
  isInheritedSkillId(-1); // refresh the inherited set from the loaded registry
  return { benchmarks: skillRatingBenchmarks, inheritedSkillIds: [...(inheritedSkillIds ?? [])] };
}

// The main thread's default: evaluateSkillForTrack grades with this unless a worker passes its own.
setDefaultRatingEnvironment(applicationRatingEnvironment);
