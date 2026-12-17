import type { SkillDetail } from "../data/types";
import { charactersById, skillsById, successionEvolvedSkillByParentCardId, uniqueInheritMap } from "../data/store-state";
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

export interface ParentUniqueOptions {
  /**
   * True for the two direct parents. Only a direct parent passes the evolved succession unique
   * (Stay Gold, Epiphaneia, Rhein Kraft Eternal Fairytale); grandparents never do. The site assumes
   * the player owns the outfit, so the evolved version is always taken when it applies.
   */
  directParent: boolean;
}

/** The unique a parent of this outfit (card) passes on: the evolved succession skill for a direct parent, else the inherited one. */
export function getParentUnique(cardId: number, options: ParentUniqueOptions): SkillDetail | undefined {
  if (options.directParent) {
    const evolved = successionEvolvedSkillByParentCardId.get(cardId);
    if (evolved) return evolved;
  }
  return getParentInheritedUnique(charactersById.get(cardId)?.uniqueSkillId);
}

export function isEvolvedParentUnique(cardId: number, options: ParentUniqueOptions): boolean {
  return options.directParent && successionEvolvedSkillByParentCardId.has(cardId);
}
