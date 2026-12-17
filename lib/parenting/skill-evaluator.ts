import type { Course, RaceParameters } from "../skill-engine/types";
import type { RatingEnvironment } from "../skill-rating/types";
import { computeAllZones, horseForStrategy } from "../skill-engine/zones";
import {
  evaluateSkillForTrack,
  type EvaluatorZoneInput,
  type SkillEvaluationResult,
} from "../evaluator";
import { skillsById } from "../data/store-state";
import type { RunningStyle } from "../deck/types";
import type { LegacyUniqueEval } from "./types";
import type { SkillDetail } from "../data/types";
import { isSkillMatchingFilter } from "../recommendation/engine";
import { BANNED_DEBUFF_SKILL_IDS } from "../pvp/events";
import { getInheritableSkillForUnique } from "../skills/rarity";

import {
  computeZonesForSkill,
  evaluateUniqueSkillFromSkill,
  isFirstPlaceInsuranceSkillId,
  runningStyleToNum,
} from "./unique-eval-pure";

export { runningStyleToNum };

export function isFirstPlaceInsuranceUnique(skillId: number): boolean {
  return (
    isFirstPlaceInsuranceSkillId(skillId) ||
    [100201, 102001, 110201].some((id) => getInheritableSkillForUnique(id) === skillId)
  );
}

const computeZonesFor = computeZonesForSkill;

export interface SkillActivationResult {
  activates: boolean;
  reason?: string;
  category?: string;
  evalResult?: SkillEvaluationResult;
}

/**
 * Validates whether a support card skill can activate for a target course and running style.
 * Returns activates = false if:
 * - Skill is not found or banned
 * - Skill fails distance, surface, or running style metadata checks
 * - Skill has 0 trigger regions on the course geometry
 * - Skill evaluation returns category "invalid"
 * - Skill has a style_mismatch or rank_mismatch trap
 */
export function evaluateSkillActivation(
  skillId: number,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | string | null | undefined,
  raceParams?: Partial<RaceParameters>
): SkillActivationResult {
  const rawSkill = skillsById.get(skillId);
  if (!rawSkill) {
    return { activates: false, reason: "Skill not found" };
  }

  // Banned debuffs under PvP rules
  if (raceParams?.noDebuffs && BANNED_DEBUFF_SKILL_IDS.has(skillId)) {
    return { activates: false, reason: "Banned debuff in active PvP event" };
  }

  const styleNum = runningStyleToNum(runningStyle);
  const distance = course ? (course.distance as number) : null;
  const surface = course ? (course.terrain as number) : null;

  // Metadata filter (Distance / Surface / Strategy)
  const filterCheck = isSkillMatchingFilter(skillId, styleNum ?? null, distance, surface);
  if (!filterCheck.matches) {
    return { activates: false, reason: "Does not match track distance, surface, or running style" };
  }

  if (course) {
    const zones = computeZonesFor(rawSkill, course, styleNum, raceParams);
    if (!zones.some((z) => z.regions.length > 0)) {
      return { activates: false, reason: "No trigger regions on course geometry" };
    }

    const evalResult = evaluateSkillForTrack(
      rawSkill,
      course,
      styleNum,
      raceParams?.numUmas ?? 9,
      true, // isParentMode = true
      zones,
      undefined,
      // Activation check only (card sheets, target-skill counts): no grade is shown, so skip the slow one.
      { skipRaceImpact: true, skipCanonicalRating: true }
    );

    if (evalResult.category === "invalid") {
      return {
        activates: false,
        reason: evalResult.verdictSummary || "Invalid on course",
        category: "invalid",
        evalResult,
      };
    }

    // Traps: style mismatch or rank mismatch
    const trap = evalResult.specialEffects.find(
      (e) => e.id === "style_mismatch" || e.id === "rank_mismatch"
    );
    if (trap) {
      return {
        activates: false,
        reason: trap.title,
        category: trap.id,
        evalResult,
      };
    }

    return {
      activates: true,
      category: evalResult.category,
      evalResult,
    };
  }

  // Fallback when no course is set: check if raw condition requires an incompatible style
  if (styleNum && rawSkill.conditionGroups) {
    const allCondStr = rawSkill.conditionGroups.map((group) => `${group.condition || ""} ${group.precondition || ""}`).join(" ");
    const styleReqMatches = [...allCondStr.matchAll(/running_style==(\d+)/g)].map((m) =>
      parseInt(m[1], 10)
    );
    if (styleReqMatches.length > 0) {
      const allowedStyles = Array.from(new Set(styleReqMatches));
      if (!allowedStyles.includes(styleNum)) {
        return { activates: false, reason: "Incompatible running style" };
      }
    }
  }

  return { activates: true };
}

