import { describe, expect, test } from "bun:test";
import { loadRacetracks, skillsById } from "../data/registry";
import { flattenCourse } from "../api/course-format";
import { defaultRaceImpactProfile } from "../race-impact/profile";
import { evaluateUniqueSkillFromSkill } from "../parenting/unique-eval-pure";
import { getApplicationRatingSession, workerRatingData } from "./application";
import { createWorkerRatingEnvironment, getCachedRatingSession } from "./environment";

const tracks = await loadRacetracks();
const course = flattenCourse(tracks.find((track) => track.id === 10008)!.courses.find((row) => row.id === 10810)!);

describe("worker rating environment", () => {
  const environment = createWorkerRatingEnvironment(structuredClone(workerRatingData()));

  test("grades inherited and evolved uniques exactly like the main thread", () => {
    const profile = { ...defaultRaceImpactProfile(), stats: { ...defaultRaceImpactProfile().stats, wisdom: 2000 } };
    const context = { course, style: 3, racerCount: 9, profile };
    for (const id of [900181, 900321, 91101351, 91101411]) {
      const skill = skillsById.get(id)!;
      const main = getApplicationRatingSession(context).evaluate({ skill });
      const worker = getCachedRatingSession(context, environment).evaluate({ skill });
      expect({ id, score: worker.score, tier: worker.tier }).toEqual({ id, score: main.score, tier: main.tier });
    }
  });

  test("the parent picker's grade is the same with the worker environment", () => {
    for (const id of [900181, 91101351]) {
      const skill = skillsById.get(id)!;
      const main = evaluateUniqueSkillFromSkill(skill, course, 3);
      const worker = evaluateUniqueSkillFromSkill(skill, course, 3, { ratingEnvironment: environment });
      expect({ id, tier: worker.tier, score: worker.score }).toEqual({ id, tier: main.tier, score: main.score });
    }
  });

  test("a gold skill's white version cannot be resolved without the registry: missing, never the gold", () => {
    const gold = [...skillsById.values()].find((skill) => skill.rarity === 2)!;
    expect(environment.resolveVariant?.(gold, "parent-factor")).toBeNull();
  });
});
