import type { RunningStyle } from "../deck/types";
import type { SkillDetailInput } from "../evaluator/types";
import { isInheritedSkillIdPattern } from "../mechanics/wit-limit-break";
import type { Course, RaceParameters } from "../skill-engine/types";
import { tierForScore } from "../skill-rating/policy";
import { scoreSkill, type CallerZone } from "./score";
import type { RaceImpactProfile } from "./types";

/**
 * Letter grades from the Rankings engine's Bashin.
 *
 * "own": gold, unique and evolved skills an Uma has herself. "inherited": inherited uniques and white skills. The two are
 * graded apart because a typical inherited skill gains a quarter of what an own skill does (0.3 vs 1.2 Bashin): on one
 * scale every inherited skill would be D or F. A grade therefore compares a skill with others of its class.
 */
export type GradeScale = "own" | "inherited";
export type GradeTier = "S" | "A" | "B" | "C" | "D" | "F";

export interface BashinGrade { score: number; tier: GradeTier; stars: 1 | 2 | 3 | 4 | 5 }

/**
 * Lowest Bashin of S, A, B, C, D on a 2000 m course. Gains grow in proportion to race length (effects last longer), so the
 * cut-offs scale with it. Set on 2026-12-22 from every skill that fires on 8 turf courses (1200-3200 m) in 4 styles, to
 * give own skills about S 13%, A 18%, B 27%, C 24%, D 13% at every distance. A product choice, not a game rule.
 */
const CUTOFFS_2000M: Record<GradeScale, readonly [number, number, number, number, number]> = {
  own: [1.9, 1.45, 1.05, 0.7, 0.2],
  inherited: [0.65, 0.47, 0.3, 0.17, 0.05],
};
const TIERS: readonly [GradeTier, 1 | 2 | 3 | 4 | 5][] = [["S", 5], ["A", 4], ["B", 3], ["C", 2], ["D", 1]];
/** Points at each cut-off: the rating engine's tier lines (skill-rating/policy.ts), so both kinds of grade sort together. */
const POINTS = [120, 90, 65, 40, 20] as const;

export function gradeBashin(bashin: number, courseLength: number, scale: GradeScale): BashinGrade {
  const gain = Math.max(0, bashin);
  const cutoffs = CUTOFFS_2000M[scale].map((cutoff) => (cutoff * courseLength) / 2_000);
  const index = cutoffs.findIndex((cutoff) => gain >= cutoff - 1e-9);
  const lowerAt = index < 0 ? 0 : cutoffs[index], lowerPoints = index < 0 ? 0 : POINTS[index];
  const upper = index < 0 ? cutoffs.length - 1 : index - 1;
  // Linear between cut-offs; above S the points keep growing in proportion to the gain.
  const score = index === 0
    ? (POINTS[0] * gain) / cutoffs[0]
    : lowerPoints + ((POINTS[upper] - lowerPoints) * (gain - lowerAt)) / (cutoffs[upper] - lowerAt);
  const [tier, stars] = index < 0 ? (["F", 1] as const) : TIERS[index];
  return { score: Math.round(score * 10) / 10, tier, stars };
}

/**
 * Healing on a speed skill: a small bonus (5.5% HP = 11 points, under half a grade), and none up to 2000 m, where healing-only
 * skills earn nothing either. A product choice: skills are picked for their race gain, so healing mostly breaks ties.
 */
const HEALING_POINTS_PER_HP_PERCENT = 2;
const HEALING_MIN_LENGTH = 2_000;

function withHealing(grade: BashinGrade, hpPercent: number | null, courseLength: number): BashinGrade & { recoveryPoints?: number } {
  if (!hpPercent || hpPercent <= 0 || courseLength <= HEALING_MIN_LENGTH) return grade;
  const recoveryPoints = Math.round(hpPercent * HEALING_POINTS_PER_HP_PERCENT * 10) / 10;
  const score = Math.round((grade.score + recoveryPoints) * 10) / 10;
  return { score, ...tierForScore(score), recoveryPoints };
}