/** Evaluate a character's inheritable unique skill against course geometry using the 2/3 rule. */
export function evaluateUniqueSkill(
  uniqueSkillId: number | undefined,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | string | null | undefined,
  options?: { ratingEnvironment?: RatingEnvironment },
): LegacyUniqueEval {
  if (!uniqueSkillId) {
    return {
      category: "other",
      tier: "C",
      badge: "Generic",
      badgeClass: "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400",
      explanation: "No unique skill registered",
    };
  }

  return evaluateUniqueSkillFromSkill(skillsById.get(uniqueSkillId), course, runningStyle, {
    isFirstPlaceInsurance: isFirstPlaceInsuranceUnique(uniqueSkillId),
    ratingEnvironment: options?.ratingEnvironment,
  });
}

const APTITUDE_GRADE_SCORE: Record<string, number> = {
  S: 100,
  A: 80,
  B: 40,
  C: 10,
  D: -20,
  E: -50,
  F: -100,
  G: -300,
};

export interface CharacterKitInput {
  aptitude?: string[];
  uniqueSkillId?: number | null;
  innateSkills?: number[];
  awakeningSkills?: number[];
  eventSkills?: number[];
}

/**
 * Automatically detects and recommends the best running style for a character
 * based on their style aptitudes (Runner, Leader, Betweener, Chaser) and skill kit.
 */
export function getRecommendedStyleForKit(
  character: CharacterKitInput,
  evolutions: { skillId: number }[] = [],
  course?: Course | null,
  raceParams?: Partial<RaceParameters>
): RunningStyle {
  const styles: RunningStyle[] = [1, 2, 3, 4];
  let bestStyle: RunningStyle = 1;
  let highestScore = -Infinity;

  for (const s of styles) {
    const aptIndex = s === 1 ? 6 : s === 2 ? 7 : s === 3 ? 8 : 9;
    const grade = (character.aptitude?.[aptIndex] || "G").toUpperCase();
    const aptScore = APTITUDE_GRADE_SCORE[grade] ?? 0;

    let kitScore = 0;

    // Unique skill (heaviest weight)
    if (character.uniqueSkillId) {
      const res = evaluateSkillActivation(character.uniqueSkillId, course, s, raceParams);
      if (res.activates) kitScore += 35;
    }

    // Awakening Lv 3 & 5 Gold Skills
    if (character.awakeningSkills?.[1]) {
      const res = evaluateSkillActivation(character.awakeningSkills[1], course, s, raceParams);
      if (res.activates) kitScore += 20;
    }
    if (character.awakeningSkills?.[3]) {
      const res = evaluateSkillActivation(character.awakeningSkills[3], course, s, raceParams);
      if (res.activates) kitScore += 20;
    }

    // Evolved skills
    for (const ev of evolutions) {
      const res = evaluateSkillActivation(ev.skillId, course, s, raceParams);
      if (res.activates) kitScore += 15;
    }

    // Awakening Lv 2 & 4 White Skills
    if (character.awakeningSkills?.[0]) {
      const res = evaluateSkillActivation(character.awakeningSkills[0], course, s, raceParams);
      if (res.activates) kitScore += 8;
    }
    if (character.awakeningSkills?.[2]) {
      const res = evaluateSkillActivation(character.awakeningSkills[2], course, s, raceParams);
      if (res.activates) kitScore += 8;
    }

    // Innate Skills
    for (const sid of character.innateSkills || []) {
      const res = evaluateSkillActivation(sid, course, s, raceParams);
      if (res.activates) kitScore += 5;
    }

    // Event Skills
    for (const sid of character.eventSkills || []) {
      const res = evaluateSkillActivation(sid, course, s, raceParams);
      if (res.activates) kitScore += 3;
    }

    const totalScore = aptScore + kitScore;
    if (totalScore > highestScore) {
      highestScore = totalScore;
      bestStyle = s;
    }
  }

  return bestStyle;
}
