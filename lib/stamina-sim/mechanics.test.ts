import { describe, expect, test } from "bun:test";
import type { Course } from "../skill-engine/types";
import { GENERIC_FIELD, type GenericField } from "./field";
import { hpConsumptionPerSecond } from "../race-impact/trace";
import {
  competeBeforeSpurtEffect, competeFarChance, conservePowerStat, conserveRate, releaseAccel, releaseDuration, competeNearChance, duelingEffect, initMechanics, onHeal, positionKeepWitChance,
  rushedChance, secureLeadChance, secureLeadEffect, slbRandomFactor, spotStruggleEffect, staminaKeepChance,
  staminaKeepRequiredHp, staminaLimitBreakBase, stepMechanics, zenkaiAccel, zenkaiSpeedCap, type FrameView, type MechanicsState,
} from "./mechanics";
import { createRng } from "./rng";
import { simulateRun, type RunFrame } from "./run";
import { lastSpurtSpeedMax } from "./spurt";
import { raceContext } from "./stats";
import { cpuMs, defaults, kyoto2200 } from "./test-fixtures";
import type { Rng, StaminaInput } from "./types";

const DT = 1 / 15;
const constRng = (v: number): Rng => ({ next: () => v });
/** Returns the scripted values in order, then `rest` forever. */
const scriptRng = (values: number[], rest: number): Rng => { let i = 0; return { next: () => (i < values.length ? values[i++] : rest) }; };
const field = (over: Partial<GenericField>): GenericField => ({
  ...GENERIC_FIELD,
  pChaseNeeded: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, pTooClose: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  pNearbyRival: 0, pLeadShort: 0, pSameStyleFrontRunner: 0, pNoFrontRunner: 0, ...over,
});
const all = (p: number) => ({ 1: p, 2: p, 3: p, 4: p, 5: p });
const sectionLen = 2200 / 24;

function setup(over: Partial<StaminaInput> = {}, f: GenericField = field({}), rng: Rng = constRng(0.999), course: Course = kyoto2200) {
  const input = { ...defaults, ...over };
  const ctx = raceContext(input, course);
  return { ctx, state: initMechanics(input, ctx, rng, f) };
}

/** Steps `seconds` of frames at a fixed section/meter, returning each frame's mods. */
function drive(state: MechanicsState, rng: Rng, from: number, seconds: number, view: Partial<FrameView>) {
  const out: { t: number; mul: number; add: number; hpMul: number; hpLoss: number; zenkai: number; cap: number; accel: number }[] = [];
  const frame: FrameView = { t: 0, meter: 0, hp: 1e9, speed: 20, section: 1, phase: 0, spurtPlan: null, ...view };
  for (let i = 0; i <= Math.round(seconds * 15); i++) {
    frame.t = from + i * DT;
    const m = stepMechanics(state, frame, rng);
    out.push({ t: frame.t, mul: m.targetSpeedMul, add: m.targetSpeedAdd, hpMul: m.hpMul, hpLoss: m.hpLoss, zenkai: m.zenkaiAdd, cap: m.targetCap, accel: m.accelAdd });
  }
  return out;
}

