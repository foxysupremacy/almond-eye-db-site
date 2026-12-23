import { describe, it, expect } from "bun:test";
import {
  isSkillMatchingFilter,
  recommendCardsForParent,
  doesSkillFireOnCourse,
  cardMetaMap,
  skillMetaMap,
} from "./engine";
import type { Course } from "../skill-engine/types";
import { skillsById } from "../data/store-state";
import { scoreSkillValues } from "../parent-autopick/values";
import { defaultRaceImpactProfile } from "../race-impact";

// Kyoto 2200m Outer — spurt line at 1467m, corner 3 spans 1300–1550m
const KYOTO_2200M_COURSE: Course = {
  id: 10808,
  terrain: 1,
  turn: 1,
  distance: 3,
  inout: 3,
  length: 2200,
  spurtStart: { meters: 1467 },
  corners: [
    { start: 400, end: 600, number: 1 },
    { start: 600, end: 800, number: 2 },
    { start: 1300, end: 1550, number: 3 },
    { start: 1550, end: 1797, number: 4 },
  ],
  straights: [
    { start: 0, end: 400, frontType: 1 },
    { start: 800, end: 1300, frontType: 2 },
    { start: 1797, end: 2200, frontType: 1 },
  ],
  slopes: [
    { start: 1050, end: 1375, slope: 10000 },
    { start: 1375, end: 1525, slope: -20000 },
  ],
};

