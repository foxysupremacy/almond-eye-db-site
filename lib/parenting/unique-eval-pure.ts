import type { SkillDetail } from "../data/types";
import type { RunningStyle } from "../deck/types";
import {
  evaluateSkillForTrack,
  type EvaluatorZoneInput,
  type SkillEvaluationResult,
} from "../evaluator";
import { classifyEffect } from "../evaluator/effects";
import type { Course, RaceParameters } from "../skill-engine/types";
import { computeAllZones, horseForStrategy } from "../skill-engine/zones";
import type { LegacyUniqueEval } from "./types";

const TRAP_BADGE_CLASS =
  "bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border-red-400/50";

const FIRST_PLACE_INSURANCE_IDS = new Set([100201, 102001, 110201, 900201, 910201]);

export function isFirstPlaceInsuranceSkillId(skillId: number): boolean {
  return FIRST_PLACE_INSURANCE_IDS.has(skillId);
}

export function runningStyleToNum(
  style: RunningStyle | number | string | null | undefined,
): RunningStyle | undefined {
  if (typeof style === "number") {
    if (style >= 1 && style <= 5) return style as RunningStyle;
    return undefined;
  }
  if (!style) return undefined;
  const s = String(style).toLowerCase();
  if (s.includes("great escape") || s.includes("oonige") || s === "5") return 5;
  if (s.includes("runner") || s.includes("nige") || s === "1") return 1;
  if (s.includes("leader") || s.includes("senkou") || s === "2") return 2;
  if (s.includes("betweener") || s.includes("sashi") || s === "3") return 3;
  if (s.includes("chaser") || s.includes("oikomi") || s === "4") return 4;
  return undefined;
}

export function computeZonesForSkill(
  rawSkill: SkillDetail,
  course: Course,
  styleNum?: RunningStyle,
  raceParams?: Partial<RaceParameters>,
): EvaluatorZoneInput[] {
  const params: RaceParameters = {
    skillId: String(rawSkill.id),
    numUmas: raceParams?.numUmas ?? 9,
    ...raceParams,
  };
  try {
    const computed = computeAllZones(
      course,
      rawSkill.conditionGroups || [],
      styleNum ? horseForStrategy(styleNum) : undefined,
      params,
    );
    return computed.map((c) => ({
      regions: c.regions.map((r) => ({ start: r.start, end: r.end })),
      isRandom: c.isRandom,
      earliestFire: c.earliestFire,
    }));
  } catch {
    return [];
  }
}

/** Parent eligibility is independent of tier: one individual, usable effect must meet its floor. */
export function hasMinimumParentSkillEffect(
  skill: SkillDetail | null | undefined,
  course?: Course | null,
  runningStyle?: RunningStyle | number | string | null,
): boolean {
  if (!skill) return false;
  const strongGroups = skill.conditionGroups.map((group) =>
    group.effects.some((effect) => {
      const value = effect.value;
      if (value == null || !Number.isFinite(value)) return false;
      switch (classifyEffect(effect)) {
        case "target_speed":
        case "current_speed":
        case "acceleration":
        case "zenkai_acceleration":
          return value >= 1000;
        case "heal":
          return value >= 150;
        default:
          return false;
      }
    }),
  );
  if (!strongGroups.some(Boolean)) return false;
  if (!course) return true;

  const styleNum = runningStyleToNum(runningStyle);
  const styles: RunningStyle[] = styleNum ? [styleNum] : [1, 2, 3, 4];
  return styles.some((style) => {
    try {
      const zones = computeAllZones(course, skill.conditionGroups, horseForStrategy(style), {
        skillId: String(skill.id),
        numUmas: 9,
      });
      return skill.conditionGroups.some((group, index) => {
        if (!strongGroups[index] || !zones[index]?.regions.length) return false;
        const result = evaluateSkillForTrack(
          { ...skill, conditionGroups: [group] },
          course,
          style,
          9,
          true,
          [zones[index]],
          undefined,
          { skipTriggerEvaluations: true, skipRaceImpact: true },
        );
        const trapped = result.specialEffects.some(
          (effect) => effect.id === "style_mismatch" || effect.id === "rank_mismatch",
        );
        if (!trapped) return true;
        if (style === 2 && isFirstPlaceInsuranceSkillId(skill.id)) {
          const runnerZones = computeAllZones(course, skill.conditionGroups, horseForStrategy(1), {
            skillId: String(skill.id),
            numUmas: 9,
          });
          return (
            evaluateSkillForTrack(
              { ...skill, conditionGroups: [group] },
              course,
              1,
              9,
              true,
              [runnerZones[index]],
              undefined,
              { skipTriggerEvaluations: true, skipRaceImpact: true },
            ).category === "fastest_accel"
          );
        }
        return false;
      });
    } catch {
      return false;
    }
  });
}

