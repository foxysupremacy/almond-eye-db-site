import { describe, expect, test } from "bun:test";
import { flattenCourse } from "../api/course-format";
import { loadRacetracks, skillsById } from "../data/registry";
import { evaluateSkillForTrack } from "../evaluator";
import type { SkillDetailInput } from "../evaluator/types";
import { computeZonesForSkill } from "../parenting/unique-eval-pure";

const tracks = await loadRacetracks();
const tokyo2400 = flattenCourse(tracks.find((track) => track.id === 10006)!.courses.find((row) => row.id === 10606)!);

function boosts(skill: SkillDetailInput) {
  const zones = computeZonesForSkill(skill as never, tokyo2400, 3);
  return evaluateSkillForTrack(skill, tokyo2400, 3, 9, false, zones, undefined, { skipCanonicalRating: true }).raceImpact?.trace?.boostWindows;
}

describe("boost windows: how far each trigger's effect carries", () => {
  test("Crown of Drifting Snow fires three times and each boost lasts 7.2 s on 2400 m", () => {
    const windows = boosts(skillsById.get(100751)!)!;
    expect(windows.map((w) => [w.triggerIndex, Math.round(w.startMeter)])).toEqual([[0, 1000], [1, 1200], [2, 2000]]);
    for (const w of windows) {
      expect(w.durationSeconds).toBeCloseTo(7.2, 5);
      // The narrow 24 m trigger window of trigger 2 still carries a full-length boost.
      expect(w.endMeter - w.startMeter).toBeGreaterThan(130);
      expect(w.endMeter - w.startMeter).toBeLessThan(200);
    }
  });

  test("a boost that would outlast the race stops at the goal", () => {
    const windows = boosts({ id: -1, rarity: 1, conditionGroups: [
      { condition: "distance_rate>=98", base_time: 30000, effects: [{ type: 27, value: 2500 }] },
    ] } as unknown as SkillDetailInput)!;
    expect(windows).toHaveLength(1);
    expect(windows[0].endMeter).toBe(2400);
  });

  test("a trigger with no timed speed or acceleration effect has no boost window", () => {
    const heal = boosts({ id: -2, rarity: 1, conditionGroups: [
      { condition: "phase==1", base_time: 0, effects: [{ type: 9, value: 550 }] },
    ] } as unknown as SkillDetailInput);
    expect(heal ?? []).toEqual([]);
  });
});
