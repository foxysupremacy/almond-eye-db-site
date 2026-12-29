import type { Motivation } from "@/lib/race-impact/adjusted-stats";
import type { GreenKey } from "@/lib/stamina-sim";

const LOW_RANKS = ["G", "G+", "F", "F+", "E", "E+", "D", "D+", "C", "C+", "B", "B+", "A", "A+", "S", "S+", "SS", "SS+"] as const;
/** Lowest stat of each LOW_RANKS entry. G covers 1–50, so G+ starts at 51. */
const LOW_RANK_MIN = [1, 51, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1050, 1100, 1150] as const;
const LETTERS = ["G", "F", "E", "D", "C", "B", "A", "S"] as const;

const tiered = (prefix: "U" | "L", step: number, perLetter: number) => {
  const sub = step % perLetter;
  return `${prefix}${LETTERS[Math.floor(step / perLetter)]}${sub || ""}`;
};

/**
 * In-game rank badge of a raw stat. The badge files are numbered 00 (G) … 197 (LD24).
 * Ranges: umamusume.wikiru.jp (育成の基礎知識), read 2026-12-01. master.mdb has no stat-rank table.
 * - U ranks step every 10: UG 1201–1209, UG1 1210–1219 … US9 1990–2000.
 * - L ranks step every 5 from 2001. The source ends at LF24 (2250); later ranks continue the
 *   same step, which puts the 2500 cap exactly on LD24.
 */
export function statRank(value: number): { label: string; src: string } {
  let index: number;
  let label: string;
  if (value > 2000) {
    const step = Math.floor((value - 2001) / 5);
    index = 98 + step;
    label = tiered("L", step, 25);
  } else if (value > 1200) {
    const step = Math.min(79, Math.floor((value - 1200) / 10));
    index = 18 + step;
    label = tiered("U", step, 10);
  } else {
    index = Math.max(0, LOW_RANK_MIN.findLastIndex((min) => value >= min));
    label = LOW_RANKS[index];
  }
  return { label, src: `/assets/statusrank/utx_ico_statusrank_${String(index).padStart(2, "0")}.webp` };
}

/** Game mood badges, 00 (Awful) … 04 (Great). */
export const MOOD_ICONS: Record<Motivation, string> = {
  worst: "/assets/track_conditions/utx_ico_motivation_m_00.webp",
  bad: "/assets/track_conditions/utx_ico_motivation_m_01.webp",
  normal: "/assets/track_conditions/utx_ico_motivation_m_02.webp",
  good: "/assets/track_conditions/utx_ico_motivation_m_03.webp",
  best: "/assets/track_conditions/utx_ico_motivation_m_04.webp",
};

/*
 * Skill icon ids (skill_data.icon_id): the first digits are the effect family and the last digit is
 * the frame (1 white, 2 gold, 6 evolved). Each bucket uses its effect's family. The frame is the
 * lowest rarity that grants the value in master.mdb, ignoring scenario-only skills (icons 10100xx).
 * Audited 2026-12-01.
 */
export const GREEN_ICONS: Record<GreenKey, number> = {
  spd120: 10016, spd100: 10016, spd80: 10011, spd60: 10011, spd40: 10011, spd20: 10011,
  sta80: 10022, sta60: 10021, sta40: 10021,
  pow120: 10036, pow100: 10036, pow80: 10032, pow60: 10031, pow40: 10031, pow20: 10031,
  gut100: 10046, gut80: 10042, gut60: 10041, gut40: 10041,
  wit100: 10056, wit80: 10056, wit60: 10051, wit40: 10051,
};

/** Index-aligned with RECOVERY_BUCKETS. */
export const RECOVERY_ICONS: readonly number[] = [20026, 20022, 20022, 20021, 20021, 20021, 20021];

/**
 * Index-aligned with HP_LOSS_BUCKETS, always in the red debuff family. Debuff skills only exist at
 * 3% (gold), 1% and 0.5% (white). The other values come from a skill's own HP cost, so 4% takes the
 * gold frame of 3%, and 2% and 0.25% take the white one.
 */
export const HP_LOSS_ICONS: readonly number[] = [30052, 30052, 30051, 30051, 30051, 30051];
