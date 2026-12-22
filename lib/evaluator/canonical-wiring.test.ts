import { describe, expect, test } from "bun:test";
import { loadRacetracks, goldToWhiteMap, skillsById } from "../data/registry";
import { flattenCourse } from "../api/course-format";
import { defaultRaceImpactProfile } from "../race-impact/profile";
import { createApplicationRatingSession, getApplicationRatingSession } from "../skill-rating/application";
import { computeZonesForSkill } from "../parenting/unique-eval-pure";
import { evaluateSkillForTrack } from "./evaluator";

const tracks = await loadRacetracks();
const course = flattenCourse(tracks.find((track) => track.id === 10008)!.courses.find((row) => row.id === 10810)!);
const profile = defaultRaceImpactProfile();

function evaluate(skillId: number, style: 1 | 2 | 3 | 4, parent = false, options = {}) {
  const skill = skillsById.get(skillId)!;
  return evaluateSkillForTrack(skill, course, style, 9, parent, computeZonesForSkill(skill, course, style), undefined, { skipRaceImpact: true, ...options });
}

// Speed and acceleration skills are graded by Rankings Bashin instead (race-grade.test.ts).
const healId = [...skillsById.values()].find((s) => s.rarity === 2 && s.conditionGroups.every((g) => g.effects.every((e) => e.type === 9 && (e.value ?? 0) > 0)) && evaluate(s.id, 3).category !== "invalid")!.id;

describe("healing skills take their grade from the rating engine", () => {
  test("score, tier and stars are the rating session's, and the rating is attached", () => {
    const skillId = healId;
    const rating = createApplicationRatingSession({ course, style: 3, racerCount: 9, profile }).evaluate({ skill: skillsById.get(skillId)! });
    const result = evaluate(skillId, 3);
    expect(result.canonicalRating?.score).toBe(rating.score);
    expect(result.score).toBe(rating.score);
    expect(result.tier).toBe(rating.tier);
    expect(result.stars).toBe(rating.stars);
  });

  test("parent mode rates a gold as its white version", () => {
    const result = evaluate(healId, 3, true);
    expect(result.canonicalRating?.evaluatedSkillId).toBe(goldToWhiteMap[String(healId)].whiteId);
  });

  test("the breakdown's verdict step shows the grade above it, not the heuristic one", () => {
    const result = evaluate(900071, 3); // Anchors Aweigh!: heuristic A on this course
    expect(result.tier).not.toBe("A");
    const verdict = result.calculationBreakdown.steps.find((step) => step.title.startsWith("5. "))!;
    expect(verdict.formula).toContain(`Verdict: ${result.tier} Tier`);
  });

  test("activation-only callers can skip the grade", () => {
    const result = evaluate(900181, 3, false, { skipCanonicalRating: true });
    expect(result.canonicalRating ?? result.raceGrade).toBeUndefined();
  });

  test("one session is reused per course, style and profile", () => {
    const context = { course, style: 3, racerCount: 9, profile };
    expect(getApplicationRatingSession(context)).toBe(getApplicationRatingSession({ ...context, profile: defaultRaceImpactProfile() }));
    expect(getApplicationRatingSession(context)).not.toBe(getApplicationRatingSession({ ...context, style: 2 }));
  });
});