describe("rushed", () => {
  test("rushed chance (6.5/log10(0.1·wiz+1))², rounded up to whole %; section 2..9", () => {
    expect(rushedChance(300)).toBeCloseTo(0.19, 9);
    expect(rushedChance(600)).toBeCloseTo(0.14, 9);
    expect(rushedChance(900)).toBeCloseTo(0.12, 9);
    expect(rushedChance(1200)).toBeCloseTo(0.1, 9);
    const input = { ...defaults, toggles: { ...defaults.toggles, kakari: true } };
    const ctx = raceContext(input, kyoto2200);
    const sections = new Set<number>();
    let rushed = 0;
    const rng = createRng(11);
    for (let i = 0; i < 4000; i++) {
      const s = initMechanics(input, ctx, rng);
      if (s.rushSection > 0) { rushed++; sections.add(s.rushSection); }
    }
    expect([...sections].sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(rushed / 4000).toBeCloseTo(rushedChance(ctx.stats.wisdom), 1);
    // The kakari toggle gates the roll.
    const off = raceContext(defaults, kyoto2200);
    for (let i = 0; i < 200; i++) expect(initMechanics(defaults, off, rng).rushSection).toBe(0);
  });

  test("rushed: HP ×1.6, snaps out 55% per 3 s, max 12 s", () => {
    const kakari = { toggles: { ...defaults.toggles, kakari: true } };
    // Never snaps out (0.999 >= 55%): rushed from entering section 3 for exactly 12 s.
    const { state } = setup(kakari);
    state.rushSection = 3;
    const before = drive(state, constRng(0.999), 0, 1, { section: 2, meter: sectionLen * 1.5 });
    expect(before.every((m) => m.hpMul === 1)).toBe(true);
    const during = drive(state, constRng(0.999), 10, 14, { section: 3, meter: sectionLen * 2.5 });
    const rushedFrames = during.filter((m) => m.hpMul === 1.6);
    expect(rushedFrames[0].t).toBeCloseTo(10, 9);
    const last = rushedFrames[rushedFrames.length - 1].t;
    expect(last).toBeGreaterThan(10 + 12 - 2 * DT);
    expect(last).toBeLessThan(10 + 12);
    expect(during[during.length - 1].hpMul).toBe(1);
    // Always snaps out (0 < 55%): ends at the first 3 s check.
    const quick = setup(kakari).state;
    quick.rushSection = 3;
    const q = drive(quick, constRng(0), 10, 5, { section: 3, meter: sectionLen * 2.5 }).filter((m) => m.hpMul === 1.6);
    expect(q[q.length - 1].t).toBeLessThan(13);
    expect(q[q.length - 1].t).toBeGreaterThan(13 - 2 * DT);
    // Rushed forces a position-keep speed-up (wisdom roll auto-passes) even when the field never needs one.
    expect(during.some((m) => m.mul > 1)).toBe(true);
  });
});

describe("position keeping", () => {
  test("pace-down: HP ×0.6; pace-up 1.04× target; entry wit chance 15·log10(wiz·0.1)%", () => {
    expect(positionKeepWitChance(3, 1000)).toBeCloseTo(0.15 * Math.log10(100), 9);
    expect(positionKeepWitChance(1, 1000)).toBeCloseTo(0.2 * Math.log10(100), 9); // doc: front runners 20·log10
    expect(positionKeepWitChance(3, 5)).toBe(0);
    // Pace up: target x1.04, HP unchanged.
    const up = setup({ style: 3 }, field({ pChaseNeeded: all(1) })).state;
    const u = drive(up, constRng(0), 0, 1, { section: 6, meter: sectionLen * 5.5, phase: 1 });
    expect(u[0].mul).toBeCloseTo(1.04, 12);
    expect(u[0].hpMul).toBe(1);
    // Failed wit check: no pace up.
    const failed = setup({ style: 3 }, field({ pChaseNeeded: all(1) })).state;
    expect(drive(failed, scriptRng([0, 0.999], 0.999), 0, 1, { section: 6, phase: 1 }).every((m) => m.mul === 1)).toBe(true);
    // Pace down: HP x0.6, target 0.945 in mid-race, 0.915 in the early race; no wit check.
    const down = setup({ style: 3 }, field({ pTooClose: all(1) })).state;
    const d = drive(down, constRng(0.999), 0, 0, { section: 6, meter: sectionLen * 5.5, phase: 1 });
    expect(d[0].mul).toBeCloseTo(0.945, 12);
    expect(d[0].hpMul).toBeCloseTo(0.6, 12);
    const early = setup({ style: 3 }, field({ pTooClose: all(1) })).state;
    expect(drive(early, constRng(0.999), 0, 0, { section: 2, phase: 0 })[0].mul).toBeCloseTo(0.915, 12);
    // Front runner speed up 1.04 / overtake 1.05.
    const speedUp = setup({ style: 1 }, field({ pTooClose: all(1) })).state;
    expect(drive(speedUp, constRng(0), 0, 0, { section: 6, phase: 1 })[0].mul).toBeCloseTo(1.04, 12);
    const overtake = setup({ style: 1 }, field({ pChaseNeeded: all(1) })).state;
    expect(drive(overtake, constRng(0), 0, 0, { section: 6, phase: 1 })[0].mul).toBeCloseTo(1.05, 12);
  });

  test("position keeping: sections 1–10 only, mode capped at one section, 1 s cooldown + 2 s interval", () => {
    const s = setup({ style: 2 }, field({ pChaseNeeded: all(1) })).state;
    expect(drive(s, constRng(0), 0, 4, { section: 11, phase: 1 }).every((m) => m.mul === 1)).toBe(true);
    // A huge gap (rng 0.999 draws the full band) can only end via the one-section cap.
    const capped = setup({ style: 2 }, field({ pChaseNeeded: all(1) })).state;
    const frame: FrameView = { t: 0, meter: 0, hp: 1e9, speed: 20, section: 5, phase: 1, spurtPlan: null };
    const rng = scriptRng([0, 0, 0], 0);
    let firstExit = -1;
    let reEntry = -1;
    for (let i = 0; i < 15 * 20; i++) {
      frame.t = i * DT; frame.meter = 400 + i * 20 * DT;
      const m = stepMechanics(capped, frame, rng);
      if (firstExit < 0 && m.targetSpeedMul === 1) firstExit = frame.t;
      if (firstExit >= 0 && reEntry < 0 && m.targetSpeedMul > 1) reEntry = frame.t;
    }
    expect(firstExit).toBeGreaterThan(0);
    // Gap 0 (rng 0) exits at once; then 1 s cooldown + 2 s interval.
    expect(reEntry - firstExit).toBeGreaterThan(3 - 2 * DT);
    expect(reEntry - firstExit).toBeLessThan(3 + 2 * DT);
    const long = setup({ style: 2 }, field({ pChaseNeeded: all(1) })).state;
    const f2: FrameView = { ...frame, t: 0, meter: 400 };
    const r2 = scriptRng([0, 0, 0.999], 0.999);
    let end = -1;
    for (let i = 0; i < 15 * 20 && end < 0; i++) {
      f2.t = i * DT; f2.meter = 400 + i * 20 * DT;
      if (stepMechanics(long, f2, r2).targetSpeedMul === 1) end = f2.meter;
    }
    expect(end - 400).toBeGreaterThanOrEqual(Math.floor(sectionLen) - 20 * DT);
    expect(end - 400).toBeLessThan(Math.floor(sectionLen) + 20 * DT);
  });
});

describe("position keeping (mechanics v2 rules)", () => {
  test("pace down: Pace Chasers never pace down in a race with no Front Runners (they share the pacemaker's strategy)", () => {
    const noFront = setup({ style: 2 }, field({ pTooClose: all(1), pNoFrontRunner: 1 })).state;
    expect(noFront.noFrontRunner).toBe(true);
    expect(drive(noFront, constRng(0.999), 0, 0, { section: 6, phase: 1 })[0].mul).toBe(1);
    const withFront = setup({ style: 2 }, field({ pTooClose: all(1) })).state;
    expect(drive(withFront, constRng(0.999), 0, 0, { section: 6, phase: 1 })[0].mul).toBeCloseTo(0.945, 12);
    // Late Surgers do not share the pacemaker's strategy, so they still pace down.
    const surger = setup({ style: 3 }, field({ pTooClose: all(1), pNoFrontRunner: 1 })).state;
    expect(drive(surger, constRng(0.999), 0, 0, { section: 6, phase: 1 })[0].mul).toBeCloseTo(0.945, 12);
  });

  test("speed up: a lone Front Runner (no other Front Runner) keeps a 12.5 m lead instead of 4.5 m; Oonige 17.5 m", () => {
    // Rolls: mode (0 -> speed up), wit (0 passes), gap fraction 0.5.
    const gap = (style: 1 | 5, other: number) => {
      const s = setup({ style }, field({ pTooClose: all(1), pSameStyleFrontRunner: other })).state;
      drive(s, scriptRng([0, 0, 0.5], 0.5), 0, 0, { section: 6, phase: 1 });
      return s.pkGap;
    };
    expect(gap(1, 0)).toBeCloseTo(12.5 * 0.5, 12);
    expect(gap(1, 1)).toBeCloseTo(4.5 * 0.5, 12);
    expect(gap(5, 0)).toBeCloseTo(17.5 * 0.5, 12);
  });
});

describe("conserve power / release", () => {
  const strong = { stats: { ...defaults.stats, power: 1600 } };

  test("PowerStat = BasePower + 0.5·max(RawPower − 1200, 0) + green Power; rate (4.2 normal | 6.7 pace down) × style coefficient", () => {
    // Raw 1600, normal mood: base 1400 (halved over 1200) + 200 = 1600; + green 60.
    expect(conservePowerStat({ ...defaults.stats, power: 1600 }, "normal", 60)).toBeCloseTo(1660, 9);
    expect(conservePowerStat({ ...defaults.stats, power: 1000 }, "normal", 0)).toBeCloseTo(1000, 9);
    expect(conserveRate(false, 1)).toBeCloseTo(4.2, 12);
    expect(conserveRate(true, 1)).toBeCloseTo(6.7, 12);
    expect(conserveRate(false, 2)).toBeCloseTo(4.2 * 0.75, 12);
    expect(conserveRate(false, 3)).toBeCloseTo(4.2, 12);
    expect(conserveRate(true, 4)).toBeCloseTo(6.7 * 0.7, 12);
    expect(conserveRate(false, 5)).toBeCloseTo(4.2, 12);
    // Release: accel sqrt((P − 1200) × 130) × 0.001 × strategy-distance coef × activity; duration stored × sqrt(L) × type coef / 1450.
    expect(releaseAccel(1600, 3, 3, 1)).toBeCloseTo(Math.sqrt(400 * 130) * 0.001 * 0.875, 12);
    expect(releaseAccel(1600, 2, 2, 0.8)).toBeCloseTo(Math.sqrt(400 * 130) * 0.001 * 0.8 * 0.8, 12);
    expect(releaseAccel(1200, 1, 3, 1)).toBe(0);
    expect(releaseDuration(100, 2200, 3)).toBeCloseTo((100 * Math.sqrt(2200) * 0.875) / 1450, 12);
    expect(releaseDuration(100, 1600, 2)).toBeCloseTo((100 * Math.sqrt(1600) * 1.0) / 1450, 12);
  });

  test("conserve power: stored per second in sections 1–10 only, and only above 1200 Power", () => {
    const { state } = setup({ ...strong, style: 3 });
    drive(state, constRng(0.999), 0, 10, { section: 5, phase: 1 });
    expect(state.conserved).toBeCloseTo(4.2 * 10, 6);
    drive(state, constRng(0.999), 10, 5, { section: 11, phase: 1 });
    expect(state.conserved).toBeCloseTo(4.2 * 10, 6);
    const weak = setup({ style: 3 }).state; // raw 1200 -> PowerStat 1200: not above 1200
    drive(weak, constRng(0.999), 0, 10, { section: 5, phase: 1 });
    expect(weak.conserved).toBe(0);
  });

  test("conserve power: Rushed keeps 80% and pauses it (plus 1.5 s after); Spot Struggle keeps 95%; activity ×0.8 / ×0.98", () => {
    const kakari = { ...strong, style: 3 as const, toggles: { ...defaults.toggles, kakari: true } };
    const r = setup(kakari).state;
    r.rushSection = 3;
    drive(r, constRng(0.999), 0, 10, { section: 2, phase: 0 });
    expect(r.conserved).toBeCloseTo(42, 6);
    // Rushed from t = 10 (never snaps out at 0.999: 12 s), then 1.5 s of cooldown.
    drive(r, constRng(0.999), 10, 12, { section: 3, phase: 0 });
    expect(r.conserved).toBeCloseTo(42 * 0.8, 6);
    expect(r.activity).toBeCloseTo(0.8, 12);
    drive(r, constRng(0.999), 22, 8, { section: 4, phase: 1 });
    expect(r.conserved).toBeGreaterThan(42 * 0.8 + 4.2 * (30 - 23.5) - 0.5);
    expect(r.conserved).toBeLessThan(42 * 0.8 + 4.2 * (30 - 23.5) + 0.5);

    const ss = setup({ ...strong, style: 1, toggles: { ...defaults.toggles, spotStruggle: true } }, field({ pSameStyleFrontRunner: 1 })).state;
    drive(ss, constRng(0.999), 0, 5, { section: 1, phase: 0, meter: 100 });
    expect(ss.conserved).toBeCloseTo(21, 6);
    drive(ss, constRng(0.999), 5, 0, { section: 3, phase: 0, meter: 200 });
    expect(ss.ssActive).toBe(true);
    expect(ss.conserved).toBeCloseTo(21 * 0.95, 6);
    expect(ss.activity).toBeCloseTo(0.98, 12);
  });

  test("release: on entering the last spurt, extra acceleration from the next frame for the stored duration (needs ≥ 0.2 s)", () => {
    const { ctx, state } = setup({ ...strong, style: 3 });
    state.conserved = 100;
    const plan = { speed: lastSpurtSpeedMax(ctx), startMeter: 1500, isMax: true };
    const accel = releaseAccel(1600, 3, 3, 1);
    const duration = releaseDuration(100, 2200, 3);
    const before = drive(state, constRng(0.999), 99, 0.5, { section: 16, phase: 2, meter: 1400, spurtPlan: plan });
    expect(before.every((m) => m.accel === 0)).toBe(true);
    const frames = drive(state, constRng(0.999), 100, 5, { section: 17, phase: 2, meter: 1500, spurtPlan: plan });
    expect(frames[0].accel).toBe(0);
    expect(frames[1].accel).toBeCloseTo(accel, 12);
    const on = frames.filter((m) => m.accel > 0);
    expect(on.length).toBeGreaterThanOrEqual(Math.floor(duration * 15) - 1);
    expect(on.length).toBeLessThanOrEqual(Math.ceil(duration * 15) + 1);
    // Too little stored (< 0.2 s) never releases.
    const small = setup({ ...strong, style: 3 }).state;
    small.conserved = 5;
    expect(drive(small, constRng(0.999), 100, 2, { section: 17, phase: 2, meter: 1500, spurtPlan: plan }).every((m) => m.accel === 0)).toBe(true);
  });
});

describe("competitions", () => {
  test("compete before spurt: far chance 8·log10(wiz)², near chance √(150(n+2ns)/N)·log10(guts), HP 20×strat×dist×(1 far | 1.5 near)", () => {
    expect(competeFarChance(1000)).toBeCloseTo(0.72, 9);
    expect(competeFarChance(1)).toBe(0);
    expect(competeFarChance(1e6)).toBe(1);
    expect(competeNearChance(0, 0, 12, 1000)).toBe(0);
    expect(competeNearChance(2, 1, 12, 1000)).toBeCloseTo((Math.sqrt((150 * 4) / 12) * 3) / 100, 9);
    expect(competeNearChance(100, 100, 10, 10000)).toBe(1);
    const { ctx } = setup({ style: 4 });
    // 2200 m: distance coefficient 0.8 (< 2201 m); Oikomi strategy coefficient 1.0; near factor 1.5.
    const near = competeBeforeSpurtEffect(ctx, false, false);
    expect(near.hpPerActivation).toBeCloseTo(20 * 1 * 0.8 * 1.5, 9);
    expect(competeBeforeSpurtEffect(ctx, true, false).hpPerActivation).toBeCloseTo(20 * 0.8, 9);
    const { power, guts } = ctx.stats;
    expect(near.targetSpeedAdd).toBeCloseTo((Math.sqrt(power / 1500) * 2 + (guts / 3000) ** 0.2) * 0.1 * 1, 9);
    // Front runner minority bonus x1.1 (nige) / x2.0 (oonige).
    const nige = setup({ style: 1 }).ctx;
    expect(competeBeforeSpurtEffect(nige, false, true).targetSpeedAdd).toBeCloseTo(competeBeforeSpurtEffect(nige, false, false).targetSpeedAdd * 1.1, 9);
    expect(competeBeforeSpurtEffect(nige, false, false).hpPerActivation).toBeCloseTo(20 * 1.2 * 0.8 * 1.5, 9);
  });

  test("compete before spurt: sections 11–15, 2 s buff, next check 4 s after a success / 2 s after a miss, HP once per activation (R8)", () => {
    // Always far from first, every roll 0: the far check passes each time.
    const { ctx, state } = setup({ style: 4 }, field({ pChaseNeeded: all(1) }));
    const far = competeBeforeSpurtEffect(ctx, true, false);
    expect(drive(state, constRng(0), 0, 3, { section: 10, phase: 1 }).every((m) => m.hpLoss === 0)).toBe(true);
    const frames = drive(state, constRng(0), 10, 6, { section: 12, phase: 1 });
    const charged = frames.filter((m) => m.hpLoss > 0).map((m) => m.t);
    expect(charged.length).toBe(2);
    expect(charged[0]).toBeCloseTo(10, 9);
    expect(charged[1]).toBeCloseTo(14, 9);
    expect(frames[0].hpLoss).toBeCloseTo(far.hpPerActivation, 9);
    const on = frames.filter((m) => m.add > 0).map((m) => m.t);
    // On [10, 12), off [12, 14), on again at 14.
    expect(on.filter((t) => t < 14 - 1e-9).length).toBe(30);
    expect(on.some((t) => t >= 12 && t < 14 - 1e-9)).toBe(false);
    expect(on.some((t) => Math.abs(t - 14) < 1e-9)).toBe(true);
    // A miss (far roll 0.999 >= 8·log10(1200)² %, nobody near) re-checks 2 s later.
    const miss = setup({ style: 4 }, field({ pChaseNeeded: all(1) })).state;
    expect(drive(miss, constRng(0.999), 10, 0, { section: 12, phase: 1 })[0].hpLoss).toBe(0);
    expect(miss.compNextCheck).toBeCloseTo(12, 9);
    // Near check alone: not far, two umas nearby (none of the same strategy), roll 0 passes the near chance.
    const nearState = setup({ style: 4 }, field({ pNearbyRival: 1, nearbyCount: 2, pSameStyleNearby: all(0) })).state;
    expect(drive(nearState, constRng(0), 10, 0, { section: 12, phase: 1 })[0].hpLoss).toBeCloseTo(competeBeforeSpurtEffect(ctx, false, false).hpPerActivation, 9);
    // Nobody near and not far: the near chance is 0, so nothing fires.
    const alone = setup({ style: 4 }, field({})).state;
    expect(drive(alone, constRng(0), 10, 0, { section: 12, phase: 1 })[0].hpLoss).toBe(0);
    expect(drive(state, constRng(0), 30, 3, { section: 16, phase: 1 }).every((m) => m.hpLoss === 0)).toBe(true);
  });

  test("minority bonus: nobody nearby, or under 20% of the nearby umas share the strategy", () => {
    const nige = setup({ style: 1 }).ctx;
    const solo = competeBeforeSpurtEffect(nige, true, true).targetSpeedAdd;
    const crowd = competeBeforeSpurtEffect(nige, true, false).targetSpeedAdd;
    const compAdd = (over: Partial<GenericField>) => {
      const s = setup({ style: 1 }, field({ pChaseNeeded: all(1), ...over })).state;
      drive(s, constRng(0), 10, 0, { section: 12, phase: 1 });
      return s.compAdd;
    };
    expect(compAdd({})).toBeCloseTo(solo, 9);
    expect(compAdd({ pNearbyRival: 1, nearbyCount: 2, pSameStyleNearby: all(1) })).toBeCloseTo(crowd, 9);
    expect(compAdd({ pNearbyRival: 1, nearbyCount: 5, pSameStyleNearby: all(0) })).toBeCloseTo(solo, 9);
  });

  test("secure lead: chance 20·log10(wiz)%, same cadence as compete, keeps checking in stamina keep, HP once per activation (R8)", () => {
    expect(secureLeadChance(1000)).toBeCloseTo(0.6, 9);
    expect(secureLeadChance(1)).toBe(0);
    const { ctx } = setup({ style: 2 });
    // Senkou: speed coefficient 1.0, stamina coefficient 0.8; 2200 m distance coefficient 0.8.
    const lead = secureLeadEffect(ctx, false);
    expect(lead.hpPerActivation).toBeCloseTo(20 * 0.8 * 0.8, 9);
    expect(lead.targetSpeedAdd).toBeCloseTo(Math.sqrt(ctx.stats.guts / 2000) * 0.3 * 1, 9);
    const nige = setup({ style: 1 }).ctx;
    expect(secureLeadEffect(nige, false).hpPerActivation).toBeCloseTo(20 * 1 * 0.8, 9);
    expect(secureLeadEffect(nige, true).targetSpeedAdd).toBeCloseTo(secureLeadEffect(nige, false).targetSpeedAdd * 4, 9);
    // Oikomi has no one behind it: never secures a lead.
    expect(secureLeadEffect(setup({ style: 4 }).ctx, false).hpPerActivation).toBe(0);

    const crowd = field({ pNearbyRival: 1, pLeadShort: 1, nearbyCount: 2, pSameStyleNearby: all(0) });
    const s = setup({ style: 2 }, crowd).state;
    drive(s, constRng(0), 10, 0, { section: 13, phase: 1 });
    expect(s.secUntil).toBeCloseTo(12, 9);
    expect(s.secNextCheck).toBeCloseTo(14, 9);
    // The wit roll failing (0.7 >= 20·log10(1200) %) re-checks 2 s later.
    const miss = setup({ style: 2 }, crowd).state;
    drive(miss, constRng(0.7), 10, 0, { section: 13, phase: 1 });
    expect(miss.secUntil).toBe(0);
    expect(miss.secNextCheck).toBeCloseTo(12, 9);
    // Stamina keep pauses compete but not secure lead.
    const kept = setup({ style: 2 }, crowd).state;
    kept.staminaKeep = true;
    expect(drive(kept, constRng(0), 10, 0, { section: 13, phase: 1, hp: 1e6 })[0].hpLoss).toBeCloseTo(lead.hpPerActivation, 9);
    expect(kept.compUntil).toBe(0);
  });
});

describe("stamina keep", () => {
  test("stamina keep: chance 30·log10(wiz)%; shortage HP < required × T × (wiz/1000)^0.03 with required counted to the goal", () => {
    expect(staminaKeepChance(1000)).toBeCloseTo(0.9, 9);
    expect(staminaKeepChance(2500)).toBe(1);
    expect(staminaKeepChance(1)).toBe(0);
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const s = setup({}, field({}), rng).state;
      expect(s.keepRatio).toBeGreaterThanOrEqual(1.035);
      expect(s.keepRatio).toBeLessThanOrEqual(1.04);
    }
    const { ctx, state } = setup({ style: 4 });
    // Mid-race at base speed to the late-race start, then max spurt speed to the goal (no 60 m margin).
    const vMax = lastSpurtSpeedMax(ctx);
    const midRate = hpConsumptionPerSecond(ctx.baseSpeed, ctx.baseSpeed, ctx.hpGroundCoef, false, ctx.stats.guts);
    const lateRate = hpConsumptionPerSecond(vMax, ctx.baseSpeed, ctx.hpGroundCoef, true, ctx.stats.guts);
    expect(staminaKeepRequiredHp(ctx, 1000)).toBeCloseTo(((ctx.phases[1] - 1000) / ctx.baseSpeed) * midRate + ((ctx.courseLength - ctx.phases[1]) / vMax) * lateRate, 9);
    const late = ctx.phases[1] + 100;
    expect(staminaKeepRequiredHp(ctx, late)).toBeCloseTo(((ctx.courseLength - late) / vMax) * lateRate, 9);
    // Shortage threshold, every roll 0 (passes the notice chance).
    const threshold = staminaKeepRequiredHp(ctx, 1100) * state.keepRatio * (ctx.stats.wisdom / 1000) ** 0.03;
    drive(state, constRng(0), 0, 0, { section: 12, phase: 1, meter: 1100, hp: threshold + 0.01 });
    expect(state.staminaKeep).toBe(false);
    drive(state, constRng(0), 2, 0, { section: 12, phase: 1, meter: 1100, hp: threshold - 0.01 });
    expect(state.staminaKeep).toBe(true);
    // Outside sections 11-15 no check happens.
    const outside = setup({ style: 4 }).state;
    drive(outside, constRng(0), 0, 6, { section: 17, phase: 2, hp: 10 });
    expect(outside.enteredStaminaKeep).toBe(false);
  });

  test("stamina keep: entering cancels a running compete buff (next compete check 2 s later); only a heal ends it, re-checked the next frame", () => {
    const c = setup({ style: 4 }, field({ pChaseNeeded: all(1) })).state;
    drive(c, constRng(0), 10, 0, { section: 12, phase: 1, hp: 1e6 });
    expect(c.compUntil).toBeCloseTo(12, 9);
    c.keepNextCheck = 11;
    const at11 = drive(c, constRng(0), 11, 0, { section: 12, phase: 1, hp: 1 });
    expect(c.staminaKeep).toBe(true);
    expect(c.compUntil).toBeLessThanOrEqual(11 + 1e-9);
    expect(at11[0].add).toBe(0);
    expect(c.compNextCheck).toBeCloseTo(13, 9);
    // Plenty of HP again does not end it.
    drive(c, constRng(0), 13, 4, { section: 12, phase: 1, hp: 1e6 });
    expect(c.staminaKeep).toBe(true);
    onHeal(c);
    expect(c.staminaKeep).toBe(false);
    drive(c, constRng(0), 17.5, 0, { section: 12, phase: 1, hp: 1 });
    expect(c.staminaKeep).toBe(true);
  });

  test("simulateRun reports enteredStaminaKeep for a stamina-starved uma", () => {
    const input = { ...defaults, stats: { ...defaults.stats, stamina: 300 } };
    const ctx = raceContext(input, kyoto2200);
    const rng = createRng(2);
    let entered = 0;
    for (let i = 0; i < 20; i++) if (simulateRun(ctx, rng, { heals: [] }, initMechanics(input, ctx, rng)).enteredStaminaKeep) entered++;
    expect(entered).toBeGreaterThan(0);
  });
});

