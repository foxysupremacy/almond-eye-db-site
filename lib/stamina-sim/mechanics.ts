import { baseStats, type StatBlock } from "../race-impact/adjusted-stats";
import { baseAccelAt, hpConsumptionPerSecond, slopeAt } from "../race-impact/trace";
import type { RunningStyle } from "../deck/types";
import { GENERIC_FIELD, type GenericField } from "./field";
import { lastSpurtSpeedMax, type SpurtPlan } from "./spurt";
import { ACCEL_PHASE_COEFFICIENT, clampRaw, type RaceContext } from "./stats";
import { GREEN_BUCKETS, type Rng, type StaminaInput } from "./types";

/*
 * "Doc §X" in lib/stamina-sim cites the section of that name in docs/references/Uma Musume Race Mechanics
 * (ebiten0533).md (local copy, not committed), the rewrite of KuromiAK's doc. Section names match the older
 * docs/references/Uma Musume Race Mechanics.md, which stays as the earlier reference.
 */

/** What the frame stepper shows the mechanics each frame (speed is the speed entering the frame). */
export interface FrameView { t: number; meter: number; hp: number; speed: number; section: number; phase: number; spurtPlan: SpurtPlan | null }
/**
 * Per-frame modifiers: target = min(base x mul + add, targetCap) + zenkaiAdd; acceleration + accelAdd; HP burn x hpMul;
 * hpLoss HP deducted once on this frame. targetCap is Infinity unless Zenkai Spurt is running.
 */
export interface MechanicsMods {
  targetSpeedMul: number; targetSpeedAdd: number; accelAdd: number; hpMul: number; hpLoss: number;
  zenkaiAdd: number; targetCap: number;
}

/** Position-keep modes (doc §Position Keeping). */
const Pk = { Normal: 0, SpeedUp: 1, Overtake: 2, PaceUp: 3, PaceDown: 4 } as const;
type Pk = (typeof Pk)[keyof typeof Pk];

export interface MechanicsState {
  ctx: RaceContext;
  field: GenericField;
  style: RunningStyle;
  /** Kakari toggle: the single gate for the rushed roll. */
  kakariEnabled: boolean;
  /** Section (2..9) the uma becomes rushed in; 0 = not rushed this run. */
  rushSection: number;
  rushed: boolean;
  rushDone: boolean;
  rushStart: number;
  rushNextSnap: number;
  /** Mode forced while rushed (doc §Rushed: AI strategy change, wit rolls auto-pass). */
  rushMode: Pk;
  pkMode: Pk;
  pkStartMeter: number;
  /** Metres the field still has to close before the mode's exit condition holds (Infinity while rushed). */
  pkGap: number;
  pkNextCheck: number;
  pkWitChance: number;
  /** Compete before spurt: active until, next check, and the active effect. */
  compUntil: number;
  compNextCheck: number;
  compAdd: number;
  compHp: number;
  secUntil: number;
  secNextCheck: number;
  secAdd: number;
  secHp: number;
  keepRatio: number;
  keepChance: number;
  keepNextCheck: number;
  staminaKeep: boolean;
  enteredStaminaKeep: boolean;
  /** Stamina Limit Break target-speed buff (0 = none) and whether it is on. */
  slbBuff: number;
  slbActive: boolean;
  zenkaiEnabled: boolean;
  /** Raw (on-screen) speed: the Zenkai gate and its 30 − F target cap. */
  rawSpeed: number;
  /** Growth of the Zenkai addition (m/s per second) on flat or downhill ground, and uphill. */
  zenkaiAccel: number;
  zenkaiAccelUphill: number;
  zenkaiActive: boolean;
  zenkaiSpent: boolean;
  zenkaiBonus: number;
  /** Spot struggle (toggle + front runner / oonige): partner rolled once per run, once per race, ends at section 9. */
  ssEnabled: boolean;
  ssPartner: boolean;
  ssActive: boolean;
  ssDone: boolean;
  ssUntil: number;
  /** Dueling (toggle): partner rolled once per run; the 2 s proximity clock starts on entering the final straight. */
  dueEnabled: boolean;
  duePartner: boolean;
  dueActive: boolean;
  dueEntryT: number;
  /** Field roll: no Front Runner in the race (Pace Chasers never pace down). */
  noFrontRunner: boolean;
  /** Conserve Power: PowerStat, stored power, paused until, ActivityCoefficient, and the release window. */
  consPower: number;
  conserved: number;
  consPausedUntil: number;
  activity: number;
  releaseDone: boolean;
  releaseStart: number;
  releaseUntil: number;
  releaseAccelV: number;
  lastT: number;
  /** Precomputed per run so a check allocates nothing. */
  pre: {
    compAdd: number; compAddSolo: number; compHpFar: number; compHpNear: number; compFarChance: number;
    secAdd: number; secAddSolo: number; secHp: number; secChance: number;
    keepWizFactor: number;
    ssAdd: number; ssDuration: number; dueAdd: number; dueAccel: number;
  };
  out: MechanicsMods;
}

const EPS = 1e-9;
const isFront = (style: RunningStyle) => style === 1 || style === 5;

