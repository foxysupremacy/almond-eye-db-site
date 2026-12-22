import { describe, expect, test } from "bun:test";
import { flattenCourse } from "../api/course-format";
import { loadRacetracks, skillsById } from "../data/registry";
import type { SkillDetailInput } from "../evaluator/types";
import { isInheritedSkillIdPattern } from "../mechanics/wit-limit-break";
import { applicationRatingEnvironment } from "../skill-rating/application";
import { defaultRaceImpactProfile } from "./profile";
import { scoreSkill, simulateBaseline } from "./score";
import {
  cachedBaselineRun, generateRaceTrace, resumeStateFor, scalingFor, simulateFinishTime, simulateRun, simulateRunWindows, simulationInputFor, triggerValues, zenkaiStartMeter, NO_EFFECT,
} from "./trace";

const tracks = await loadRacetracks();
const tokyo2400 = flattenCourse(tracks.find((track) => track.id === 10006)!.courses.find((row) => row.id === 10606)!);
const profile = defaultRaceImpactProfile();
const withStats = (stats: Partial<typeof profile.stats>) => ({ ...profile, stats: { ...profile.stats, ...stats } });
const input = (p = profile, style: 1 | 2 | 3 | 4 = 3) => simulationInputFor(tokyo2400, p, style, 1);
const score = (skill: SkillDetailInput, p = profile) => scoreSkill({ skill, course: tokyo2400, raceParams: { groundCondition: 1 }, style: 3, racerCount: 9, profile: p }).meanBashin;
const skill = (id: number, rarity: number, condition: string, effects: { type: number; value: number }[]) =>
  ({ id, rarity, conditionGroups: [{ condition, base_time: 20000, effects }] }) as unknown as SkillDetailInput;

describe("Zenkai Spurt in the Rankings engine", () => {
  test("needs raw Speed 2001: below it the race is exactly the one without Zenkai", () => {
    const eligible = input(withStats({ speed: 2001 })), below = input(withStats({ speed: 2000 }));
    expect(simulateFinishTime(eligible, [])).toBeLessThan(simulateFinishTime({ ...eligible, zenkai: null }, []) - 0.05);
    expect(simulateFinishTime(below, [])).toBe(simulateFinishTime({ ...below, zenkai: null }, []));
  });

  test("target speed grows at 0.068 x a / (L/1000)^1.5 per second once full spurt speed is reached", () => {
    // Flat, so slopes do not move the target.
    const flat = { ...input(), slopes: [] };
    const points = simulateRun(flat, null, 0, NO_EFFECT).points;
    const end = points.at(-2)!, start = points.findLast((p) => p.t <= end.t - 10)!;
    const a = Math.sqrt(500 * flat.stats.power) * 0.0006; // Late Surger late-race acceleration coefficient is 1
    expect((end.targetSpeed - start.targetSpeed) / (end.t - start.t)).toBeCloseTo((0.068 * a) / 2.4 ** 1.5, 5);
  });

  test("a resumed run finishes at exactly the same time as a full run", () => {
    const window = { meter: 2050, duration: 4.8, values: { ...NO_EFFECT, target: 0.35 } };
    const base = cachedBaselineRun(input());
    expect(simulateFinishTime(base.input, [window], resumeStateFor(base.states, 2050))).toBeCloseTo(simulateFinishTime(base.input, [window]), 9);
  });

  test("Ability 48 is worth something during Zenkai, more when stronger, and nothing without Zenkai", () => {
    const zenkai = (value: number) => skill(-value, 1, "run_at_full_speed_random==1", [{ type: 48, value }]);
    expect(score(zenkai(2000))).toBeGreaterThan(0.1);
    expect(score(zenkai(4000))).toBeGreaterThan(score(zenkai(2000)));
    expect(score(zenkai(4000), withStats({ speed: 2000 }))).toBe(0);
  });

  test("a 'random point at Zenkai Spurt' trigger only fires where Zenkai is running", () => {
    const star = skillsById.get(204262)!; // Twinkling Star
    const result = scoreSkill({ skill: star, course: tokyo2400, raceParams: { groundCondition: 1 }, style: 3, racerCount: 9, profile, withSamples: true });
    const active = cachedBaselineRun(input()).states.find((s) => s.zenkaiAdd != null)!.meter;
    expect(Math.min(...result.samples.map((s) => s.meter))).toBeGreaterThanOrEqual(active);
    expect(score(star, withStats({ speed: 2000 }))).toBe(0);
  });
});

