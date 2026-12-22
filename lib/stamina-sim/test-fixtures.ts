import type { Course } from "../skill-engine/types";
import { emptyGreens, type StaminaInput } from "./types";

/** Kyoto 2200 m turf (course 10808). Stamina / max HP do not depend on stat thresholds, so a literal course is exact. */
export const kyoto2200: Course = {
  id: 10808, length: 2200, terrain: 1, turn: 1, distance: 3, inout: 1,
  corners: [], straights: [], slopes: [], statThresholds: [],
};

export const defaults: StaminaInput = {
  stats: { speed: 1200, stamina: 1200, power: 1200, guts: 1200, wisdom: 1200 },
  style: 3,
  aptitude: { ground: "A", distance: "A", style: "A" },
  motivation: "normal",
  greens: emptyGreens(),
  recovery: [0, 0, 0, 0, 0, 0, 0],
  hpLoss: [0, 0, 0, 0, 0, 0],
  toggles: { dueling: false, spotStruggle: false, kakari: false },
  groundCondition: 2,
};

/**
 * Processor time `work` uses, in ms. Speed budgets use this instead of elapsed time, which also counts the time spent
 * waiting for other programs: on a busy machine 0.4 s of simulation took 3 s and failed a 1 s budget.
 */
export function cpuMs(work: () => void): number {
  const start = process.cpuUsage();
  work();
  const used = process.cpuUsage(start);
  return (used.user + used.system) / 1000;
}
