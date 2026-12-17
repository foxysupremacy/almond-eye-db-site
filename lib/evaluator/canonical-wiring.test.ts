import { describe, expect, test } from "bun:test";
import { loadRacetracks, skillsById, uniqueInheritMap } from "../data/registry";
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

describe("evaluateSkillForTrack takes its grade from the canonical rating engine", () => {
  test("score, tier and stars are the rating session's, and the rating is attached", () => {
    const skillId = 900181; // an inherited unique: rated as itself
    const rating = createApplicationRatingSession({ course, style: 3, racerCount: 9, profile }).evaluate({ skill: skillsById.get(skillId)! });
    const result = evaluate(skillId, 3);
    expect(result.canonicalRating?.score).toBe(rating.score);
    expect(result.score).toBe(rating.score);
    expect(result.tier).toBe(rating.tier);
    expect(result.stars).toBe(rating.stars);
  });

  test("parent mode rates a 3-star unique as its inherited version", () => {
    const result = evaluate(100071, 3, true);
    expect(result.canonicalRating?.evaluatedSkillId).toBe(uniqueInheritMap["100071"]);
  });

  test("a skill that cannot activate keeps the descriptive 'invalid' category and gets F", () => {
    const result = evaluate(900811, 3); // Punkish Bite: ineligible on this course and style
    expect(result.category).toBe("invalid");
    expect(result.canonicalRating?.eligibility.state).toBe("ineligible");
    expect(result.tier).toBe("F");
  });

  test("the breakdown's verdict step shows the canonical grade, not the heuristic one", () => {
    const result = evaluate(900071, 3); // Anchors Aweigh!: canonical C, heuristic A on this course
    expect(result.tier).toBe("C");
    const verdict = result.calculationBreakdown.steps.find((step) => step.title.startsWith("5. "))!;
    expect(verdict.formula).toContain(`Verdict: ${result.tier} Tier`);
  });

  test("activation-only callers can skip the canonical rating", () => {
    const result = evaluate(900181, 3, false, { skipCanonicalRating: true });
    expect(result.canonicalRating).toBeUndefined();
  });

  test("one session is reused per course, style and profile", () => {
    const context = { course, style: 3, racerCount: 9, profile };
    expect(getApplicationRatingSession(context)).toBe(getApplicationRatingSession({ ...context, profile: defaultRaceImpactProfile() }));
    expect(getApplicationRatingSession(context)).not.toBe(getApplicationRatingSession({ ...context, style: 2 }));
  });
});
