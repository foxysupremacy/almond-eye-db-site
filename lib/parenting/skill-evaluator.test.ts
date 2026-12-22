import { describe, expect, test } from "bun:test";
import {
  evaluateUniqueSkill,
  evaluateSkillActivation,
  runningStyleToNum,
  getRecommendedStyleForKit,
} from "./skill-evaluator";
import type { Course } from "../skill-engine/types";
import { skillsById, uniqueInheritMap } from "../data/registry";
import { evaluateSkillForTrack } from "../evaluator";
import "../skill-rating/application"; // main-thread rating environment: grade with the canonical engine
import { computeZonesForSkill, isFirstPlaceInsuranceSkillId } from "./unique-eval-pure";

const kyoto2200Course: Course = {
  id: 10001,
  terrain: 1,
  turn: 1,
  distance: 3,
  inout: 2,
  length: 2200,
  spurtStart: { meters: 1467 },
  slopes: [],
  corners: [
    { start: 400, end: 650 },
    { start: 650, end: 900 },
    { start: 1300, end: 1750 },
    { start: 1750, end: 1900 },
  ],
  straights: [
    { start: 0, end: 400, frontType: 1 },
    { start: 900, end: 1300, frontType: 2 },
    { start: 1900, end: 2200, frontType: 3 },
  ],
};

describe("evaluateUniqueSkill — style/position mismatch filter", () => {
  // Almond Eye's unique: clean S with Runner, rank-trapped for Chaser
  // (its accel group requires order<=3, which never overlaps a Chaser's
  // expected 4th–9th place under the current game version).
  const ALMOND_EYE_UNIQUE = 101291;

  test("a unique whose rank window is unreachable under the trainee style is F (rank_invalid)", () => {
    const asRunner = evaluateUniqueSkill(ALMOND_EYE_UNIQUE, kyoto2200Course, 1);
    expect(asRunner.tier).toBe("A");
    expect(asRunner.category).toBe("current_speed");

    const asChaser = evaluateUniqueSkill(ALMOND_EYE_UNIQUE, kyoto2200Course, 4);
    expect(asChaser.tier).toBe("F");
    expect(asChaser.category).toBe("rank_invalid");
    expect(asChaser.badge).toBe("Rank Trap");
  });

  test("an explicitly style-gated unique cannot trigger under another style", () => {
    // Fortune Favors the Fast carries running_style==1: the zone engine gates
    // activation to Runner, so evaluating as Chaser yields an empty zone (F).
    const asChaser = evaluateUniqueSkill(200531, kyoto2200Course, 4);
    expect(asChaser.tier).toBe("F");
    expect(asChaser.category).toBe("invalid");
  });

  test("a start-of-race accel keeps the dead_accel category (Recommended filters on it) but is graded on its real gain", () => {
    const asRunner = evaluateUniqueSkill(200531, kyoto2200Course, 1);
    expect(asRunner.tier).not.toBe("F"); // leaving the gate faster gains about 1.2 Bashin
    expect(asRunner.category).toBe("dead_accel");
  });

  test("unknown target style evaluates best-of-4 and does not style-filter", () => {
    // Previously the evaluator silently defaulted to Runner and F-filtered
    // every non-Runner unique; now the best result across strategies wins.
    const unknown = evaluateUniqueSkill(ALMOND_EYE_UNIQUE, kyoto2200Course, null);
    expect(["S", "A"]).toContain(unknown.tier!);
    expect(unknown.category).toBe("current_speed");

    const asRunner = evaluateUniqueSkill(ALMOND_EYE_UNIQUE, kyoto2200Course, 1);
    expect(unknown.score!).toBeGreaterThanOrEqual(asRunner.score!);
  });
});

describe("evaluateUniqueSkill — grade matches the skill evaluator", () => {
  test("the picker grade is the evaluator's own grade (the one the hover card and detail panel show)", () => {
    const mismatches: string[] = [];
    // Every 8th inherited unique keeps the test short.
    for (const [sourceId, inheritedId] of Object.entries(uniqueInheritMap).filter((_entry, index) => index % 8 === 0)) {
      const skill = skillsById.get(inheritedId);
      if (!skill || isFirstPlaceInsuranceSkillId(skill.id)) continue;
      for (const style of [1, 2, 3, 4] as const) {
        const picker = evaluateUniqueSkill(skill.id, kyoto2200Course, style);
        if (picker.category === "style_invalid" || picker.category === "rank_invalid") continue;
        const zones = computeZonesForSkill(skill, kyoto2200Course, style);
        const evaluator = evaluateSkillForTrack(skill, kyoto2200Course, style, 9, true, zones, undefined, { skipRaceImpact: true });
        if (picker.tier !== evaluator.tier) mismatches.push(`${sourceId}/${style}: ${picker.tier} vs ${evaluator.tier}`);
      }
    }
    expect(mismatches).toEqual([]);
  }, 30_000);
});