test("the trace places a chained Zenkai trigger where Zenkai runs, whatever zones the caller passes", () => {
  const heroine = skillsById.get(101291)!; // Peerless Heroine: trigger 2 is a random point at Zenkai Spurt
  const trace = generateRaceTrace(heroine, { course: tokyo2400, profile, runningStyle: 3, groundCondition: 1 }, 1000, [{ regions: [{ start: 1000, end: 1200 }], isRandom: false }] as never,
    { groupIndex: 0, chained: [{ groupIndex: 1, regions: [{ start: 1600, end: 2400 }], isRandom: true }] });
  const start = zenkaiStartMeter(input(), cachedBaselineRun(input()).states)!;
  expect(trace.boostWindows!.find((w) => w.triggerIndex === 1)!.startMeter).toBeCloseTo((start + 2400) / 2, 0);
});

describe("Wit Limit Break in the Rankings engine", () => {
  const wit = (s: SkillDetailInput, wisdom: number) => {
    const p = withStats({ wisdom });
    return triggerValues(s, 0, 2400, 1, scalingFor(tokyo2400, p, input(p))).values.wit ?? 0;
  };
  const target = [{ type: 27, value: 3500 }];

  test("covers rarity 2-6 above 1200 Wit, never whites or inherited uniques", () => {
    expect(wit(skill(-1, 2, "phase==1", target), 1600)).toBeCloseTo(0.8, 6);
    expect(wit(skill(-1, 2, "phase==1", target), 1601)).toBeCloseTo(0.81, 6);
    expect(wit(skill(-1, 2, "phase==1", target), 1200)).toBe(0);
    expect(wit(skill(-1, 1, "phase==1", target), 1600)).toBe(0);
    expect(wit(skillsById.get(91101351)!, 1600)).toBe(0); // evolved succession unique, rarity 6
  });

  test("the id rule for inherited skills matches the registry for every skill", () => {
    const wrong = [...skillsById.keys()].filter((id) => isInheritedSkillIdPattern(id) !== applicationRatingEnvironment.isInheritedSkill!(id));
    expect(wrong).toEqual([]);
  });

  test("a target-speed bonus uses the race phase's coefficient and follows a phase change", () => {
    const flat = { ...input(profile, 4), slopes: [], zenkai: null };
    // From the late leg (phase 2, 0.25) into the last section (phase 3, 0.27) at 2000 m.
    const run = (w: number) => simulateRunWindows(flat, [{ meter: 1950, duration: 6, values: { ...NO_EFFECT, target: 0.35, ...(w ? { wit: w } : {}) } }]).points;
    const at = (points: ReturnType<typeof run>, meter: number) => points.find((p) => p.meter >= meter)!.targetSpeed;
    const plain = run(0), boosted = run(0.8);
    expect(at(boosted, 1980) - at(plain, 1980)).toBeCloseTo(0.35 * 0.8 * 0.25, 6);
    expect(at(boosted, 2030) - at(plain, 2030)).toBeCloseTo(0.35 * 0.8 * 0.27, 6);
  });

  test("raises a gold skill's score, and leaves the default 1200 Wit profile alone", () => {
    const gold = skill(-1, 2, "phase==1", target), white = skill(-1, 1, "phase==1", target);
    expect(score(gold)).toBe(score(white));
    const p = withStats({ wisdom: 1800 });
    expect(score(gold, p)).toBeGreaterThan(score(white, p) * 1.1);
  });
});

test("simulateBaseline and the cached baseline agree with Zenkai on", () => {
  expect(simulateBaseline(tokyo2400, 3, profile, 1).finishTime).toBe(cachedBaselineRun(input()).finishTime);
});