/** Doc §Rushed: (6.5 / log10(0.1 x Wiz + 1))^2 %, rounded up to a whole % (integer RNG). */
export function rushedChance(wiz: number): number {
  const pct = (6.5 / Math.log10(0.1 * wiz + 1)) ** 2;
  return Math.min(1, Math.ceil(pct - 1e-9) / 100);
}

/** Doc §Speed up / Overtake mode: 20 x log10(Wiz x 0.1) %; §Pace up mode: 15 x log10(Wiz x 0.1) %. */
export function positionKeepWitChance(style: RunningStyle, wiz: number): number {
  const pct = (isFront(style) ? 20 : 15) * Math.log10(wiz * 0.1);
  return Math.min(1, Math.max(0, pct / 100));
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Doc §Stamina Keep: notice chance 30 x log10(Wiz) % (90% at 1000 Wiz). */
export function staminaKeepChance(wiz: number): number {
  return clamp01((30 * Math.log10(Math.max(1, wiz))) / 100);
}

/**
 * Doc §Stamina Keep RequiredHP: mid-race distance to the late-race start at BaseSpeed (its HP per second), plus the
 * distance from max(meter, late start) to the goal at LastSpurtSpeed_Max with the late-race guts modifier. Unlike the
 * last-spurt estimate the final 60 m is counted. LastSpurtSpeed_Max uses uncapped Speed, so Zenkai's J is included.
 */
export function staminaKeepRequiredHp(ctx: RaceContext, meter: number): number {
  const lateStart = ctx.phases[1];
  const base = ctx.baseSpeed;
  const vMax = lastSpurtSpeedMax(ctx);
  const mid = (Math.max(0, lateStart - meter) / base) * hpConsumptionPerSecond(base, base, ctx.hpGroundCoef, false, ctx.stats.guts);
  const late = (Math.max(0, ctx.courseLength - Math.max(meter, lateStart)) / vMax)
    * hpConsumptionPerSecond(vMax, base, ctx.hpGroundCoef, true, ctx.stats.guts);
  return mid + late;
}

/** Doc §Compete Before Spurt: far chance pf = clamp(8 x log10(Wiz)^2, 0, 100) %. */
export function competeFarChance(wiz: number): number {
  return clamp01((8 * Math.log10(Math.max(1, wiz)) ** 2) / 100);
}

/**
 * Doc §Compete Before Spurt: near chance pn = min(sqrt(150 x (n + 2 ns) / NumRunners) x log10(Guts), 100) %, 0 with
 * nobody near; n umas between 10 m ahead and 5 m behind, ns of them on the same strategy.
 */
export function competeNearChance(n: number, ns: number, racers: number, guts: number): number {
  if (n <= 0) return 0;
  return clamp01((Math.sqrt((150 * (n + 2 * ns)) / racers) * Math.log10(Math.max(1, guts))) / 100);
}

/** Doc §Secure Lead: activation chance 20 x log10(Wiz) % (60% at 1000 Wiz). */
export function secureLeadChance(wiz: number): number {
  return clamp01((20 * Math.log10(Math.max(1, wiz))) / 100);
}

/** Doc §Compete Before Spurt / §Secure Lead: stamina consumption course distance coefficient. */
function competitionDistanceCoef(L: number): number {
  return L < 1401 ? 0.3 : L < 1801 ? 0.3 : L < 2101 ? 0.5 : L < 2201 ? 0.8 : L < 2401 ? 1.0 : L < 2601 ? 1.1 : 1.2;
}

/** Doc §Compete Before Spurt, by style (1 Nige, 2 Senkou, 3 Sashi, 4 Oikomi, 5 Oonige). */
const COMPETE_SPEED_COEF: Record<RunningStyle, number> = { 1: 0.8, 2: 1, 3: 1, 4: 1, 5: 0.2 };
const COMPETE_STAMINA_COEF: Record<RunningStyle, number> = { 1: 1.2, 2: 1, 3: 1, 4: 1, 5: 1.5 };
/** Doc §Compete Before Spurt minority bonus (nobody within ±10 m, or under 20% of them on the same strategy). */
const COMPETE_SOLO_BONUS: Record<RunningStyle, number> = { 1: 1.1, 2: 1, 3: 1, 4: 1, 5: 2 };
/** Doc §Compete Before Spurt: NearFactor 1.5 when triggered by the near check, 1.0 by the far check. */
const COMPETE_NEAR_FACTOR = 1.5;
/** Doc §Compete Before Spurt minority bonus: MinorBonusPerThreshold. */
const MINORITY_SHARE = 0.2;

/**
 * Doc §Compete Before Spurt: TargetSpeedIncrease = ((Power/1500)^0.5 x 2 + (Guts/3000)^0.2) x 0.1 x StrategyCoef;
 * StaminaConsumption = 20 x StaminaStrategyCoef x DistanceCoef x NearFactor, deducted once per activation (ruling R8).
 */
export function competeBeforeSpurtEffect(ctx: RaceContext, far: boolean, solo: boolean): { targetSpeedAdd: number; hpPerActivation: number } {
  const s = ctx.style;
  const add = (Math.sqrt(ctx.stats.power / 1500) * 2 + (ctx.stats.guts / 3000) ** 0.2) * 0.1 * COMPETE_SPEED_COEF[s] * (solo ? COMPETE_SOLO_BONUS[s] : 1);
  const hp = 20 * COMPETE_STAMINA_COEF[s] * competitionDistanceCoef(ctx.courseLength) * (far ? 1 : COMPETE_NEAR_FACTOR);
  return { targetSpeedAdd: add, hpPerActivation: hp };
}

/** Doc §Secure Lead: strategies with someone who should be behind (Oikomi has none). */
const SECURE_SPEED_COEF: Record<RunningStyle, number> = { 1: 1, 2: 1, 3: 0.8, 4: 0, 5: 0.2 };
const SECURE_STAMINA_COEF: Record<RunningStyle, number> = { 1: 1, 2: 0.8, 3: 0.8, 4: 0, 5: 1.2 };
/** Doc §Secure Lead minority bonus (same condition as compete); Front Runner 4.0 after the 5th anniversary. */
const SECURE_SOLO_BONUS: Record<RunningStyle, number> = { 1: 4, 2: 1, 3: 1, 4: 1, 5: 7 };

/**
 * Doc §Secure Lead: TargetSpeedIncrease = (Guts/2000)^0.5 x 0.3 x StrategyCoef; StaminaConsumption = 20 x Coef x
 * DistanceCoef, deducted once per activation (ruling R8).
 */
export function secureLeadEffect(ctx: RaceContext, solo: boolean): { targetSpeedAdd: number; hpPerActivation: number } {
  const s = ctx.style;
  const add = Math.sqrt(ctx.stats.guts / 2000) * 0.3 * SECURE_SPEED_COEF[s] * (solo ? SECURE_SOLO_BONUS[s] : 1);
  return { targetSpeedAdd: add, hpPerActivation: 20 * SECURE_STAMINA_COEF[s] * competitionDistanceCoef(ctx.courseLength) };
}

/** Doc §Stamina Limit Break: sqrt(Stamina - 1200) x 0.0085 x DistanceFactor (before the random factor); 0 at <= 1200. */
export function staminaLimitBreakBase(stamina: number, L: number): number {
  if (stamina <= 1200) return 0;
  const factor = L < 2101 ? 0 : L < 2201 ? 0.5 : L < 2401 ? 1 : L < 2601 ? 1.5 : 1.8;
  return Math.sqrt(stamina - 1200) * 0.0085 * factor;
}

/** Doc §Stamina Limit Break RandomFactor tables, in ten-thousandths: [lower, upper]. */
const SLB_TABLES = [[9800, 10000], [9500, 9800], [10000, 10200]] as const;
/** Base table weights out of 1,000,000 (types 0, 1, 2). */
const SLB_WEIGHTS = [500_000, 300_000, 200_000] as const;

/**
 * Doc §Stamina Limit Break RandomFactor: u1 picks the table, with (RawPower − 1200) x 500 of weight moved from type 1
 * to type 2 (unhalved raw Power, no motivation, capped at type 1's weight); u2 picks an integer step in the range.
 */
export function slbRandomFactor(u1: number, u2: number, rawPower: number): number {
  const shift = Math.min(SLB_WEIGHTS[1], Math.max(0, (rawPower - 1200) * 500));
  const w0 = SLB_WEIGHTS[0], w1 = SLB_WEIGHTS[1] - shift;
  const roll = u1 * 1_000_000;
  const [lower, upper] = SLB_TABLES[roll < w0 ? 0 : roll < w0 + w1 ? 1 : 2];
  return (lower + Math.floor((upper - lower) * u2)) * 0.0001;
}

/**
 * Doc §Zenkai Spurt: r = 0.068 x a / (L/1000)^1.5 with a = sqrt(500 x Power) x BaseAccel (0.0006, uphill 0.0004) x ground and
 * distance proficiency (acceleration) x the late-race strategy phase coefficient. The stamina tab has no Ability 48
 * skills. `slopePer` is the gradient in % under the uma (0 = flat).
 */
export function zenkaiAccel(ctx: RaceContext, slopePer = 0): number {
  const coeff = (ACCEL_PHASE_COEFFICIENT[ctx.style] ?? ACCEL_PHASE_COEFFICIENT[1])[2];
  const a = Math.sqrt(500 * ctx.stats.power) * baseAccelAt(slopePer) * ctx.accelMods.ground * ctx.accelMods.distance * coeff;
  return (0.068 * a) / (ctx.courseLength / 1000) ** 1.5;
}

/** Doc §Zenkai Spurt: target before the Zenkai addition is capped at 30 − F (− the active SLB buff), F = min(1 + (RawSpeed − 2001)/999, 2). */
export function zenkaiSpeedCap(rawSpeed: number, slbBuff: number): number {
  return 30 - Math.min(1 + (rawSpeed - 2001) / 999, 2) - slbBuff;
}

/** Doc §Zenkai Spurt: RawSpeed ≥ 2001 (ExtraTargetRawSpeedParam). */
const ZENKAI_MIN_RAW_SPEED = 2001;
/** Doc §Stamina Keep: target 1.035-1.04x the HP needed to finish. */
const KEEP_RATIO_MIN = 1.035;
const KEEP_RATIO_MAX = 1.04;
/** Doc §Position Keeping, §Compete Before Spurt, §Secure Lead, §Stamina Keep: checks every 2 s; position keep 1 s cooldown. */
const CHECK_INTERVAL = 2;
const PK_COOLDOWN = 1;
/** Doc §Compete Before Spurt / §Secure Lead: ~2 s active; next check ~4 s after a success, ~2 s after a miss. */
const COMPETE_DURATION = 2;
const COMPETE_RECHECK_AFTER_HIT = 4;
/** Doc §Rushed: snap-out roll every 3 s at 55%, at most 12 s; HP x1.6. */
const RUSH_SNAP_INTERVAL = 3;
const RUSH_SNAP_CHANCE = 0.55;
const RUSH_MAX = 12;
const RUSH_HP = 1.6;
/**
 * Doc §Spot Struggle: TargetSpeed += (500 x Guts)^0.6 x 0.0001; Duration = (700 x Guts)^0.5 x 0.012 x
 * StrategyProficiencyModifier s.
 */
export function spotStruggleEffect(guts: number, styleProf: number): { targetSpeedAdd: number; duration: number } {
  return { targetSpeedAdd: (500 * guts) ** 0.6 * 0.0001, duration: (700 * guts) ** 0.5 * 0.012 * styleProf };
}

/** Doc §Dueling: TargetSpeed += (200 x Guts)^0.708 x 0.0001; Accel += (160 x Guts)^0.59 x 0.0001. */
export function duelingEffect(guts: number): { targetSpeedAdd: number; accelAdd: number } {
  return { targetSpeedAdd: (200 * guts) ** 0.708 * 0.0001, accelAdd: (160 * guts) ** 0.59 * 0.0001 };
}

/** Doc §Spot Struggle: triggers after 150 m, while a struggler has not reached section 6, and always ends at section 9. */
const SS_MIN_METER = 150;
const SS_LAST_TRIGGER_SECTION = 5;
const SS_END_SECTION = 9;
/** Doc §Spot Struggle HP multiplier: [normal, rushed] for front runner / oonige. */
const SS_HP_FRONT = [1.4, 3.6] as const;
const SS_HP_OONIGE = [3.5, 7.7] as const;
/** Doc §Dueling: needs HP >= 15% of max to trigger, ends below 5%; the target must stay a target for 2 s. */
const DUEL_MIN_HP = 0.15;
const DUEL_END_HP = 0.05;
const DUEL_PROXIMITY_SECONDS = 2;
/** Doc §HP Consumption: pace-down status modifier. */
const PACE_DOWN_HP = 0.6;

/** Doc §Conserve Power: PowerStat = BasePower + 0.5 x max(RawPower − 1200, 0) + SkillModifier (green Power). */
export function conservePowerStat(raw: StatBlock, motivation: StaminaInput["motivation"], greenPower: number): number {
  return baseStats(raw, motivation).power + 0.5 * Math.max(raw.power - 1200, 0) + greenPower;
}

/** Doc §Conserve Power StyleCoefficient (Oonige counts as Front Runner). */
const CONSERVE_STYLE_COEF: Record<RunningStyle, number> = { 1: 1, 2: 0.75, 3: 1, 4: 0.7, 5: 1 };
/** Doc §Conserve Power: stored per second = PositionKeepCoefficient (Normal 4.2, Pace Down 6.7) x StyleCoefficient. */
export function conserveRate(paceDown: boolean, style: RunningStyle): number {
  return (paceDown ? 6.7 : 4.2) * CONSERVE_STYLE_COEF[style];
}

/** Doc §Conserve Power StrategyDistanceCoefficient by style, [short, mile, mid, long]. */
const RELEASE_STRATEGY_DISTANCE: Record<RunningStyle, readonly [number, number, number, number]> = {
  1: [1, 1, 1, 1], 2: [0.7, 0.8, 0.9, 0.9], 3: [0.75, 0.7, 0.875, 1], 4: [0.7, 0.75, 0.86, 0.9], 5: [1, 1, 1, 1],
};
/** Doc §Conserve Power DistanceTypeCoef, [short, mile, mid, long]. */
const RELEASE_DISTANCE_TYPE = [0.45, 1, 0.875, 0.8] as const;

/** Doc §Conserve Power release: Accel = sqrt((PowerStat − 1200) x 130) x 0.001 x StrategyDistanceCoef x ActivityCoef. */
export function releaseAccel(power: number, style: RunningStyle, distanceType: 1 | 2 | 3 | 4, activity: number): number {
  if (power <= 1200) return 0;
  return Math.sqrt((power - 1200) * 130) * 0.001 * RELEASE_STRATEGY_DISTANCE[style][distanceType - 1] * activity;
}

/** Doc §Conserve Power release: Duration = ConservedPower x sqrt(CourseDistance) x DistanceTypeCoef / 1450 s. */
export function releaseDuration(conserved: number, L: number, distanceType: 1 | 2 | 3 | 4): number {
  return (conserved * Math.sqrt(L) * RELEASE_DISTANCE_TYPE[distanceType - 1]) / 1450;
}
/** Doc §Conserve Power: release needs at least 0.2 s; storing resumes 1.5 s after a pausing mode ends. */
const RELEASE_MIN_DURATION = 0.2;
const CONSERVE_COOLDOWN = 1.5;

export function initMechanics(input: StaminaInput, ctx: RaceContext, rng: Rng, field: GenericField = GENERIC_FIELD): MechanicsState {
  const style = ctx.style;
  const kakariEnabled = input.toggles.kakari;
  let rushSection = 0;
  // Doc §Rushed: rolled before the race; a rushed uma enters it in a random section 2..9.
  if (kakariEnabled && rng.next() < rushedChance(ctx.stats.wisdom)) rushSection = 2 + Math.floor(rng.next() * 8);
  const keepRatio = KEEP_RATIO_MIN + (KEEP_RATIO_MAX - KEEP_RATIO_MIN) * rng.next();

  const raw = clampRaw(input.stats);
  // Doc §Stamina Limit Break: base stamina (compressed over 1200, mood) + green skill bonus.
  let stamina = baseStats(raw, input.motivation).stamina;
  for (const [key, [stat, bonus]] of Object.entries(GREEN_BUCKETS)) {
    if (stat === "stamina") stamina += bonus * Math.max(0, input.greens[key as keyof typeof GREEN_BUCKETS] ?? 0);
  }
  let greenPower = 0;
  for (const [key, [stat, bonus]] of Object.entries(GREEN_BUCKETS)) {
    if (stat === "power") greenPower += bonus * Math.max(0, input.greens[key as keyof typeof GREEN_BUCKETS] ?? 0);
  }
  const slbBase = staminaLimitBreakBase(stamina, ctx.courseLength);
  const slbBuff = slbBase > 0 ? slbBase * slbRandomFactor(rng.next(), rng.next(), raw.power) : 0;

  // Field rolls (once per run, always drawn; note the Kakari roll above depends on its toggle, so toggles can shift the stream, but the same input + seed still reproduces): is there a same-style front runner / a duel partner.
  const ssPartner = rng.next() < field.pSameStyleFrontRunner;
  const duePartner = rng.next() < field.pDuelPartner;
  const noFrontRunner = rng.next() < field.pNoFrontRunner;
  const ss = spotStruggleEffect(ctx.stats.guts, ctx.styleProf);
  const due = duelingEffect(ctx.stats.guts);

  const near = competeBeforeSpurtEffect(ctx, false, false);
  const farFx = competeBeforeSpurtEffect(ctx, true, false);
  const sec = secureLeadEffect(ctx, false);
  const wiz = ctx.stats.wisdom;

  return {
    ctx, field, style, kakariEnabled, rushSection,
    rushed: false, rushDone: false, rushStart: 0, rushNextSnap: 0, rushMode: Pk.Normal,
    pkMode: Pk.Normal, pkStartMeter: 0, pkGap: 0, pkNextCheck: 0, pkWitChance: positionKeepWitChance(style, wiz),
    compUntil: 0, compNextCheck: 0, compAdd: 0, compHp: 0,
    secUntil: 0, secNextCheck: 0, secAdd: 0, secHp: 0,
    keepRatio, keepChance: staminaKeepChance(wiz), keepNextCheck: 0, staminaKeep: false, enteredStaminaKeep: false,
    slbBuff, slbActive: false,
    zenkaiEnabled: raw.speed >= ZENKAI_MIN_RAW_SPEED, rawSpeed: raw.speed, zenkaiAccel: zenkaiAccel(ctx), zenkaiAccelUphill: zenkaiAccel(ctx, 1),
    zenkaiActive: false, zenkaiSpent: false, zenkaiBonus: 0,
    ssEnabled: input.toggles.spotStruggle && isFront(style), ssPartner, ssActive: false, ssDone: false, ssUntil: 0,
    dueEnabled: input.toggles.dueling, duePartner, dueActive: false, dueEntryT: -1,
    noFrontRunner,
    consPower: conservePowerStat(raw, input.motivation, greenPower), conserved: 0, consPausedUntil: 0, activity: 1,
    releaseDone: false, releaseStart: 0, releaseUntil: 0, releaseAccelV: 0,
    lastT: 0,
    pre: {
      compAdd: near.targetSpeedAdd, compAddSolo: competeBeforeSpurtEffect(ctx, false, true).targetSpeedAdd,
      compHpFar: farFx.hpPerActivation, compHpNear: near.hpPerActivation, compFarChance: competeFarChance(wiz),
      secAdd: sec.targetSpeedAdd, secAddSolo: secureLeadEffect(ctx, true).targetSpeedAdd, secHp: sec.hpPerActivation,
      secChance: secureLeadChance(wiz),
      keepWizFactor: (wiz / 1000) ** 0.03,
      ssAdd: ss.targetSpeedAdd, ssDuration: ss.duration, dueAdd: due.targetSpeedAdd, dueAccel: due.accelAdd,
    },
    out: { targetSpeedMul: 1, targetSpeedAdd: 0, accelAdd: 0, hpMul: 1, hpLoss: 0, zenkaiAdd: 0, targetCap: Infinity },
  };
}

/** Doc §Pace up / Pace down: CourseFactor-scaled distance band to the pacemaker, [min, max] metres. */
function paceBand(style: RunningStyle, L: number): [number, number] {
  const cf = 0.0008 * (L - 1000) + 1;
  return style === 2 ? [3, 5 * cf] : style === 3 ? [6.5 * cf, 7 * cf] : [7.5 * cf, 8 * cf];
}

function pkMultiplier(mode: Pk, phase: number): number {
  // Doc §Speed up 1.04, §Overtake 1.05, §Pace up 1.04, §Pace down 0.945 mid-race / 0.915 otherwise.
  return mode === Pk.SpeedUp ? 1.04 : mode === Pk.Overtake ? 1.05 : mode === Pk.PaceUp ? 1.04 : mode === Pk.PaceDown ? (phase === 1 ? 0.945 : 0.915) : 1;
}

/**
 * Metres to close before the doc's exit condition holds, with the entry assumed right at the entry threshold
 * (checks run every 2 s). Speed up: lead U(0, 4.5 | 17.5 oonige); overtake: 10 | 27.5 m lead + U(0, leadDeficitMax)
 * deficit; pace up: down to U(min, max); pace down: up to U(min, max'), max' = lerp(min, max, 0.5) in mid-race.
 */
function pkGapFor(s: MechanicsState, mode: Pk, r: number, phase: number): number {
  const oonige = s.style === 5;
  // Doc §Speed up: 12.5 m when she is the only Front Runner (Oonige excluded).
  if (mode === Pk.SpeedUp) return (oonige ? 17.5 : s.ssPartner ? 4.5 : 12.5) * r;
  if (mode === Pk.Overtake) return (oonige ? 27.5 : 10) + s.field.leadDeficitMax * r;
  const [min, max] = paceBand(s.style, s.ctx.courseLength);
  if (mode === Pk.PaceUp) return (max - min) * r;
  return ((phase === 1 ? (min + max) / 2 : max) - min) * r;
}

/** Doc §Rushed: the forced position-keep mode from the AI strategy change. */
function rushModeFor(style: RunningStyle, r: number): Pk {
  if (isFront(style)) return Pk.SpeedUp; // front runners enter speed up mode
  // Pace Chasers -> runners; Late Surgers 75% runner / 25% leader; End Closers 70% runner / 20% leader / 10% betweener.
  const asRunner = style === 2 || (style === 3 ? r < 0.75 : r < 0.7);
  // As a runner she trails the real runners (overtake); as a leader/betweener she is past her band's max (pace up).
  return asRunner ? Pk.Overtake : Pk.PaceUp;
}

function exitPk(s: MechanicsState, t: number, cooldown: boolean) {
  s.pkMode = Pk.Normal;
  if (cooldown) s.pkNextCheck = t + PK_COOLDOWN + CHECK_INTERVAL;
}

/** One frame of mechanics; returns the state's reused modifier object. */
export function stepMechanics(s: MechanicsState, frame: FrameView, rng: Rng): MechanicsMods {
  const { t, section, phase } = frame;
  const dt = Math.max(0, t - s.lastT);
  s.lastT = t;
  const field = s.field;
  // Ruling R8: competition stamina consumption lands once, on the frame the competition activates.
  let hpLoss = 0;

  // Doc §Rushed: starts on entering the rolled section, snap-out roll every 3 s, ends after 12 s.
  if (s.rushed) {
    if (t >= s.rushNextSnap - EPS) {
      s.rushNextSnap += RUSH_SNAP_INTERVAL;
      if (t - s.rushStart >= RUSH_MAX - EPS || rng.next() < RUSH_SNAP_CHANCE) {
        s.rushed = false;
        s.rushDone = true;
        if (s.pkMode !== Pk.Normal && s.pkGap === Infinity) exitPk(s, t, true);
      }
    }
  } else if (!s.rushDone && s.rushSection > 0 && section >= s.rushSection) {
    s.rushed = true;
    s.rushStart = t;
    // Doc §Conserve Power: entering Rushed keeps 80% of the stored power; ActivityCoefficient x0.8.
    s.conserved *= 0.8;
    s.activity *= 0.8;
    s.rushNextSnap = t + RUSH_SNAP_INTERVAL;
    s.rushMode = rushModeFor(s.style, rng.next());
    s.pkMode = Pk.Normal;
    s.pkNextCheck = t;
  }

  // Doc §Position Keeping: sections 1-10 only. Pace Up Ex needs a behind-strategy uma ahead, which this generic
  // field never produces, so it is not modelled.
  if (section > 10) {
    if (s.pkMode !== Pk.Normal) exitPk(s, t, false);
  } else if (s.pkMode !== Pk.Normal) {
    const limit = Math.floor(s.ctx.courseLength / 24) * (s.style === 5 ? 3 : 1);
    s.pkGap -= Math.abs(pkMultiplier(s.pkMode, phase) - 1) * frame.speed * dt;
    if (frame.meter - s.pkStartMeter >= limit || s.pkGap <= 0) exitPk(s, t, true);
  } else if (t >= s.pkNextCheck - EPS) {
    s.pkNextCheck = t + CHECK_INTERVAL;
    let mode: Pk = Pk.Normal;
    if (s.rushed) mode = s.rushMode; // wit rolls auto-pass while rushed
    else {
      const u = rng.next();
      const chase = field.pChaseNeeded[s.style];
      if (u < chase) mode = isFront(s.style) ? Pk.Overtake : Pk.PaceUp;
      // Doc §Pace down: with no Front Runner, Pace Chasers share the pacemaker's strategy and never pace down.
      else if (u < chase + field.pTooClose[s.style]) mode = isFront(s.style) ? Pk.SpeedUp : s.style === 2 && s.noFrontRunner ? Pk.Normal : Pk.PaceDown;
      // Pace down has no wit check; the others pass the wit check.
      if (mode !== Pk.Normal && mode !== Pk.PaceDown && rng.next() >= s.pkWitChance) mode = Pk.Normal;
    }
    if (mode !== Pk.Normal) {
      s.pkMode = mode;
      s.pkStartMeter = frame.meter;
      s.pkGap = s.rushed ? Infinity : pkGapFor(s, mode, rng.next(), phase);
    }
  }

  if (section >= 11 && section <= 15) {
    // Doc §Stamina Keep: every ~2 s, HP < RequiredHP x T x (Wiz/1000)^0.03 -> a 30·log10(Wiz) % notice roll. Entering
    // it cancels a running compete buff and pushes the next compete check ~2 s out; only a heal ends it.
    if (t >= s.keepNextCheck - EPS) {
      s.keepNextCheck = t + CHECK_INTERVAL;
      if (!s.staminaKeep) {
        const needed = staminaKeepRequiredHp(s.ctx, frame.meter) * s.keepRatio * s.pre.keepWizFactor;
        if (frame.hp < needed && rng.next() < s.keepChance) {
          s.staminaKeep = true;
          s.enteredStaminaKeep = true;
          s.compUntil = Math.min(s.compUntil, t);
          s.compNextCheck = t + CHECK_INTERVAL;
        }
      }
    }
    // Doc §Compete Before Spurt: far (behind first by the strategy threshold: pChaseNeeded) passes on the far roll,
    // else the near roll over the nearby pack; paused in Stamina Keep.
    if (t >= s.compNextCheck - EPS) {
      if (s.staminaKeep) s.compNextCheck = t + CHECK_INTERVAL;
      else {
        const far = rng.next() < field.pChaseNeeded[s.style];
        const n = rng.next() < field.pNearbyRival ? field.nearbyCount : 0;
        const ns = sameStyleCount(s, n, rng);
        const nearChance = competeNearChance(n, ns, field.racers, s.ctx.stats.guts);
        const viaFar = far && rng.next() < s.pre.compFarChance;
        if (viaFar || rng.next() < nearChance) {
          s.compAdd = minority(n, ns) ? s.pre.compAddSolo : s.pre.compAdd;
          s.compHp = viaFar ? s.pre.compHpFar : s.pre.compHpNear;
          hpLoss += s.compHp;
          s.compUntil = t + COMPETE_DURATION;
          s.compNextCheck = t + COMPETE_RECHECK_AFTER_HIT;
        } else s.compNextCheck = t + CHECK_INTERVAL;
      }
    }
    // Doc §Secure Lead: same cadence as compete and keeps running in Stamina Keep; a short lead (pLeadShort, rivals
    // ahead included) then a 20·log10(Wiz) % roll. The rival pack decides the minority bonus.
    if (s.pre.secHp > 0 && t >= s.secNextCheck - EPS) {
      if (rng.next() < field.pLeadShort && rng.next() < s.pre.secChance) {
        const n = Math.max(1, field.nearbyCount);
        s.secAdd = minority(n, sameStyleCount(s, n, rng)) ? s.pre.secAddSolo : s.pre.secAdd;
        s.secHp = s.pre.secHp;
        hpLoss += s.secHp;
        s.secUntil = t + COMPETE_DURATION;
        s.secNextCheck = t + COMPETE_RECHECK_AFTER_HIT;
      } else s.secNextCheck = t + CHECK_INTERVAL;
    }
  }

  // Doc §Spot Struggle: once per race, front runner / oonige with a same-style partner, 150 m to section 5, ends at section 9.
  if (s.ssActive) {
    if (section >= SS_END_SECTION || t >= s.ssUntil - EPS) { s.ssActive = false; s.ssDone = true; }
  } else if (s.ssEnabled && s.ssPartner && !s.ssDone && !s.staminaKeep && frame.meter >= SS_MIN_METER && section <= SS_LAST_TRIGGER_SECTION) {
    s.ssActive = true;
    s.ssUntil = t + s.pre.ssDuration;
    // Doc §Conserve Power: entering Spot Struggle keeps 95% of the stored power; ActivityCoefficient x0.98.
    s.conserved *= 0.95;
    s.activity *= 0.98;
  }

  // Doc §Dueling: final straight only; 2 s after entering it with a partner alongside, HP >= 15% to start, ends below 5%.
  if (s.dueEnabled && s.duePartner) {
    if (s.dueActive) {
      if (frame.hp < DUEL_END_HP * s.ctx.maxHp) s.dueActive = false;
    } else if (frame.meter >= s.ctx.finalStraightStart) {
      if (s.dueEntryT < 0) s.dueEntryT = t;
      if (t - s.dueEntryT >= DUEL_PROXIMITY_SECONDS - EPS && !s.staminaKeep && frame.hp >= DUEL_MIN_HP * s.ctx.maxHp) s.dueActive = true;
    }
  }

  // Doc §Conserve Power: stored each second in sections 1-10 above 1200 PowerStat; paused (and 1.5 s after) in Speed Up,
  // Overtake, Pace Up, Rushed and Spot Struggle.
  if (s.consPower > 1200 && section <= 10) {
    const pausing = s.rushed || s.ssActive || s.pkMode === Pk.SpeedUp || s.pkMode === Pk.Overtake || s.pkMode === Pk.PaceUp;
    if (pausing) s.consPausedUntil = t + CONSERVE_COOLDOWN;
    else if (t >= s.consPausedUntil - EPS) s.conserved += conserveRate(s.pkMode === Pk.PaceDown, s.style) * dt;
  }
  // Doc §Release: on entering the last spurt, extra acceleration from the next frame for the stored duration (>= 0.2 s).
  const spurtPlan = frame.spurtPlan;
  if (!s.releaseDone && spurtPlan && frame.meter >= spurtPlan.startMeter) {
    s.releaseDone = true;
    const duration = releaseDuration(s.conserved, s.ctx.courseLength, s.ctx.distanceType);
    const accel = releaseAccel(s.consPower, s.style, s.ctx.distanceType, s.activity);
    if (duration >= RELEASE_MIN_DURATION && accel > 0) { s.releaseStart = t; s.releaseUntil = t + duration; s.releaseAccelV = accel; }
  }
  const releasing = s.releaseAccelV > 0 && t > s.releaseStart + EPS && t <= s.releaseUntil + EPS;

  // Doc §Stamina Limit Break: on once speed reaches the decided spurt speed (max or the lower one), off at 0 HP, and
  // back on when HP and that speed return.
  const plan = frame.spurtPlan;
  const atSpurtSpeed = !!plan && frame.hp > 0 && frame.meter >= plan.startMeter && frame.speed >= plan.speed - 1e-6;
  if (s.slbBuff > 0) {
    if (frame.hp <= 0) s.slbActive = false;
    else if (atSpurtSpeed) s.slbActive = true;
  }
  // Doc §Zenkai Spurt: needs HP for a max-speed spurt (a max plan) and starts on reaching that speed.
  let zenkaiStarted = false;
  if (atSpurtSpeed && plan!.isMax && s.zenkaiEnabled && !s.zenkaiActive && !s.zenkaiSpent) { s.zenkaiActive = true; zenkaiStarted = true; }
  if (s.zenkaiActive) {
    if (frame.hp <= 0) { s.zenkaiActive = false; s.zenkaiSpent = true; s.zenkaiBonus = 0; }
    else if (!zenkaiStarted) s.zenkaiBonus += (slopeAt(s.ctx.slopes, frame.meter) >= 1 ? s.zenkaiAccelUphill : s.zenkaiAccel) * dt; // no limit on the addition
  }

  const out = s.out;
  const pk = section <= 10 ? s.pkMode : Pk.Normal;
  out.targetSpeedMul = pkMultiplier(pk, phase);
  const comp = t < s.compUntil - EPS;
  const sec = t < s.secUntil - EPS;
  const slb = s.slbActive ? s.slbBuff : 0;
  out.targetSpeedAdd = (comp ? s.compAdd : 0) + (sec ? s.secAdd : 0) + slb
    + (s.ssActive ? s.pre.ssAdd : 0) + (s.dueActive ? s.pre.dueAdd : 0);
  out.zenkaiAdd = s.zenkaiBonus;
  out.targetCap = s.zenkaiActive ? zenkaiSpeedCap(s.rawSpeed, slb) : Infinity;
  out.accelAdd = (s.dueActive ? s.pre.dueAccel : 0) + (releasing ? s.releaseAccelV : 0);
  // Spot struggle's multipliers are totals (they already include the rushed state), not stacked on x1.6.
  const ssHp = s.ssActive ? (s.style === 5 ? SS_HP_OONIGE : SS_HP_FRONT)[s.rushed ? 1 : 0] : 0;
  out.hpMul = (ssHp > 0 ? ssHp : s.rushed ? RUSH_HP : 1) * (pk === Pk.PaceDown ? PACE_DOWN_HP : 1);
  out.hpLoss = hpLoss;
  return out;
}

/** Doc §Stamina Keep: only an HP recovery skill ends keep mode; the check runs again on the next frame. */
export function onHeal(s: MechanicsState): void {
  s.staminaKeep = false;
  s.keepNextCheck = 0;
}

/** Same-strategy umas among `n` nearby ones (each with the field's per-style share). */
function sameStyleCount(s: MechanicsState, n: number, rng: Rng): number {
  let ns = 0;
  for (let i = 0; i < n; i++) if (rng.next() < s.field.pSameStyleNearby[s.style]) ns++;
  return ns;
}

/** Doc §Compete Before Spurt minority bonus: nobody nearby, or under 20% of them on the same strategy. */
function minority(n: number, ns: number): boolean {
  return n === 0 || ns < MINORITY_SHARE * n;
}

/** Doc §Zenkai Spurt: out of HP during Zenkai drops speed to minimum at once (a confirmed bug). True = drop now. */
export function onOutOfHp(s: MechanicsState): boolean {
  if (!s.zenkaiActive) return false;
  s.zenkaiActive = false;
  s.zenkaiSpent = true;
  s.zenkaiBonus = 0;
  return true;
}
