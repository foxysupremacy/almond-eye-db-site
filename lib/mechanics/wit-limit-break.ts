/**
 * Wit Limit Break (mechanics doc §Wiz Limit Break Buff), shared by the skill-rating engine and the Rankings engine.
 * Pure and registry-free, so Web Workers can use it.
 */

/** Rarity 2-6 (gold, unique, evolved). Inherited skills are excluded separately, whatever their rarity. */
export function witLimitBreakEligible(rarity: number | undefined): boolean {
  return rarity != null && rarity >= 2 && rarity <= 6;
}

/**
 * Inherited uniques (900xxx-9xxxxx) and evolved succession uniques (9xxxxxxx) by id. Used where the registry is not
 * available; newer-mechanics.test.ts checks it against the registry for every skill.
 */
export function isInheritedSkillIdPattern(skillId: number): boolean {
  return (skillId >= 900_000 && skillId < 1_000_000) || (skillId >= 90_000_000 && skillId < 100_000_000);
}

/**
 * The multiplier of the first threshold strictly greater than EffectiveWiz − 1200
 * (+0.02 per 20 to 0.20, +0.06 per 20 to 0.80, +0.01 per 20 to 1.00, then +0.01 per 100 to 1.12).
 */
export function witLimitBreakMultiplier(wisdom: number): number {
  const delta = Math.max(0, wisdom - 1200);
  if (delta === 0) return 0;
  if (delta <= 200) return Math.ceil(delta / 20) * 0.02;
  if (delta <= 400) return 0.2 + Math.ceil((delta - 200) / 20) * 0.06;
  if (delta <= 800) return 0.8 + Math.ceil((delta - 400) / 20) * 0.01;
  return Math.min(1.12, 1 + Math.ceil((delta - 800) / 100) * 0.01);
}

const PHASE_COEFFICIENT: Record<number, readonly number[]> = {
  1: [0.26, 0.23, 0.19, 0.16], 2: [0.21, 0.21, 0.21, 0.21], 3: [0.19, 0.18, 0.23, 0.24], 4: [0.15, 0.17, 0.25, 0.27], 5: [0.26, 0.23, 0.19, 0.16],
};

/** PhaseStrategyCoefficient by race phase 0–3 (the doc's Last Spurt column is phase 3). */
export function witLimitBreakPhaseCoefficient(style: number, phase: number): number {
  return (PHASE_COEFFICIENT[style] ?? PHASE_COEFFICIENT[2])[Math.max(0, Math.min(3, phase))];
}
