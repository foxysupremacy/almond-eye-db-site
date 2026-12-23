import type { SkillDetail } from "@/lib/data/types";
import type { RunningStyle } from "@/lib/deck/types";
import { classifyEffect } from "@/lib/evaluator/effects";
import type { Proficiency } from "@/lib/race-impact/adjusted-stats";
import { resolveConditionGroup } from "@/lib/race-impact/condition-group";
import { passiveStatBonus } from "@/lib/race-impact/trace";
import type { RaceImpactProfile } from "@/lib/race-impact/types";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import {
  emptyGreens,
  GREEN_BUCKETS,
  HP_LOSS_BUCKETS,
  RECOVERY_BUCKETS,
  type GreenKey,
  type StaminaInput,
} from "@/lib/stamina-sim";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { MAX_SKILL_COUNT, STYLES } from "../model/stamina-prefs";

const APTITUDE_GRADES: readonly Proficiency[] = ["G", "F", "E", "D", "C", "B", "A", "S"];

function clampStat(val: number | undefined, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(1, Math.min(2500, Math.round(val)));
}

function clampCount(n: number): number {
  return Math.max(0, Math.min(MAX_SKILL_COUNT, n));
}

function toProficiency(value: number | undefined): Proficiency {
  if (!value || value < 1) return "G";
  return APTITUDE_GRADES[Math.min(Math.round(value), 8) - 1] ?? "G";
}