describe("spurt buffs", () => {
  test("stamina limit break: only if stamina > 1200, buff sqrt(sta−1200)×0.0085×distFactor×random; 2200 m factor 0.5", () => {
    // Raw 1600 -> base 1400 (halved over 1200), + green 60 -> 1460.
    expect(staminaLimitBreakBase(1460, 2200)).toBeCloseTo(Math.sqrt(260) * 0.0085 * 0.5, 12);
    expect(staminaLimitBreakBase(1460, 2100)).toBe(0);
    expect(staminaLimitBreakBase(1460, 2400)).toBeCloseTo(Math.sqrt(260) * 0.0085 * 1.0, 12);
    expect(staminaLimitBreakBase(1460, 2600)).toBeCloseTo(Math.sqrt(260) * 0.0085 * 1.5, 12);
    expect(staminaLimitBreakBase(1460, 3200)).toBeCloseTo(Math.sqrt(260) * 0.0085 * 1.8, 12);
    expect(staminaLimitBreakBase(1200, 3200)).toBe(0);
    const over = { stats: { ...defaults.stats, stamina: 1600 }, greens: { ...defaults.greens, sta60: 1 } };
    const rng = createRng(9);
    const base = staminaLimitBreakBase(1460, 2200);
    for (let i = 0; i < 200; i++) {
      const s = setup(over, field({}), rng).state;
      expect(s.slbBuff).toBeGreaterThanOrEqual(base * 0.95 - 1e-12);
      expect(s.slbBuff).toBeLessThanOrEqual(base * 1.02 + 1e-12);
    }
    expect(setup().state.slbBuff).toBe(0); // raw 1200 -> base 1200: no buff
  });

  test("stamina limit break random factor: weights 50/30/20 %, (raw Power − 1200) × 500 moves weight from table 1 to 2 (capped), integer steps", () => {
    expect(slbRandomFactor(0.1, 0.5, 1200)).toBeCloseTo((9800 + 100) * 1e-4, 12);
    expect(slbRandomFactor(0.6, 0.5, 1200)).toBeCloseTo((9500 + 150) * 1e-4, 12);
    expect(slbRandomFactor(0.9, 0.5, 1200)).toBeCloseTo((10000 + 100) * 1e-4, 12);
    expect(slbRandomFactor(0.9, 0.99999, 1200)).toBeCloseTo((10000 + 199) * 1e-4, 12);
    // Power 1600 moves 200,000 of weight: table 1 is [0.5, 0.6), table 2 from 0.6.
    expect(slbRandomFactor(0.65, 0, 1600)).toBeCloseTo(1, 12);
    expect(slbRandomFactor(0.55, 0, 1600)).toBeCloseTo(0.95, 12);
    // Power 2000 would move 400,000, capped at table 1's 300,000: table 1 is never picked.
    expect(slbRandomFactor(0.5, 0, 2000)).toBeCloseTo(1, 12);
    expect(slbRandomFactor(0.49, 0, 2000)).toBeCloseTo(0.98, 12);
    // Below 1200 Power nothing moves.
    expect(slbRandomFactor(0.6, 0, 800)).toBeCloseTo(0.95, 12);
  });

  test("stamina limit break: on at the decided spurt speed (max or not), off at 0 HP, back on when HP and speed return", () => {
    const over = { stats: { ...defaults.stats, stamina: 1600 }, greens: { ...defaults.greens, sta60: 1 } };
    const { ctx, state } = setup(over);
    const plan = { speed: lastSpurtSpeedMax(ctx), startMeter: 1500, isMax: true };
    const view = { section: 18, phase: 2, meter: 1600, spurtPlan: plan };
    expect(drive(state, constRng(0.5), 100, 0, { ...view, speed: plan.speed - 0.5 })[0].add).toBe(0);
    expect(drive(state, constRng(0.5), 101, 0, { ...view, speed: plan.speed })[0].add).toBeCloseTo(state.slbBuff, 12);
    expect(drive(state, constRng(0.5), 102, 0, { ...view, speed: plan.speed - 0.5 })[0].add).toBeCloseTo(state.slbBuff, 12);
    const { state: s2 } = setup(over);
    const low = { ...plan, speed: plan.speed - 1, isMax: false };
    expect(drive(s2, constRng(0.5), 100, 0, { ...view, spurtPlan: low, speed: low.speed - 0.5 })[0].add).toBe(0);
    expect(drive(s2, constRng(0.5), 101, 0, { ...view, spurtPlan: low, speed: low.speed })[0].add).toBeCloseTo(s2.slbBuff, 12);
    expect(drive(s2, constRng(0.5), 102, 0, { ...view, spurtPlan: low, speed: low.speed, hp: 0 })[0].add).toBe(0);
    expect(drive(s2, constRng(0.5), 103, 0, { ...view, spurtPlan: low, speed: low.speed - 0.5, hp: 100 })[0].add).toBe(0);
    expect(drive(s2, constRng(0.5), 104, 0, { ...view, spurtPlan: low, speed: low.speed, hp: 100 })[0].add).toBeCloseTo(s2.slbBuff, 12);
  });

  test("zenkai: raw Speed ≥ 2001 on a max plan; accel with ground/distance/late-phase modifiers; target before it capped at 30 − F (− SLB); HP 0 → minimum speed immediately", () => {
    expect(zenkaiSpeedCap(2001, 0)).toBeCloseTo(29, 12);
    expect(zenkaiSpeedCap(2500, 0)).toBeCloseTo(30 - (1 + 499 / 999), 12);
    expect(zenkaiSpeedCap(3500, 0.2)).toBeCloseTo(28 - 0.2, 12);
    const fast: Partial<StaminaInput> = { stats: { ...defaults.stats, speed: 2001 }, style: 4, aptitude: { ground: "B", distance: "E", style: "A" } };
    const { ctx, state } = setup(fast);
    // Ground B 0.9, distance E 0.6 (acceleration), Oikomi late-race coefficient 0.997.
    const accel = (0.068 * 0.0006 * Math.sqrt(500 * ctx.stats.power) * 0.9 * 0.6 * 0.997) / 2.2 ** 1.5;
    expect(zenkaiAccel(ctx)).toBeCloseTo(accel, 15);
    expect(state.zenkaiEnabled).toBe(true);
    expect(setup({ stats: { ...defaults.stats, speed: 2000 } }).state.zenkaiEnabled).toBe(false);
    const plan = { speed: lastSpurtSpeedMax(ctx), startMeter: 1500, isMax: true };
    const view = { section: 18, phase: 2, meter: 1600, spurtPlan: plan };
    const before = drive(state, constRng(0.5), 100, 1, { ...view, speed: plan.speed - 1 });
    expect(before.every((m) => m.zenkai === 0 && m.cap === Infinity)).toBe(true);
    // Reached: the bonus grows by accel x dt every frame with no limit; the pre-bonus target is capped at 30 − F.
    const frames = drive(state, constRng(0.5), 102, 100, { ...view, speed: plan.speed });
    expect(state.zenkaiActive).toBe(true);
    expect(frames[frames.length - 1].zenkai - frames[0].zenkai).toBeCloseTo(accel * 100, 6);
    expect(frames[1].cap).toBeCloseTo(29, 12);
    // Not on a non-max plan.
    const { state: off } = setup(fast);
    expect(drive(off, constRng(0.5), 0, 1, { ...view, spurtPlan: { ...plan, isMax: false }, speed: plan.speed }).every((m) => m.zenkai === 0)).toBe(true);

    // In a run: out of HP during Zenkai drops speed to minimum speed at once; without Zenkai it decelerates.
    const runFrames = (speed: number) => {
      const input = { ...defaults, stats: { ...defaults.stats, speed, stamina: 2500 } };
      const c = raceContext(input, kyoto2200);
      const out: RunFrame[] = [];
      simulateRun(c, createRng(1), { heals: [{ meter: 2150, pct: -100 }] }, initMechanics(input, c, createRng(1), field({})), (f) => out.push({ ...f }));
      const empty = out.findIndex((f) => f.hp === 0);
      return { c, before: out[empty - 1], at: out[empty] ?? out[out.length - 1], next: out[empty + 1] };
    };
    const z = runFrames(2500);
    expect(z.before.speed).toBeGreaterThan(lastSpurtSpeedMax(z.c));
    expect(Math.min(z.at.speed, z.next?.speed ?? Infinity)).toBeCloseTo(z.c.minSpeed, 9);
    const plain = runFrames(2000);
    expect(plain.next.speed).toBeGreaterThan(plain.c.minSpeed + 0.5);
  });

  test("zenkai: grows at two thirds of the flat rate while uphill (BaseAccel 0.0004 vs 0.0006); gentle slopes and downhills keep the flat rate", () => {
    const course: Course = { ...kyoto2200, id: 99_004, slopes: [
      { start: 1600, end: 1700, slope: 15_000 }, { start: 1800, end: 1900, slope: 5_000 }, { start: 2000, end: 2100, slope: -15_000 },
    ] };
    const { ctx, state } = setup({ stats: { ...defaults.stats, speed: 2001 } }, field({}), constRng(0.999), course);
    const view = { section: 18, phase: 2, spurtPlan: { speed: lastSpurtSpeedMax(ctx), startMeter: 1500, isMax: true }, speed: 30 };
    drive(state, constRng(0.5), 100, 0, { ...view, meter: 1550 }); // starts on flat ground
    const growth = (from: number, meter: number) => {
      const start = state.zenkaiBonus;
      const frames = drive(state, constRng(0.5), from, 1, { ...view, meter });
      return (frames[frames.length - 1].zenkai - start) / (16 * DT);
    };
    const flat = growth(100 + DT, 1550);
    expect(flat).toBeCloseTo(zenkaiAccel(ctx), 9);
    expect(growth(100 + 17 * DT, 1650)).toBeCloseTo((flat * 2) / 3, 9);
    expect(growth(100 + 33 * DT, 1850)).toBeCloseTo(flat, 9);
    expect(growth(100 + 49 * DT, 2050)).toBeCloseTo(flat, 9);
  });
});

