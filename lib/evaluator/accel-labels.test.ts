import { describe, expect, test } from "bun:test";
import { flattenCourse } from "../api/course-format";
import { loadRacetracks, skillsById } from "../data/registry";
import { computeZonesForSkill } from "../parenting/unique-eval-pure";
import "../skill-rating/application";
import { evaluateSkillForTrack } from "./evaluator";

const tracks = await loadRacetracks();
const kyoto2200 = flattenCourse(tracks.find((track) => track.id === 10008)!.courses.find((row) => row.id === 10808)!);
const evaluate = (id: number, style: 1 | 2 | 3 | 4 = 1) => {
  const skill = skillsById.get(id)!;
  return evaluateSkillForTrack(skill, kyoto2200, style, 9, false, computeZonesForSkill(skill, kyoto2200, style), undefined, { skipRaceImpact: true, ratingDetail: "summary" });
};

describe("acceleration labels agree with the grade", () => {
  test("acceleration out of the gate is Start Accel, not Dead Accel", () => {
    for (const id of [200531, 202691]) { // Fortune Favors the Fast, Out in front!
      const result = evaluate(id);
      expect(result.category).toBe("start_accel");
      expect(result.primaryBadge.label).toBe("Start Accel");
      expect(/dead|wast/i.test(result.verdictSummary)).toBe(false);
      expect(result.specialEffects.some((e) => e.id === "dead_accel_dynamic")).toBe(false);
    }
  });

  test("a late skill that also raises speed is described by its speed", () => {
    for (const id of [100141, 100871]) { // Plancha ☆ Ganador, Silent Letter
      const result = evaluate(id);
      expect(result.category).toBe("late_speed");
      expect(/dead accel/i.test(result.verdictSummary)).toBe(false);
      expect(result.specialEffects.some((e) => e.id === "late_accel_part")).toBe(true);
    }
  });

  test("acceleration that gains almost nothing stays Dead Accel", () => {
    expect(evaluate(100101, 3).category).toBe("dead_accel"); // Victory Shot!
  });

  test("no skill labelled Dead Accel is graded C or better", () => {
    const wrong = [...skillsById.values()].filter((s) => s.conditionGroups?.some((g) => g.effects.some((e) => e.type === 31))).flatMap((skill) => ([1, 3] as const).flatMap((style) => {
      const result = evaluate(skill.id, style);
      return result.category === "dead_accel" && ["S", "A", "B", "C"].includes(result.tier ?? "") ? [`${skill.id} ${skill.nameEn} ${result.tier}`] : [];
    }));
    expect(wrong).toEqual([]);
  }, 60_000);
});
