import { describe, expect, test } from "bun:test";
import { flattenCourse } from "../api/course-format";
import { loadRacetracks, skillsById, uniqueInheritMap } from "../data/registry";
import { computeZonesForSkill } from "../parenting/unique-eval-pure";
import { gradeBashin } from "../race-impact/grade";
import { defaultRaceImpactProfile } from "../race-impact/profile";
import { scoreSkill } from "../race-impact/score";
import "../skill-rating/application"; // main-thread rating environment, as the site has
import { evaluateSkillForTrack } from "./evaluator";

const tracks = await loadRacetracks();
const kyoto2200 = flattenCourse(tracks.find((track) => track.id === 10008)!.courses.find((row) => row.id === 10808)!);
const tokyo1600 = flattenCourse(tracks.find((track) => track.id === 10006)!.courses.find((row) => row.length === 1600 && row.terrain === 1)!);
const profile = defaultRaceImpactProfile();

function evaluate(skillId: number, style: 1 | 2 | 3 | 4 = 3, parent = false, course = kyoto2200) {
  const skill = skillsById.get(skillId)!;
  return evaluateSkillForTrack(skill, course, style, 9, parent, computeZonesForSkill(skill, course, style), undefined, { skipRaceImpact: true });
}

describe("gradeBashin", () => {
  test("cut-offs at 2000 m, by class", () => {
    expect([1.9, 1.45, 1.05, 0.7, 0.2, 0.19].map((b) => gradeBashin(b, 2000, "own").tier)).toEqual(["S", "A", "B", "C", "D", "F"]);
    expect([0.65, 0.47, 0.3, 0.17, 0.05, 0.04].map((b) => gradeBashin(b, 2000, "inherited").tier)).toEqual(["S", "A", "B", "C", "D", "F"]);
  });

  test("the same gain grades higher in a shorter race, and points rise with the gain", () => {
    expect(gradeBashin(1.2, 1200, "own").tier).toBe("S");
    expect(gradeBashin(1.2, 3200, "own").tier).toBe("C");
    const points = [0, 0.1, 0.5, 0.9, 1.3, 1.8, 2.5, 4].map((b) => gradeBashin(b, 2000, "own").score);
    expect(points).toEqual([...points].sort((a, b) => a - b));
    expect(points[0]).toBe(0);
  });
});

describe("speed and acceleration skills are graded by the Rankings engine", () => {
  test("the grade is the Rankings Bashin on the same course and style", () => {
    const skill = skillsById.get(100271)!; // Let's Anabolic!
    const bashin = scoreSkill({ skill, course: kyoto2200, raceParams: {}, style: 3, racerCount: 9, profile }).expectedBashin;
    const result = evaluate(100271);
    expect(result.raceGrade?.bashin).toBe(bashin);
    expect({ score: result.score, tier: result.tier, stars: result.stars }).toEqual(gradeBashin(bashin, 2200, "own"));
    expect(result.canonicalRating).toBeUndefined();
  });

  test("a remembered grade changes with the stat profile, course and style", () => {
    const skill = skillsById.get(200331)!;
    const run = (style: 1 | 3, course = kyoto2200, speed = 2200) => evaluateSkillForTrack(skill, course, style, 9, false, [], undefined,
      { skipRaceImpact: true, raceImpactProfile: { ...profile, stats: { ...profile.stats, speed } } }).raceGrade?.bashin;
    const first = run(3);
    expect(run(3)).toBe(first);
    expect(run(1)).not.toBe(first);
    expect(run(3, kyoto2200, 1200)).not.toBe(first);
    expect(run(3, { ...kyoto2200, slopes: [] })).not.toBe(first);
  });

  test("golds and uniques spread over the grades instead of nearly all being S", () => {
    const tiers = [...skillsById.values()].filter((s) => s.rarity >= 2 && s.rarity <= 5).map((s) => evaluate(s.id)).filter((r) => r.raceGrade?.fires).map((r) => r.tier);
    const share = (tier: string) => tiers.filter((t) => t === tier).length / tiers.length;
    expect(tiers.length).toBeGreaterThan(200);
    expect(share("S")).toBeGreaterThan(0.05);
    expect(share("S")).toBeLessThan(0.25);
    for (const tier of ["A", "B", "C", "D"]) expect(share(tier)).toBeGreaterThan(0.05);
  }, 30_000);

  test("a skill that scales with stats or HP gets a grade (it was Unrated)", () => {
    expect(evaluate(110621).tier).not.toBeNull(); // Rolling Power Drive!?
  });

  test("parent mode grades the inherited version, against other inherited skills", () => {
    const result = evaluate(100271, 3, true);
    expect(result.raceGrade?.skillId).toBe(uniqueInheritMap["100271"]);
    expect(result.raceGrade?.scale).toBe("inherited");
  });

  test("healing on a speed skill is a small bonus, 2 points per 1% HP; Bashin is unchanged", () => {
    const rose = evaluate(110301); // Drain for Rose: speed + 5.5% HP
    const speedOnly = gradeBashin(rose.raceGrade!.bashin, 2200, "own");
    expect(rose.raceGrade?.recoveryHpPercent).toBeCloseTo(5.5, 6);
    expect(rose.raceGrade?.recoveryPoints).toBe(11);
    expect(rose.score).toBeCloseTo(speedOnly.score + 11, 6);
    expect([rose.raceGrade?.score, rose.raceGrade?.tier, rose.raceGrade?.stars]).toEqual([rose.score, rose.tier, rose.stars]);
    expect(rose.tier).not.toBe("S"); // a heal alone must not make a skill S
    expect(rose.raceGrade?.bashin).toBe(scoreSkill({ skill: skillsById.get(110301)!, course: kyoto2200, raceParams: {}, style: 3, racerCount: 9, profile }).expectedBashin);
  });

  test("healing earns nothing up to 2000 m", () => {
    const rose = evaluate(110301, 3, false, tokyo1600);
    expect(rose.raceGrade?.fires).toBe(true);
    expect(rose.raceGrade?.recoveryPoints ?? 0).toBe(0);
    expect(rose.score).toBe(gradeBashin(rose.raceGrade!.bashin, 1600, "own").score);
  });

  test("an HP cost is reported, not counted; Gamester's random cost is about 1% HP, not 100%", () => {
    const gamester = evaluate(202031);
    expect(gamester.raceGrade?.recoveryHpPercent).toBeCloseTo(-1, 6);
    expect(gamester.raceGrade?.recoveryPoints).toBeUndefined();
    expect(gamester.score).toBeGreaterThan(0);
  });

  test("a skill that cannot activate gets F", () => {
    const result = evaluate(900811); // Punkish Bite
    expect(result.category).toBe("invalid");
    expect(result.tier).toBe("F");
  });
});

describe("everything else keeps the rating engine", () => {
  test("a healing skill", () => {
    const heal = [...skillsById.values()].find((s) => s.rarity === 2 && s.conditionGroups.every((g) => g.effects.every((e) => e.type === 9 && (e.value ?? 0) > 0)))!;
    const result = evaluate(heal.id);
    expect(result.raceGrade).toBeUndefined();
    expect(result.canonicalRating).toBeDefined();
  });

  test("a skill with a condition the zone engine cannot read does not throw", () => {
    expect(() => evaluate(112102111)).not.toThrow();
  });
});

test("condition analysis is attached for the panel's assumed labels", () => {
  expect(evaluate(100271).conditionAnalysis?.scenarios.length).toBeGreaterThan(0);
});