export interface RaceGrade extends BashinGrade {
  /** The graded skill (the inherited version in parent mode). */
  skillId: number;
  bashin: number;
  scale: GradeScale;
  fires: boolean;
  style: RunningStyle;
  /** The caller gave no style: `style` is the best of the four. */
  bestOfStyles: boolean;
  /** HP (%) the skill also restores (or costs, negative). Never part of the Bashin. */
  recoveryHpPercent: number | null;
  /** Points for the healing, included in score / tier / stars; absent when it earns none. HP costs are only reported. */
  recoveryPoints?: number;
  /** Includes Zenkai Spurt effects, which are not checked against recorded races. */
  provisional: boolean;
}

export interface RaceGradeInput {
  skill: SkillDetailInput; course: Course; style: RunningStyle | null | undefined; racerCount: number;
  raceParams?: Partial<RaceParameters>; profile: RaceImpactProfile; uniqueLevel?: number; zones?: ReadonlyArray<CallerZone>;
  /** See ScoreSkillInput.maxRandomSamples. */
  maxRandomSamples?: number;
}

// The parent picker and Recommended grade the same few hundred skills again for every slot and tab (~3 ms each).
// Keyed by content, not object identity: Web Workers receive fresh copies of the same skills with each message.
const GRADE_CACHE_LIMIT = 4_000;
const gradeCache = new Map<string, RaceGrade | null>();
const courseKeys = new WeakMap<Course, string>();

function gradeKey({ skill, course, style, racerCount, raceParams, profile, uniqueLevel, zones, maxRandomSamples }: RaceGradeInput): string {
  let courseKey = courseKeys.get(course);
  if (!courseKey) courseKeys.set(course, (courseKey = JSON.stringify(course)));
  const zoneKey = zones?.map((z) => `${z.isRandom ? 1 : 0}:${Array.from(z.regions, (r) => `${r.start}-${r.end}`).join(",")}`) ?? null;
  return `${JSON.stringify([skill.id, skill.rarity, skill.conditionGroups, style ?? null, racerCount, raceParams ?? null, profile, uniqueLevel ?? 1, zoneKey, maxRandomSamples ?? null])}${courseKey}`;
}

/** gradeSkillByRace, remembered per skill, course, style, conditions and stat profile. */
export function cachedRaceGrade(input: RaceGradeInput): RaceGrade | null {
  const key = gradeKey(input);
  const hit = gradeCache.get(key);
  if (hit !== undefined) return hit;
  const grade = gradeSkillByRace(input);
  gradeCache.set(key, grade);
  if (gradeCache.size > GRADE_CACHE_LIMIT) gradeCache.delete(gradeCache.keys().next().value!);
  return grade;
}

/**
 * Grades a speed, acceleration or running-stat skill by its Rankings Bashin. null when the Rankings engine cannot value
 * the skill (healing, stamina, debuffs, utility) or cannot read one of its conditions: use the rating engine then.
 */
export function gradeSkillByRace(input: RaceGradeInput): RaceGrade | null {
  const { skill, course, racerCount, profile, uniqueLevel, zones, maxRandomSamples } = input;
  const scale: GradeScale = isInheritedSkillIdPattern(skill.id) || skill.rarity === 1 ? "inherited" : "own";
  let best: RaceGrade | null = null;
  for (const style of input.style ? [input.style] : ([1, 2, 3, 4] as RunningStyle[])) {
    let score;
    try {
      score = scoreSkill({ skill, course, raceParams: input.raceParams ?? {}, style, racerCount, profile, uniqueLevel, zones: input.style ? zones : undefined, maxRandomSamples });
    } catch {
      return null;
    }
    if (score.physicsStatus !== "modeled" && score.physicsStatus !== "provisional") return null;
    if (best && score.expectedBashin <= best.bashin) continue;
    best = {
      ...withHealing(gradeBashin(score.expectedBashin, course.length, scale), score.recoveryHpPercent, course.length), skillId: skill.id, bashin: score.expectedBashin, scale, style, bestOfStyles: !input.style,
      fires: score.groupIndex != null, recoveryHpPercent: score.recoveryHpPercent, provisional: score.physicsStatus === "provisional",
    };
  }
  return best;
}
