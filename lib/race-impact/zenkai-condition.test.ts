import { describe, expect, test } from "bun:test";
import { flattenCourse } from "../api/course-format";
import { loadRacetracks, skillsById } from "../data/registry";
import { Conditions } from "../skill-engine/conditions";
import type { SkillDetailInput } from "../evaluator/types";
import { resolveConditionGroup } from "./condition-group";
import { defaultRaceImpactProfile } from "./profile";
import { scoreSkill } from "./score";
import { cachedBaselineRun, simulationInputFor, zenkaiStartMeter } from "./trace";

const tracks = await loadRacetracks();
const course = (id: number) => flattenCourse(tracks.flatMap((t) => t.courses).find((row) => row.id === id)!);
const tokyo1600 = course(10602), kyoto2200 = course(10808);
const base = defaultRaceImpactProfile();
const slow = { ...base, stats: { ...base.stats, speed: 2000 } };
const LAME = 112102111, SABRAGE = 112102211; // Lame à l'éclat doré, Sabrage de Noël
const run = (skill: SkillDetailInput, c = tokyo1600, profile = base) =>
  scoreSkill({ skill, course: c, raceParams: { groundCondition: 1 }, style: 3, racerCount: 9, profile, withSamples: true });
const only = (id: number, group: number): SkillDetailInput => {
  const skill = skillsById.get(id)!;
  return { ...skill, id: -id - group, conditionGroups: [skill.conditionGroups[group]] };
};

test("the zone engine knows every condition in the skill data", () => {
  const unknown = new Set<string>();
  for (const skill of skillsById.values()) for (const g of skill.conditionGroups ?? []) {
    for (const m of `${g.condition ?? ""}&${g.precondition ?? ""}`.matchAll(/([a-z_0-9]+)\s*(?:==|!=|>=|<=|>|<)/g)) if (!(m[1] in Conditions)) unknown.add(m[1]);
  }
  expect([...unknown]).toEqual([]);
});

describe("is_run_at_full_speed: accelerate, or gain speed instead when Zenkai has already started", () => {
  test("both skills work on mile courses and stay off at 2200 m", () => {
    for (const id of [LAME, SABRAGE]) {
      expect(run(skillsById.get(id)!).meanBashin).toBeGreaterThan(0.5);
      expect(run(skillsById.get(id)!, kyoto2200).groupIndex).toBeNull();
    }
  });

  test("before Zenkai the acceleration fires; from its start on, the speed boost fires at the moment Zenkai starts", () => {
    const start = zenkaiStartMeter(...((): [Parameters<typeof zenkaiStartMeter>[0], Parameters<typeof zenkaiStartMeter>[1]] => {
      const input = simulationInputFor(tokyo1600, base, 3, 1);
      return [input, cachedBaselineRun(input).states];
    })())!;
    const both = run(skillsById.get(LAME)!), accel = run(only(LAME, 1)), speed = run(only(LAME, 0));
    expect(Math.max(...both.samples.map((s) => s.meter))).toBeLessThanOrEqual(start);
    expect(both.samples.length).toBe(accel.samples.length);
    accel.samples.forEach((sample, i) => {
      if (sample.meter < start) expect(both.samples[i]).toEqual(sample);
      else expect(both.samples[i].bashin).toBeCloseTo(speed.samples[0].bashin, 5);
    });
  });

  test("without Zenkai (raw Speed 2000) only the acceleration can fire", () => {
    expect(run(skillsById.get(LAME)!, tokyo1600, slow).meanBashin).toBeCloseTo(run(only(LAME, 1), tokyo1600, slow).meanBashin, 6);
    expect(run(only(LAME, 0), tokyo1600, slow).meanBashin).toBe(0);
  });

  test("the trigger shown for the skill is the acceleration, its normal case", () => {
    expect(resolveConditionGroup(skillsById.get(LAME)!, tokyo1600, {}, 3)!.index).toBe(1);
  });
});