test("mechanics are allocation-light: 1000 runs with mechanics stay within the budget", () => {
  const input = { ...defaults, toggles: { ...defaults.toggles, kakari: true } };
  const ctx = raceContext(input, { ...kyoto2200, length: 3200 });
  const rng = createRng(3);
  expect(cpuMs(() => {
    for (let i = 0; i < 1000; i++) simulateRun(ctx, rng, { heals: [] }, initMechanics(input, ctx, rng));
  })).toBeLessThan(1000);
});

describe("toggled mechanics", () => {
  const on = (over: Partial<StaminaInput["toggles"]>, extra: Partial<StaminaInput> = {}): Partial<StaminaInput> =>
    ({ ...extra, toggles: { dueling: false, spotStruggle: false, kakari: false, ...over } });
  const partners = field({ pSameStyleFrontRunner: 1, pDuelPartner: 1 });

  test("kakari toggle off → never rushed, even at wiz 1", () => {
    const input = { ...defaults, stats: { ...defaults.stats, wisdom: 1 } };
    const ctx = raceContext(input, kyoto2200);
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) expect(initMechanics(input, ctx, rng).rushSection).toBe(0);
    const enabled = { ...input, toggles: { ...input.toggles, kakari: true } };
    expect(initMechanics(enabled, raceContext(enabled, kyoto2200), rng).rushSection).toBeGreaterThan(0);
  });

  test("spot struggle only for Front Runner / Oonige; HP ×1.4 / ×3.5, ×3.6 / ×7.7 while rushed; ends at section 9", () => {
    const hpAt = (style: 1 | 2 | 3 | 4 | 5, rushed = false, view: Partial<FrameView> = { section: 3, meter: 400 }) => {
      const { state } = setup(on({ spotStruggle: true }, { style }), partners);
      if (rushed) { state.rushed = true; state.rushNextSnap = 1e9; }
      return drive(state, constRng(0.999), 5, 1, view).map((m) => m.hpMul);
    };
    expect(hpAt(1).every((v) => v === 1.4)).toBe(true);
    expect(hpAt(5).every((v) => v === 3.5)).toBe(true);
    expect(hpAt(1, true).every((v) => v === 3.6)).toBe(true);
    expect(hpAt(5, true).every((v) => v === 7.7)).toBe(true);
    for (const style of [2, 3, 4] as const) expect(hpAt(style).every((v) => v === 1)).toBe(true);
    // Toggle off, no partner, before 150 m, and from section 6 on: no struggle.
    expect(setup(on({}, { style: 1 }), partners).state.ssEnabled).toBe(false);
    const lone = setup(on({ spotStruggle: true }, { style: 1 }), field({ pSameStyleFrontRunner: 0 })).state;
    expect(drive(lone, constRng(0.999), 5, 1, { section: 3, meter: 400 }).every((m) => m.hpMul === 1)).toBe(true);
    expect(hpAt(1, false, { section: 3, meter: 100 }).every((v) => v === 1)).toBe(true);
    expect(hpAt(1, false, { section: 6, meter: 700 }).every((v) => v === 1)).toBe(true);
    // Ends at section 9 even though the duration has not expired, and is once per race.
    const { state } = setup(on({ spotStruggle: true }, { style: 1 }), partners);
    expect(drive(state, constRng(0.999), 5, 0.5, { section: 5, meter: 500 })[0].hpMul).toBe(1.4);
    expect(drive(state, constRng(0.999), 5.6, 0.2, { section: 9, meter: 900 }).every((m) => m.hpMul === 1)).toBe(true);
    expect(drive(state, constRng(0.999), 6, 1, { section: 4, meter: 450 }).every((m) => m.hpMul === 1)).toBe(true);
  });

  test("spot struggle duration (700·guts)^0.5×0.012×styleProf s; target +(500·guts)^0.6×0.0001", () => {
    const { state, ctx } = setup(on({ spotStruggle: true }, { style: 1, aptitude: { ground: "A", distance: "A", style: "B" } }), partners);
    const fx = spotStruggleEffect(ctx.stats.guts, 0.85);
    expect(fx.duration).toBeCloseTo(Math.sqrt(700 * ctx.stats.guts) * 0.012 * 0.85, 9);
    expect(fx.targetSpeedAdd).toBeCloseTo((500 * ctx.stats.guts) ** 0.6 * 0.0001, 9);
    expect(state.pre.ssDuration).toBeCloseTo(fx.duration, 9);
    const frames = drive(state, constRng(0.999), 5, fx.duration + 2, { section: 3, meter: 400 });
    const active = frames.filter((m) => m.hpMul === 1.4);
    expect(active.every((m) => m.add === fx.targetSpeedAdd)).toBe(true);
    expect(active[0].t).toBeCloseTo(5, 9);
    expect(active[active.length - 1].t).toBeGreaterThan(5 + fx.duration - 2 * DT);
    expect(active[active.length - 1].t).toBeLessThan(5 + fx.duration);
    expect(frames[frames.length - 1].add).toBe(0);
  });

  test("dueling: final straight only, needs HP ≥ 15%, ends below 5%; +(200·guts)^0.708×0.0001 target", () => {
    const { state, ctx } = setup(on({ dueling: true }), partners);
    const fx = duelingEffect(ctx.stats.guts);
    expect(fx.targetSpeedAdd).toBeCloseTo((200 * ctx.stats.guts) ** 0.708 * 0.0001, 9);
    expect(fx.accelAdd).toBeCloseTo((160 * ctx.stats.guts) ** 0.59 * 0.0001, 9);
    const fs = ctx.finalStraightStart;
    const view = (meter: number, pct: number) => ({ meter, hp: (pct / 100) * ctx.maxHp, section: 20, phase: 3 });
    // Before the final straight: nothing.
    expect(drive(state, constRng(0.999), 0, 3, view(fs - 50, 80)).every((m) => m.add === 0)).toBe(true);
    // On it: HP 14% blocks the start (even after the 2 s clock), 80% starts it.
    expect(drive(state, constRng(0.999), 3, 3, view(fs + 10, 14)).every((m) => m.add === 0)).toBe(true);
    expect(drive(state, constRng(0.999), 6, 1, view(fs + 20, 80)).every((m) => m.add === fx.targetSpeedAdd)).toBe(true);
    // Below 5% ends it, and it cannot restart under 15%.
    expect(drive(state, constRng(0.999), 7, 1, view(fs + 40, 4.9)).every((m) => m.add === 0)).toBe(true);
    expect(drive(state, constRng(0.999), 8, 1, view(fs + 60, 10)).every((m) => m.add === 0)).toBe(true);
    // Proximity clock: exactly 2 s after entering with healthy HP.
    const fresh = setup(on({ dueling: true }), partners).state;
    expect(drive(fresh, constRng(0.999), 20, 3, view(fs + 1, 80)).find((m) => m.add > 0)!.t).toBeCloseTo(22, 9);
    // No partner, or toggle off: never.
    const none = setup(on({ dueling: true }), field({ pDuelPartner: 0 })).state;
    expect(drive(none, constRng(0.999), 20, 4, view(fs + 1, 80)).every((m) => m.add === 0)).toBe(true);
    const off = setup(on({}), partners).state;
    expect(drive(off, constRng(0.999), 20, 4, view(fs + 1, 80)).every((m) => m.add === 0)).toBe(true);
  });

  test("toggles off → result identical to a run where triggers are impossible", () => {
    const trace = (input: StaminaInput, f: GenericField) => {
      const ctx = raceContext(input, kyoto2200);
      const rng = createRng(7);
      const mech = initMechanics(input, ctx, rng, f);
      const hps: number[] = [];
      const out = simulateRun(ctx, rng, { heals: [] }, mech, (fr) => hps.push(fr.hp));
      return { out, hps };
    };
    const base = { ...defaults, style: 1 as const };
    const bothOn = { ...base, toggles: { ...base.toggles, spotStruggle: true, dueling: true } };
    const off = trace(base, partners);
    const impossible = trace(bothOn, field({ pSameStyleFrontRunner: 0, pDuelPartner: 0 }));
    expect(impossible.out).toEqual(off.out);
    expect(impossible.hps).toEqual(off.hps);
    // Sanity: with the toggles on and partners present the run really changes.
    expect(trace(bothOn, partners).out.finalHp).toBeLessThan(off.out.finalHp);
  });
});