describe("recommendation-engine", () => {
  it("applies the PVP no-debuff policy when checking whether a skill fires", () => {
    // 201152 is a debuff skill banned by the Champions Meeting no-debuff rule.
    expect(doesSkillFireOnCourse(201152, KYOTO_2200M_COURSE, null, { noDebuffs: true })).toBe(false);
  });

  it("correctly filters skills by running style", () => {
    // 200531: Fortune Favors the Fast (Runner skill) -> styles: [1]
    const runnerCheck = isSkillMatchingFilter(200531, 1, null, null);
    expect(runnerCheck.matches).toBe(true);
    expect(runnerCheck.isSpecialized).toBe(true);

    const leaderCheck = isSkillMatchingFilter(200531, 2, null, null);
    expect(leaderCheck.matches).toBe(false);

    // Runaway (5) should inherit Runner (1) skills
    const runawayCheck = isSkillMatchingFilter(200531, 5, null, null);
    expect(runawayCheck.matches).toBe(true);
  });

  it("correctly filters skills by distance and surface", () => {
    // 200681: Ruler of Mile -> distances: [2]
    const mileCheck = isSkillMatchingFilter(200681, null, 2, null);
    expect(mileCheck.matches).toBe(true);
    expect(mileCheck.isSpecialized).toBe(true);

    const mediumCheck = isSkillMatchingFilter(200681, null, 3, null);
    expect(mediumCheck.matches).toBe(false);
  });

  it("recommends cards and excludes skills already in main deck", () => {
    // Empty main deck: cards should be recommended
    const recsNoMain = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      style: 1, // Runner
      distance: 2, // Mile
      surface: 1, // Turf
      limit: 5,
    });
    expect(recsNoMain.length).toBeGreaterThan(0);
    const topCard = recsNoMain[0];
    expect(topCard.totalNewCount).toBeGreaterThan(0);

    // If main deck already has all skills from topCard
    const mainDeckSkills = new Set(topCard.newMatchingSkills.map((s) => s.id));
    const recsWithMain = recommendCardsForParent({
      mainDeckSkillIds: mainDeckSkills,
      style: 1,
      distance: 2,
      surface: 1,
      limit: 5,
    });

    // Top card should have fewer or 0 new matching skills now
    const topCardAfter = recsWithMain.find((r) => r.cardId === topCard.cardId);
    if (topCardAfter) {
      expect(topCardAfter.totalNewCount).toBeLessThan(topCard.totalNewCount);
    }
  });

  it("skips cards that are already equipped in the parent deck", () => {
    const recs = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      equippedParentCardIds: [],
      limit: 5,
    });
    const firstCardId = recs[0].cardId;

    const recsAfterEquipping = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      equippedParentCardIds: [firstCardId],
      limit: 5,
    });

    expect(recsAfterEquipping.some((r) => r.cardId === firstCardId)).toBe(false);
  });

  it("boosts skills that activate on specific course geometry", () => {
    const tokyoCourse = {
      id: 10606,
      trackId: 10006,
      distance: 3 as const,
      terrain: 1 as const,
      turn: 2 as const,
      length: 2400,
      inout: 0,
      corners: [{ start: 400, end: 700 }, { start: 1600, end: 1900 }],
      straights: [{ start: 0, end: 400, frontType: 1 }, { start: 1900, end: 2400, frontType: 2 }],
      slopes: [],
    };

    const recs = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      course: tokyoCourse as any,
      style: 2, // Leader
      limit: 5,
    });

    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0].score).toBeGreaterThan(0);
  });

  it("maps Gold event skills to White skills in parent recommendations", () => {
    // 30153 ([Gentle Moon]) has event Summer Gale (200184). Its spark drops Summer Girl ○ (200182),
    // not the ◎ (200181) the gold upgrades from in training.
    const recs = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      limit: 600,
    });

    const card = recs.find((r) => r.cardId === 30153);
    expect(Boolean(card)).toBe(true);
    // Should NOT contain Summer Gale (200184) directly
    expect(card!.newMatchingSkills.some((s) => s.id === 200184)).toBe(false);

    // Should contain the mapped white skill with originalGoldName (Hachimi: Verdant Wind)
    expect(card!.newMatchingSkills.some((s) => s.id === 200181)).toBe(false);
    const mapped = card!.newMatchingSkills.find((s) => s.id === 200182);
    expect(Boolean(mapped)).toBe(true);
    expect(mapped!.originalGoldName).toBe("Verdant Wind");
    expect(mapped!.rarity).toBe(1);

    // All skills recommended for parent should be White skills (rarity === 1)
    const allWhite = card!.newMatchingSkills.every((s) => s.rarity === 1);
    expect(allWhite).toBe(true);
  });

  it("correctly excludes mapped Gold skills when Main Deck already has the White skill", () => {
    // 200182 = Summer Girl ○ (what the Summer Gale spark drops)
    const recsWithSummerInMain = recommendCardsForParent({
      mainDeckSkillIds: new Set([200182]),
      limit: 600,
    });

    const card = recsWithSummerInMain.find((r) => r.cardId === 30153);
    expect(Boolean(card)).toBe(true);
    expect(card!.newMatchingSkills.some((s) => s.id === 200182)).toBe(false);
    expect(card!.newMatchingSkills.some((s) => s.id === 200184)).toBe(false);
  });

  it("attaches event metadata to skills for Almond Eye (card 30308)", () => {
    const recs = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      limit: 600,
    });

    const almondEye = recs.find((r) => r.cardId === 30308);
    expect(Boolean(almondEye)).toBe(true);

    // Event 1314 Choice 2 grants 203172, which is new
    const event1314Skills = almondEye!.newMatchingSkills.filter(
      (s) => s.eventMeta?.eventId === 1314,
    );
    expect(event1314Skills.length).toBeGreaterThan(0);

    const match = event1314Skills[0];
    expect(Boolean(match.eventMeta)).toBe(true);
    expect(match.eventMeta!.eventNameJp).toBe("そよ風と烈風のセッション");
    expect(match.eventMeta!.totalChoices).toBe(2);
    expect(match.eventMeta!.choiceIndex).toBe(2);
    expect(match.eventMeta!.choiceTextJp).toBe("後半の盛り上がり、すごかったな！");
    expect(match.isRecommendedChoice).toBe(true);

    expect(almondEye!.totalNewCount).toBe(almondEye!.newHintCount + almondEye!.newEventCount);

    // Its event gold Counterclockwise Demon (200024) drops Left Turns ○ (200022), which the card
    // already hints: one hint entry, no second event-sourced copy, no ◎.
    const leftTurns = almondEye!.newMatchingSkills.filter((s) => s.id === 200022);
    expect(leftTurns.length).toBe(1);
    expect(leftTurns[0].source).toBe("hint");
    expect(almondEye!.newMatchingSkills.some((s) => s.id === 200021)).toBe(false);
  });

  it("resolves mutually exclusive event choices and prevents score inflation", () => {
    // Inject a test card with a 2-choice event where both choices have matching skills
    // 200531: Fortune Favors the Fast (Runner skill) -> score ~ 2.0 (specialized)
    // 200681: Ruler of Mile (Mile skill) -> score ~ 0.5 (generic when distance is null)
    const testCardId = 99999;
    cardMetaMap[testCardId] = {
      hints: [],
      events: [200531, 200681],
      nameEn: "Test Card Branching",
      nameJp: "テストカード",
      rarity: 3,
      type: "speed",
      urlName: "99999-test-card",
      eventDetails: [
        {
          eventId: 8888,
          nameEn: "Crossroads of Destiny",
          nameJp: "運命の分岐路",
          choices: [
            {
              index: 1,
              textEn: "Focus on Runner strategy",
              textJp: "逃げ作戦を磨く",
              skillIds: [200531],
            },
            {
              index: 2,
              textEn: "Focus on Mile racing",
              textJp: "マイル戦を磨く",
              skillIds: [200681],
            },
          ],
        },
      ],
    };

    try {
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        style: 1, // Runner (makes 200531 specialized with score 2, 200681 generic with score 0.5)
        limit: 600,
      });

      const testCard = recs.find((r) => r.cardId === testCardId);
      expect(Boolean(testCard)).toBe(true);

      // Both candidate skills should be present for user inspection
      expect(testCard!.newMatchingSkills.length).toBe(2);

      // Both skills should be marked with choiceConflict: true (mapped white IDs: 200532 & 200682)
      const s1 = testCard!.newMatchingSkills.find((s) => s.id === 200532)!;
      const s2 = testCard!.newMatchingSkills.find((s) => s.id === 200682)!;
      expect(Boolean(s1)).toBe(true);
      expect(Boolean(s2)).toBe(true);
      expect(s1.choiceConflict).toBe(true);
      expect(s2.choiceConflict).toBe(true);

      // Higher-scoring branch (Choice 1) is marked as recommended
      expect(s1.isRecommendedChoice).toBe(true);
      // Lower-scoring branch (Choice 2) is marked as alternative
      expect(s2.isRecommendedChoice).toBe(false);

      // Card score must equal the BEST choice score (2.0), NOT the sum of both (2.5)!
      expect(testCard!.score).toBe(2.0);

      // Realistic event count is 1 (only the single choice obtainable in a run)
      expect(testCard!.newEventCount).toBe(1);
      expect(testCard!.totalNewCount).toBe(1);

      // When chainChoicesMap specifies choice 2, only choice 2 skill should be in newMatchingSkills
      const recsWithChoice2 = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        style: 1,
        limit: 600,
        chainChoicesMap: { [`${testCardId}:8888`]: 2 },
      });
      const testCardChoice2 = recsWithChoice2.find((r) => r.cardId === testCardId);
      expect(testCardChoice2!.newMatchingSkills.length).toBe(1);
      expect(testCardChoice2!.newMatchingSkills[0].id).toBe(200682);
    } finally {
      delete cardMetaMap[testCardId];
    }
  });

  it("boosts or demotes skills based on raceParams (pvp conditions)", () => {
    const testSkillId = 999999;
    const testCardId = 999999;
    (skillMetaMap as any)[testSkillId] = {
      nameEn: "Autumn Specialist",
      nameJp: "秋ウマ娘",
      rarity: 1,
      styles: [],
      distances: [],
      surfaces: [],
      isGeneric: true,
      conditions: [{ condition: "season==3&phase==1", base_time: 30000, effects: [{ type: 27, value: 1500 }] }],
    };
    (cardMetaMap as any)[testCardId] = {
      nameEn: "Test Autumn Card",
      nameJp: "テストカード",
      rarity: 3,
      type: "speed",
      hints: [testSkillId],
      events: [],
    };

    const course: Course = {
      id: 10001,
      terrain: 1,
      turn: 1,
      distance: 3,
      inout: 0,
      length: 2000,
      corners: [],
      slopes: [],
      straights: [],
    };

    try {
      // 1. Without raceParams (unset), passes through -> firesOnCourse is true
      expect(doesSkillFireOnCourse(testSkillId, course, null)).toBe(true);

      // 2. With matching raceParams (season: 3 = Autumn) -> firesOnCourse is true
      expect(doesSkillFireOnCourse(testSkillId, course, null, { season: 3 })).toBe(true);

      // 3. With non-matching raceParams (season: 1 = Spring) -> firesOnCourse is false
      expect(doesSkillFireOnCourse(testSkillId, course, null, { season: 1 })).toBe(false);

      // 4. In recommendCardsForParent, matching season gives bonus (score higher) than non-matching
      const recsAutumn = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course,
        raceParams: { season: 3 },
        limit: 1000,
      });
      const autumnCard = recsAutumn.find((r) => r.cardId === testCardId);
      expect(Boolean(autumnCard)).toBe(true);
      expect(autumnCard?.newMatchingSkills[0].firesOnCourse).toBe(true);

      const recsSpring = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course,
        raceParams: { season: 1 },
        limit: 1000,
      });
      const springCard = recsSpring.find((r) => r.cardId === testCardId);
      expect(Boolean(springCard)).toBe(true);
      expect(springCard?.newMatchingSkills[0].firesOnCourse).toBe(false);
      expect((autumnCard?.score ?? 0) > (springCard?.score ?? 0)).toBe(true);
    } finally {
      delete (skillMetaMap as any)[testSkillId];
      delete (cardMetaMap as any)[testCardId];
    }
  });

  it("prioritizes Valid Fastest Accel skills over Dead Accel skills", () => {
    const fastestAccelSkillId = 888001;
    const deadAccelSkillId = 888002;
    const cardFastestId = 888101;
    const cardDeadId = 888102;

    const KYOTO_2200M: Course = {
      id: 10808,
      terrain: 1,
      turn: 1,
      distance: 3,
      inout: 3,
      length: 2200,
      spurtStart: { meters: 1467 },
      corners: [
        { start: 400, end: 600, number: 1 },
        { start: 600, end: 800, number: 2 },
        { start: 1300, end: 1550, number: 3 },
        { start: 1550, end: 1797, number: 4 },
      ],
      straights: [
        { start: 0, end: 400, frontType: 1 },
        { start: 800, end: 1300, frontType: 2 },
        { start: 1797, end: 2200, frontType: 1 },
      ],
      slopes: [
        { start: 1050, end: 1375, slope: 10000 },
        { start: 1375, end: 1525, slope: -20000 },
      ],
    };

    // Fastest Accel: late-race corner (1467m is inside corner 3 [1300-1550], so fires immediately at 1467m)
    (skillMetaMap as any)[fastestAccelSkillId] = {
      nameEn: "Angling Test",
      nameJp: "アングリングテスト",
      rarity: 1,
      styles: [1],
      distances: [3],
      surfaces: [1],
      isGeneric: false,
      conditions: [{ condition: "phase>=2&corner!=0&order==1", base_time: 24000, effects: [{ type: 31, value: 2000 }] }],
    };

    // Dead Accel: final straight (1797m-2200m, +330m after spurtStart 1467m)
    (skillMetaMap as any)[deadAccelSkillId] = {
      nameEn: "Dead Accel Test",
      nameJp: "無効加速テスト",
      rarity: 1,
      styles: [1],
      distances: [3],
      surfaces: [1],
      isGeneric: false,
      conditions: [{ condition: "is_last_straight==1", base_time: 24000, effects: [{ type: 31, value: 2000 }] }],
    };

    (cardMetaMap as any)[cardFastestId] = {
      nameEn: "Fastest Accel Parent Card",
      nameJp: "最速加速親カード",
      rarity: 3,
      type: "speed",
      hints: [fastestAccelSkillId],
      events: [],
    };

    (cardMetaMap as any)[cardDeadId] = {
      nameEn: "Dead Accel Parent Card",
      nameJp: "無効加速親カード",
      rarity: 3,
      type: "speed",
      hints: [deadAccelSkillId],
      events: [],
    };

    try {
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course: KYOTO_2200M,
        style: 1, // Runner
        limit: 1000,
      });

      const cardFastest = recs.find((r) => r.cardId === cardFastestId);
      const cardDead = recs.find((r) => r.cardId === cardDeadId);

      expect(Boolean(cardFastest)).toBe(true);
      expect(Boolean(cardDead)).toBe(true);

      // Card with fastest accel must score dramatically higher than card with dead accel
      expect(cardFastest!.score).toBeGreaterThan(cardDead!.score);

      // Verify tactical metadata is attached
      const fastestSkill = cardFastest!.newMatchingSkills.find((s) => s.id === fastestAccelSkillId);
      expect(Boolean(fastestSkill)).toBe(true);
      expect(fastestSkill!.tacticalCategory).toBe("fastest_accel");
      expect(fastestSkill!.evalTier).toBe("S");
      expect(fastestSkill!.evalStars).toBe(5);

      const deadSkill = cardDead!.newMatchingSkills.find((s) => s.id === deadAccelSkillId);
      expect(Boolean(deadSkill)).toBe(true);
      expect(deadSkill!.tacticalCategory).toBe("dead_accel");
      expect(deadSkill!.evalTier).toBe("F");
    } finally {
      delete (skillMetaMap as any)[fastestAccelSkillId];
      delete (skillMetaMap as any)[deadAccelSkillId];
      delete (cardMetaMap as any)[cardFastestId];
      delete (cardMetaMap as any)[cardDeadId];
    }
  });

  it("gives no credit for running style traps", () => {
    const betweenerOnlySkillId = 888003;
    const testCardId = 888103;

    (skillMetaMap as any)[betweenerOnlySkillId] = {
      nameEn: "Betweener Secret",
      nameJp: "差し秘術",
      rarity: 1,
      styles: [], // Unfiltered in meta styles to simulate a skill that condition-requires Betweener (3)
      distances: [],
      surfaces: [],
      isGeneric: true,
      conditions: [{ condition: "phase>=1&running_style==3" }],
    };

    (cardMetaMap as any)[testCardId] = {
      nameEn: "Trap Parent Card",
      nameJp: "罠親カード",
      rarity: 3,
      type: "speed",
      hints: [betweenerOnlySkillId],
      events: [],
    };

    const course: Course = {
      id: 10001,
      terrain: 1,
      turn: 1,
      distance: 3,
      inout: 0,
      length: 2000,
      corners: [],
      slopes: [],
      straights: [],
    };

    try {
      // Evaluating for Runner (1) with Betweener requirement should not credit the card
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course,
        style: 1, // Runner
        limit: 1000,
      });

      const trapCard = recs.find((r) => r.cardId === testCardId);
      expect(Boolean(trapCard)).toBe(true);
      // A skill that cannot trigger adds nothing
      expect(trapCard!.score).toBe(0);
    } finally {
      delete (skillMetaMap as any)[betweenerOnlySkillId];
      delete (cardMetaMap as any)[testCardId];
    }
  });

  it("drops style-trap skills from recommendations when the skill could still fire", () => {
    const orStyleSkillId = 888004;
    const testCardId = 888104;

    // OR condition keeps the zones alive for every style (phase>=2 branch),
    // so the skill evaluates as firing — but the running_style==3 gate is a
    // hard style trap for a Runner and must be dropped, not just penalized.
    (skillMetaMap as any)[orStyleSkillId] = {
      nameEn: "Backline Secret",
      nameJp: "後方秘術",
      rarity: 1,
      styles: [],
      distances: [],
      surfaces: [],
      isGeneric: true,
      conditions: [
        { condition: "running_style==3@phase>=2", base_time: 24000, effects: [{ type: 31, value: 2000 }] },
      ],
    };

    (cardMetaMap as any)[testCardId] = {
      nameEn: "Style Trap Parent Card",
      nameJp: "罠親カード2",
      rarity: 3,
      type: "speed",
      hints: [orStyleSkillId],
      events: [],
    };

    try {
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course: KYOTO_2200M_COURSE,
        style: 1, // Runner
        limit: 1000,
      });

      expect(recs.find((r) => r.cardId === testCardId)).toBeUndefined();
    } finally {
      delete (skillMetaMap as any)[orStyleSkillId];
      delete (cardMetaMap as any)[testCardId];
    }
  });

  it("drops rank-trap skills from recommendations", () => {
    const rankTrapSkillId = 888005;
    const testCardId = 888105;

    (skillMetaMap as any)[rankTrapSkillId] = {
      nameEn: "First Place Only",
      nameJp: "一位限定",
      rarity: 1,
      styles: [],
      distances: [],
      surfaces: [],
      isGeneric: true,
      conditions: [
        { condition: "phase>=2&corner!=0&order==1", base_time: 24000, effects: [{ type: 31, value: 2000 }] },
      ],
    };

    (cardMetaMap as any)[testCardId] = {
      nameEn: "Rank Trap Parent Card",
      nameJp: "順位罠親カード",
      rarity: 3,
      type: "speed",
      hints: [rankTrapSkillId],
      events: [],
    };

    try {
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course: KYOTO_2200M_COURSE,
        style: 3, // Betweener: order==1 never overlaps [4,7]
        limit: 1000,
      });

      expect(recs.find((r) => r.cardId === testCardId)).toBeUndefined();
    } finally {
      delete (skillMetaMap as any)[rankTrapSkillId];
      delete (cardMetaMap as any)[testCardId];
    }
  });

  it("labels Position Accel skills but gives no credit when they gain nothing in the race", () => {
    const positionAccelSkillId = 888006;
    const testCardId = 888106;

    (skillMetaMap as any)[positionAccelSkillId] = {
      nameEn: "Mid-Race Surge",
      nameJp: "中盤加速",
      rarity: 1,
      styles: [1],
      distances: [3],
      surfaces: [1],
      isGeneric: false,
      conditions: [
        { condition: "phase==1&corner!=0", base_time: 24000, effects: [{ type: 31, value: 2000 }] },
      ],
    };

    (cardMetaMap as any)[testCardId] = {
      nameEn: "Position Accel Parent Card",
      nameJp: "ポジ加速親カード",
      rarity: 3,
      type: "speed",
      hints: [positionAccelSkillId],
      events: [],
    };

    try {
      const recs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course: KYOTO_2200M_COURSE,
        style: 1,
        limit: 1000,
      });

      const card = recs.find((r) => r.cardId === testCardId);
      expect(Boolean(card)).toBe(true);
      const skill = card!.newMatchingSkills.find((s) => s.id === positionAccelSkillId);
      expect(skill?.tacticalCategory).toBe("position_accel");
      expect(skill?.evalTier).toBe("B");
      // Mid-race the Runner already holds its target speed here, so extra acceleration is worth 0 Bashin.
      expect(card!.score).toBe(0);
    } finally {
      delete (skillMetaMap as any)[positionAccelSkillId];
      delete (cardMetaMap as any)[testCardId];
    }
  });

  it("returns up to 16 cards when requested for the View More option", () => {
    const recs = recommendCardsForParent({
      mainDeckSkillIds: new Set(),
      style: 1,
      limit: 16,
    });

    expect(recs.length).toBeGreaterThan(4);
    expect(recs.length <= 16).toBe(true);
  });

  it("gives no credit for and marks banned debuff skills with BANNED badge when noDebuffs is active", () => {
    const testCardId = 999998;
    const debuffSkillId = 201152; // 束縛 (Binding Chains), banned debuff

    const course: Course = {
      id: 11203,
      terrain: 1,
      turn: 1,
      distance: 3,
      inout: 0,
      length: 2400,
      corners: [],
      slopes: [],
      straights: [],
    };

    (cardMetaMap as any)[testCardId] = {
      nameEn: "Debuff Test Card",
      nameJp: "デバフテスト",
      rarity: 3,
      type: "speed",
      hints: [debuffSkillId],
      events: [],
    };

    try {
      // Normal race params: skill is not banned
      const normalRecs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course,
        style: 3, // Betweener
        limit: 1000,
        raceParams: { noDebuffs: false },
      });
      const normalCard = normalRecs.find((r) => r.cardId === testCardId);
      expect(Boolean(normalCard)).toBe(true);
      const normalSkill = normalCard!.newMatchingSkills.find((s) => s.id === debuffSkillId);
      expect(normalSkill?.tacticalLabel).not.toBe("BANNED");

      // No Debuffs race params: skill is banned
      const bannedRecs = recommendCardsForParent({
        mainDeckSkillIds: new Set(),
        course,
        style: 3, // Betweener
        limit: 1000,
        raceParams: { noDebuffs: true },
      });
      const bannedCard = bannedRecs.find((r) => r.cardId === testCardId);
      expect(Boolean(bannedCard)).toBe(true);
      const bannedSkill = bannedCard!.newMatchingSkills.find((s) => s.id === debuffSkillId);
      expect(bannedSkill?.tacticalLabel).toBe("BANNED");
      expect(bannedSkill?.firesOnCourse).toBe(false);
      expect(bannedCard!.score).toBe(0);
    } finally {
      delete (cardMetaMap as any)[testCardId];
    }
  });

  describe("Bashin score (course selected)", () => {
    // White skills with a real gain on Kyoto 2200 for a Runner, picked from the data so the test survives refreshes.
    const profile = defaultRaceImpactProfile();
    const bashinOf = (ids: number[], raceParams = {}, stats = profile) => scoreSkillValues({
      key: "t", skillIds: ids, skills: Object.fromEntries(ids.map((id) => [id, skillsById.get(id)!])),
      course: KYOTO_2200M_COURSE, raceParams, style: 1, racerCount: 9, profile: stats,
    });
    const usable = [...skillsById.values()]
      .filter((s) => s.rarity === 1 && s.id >= 200000 && s.id < 300000 && skillMetaMap[s.id] && isSkillMatchingFilter(s.id, 1, 3, 1).matches)
      .slice(0, 150).map((s) => s.id);
    const values = bashinOf(usable);
    const BANNED = 201152;

    const withCards = (defs: Record<number, { hints?: number[]; choice?: number[] }>, run: () => void) => {
      for (const [id, d] of Object.entries(defs)) {
        (cardMetaMap as any)[id] = {
          nameEn: `Card ${id}`, nameJp: "", rarity: 3, type: "speed", urlName: "", hints: d.hints ?? [], events: d.choice ?? [],
          eventDetails: d.choice ? [{ eventId: 1, nameEn: "E", nameJp: "E", choices: [{ index: 1, textEn: "", textJp: "", skillIds: d.choice }] }] : [],
        };
      }
      try { run(); } finally { for (const id of Object.keys(defs)) delete (cardMetaMap as any)[id]; }
    };
    const recommend = (extra: Partial<Parameters<typeof recommendCardsForParent>[0]> = {}) => {
      const recs = recommendCardsForParent({ mainDeckSkillIds: new Set(), course: KYOTO_2200M_COURSE, style: 1, limit: 2000, ...extra });
      return (id: number) => recs.find((r) => r.cardId === id);
    };
    // Skills the picker keeps (not a style or rank trap), best gain first.
    let good: number[] = [];
    withCards({ 990000: { hints: usable } }, () => {
      const kept = new Set(recommend()(990000)!.newMatchingSkills.map((s) => s.id));
      good = usable.filter((id) => kept.has(id) && values[id].bashin > 0.1).sort((a, b) => values[b].bashin - values[a].bashin);
    });

    it("scores a card by the summed Bashin Auto Pick gives its skills", () => {
      const [a, b] = good;
      withCards({ 990001: { hints: [a, b] } }, () => {
        // Random triggers use fewer start points here, so allow a small difference.
        expect(recommend()(990001)!.score).toBeCloseTo(values[a].bashin + values[b].bashin, 1);
      });
    });

    it("values a skill the same from a hint or an event, and once per event choice", () => {
      const [a] = good;
      withCards({ 990001: { hints: [a] }, 990002: { choice: [a] }, 990003: { choice: [a, a] } }, () => {
        const get = recommend();
        expect(get(990002)!.score).toBeCloseTo(get(990001)!.score, 5);
        expect(get(990003)!.score).toBeCloseTo(get(990001)!.score, 5);
      });
    });

    it("counts a banned debuff as zero instead of sinking the card", () => {
      const [a] = good;
      withCards({ 990001: { hints: [a] }, 990002: { hints: [a, BANNED] } }, () => {
        const get = recommend({ raceParams: { noDebuffs: true } });
        expect(get(990001)!.score).toBeGreaterThan(0);
        expect(get(990002)!.score).toBeCloseTo(get(990001)!.score, 5);
      });
    });

    it("follows the user's stat profile and racer count", () => {
      const slow = { ...profile, stats: { ...profile.stats, power: 600 } };
      const moved = good.find((id) => Math.abs(bashinOf([id], {}, slow)[id].bashin - values[id].bashin) > 0.1)!;
      withCards({ 990001: { hints: [moved] } }, () => {
        expect(recommend({ profile: slow, racerCount: 9 })(990001)!.score).toBeCloseTo(bashinOf([moved], {}, slow)[moved].bashin, 1);
      });
    });

    it("never scores a card below zero", () => {
      const recs = recommendCardsForParent({ mainDeckSkillIds: new Set(), course: KYOTO_2200M_COURSE, style: 1, limit: 2000, raceParams: { noDebuffs: true } });
      expect(Math.min(...recs.map((r) => r.score))).toBeGreaterThanOrEqual(0);
    });
  });
});