function nearestGreenKey(stat: keyof typeof GREEN_BUCKETS[GreenKey] | "speed" | "stamina" | "power" | "guts" | "wisdom", value: number): GreenKey | null {
  if (value <= 0) return null;
  let bestKey: GreenKey | null = null;
  let bestDiff = Infinity;
  for (const [key, [bucketStat, bonus]] of Object.entries(GREEN_BUCKETS) as [GreenKey, readonly [string, number]][]) {
    if (bucketStat !== stat) continue;
    const diff = Math.abs(bonus - value);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey;
}

function nearestRecoveryIndex(pct: number): number {
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < RECOVERY_BUCKETS.length; i++) {
    const diff = Math.abs(RECOVERY_BUCKETS[i] - pct);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function collectSkillBuckets(
  skillIds: readonly number[],
  skillsById: ReadonlyMap<number, SkillDetail>,
  course: Course | null,
  raceParams: Partial<RaceParameters>,
  style: RunningStyle,
): {
  greens: Record<GreenKey, number>;
  recovery: number[];
  greenCount: number;
  recoveryCount: number;
} {
  const greens = emptyGreens();
  const recovery = RECOVERY_BUCKETS.map(() => 0);
  let greenCount = 0;
  let recoveryCount = 0;

  for (const id of skillIds) {
    const skill = skillsById.get(id);
    if (!skill) continue;

    const resolved = course ? resolveConditionGroup(skill, course, raceParams, style) : null;
    const group = resolved?.group ?? skill.conditionGroups?.[0];
    if (!group) continue;

    // 1. Passive green stat bonuses (duration -1, ability types 1..5)
    const passive = passiveStatBonus(group);
    if (passive) {
      let counted = false;
      for (const stat of ["speed", "stamina", "power", "guts", "wisdom"] as const) {
        const val = passive[stat];
        if (val > 0) {
          const key = nearestGreenKey(stat, val);
          if (key) {
            greens[key] = clampCount(greens[key] + 1);
            counted = true;
          }
        }
      }
      if (counted) greenCount++;
    }

    // 2. Recovery skills (effect type 9, target self/allies)
    const groups = resolved ? resolved.triggers.map((t) => t.group) : [group];
    for (const g of groups) {
      let healTotal = 0;
      for (const eff of g.effects ?? []) {
        if (classifyEffect(eff) === "heal") {
          healTotal += eff.value ?? 0;
        }
      }
      if (healTotal > 0) {
        const idx = nearestRecoveryIndex(healTotal / 100);
        recovery[idx] = clampCount(recovery[idx] + 1);
        recoveryCount++;
      }
    }
  }

  return { greens, recovery, greenCount, recoveryCount };
}

export interface StaminaAutofillResult {
  input: StaminaInput;
  summary: string;
}

export function autofillStaminaFromDeck(params: {
  mainSkillIds: readonly number[];
  skillsById: ReadonlyMap<number, SkillDetail>;
  course: Course | null;
  raceParams: Partial<RaceParameters>;
  runningStyle: RunningStyle | null;
  raceImpactProfile: RaceImpactProfile;
  currentInput: StaminaInput;
}): StaminaAutofillResult {
  const style: RunningStyle =
    params.runningStyle && STYLES.includes(params.runningStyle)
      ? params.runningStyle
      : params.currentInput.style;

  const { greens, recovery, greenCount, recoveryCount } = collectSkillBuckets(
    params.mainSkillIds,
    params.skillsById,
    params.course,
    params.raceParams,
    style,
  );

  const ref = params.raceImpactProfile.stats;
  const input: StaminaInput = {
    ...params.currentInput,
    stats: {
      speed: clampStat(ref.speed, params.currentInput.stats.speed),
      stamina: clampStat(ref.stamina, params.currentInput.stats.stamina),
      power: clampStat(ref.power, params.currentInput.stats.power),
      guts: clampStat(ref.guts, params.currentInput.stats.guts),
      wisdom: clampStat(ref.wisdom, params.currentInput.stats.wisdom),
    },
    style,
    greens,
    recovery,
    hpLoss: HP_LOSS_BUCKETS.map(() => 0),
  };

  return {
    input,
    summary: `Filled from Active Deck · ${recoveryCount} recovery, ${greenCount} green`,
  };
}

export function autofillStaminaFromVeteran(params: {
  veteran: KyumaruVeteranItem;
  skillsById: ReadonlyMap<number, SkillDetail>;
  course: Course | null;
  raceParams: Partial<RaceParameters>;
  currentInput: StaminaInput;
  fallbackName?: string;
}): StaminaAutofillResult {
  const vet = params.veteran;
  const vetStyle =
    typeof vet.running_style === "number" && STYLES.includes(vet.running_style as RunningStyle)
      ? (vet.running_style as RunningStyle)
      : params.currentInput.style;

  const groundApt: Proficiency =
    params.course?.terrain === 2
      ? toProficiency(vet.proper_ground_dirt)
      : toProficiency(vet.proper_ground_turf);

  const distApt: Proficiency =
    params.course?.distance === 1
      ? toProficiency(vet.proper_distance_short)
      : params.course?.distance === 2
        ? toProficiency(vet.proper_distance_mile)
        : params.course?.distance === 4
          ? toProficiency(vet.proper_distance_long)
          : toProficiency(vet.proper_distance_middle);

  const styleApt: Proficiency =
    vetStyle === 1 || vetStyle === 5
      ? toProficiency(vet.proper_running_style_nige)
      : vetStyle === 2
        ? toProficiency(vet.proper_running_style_senko)
        : vetStyle === 3
          ? toProficiency(vet.proper_running_style_sashi)
          : toProficiency(vet.proper_running_style_oikomi);

  const skillIds = (vet.skill_array ?? []).map((s) => s.skill_id);
  const { greens, recovery, greenCount, recoveryCount } = collectSkillBuckets(
    skillIds,
    params.skillsById,
    params.course,
    params.raceParams,
    vetStyle,
  );

  const input: StaminaInput = {
    ...params.currentInput,
    stats: {
      speed: clampStat(vet.speed, params.currentInput.stats.speed),
      stamina: clampStat(vet.stamina, params.currentInput.stats.stamina),
      power: clampStat(vet.power, params.currentInput.stats.power),
      guts: clampStat(vet.guts, params.currentInput.stats.guts),
      wisdom: clampStat(vet.wiz, params.currentInput.stats.wisdom),
    },
    style: vetStyle,
    aptitude: {
      ground: groundApt,
      distance: distApt,
      style: styleApt,
    },
    greens,
    recovery,
    hpLoss: HP_LOSS_BUCKETS.map(() => 0),
  };

  const label = params.fallbackName || vet.name || `Veteran #${vet.card_id}`;
  return {
    input,
    summary: `Filled from ${label} · ${recoveryCount} recovery, ${greenCount} green`,
  };
}