function mapEvalResult(
  evalResult: SkillEvaluationResult,
  rawSkill: SkillDetail,
  course: Course,
  skillName: string,
): LegacyUniqueEval {
  let tier =
    evalResult.tier === "S" &&
    (evalResult.category === "fastest_accel" || evalResult.category === "carry_over")
      ? "S+"
      : (evalResult.tier as LegacyUniqueEval["tier"]);

  switch (evalResult.category) {
    case "fastest_accel":
    case "carry_over":
      tier = "S+";
      break;
    case "current_speed":
      tier = "S";
      break;
    case "mid_speed":
    case "late_speed":
      tier = "A";
      break;
    case "position_accel":
      tier = "B";
      break;
    case "recovery":
      tier = course && course.length < 2400 ? "D" : "A";
      break;
    case "delayed_accel":
      tier = "C";
      break;
    case "dead_accel":
    case "invalid":
      tier = "F";
      break;
    default:
      break;
  }

  const isHybrid =
    rawSkill?.conditionGroups &&
    rawSkill.conditionGroups.length >= 2 &&
    rawSkill.conditionGroups.some(
      (group) =>
        ((group.condition ?? "").includes("distance_rate") ||
          (group.condition ?? "").includes("phase==1") ||
          (group.condition ?? "").includes("phase_random==1")) &&
        (group.effects || []).some(
          (effect) => effect.type === 27 || effect.type === 21 || effect.type === 22,
        ),
    ) &&
    evalResult.category === "fastest_accel";

  if (isHybrid) tier = "S+";

  return {
    category: evalResult.category,
    tier,
    badge: evalResult.primaryBadge.label,
    badgeClass: evalResult.primaryBadge.badgeClass,
    explanation: evalResult.verdictSummary,
    score: evalResult.score,
    skillName,
  };
}

/** Pure evaluator operating directly on a `SkillDetail` slice (registry-free). */
export function evaluateUniqueSkillFromSkill(
  rawSkill: SkillDetail | undefined,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | string | null | undefined,
  options?: { isFirstPlaceInsurance?: boolean },
): LegacyUniqueEval {
  if (!rawSkill) {
    return {
      category: "other",
      tier: "C",
      badge: "Unique",
      badgeClass: "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400",
      explanation: "Unique skill data not found",
    };
  }

  const skillName = rawSkill.nameEn || rawSkill.nameJp || "Unique";
  if (!course) {
    return {
      category: "other",
      tier: "B",
      badge: "Unique",
      badgeClass: "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300",
      explanation: "Select a track to evaluate exact 2/3 spurt line timing",
      skillName,
    };
  }

  const styleNum = runningStyleToNum(runningStyle);
  const isAnki = options?.isFirstPlaceInsurance ?? isFirstPlaceInsuranceSkillId(rawSkill.id);
  if (isAnki && styleNum === 2) {
    const runnerEval = evaluateSkillForTrack(
      rawSkill,
      course,
      1,
      9,
      true,
      computeZonesForSkill(rawSkill, course, 1),
      undefined,
      { skipRaceImpact: true },
    );
    if (runnerEval.category === "fastest_accel") {
      return {
        category: "fastest_accel",
        tier: "S",
        badge: "1st-Place Insurance",
        badgeClass:
          "bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-400/50 font-semibold",
        explanation:
          "🎯 Lucky Senkou Sub-Win Condition (幸運な先行): Fires immediately at 2/3 line if Leader pulls ahead to 1st place entering late corner!",
        skillName,
      };
    }
  }

  if (styleNum) {
    const evalResult = evaluateSkillForTrack(
      rawSkill,
      course,
      styleNum,
      9,
      true,
      computeZonesForSkill(rawSkill, course, styleNum),
      undefined,
      { skipRaceImpact: true },
    );

    if (evalResult.category !== "invalid") {
      const trap = evalResult.specialEffects.find(
        (e) => e.id === "style_mismatch" || e.id === "rank_mismatch",
      );
      if (trap) {
        return {
          category: trap.id === "style_mismatch" ? "style_invalid" : "rank_invalid",
          tier: "F",
          badge: trap.badge,
          badgeClass: TRAP_BADGE_CLASS,
          explanation: `${trap.title}. ${trap.description}`,
          skillName,
        };
      }
    }

    return mapEvalResult(evalResult, rawSkill, course, skillName);
  }

  let best: SkillEvaluationResult | null = null;
  for (const style of [1, 2, 3, 4] as RunningStyle[]) {
    const result = evaluateSkillForTrack(
      rawSkill,
      course,
      style,
      9,
      true,
      computeZonesForSkill(rawSkill, course, style),
      undefined,
      { skipRaceImpact: true },
    );
    if (!best || result.score > best.score) best = result;
  }

  return mapEvalResult(best!, rawSkill, course, skillName);
}