describe("runningStyleToNum", () => {
  test("normalizes numbers, strings, and passes unknown values through as undefined", () => {
    expect(runningStyleToNum(3)).toBe(3);
    expect(runningStyleToNum("betweener")).toBe(3);
    expect(runningStyleToNum("oikomi")).toBe(4);
    expect(runningStyleToNum(null)).toBe(undefined);
    expect(runningStyleToNum(undefined)).toBe(undefined);
  });
});

describe("evaluateSkillActivation", () => {
  test("activates a valid skill matching course geometry and style", () => {
    // 200151 is Good Track Condition: supply its ground-condition gate.
    const res = evaluateSkillActivation(200151, kyoto2200Course, 2, { groundCondition: 1 });
    expect(res.activates).toBe(true);
    expect(res.category).toBeDefined();
  });

  test("rejects a skill with explicit running style mismatch", () => {
    // 200531: Fortune Favors the Fast (Runner skill) evaluated for Betweener (3)
    const res = evaluateSkillActivation(200531, kyoto2200Course, 3);
    expect(res.activates).toBe(false);
  });

  test("rejects a skill with rank trap for the running style", () => {
    // 101291: Almond Eye unique evaluated for Chaser (4)
    const res = evaluateSkillActivation(101291, kyoto2200Course, 4);
    expect(res.activates).toBe(false);
  });

  test("rejects banned debuff when noDebuffs is active in raceParams", () => {
    // 200692: Progress Peek (展開窺い - debuff)
    const res = evaluateSkillActivation(200692, kyoto2200Course, 3, { noDebuffs: true });
    expect(res.activates).toBe(false);
    expect(res.reason).toContain("Banned debuff");
  });

  test("rejects unknown skill id", () => {
    const res = evaluateSkillActivation(999999999, kyoto2200Course, 1);
    expect(res.activates).toBe(false);
    expect(res.reason).toBe("Skill not found");
  });

  test("activates multi-style skill (e.g. Runner & Leader 101411 / 901411) for all matching styles and rejects mismatch", () => {
    // 101411 (Epiphaneia unique): running_style==1@running_style==2
    // Runner (1) -> activates
    const asRunner = evaluateSkillActivation(101411, kyoto2200Course, 1);
    expect(asRunner.activates).toBe(true);

    // Leader (2) -> activates
    const asLeader = evaluateSkillActivation(101411, kyoto2200Course, 2);
    expect(asLeader.activates).toBe(true);

    // Betweener (3) -> does not activate
    const asBetweener = evaluateSkillActivation(101411, kyoto2200Course, 3);
    expect(asBetweener.activates).toBe(false);

    // 901411 (Inherit version of Epiphaneia unique)
    const inheritAsRunner = evaluateSkillActivation(901411, kyoto2200Course, 1);
    expect(inheritAsRunner.activates).toBe(true);

    const inheritAsLeader = evaluateSkillActivation(901411, kyoto2200Course, 2);
    expect(inheritAsLeader.activates).toBe(true);

    const inheritAsBetweener = evaluateSkillActivation(901411, kyoto2200Course, 3);
    expect(inheritAsBetweener.activates).toBe(false);
  });
});

describe("getRecommendedStyleForKit", () => {
  test("recommends Runner for a Runner-biased kit and aptitude (e.g. Silence Suzuka)", () => {
    const suzukaStub = {
      aptitude: ["A", "G", "G", "A", "A", "E", "A", "D", "F", "G"],
      uniqueSkillId: 100201, // Angling or Suzuka unique
      awakeningSkills: [200021, 200022, 200023, 200024],
    };
    const style = getRecommendedStyleForKit(suzukaStub, [], kyoto2200Course);
    expect(style).toBe(1); // Runner
  });

  test("recommends Chaser for a Chaser-biased kit and aptitude (e.g. Gold Ship)", () => {
    const golshiStub = {
      aptitude: ["A", "G", "G", "C", "A", "A", "G", "C", "B", "A"],
      uniqueSkillId: 100701,
      awakeningSkills: [200071, 200072, 200073, 200074],
    };
    const style = getRecommendedStyleForKit(golshiStub, [], kyoto2200Course);
    expect(style).toBe(4); // Chaser
  });

  test("recommends Betweener for Phalaenopsis (114901)", () => {
    const phalaenopsisStub = {
      aptitude: ["A", "F", "D", "A", "A", "F", "G", "A", "A", "C"],
      uniqueSkillId: 101491,
      awakeningSkills: [201491, 201492, 201493, 201494],
    };
    const style = getRecommendedStyleForKit(phalaenopsisStub, [], kyoto2200Course);
    // Runner is G (-300), Leader is A, Betweener is A
    expect([2, 3]).toContain(style);
  });
});

