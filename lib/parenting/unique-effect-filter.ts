import type { SkillDetail } from "../data/types";
import { skillsById, uniqueInheritMap } from "../data/store-state";
import { getInheritableSkillForUnique } from "../skills/rarity";
import { hasMinimumParentSkillEffect } from "./unique-eval-pure";

export { hasMinimumParentSkillEffect };

/** Resolve only the actual inherited unique; never substitute the stronger original. */
export function getParentInheritedUnique(uniqueSkillId: number | null | undefined): SkillDetail | undefined {
  if (!uniqueSkillId) return undefined;
  if (Object.values(uniqueInheritMap).includes(uniqueSkillId)) return skillsById.get(uniqueSkillId);
  const inheritedId = getInheritableSkillForUnique(uniqueSkillId);
  return inheritedId == null ? undefined : skillsById.get(inheritedId);
}
