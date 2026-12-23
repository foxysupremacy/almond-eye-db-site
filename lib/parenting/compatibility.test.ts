import { describe, expect, test } from "bun:test";
import {
  getSlotRecommendations,
  candidateToVeteran,
  isAptitudeExcluded,
} from "./compatibility";
import { getCareerG1Saddles, getCareerMustWinSaddles } from "./career-engine";
import { calculateAffinity, calculatePairAffinity } from "../lineage/affinity-engine";
import { getDeckAnalysis } from "./deck-analyzer";
import type { Course } from "../skill-engine/types";
import type { KyumaruVeteranItem } from "../veterans/types";
import { characters as rawCharactersData } from "../data/registry";
import type { CharacterIndexEntry } from "../api";
import { DEFAULT_PARENTING_SETUP } from "./state";
import { getParentInheritedUnique, hasMinimumParentSkillEffect } from "./unique-effect-filter";
import { evaluateUniqueSkill } from "./skill-evaluator";

const characters = rawCharactersData;
const charByCharId = new Map<number, CharacterIndexEntry>(characters.map((c) => [c.charId, c]));

const kyoto2200Course: Course = {
  id: 10001,
  trackId: 10008, // Kyoto
  terrain: 1,
  turn: 1,
  distance: 3, // medium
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

const TARGET_CHARA_ID = 1024; // Mayano Top Gun

const seiunSkyVeteran: KyumaruVeteranItem = {
  card_id: 102001, // Seiun Sky
  trained_chara_id: 10200101,
  name: "Seiun Sky",
  rank: 10,
  rarity: 3,
  speed: 1200,
  stamina: 800,
  power: 1000,
  guts: 600,
  wiz: 800,
  rank_score: 18000,
  win_saddle_id_array: [10, 11, 12],
  factor_info_array: [
    { factor_id: 103 }, // 3-star Speed (blue factor range 101..503)
  ],
  succession_chara_array: [],
};

const seiunSkySecondRun: KyumaruVeteranItem = {
  ...seiunSkyVeteran,
  trained_chara_id: 10200102,
  rank_score: 15000,
  win_saddle_id_array: [10],
};

test("Minmax chooses a clean run before the high-blue-star run and preserves affinity points", () => {
  const dirty = { ...seiunSkyVeteran, factor_info_array: [{ factor_id: 103 }, { factor_id: 5000803 }],
    proper_ground_turf: 7, proper_ground_dirt: 7, proper_distance_short: 7, proper_distance_mile: 7,
    proper_distance_middle: 7, proper_distance_long: 7, proper_running_style_nige: 7,
    proper_running_style_senko: 7, proper_running_style_sashi: 7, proper_running_style_oikomi: 7 };
  const clean = { ...dirty, trained_chara_id: 999999, factor_info_array: [{ factor_id: 101 }], rank_score: 1000 };
  const options = {
    targetCharaId: TARGET_CHARA_ID, veterans: [dirty, clean], runningStyle: 1,
    minmax: { ancestors: {}, config: DEFAULT_PARENTING_SETUP.loopConfig!, slot: "p1" as const },
  };
  const result = getSlotRecommendations(options);
  const candidate = result.owned.find((entry) => entry.charId === 1020)!;
  expect(candidate.veteran?.trained_chara_id).toBe(clean.trained_chara_id);
  expect(candidate.allRuns?.map((run) => run.trained_chara_id)).toEqual([clean.trained_chara_id, dirty.trained_chara_id]);
  expect(candidate.totalScore).toBe(candidate.affinityScore);
  expect(candidate.minmax?.actualJunk).toBe(0);
  const dirtyOnly = getSlotRecommendations({ ...options, veterans: [dirty] }).owned.find((entry) => entry.charId === 1020)!;
  expect(dirtyOnly.minmax?.actualJunk).toBe(1);
  expect(dirtyOnly.geneticWarnings).toContain("P1: Leader genetic present");
  expect(dirtyOnly.veteran).toBe(dirty);
});

describe("getSlotRecommendations — parent slots", () => {
  test("filters weak inherited uniques without a course, and retains an eligible HoF variant", () => {
    const weakRuby = { ...seiunSkyVeteran, card_id: 108501, trained_chara_id: 10850101, rank_score: 99999 };
    const strongRuby = { ...weakRuby, card_id: 108502, trained_chara_id: 10850201, rank_score: 1 };
    const options = { targetCharaId: TARGET_CHARA_ID, limit: 500 };
    const templates = getSlotRecommendations(options);
    expect([...templates.owned, ...templates.borrow].some((candidate) => candidate.cardId === 108501)).toBe(false);
    expect([...templates.owned, ...templates.borrow].every((candidate) =>
      hasMinimumParentSkillEffect(getParentInheritedUnique(characters.find((chara) => chara.id === candidate.cardId)?.uniqueSkillId)))).toBe(true);
    const hof = getSlotRecommendations({ ...options, veterans: [weakRuby, strongRuby] });
    const ruby = hof.owned.find((candidate) => candidate.charId === 1085)!;
    expect(ruby.cardId).toBe(108502);
    expect(ruby.veteran).toBe(strongRuby);
    expect(ruby.allRuns).toEqual([strongRuby]);
    expect(weakRuby.rank_score).toBe(99999);
  });

  test("recommended tier and score evaluate the inherited skill", () => {
    const result = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, course: kyoto2200Course, runningStyle: 1, limit: 500 });
    expect(result.owned.length).toBeGreaterThan(0);
    for (const candidate of [...result.owned, ...result.borrow]) {
      const character = characters.find((chara) => chara.id === candidate.cardId)!;
      const inherited = getParentInheritedUnique(character.uniqueSkillId)!;
      expect(hasMinimumParentSkillEffect(inherited, kyoto2200Course, 1)).toBe(true);
      const evaluation = evaluateUniqueSkill(inherited.id, kyoto2200Course, 1);
      expect(candidate.uniqueEval?.skillName).toBe(evaluation.skillName);
      expect(candidate.uniqueEval?.score).toBe(evaluation.score);
      expect(candidate.uniqueEval?.tier).toBe(evaluation.tier);
    }
  });
  test("returns empty pools without a target trainee", () => {
    const res = getSlotRecommendations({ targetCharaId: null, veterans: [seiunSkyVeteran] });
    expect(res.owned).toHaveLength(0);
    expect(res.borrow).toHaveLength(0);
  });

  test("splits pools: veterans + untrained picks into owned, character templates into borrow", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, veterans: [seiunSkyVeteran] });

    expect(res.owned.length).toBeGreaterThan(0);
    expect(res.borrow.length).toBeGreaterThan(0);
    for (const c of res.owned) {
      // Owned = imported veterans plus untrained roster picks, never borrow stubs
      expect(c.isUntrained ? c.isVeteran === false : c.isVeteran === true).toBe(true);
    }
    for (const c of res.borrow) expect(c.isVeteran).toBe(false);
    // A character with a veteran must not also appear as a borrow template
    expect(res.borrow.some((c) => c.charId === 1020)).toBe(false);
    // Untrained picks surface under "Your Umas" for every slot
    expect(res.owned.some((c) => c.isUntrained && (c.careerG1Count ?? 0) >= 0)).toBe(true);
  });

  test("ranks parent candidates by affinity with the trainee, excluding the trainee", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID });
    const all = [...res.owned, ...res.borrow];

    expect(all.length).toBeGreaterThan(0);
    expect(all.some((c) => c.charId === TARGET_CHARA_ID)).toBe(false);
    for (let i = 1; i < res.borrow.length; i++) {
      expect(res.borrow[i - 1].totalScore).toBeGreaterThanOrEqual(res.borrow[i].totalScore);
    }
  });

  test("veteran candidate carries full affinity score and factor metadata", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, veterans: [seiunSkyVeteran] });
    const seiun = res.owned.find((c) => c.charId === 1020);
    expect(seiun).toBeDefined();
    expect(seiun!.runCount).toBe(1);
    expect(seiun!.blueStarsTotal).toBe(3);
    expect(seiun!.selfBlueFactor?.name).toBe("Speed");
    expect(seiun!.affinityScore).toBe(calculateAffinity(seiunSkyVeteran, TARGET_CHARA_ID).total);
  });

  test("deduplicates multiple runs of one character, keeping the best run primary", () => {
    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      veterans: [seiunSkySecondRun, seiunSkyVeteran],
    });
    const seiun = res.owned.find((c) => c.charId === 1020);
    expect(seiun).toBeDefined();
    expect(seiun!.runCount).toBe(2);
    expect(seiun!.veteran?.trained_chara_id).toBe(10200101); // higher blue-star run wins
  });

  test("applies the unique-skill F-tier filter only when a course is set", () => {
    const filtered = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      course: kyoto2200Course,
      runningStyle: 1,
    });
    const unfiltered = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID });

    expect(
      unfiltered.owned.length + unfiltered.borrow.length
    ).toBeGreaterThanOrEqual(filtered.owned.length + filtered.borrow.length);

    for (const c of [...filtered.owned, ...filtered.borrow]) {
      expect(c.uniqueEval).toBeDefined();
      expect(c.uniqueEval!.tier).not.toBe("F");
      expect(c.uniqueEval!.category).not.toBe("dead_accel");
      expect(c.uniqueEval!.category).not.toBe("invalid");
    }
  });

  test("excludes characters with an equipped parent-deck support card", () => {
    const deckCharIds = getDeckAnalysis([30314]).equippedDeckCharIds; // Haru Urara SSR support card
    expect(deckCharIds.size).toBeGreaterThan(0);

    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      supportCardIds: [30314],
    });
    for (const c of [...res.owned, ...res.borrow]) {
      expect(deckCharIds.has(c.charId)).toBe(false);
    }
  });

  test("respects excludedCharIds and limit", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID });
    const topBorrow = res.borrow[0];

    const withoutTop = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      excludedCharIds: [topBorrow.charId],
    });
    expect(withoutTop.borrow.some((c) => c.charId === topBorrow.charId)).toBe(false);

    const limited = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, limit: 5 });
    expect(limited.borrow.length).toBeLessThanOrEqual(5);
    expect(limited.owned.length).toBeLessThanOrEqual(5);
  });
});

describe("getSlotRecommendations — grandparent slots (with branch parent)", () => {
  test("excludes the branch parent and scores candidates as trainee + branch-parent affinity", () => {
    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      branchParent: seiunSkyVeteran,
      course: kyoto2200Course,
      runningStyle: 1,
    });
    const all = [...res.owned, ...res.borrow];

    expect(all.length).toBeGreaterThan(0);
    expect(all.some((c) => c.charId === 1020)).toBe(false); // branch parent excluded
    expect(all.some((c) => c.charId === TARGET_CHARA_ID)).toBe(false);

    // Recommended order: unique effect on the course first, then compatibility.
    for (let i = 1; i < res.borrow.length; i++) {
      const [a, b] = [res.borrow[i - 1], res.borrow[i]];
      const scoreA = a.uniqueEval?.score ?? -1, scoreB = b.uniqueEval?.score ?? -1;
      expect(scoreA > scoreB || (scoreA === scoreB && a.totalScore >= b.totalScore)).toBe(true);
    }

    const top = [...res.borrow].sort((a, b) => b.totalScore - a.totalScore)[0];
    // Borrow templates score as potential veterans with their must-win career G1s
    const potential = {
      card_id: top.cardId,
      win_saddle_id_array: getCareerMustWinSaddles(top.charId),
    };
    const expected =
      calculateAffinity(potential, TARGET_CHARA_ID).total +
      calculatePairAffinity(potential, seiunSkyVeteran).total;
    expect(top.totalScore).toBe(expected);
    expect(top.pairScore).toBeGreaterThan(0);
  });

  test("veteran candidates include shared G1 wins with the branch parent in the pair score", () => {
    const specialWeekVet: KyumaruVeteranItem = {
      card_id: 100101, // Special Week
      trained_chara_id: 10010101,
      name: "Special Week",
      rank: 10,
      rarity: 3,
      speed: 1100,
      stamina: 800,
      power: 900,
      guts: 600,
      wiz: 700,
      rank_score: 16000,
      win_saddle_id_array: [10, 12], // G1 saddle IDs
      factor_info_array: [],
      succession_chara_array: [],
    };

    const sharedG1Vet: KyumaruVeteranItem = {
      card_id: 100201, // Silence Suzuka
      trained_chara_id: 10020101,
      name: "Silence Suzuka",
      rank: 10,
      rarity: 3,
      speed: 1150,
      stamina: 700,
      power: 950,
      guts: 550,
      wiz: 750,
      rank_score: 15500,
      win_saddle_id_array: [10, 11],
      factor_info_array: [],
      succession_chara_array: [],
    };

    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      branchParent: specialWeekVet,
      veterans: [sharedG1Vet],
      limit: 500,
    });
    const suzuka = res.owned.find((c) => c.charId === 1002);
    expect(suzuka).toBeDefined();
    expect(suzuka!.pairScore).toBe(calculatePairAffinity(sharedG1Vet, specialWeekVet).total);
    expect(suzuka!.reasons.join(" ")).toContain("Shared G1");
  });
});

describe("candidateToVeteran", () => {
  test("passes through veterans and synthesizes a stub for templates", () => {
    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      veterans: [seiunSkyVeteran],
    });
    const vetCandidate = res.owned.find((c) => c.charId === 1020)!;
    const templateCandidate = res.borrow[0];

    expect(candidateToVeteran(vetCandidate).card_id).toBe(seiunSkyVeteran.card_id);

    // Friend-borrow stubs carry the must-win career G1s (a borrowed Uma has those wins)
    const stub = candidateToVeteran(templateCandidate);
    expect(stub.card_id).toBe(templateCandidate.cardId);
    expect(stub.win_saddle_id_array).toEqual(getCareerMustWinSaddles(templateCandidate.charId));
  });

  test("untrained picks carry their full career G1 saddle set", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, limit: 500 });
    const untrained = res.owned.find((c) => c.isUntrained && (c.careerG1Count ?? 0) > 0)!;

    const stub = candidateToVeteran(untrained);
    expect(stub.win_saddle_id_array).toEqual(getCareerG1Saddles(untrained.charId));
    expect(stub.win_saddle_id_array!.length).toBe(untrained.careerG1Count);
  });
});

describe("untrained picks — career schedule scoring", () => {
  test("scores untrained candidates as potential veterans (career G1 wins count)", () => {
    const res = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, limit: 500 });
    // Special Week (1001): career G1s incl. Arima Kinen; has relation data with the target
    const specialWeek = res.owned.find((c) => c.charId === 1001 && c.isUntrained);
    expect(specialWeek).toBeDefined();

    const potential = {
      card_id: specialWeek!.cardId,
      win_saddle_id_array: getCareerG1Saddles(1001),
    };
    expect(specialWeek!.affinityScore).toBe(calculateAffinity(potential, TARGET_CHARA_ID).total);
    expect(specialWeek!.totalScore).toBe(specialWeek!.affinityScore);
  });

  test("a career G1 shared with the branch parent boosts the pair score", () => {
    // Seiun Sky's wins include saddle 10 (Arima Kinen); Special Week's career ends there too.
    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      branchParent: seiunSkyVeteran,
      limit: 500,
    });
    const specialWeek = res.owned.find((c) => c.charId === 1001 && c.isUntrained);
    expect(specialWeek).toBeDefined();
    expect(specialWeek!.pairScore).toBe(
      calculatePairAffinity(
        { card_id: specialWeek!.cardId, win_saddle_id_array: getCareerG1Saddles(1001) },
        seiunSkyVeteran
      ).total
    );
    expect(specialWeek!.reasons.join(" ")).toContain("Shared G1s w/ Branch");
  });

  test("surface career/track fit in the reasons", () => {
    const res = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      course: kyoto2200Course, // Kyoto 2200m — Takarazuka Kinen territory
      runningStyle: 2,
      limit: 500,
    });
    // Characters whose career includes a Kyoto-medium G1 (e.g. Takarazuka Kinen)
    // surface a concrete "Career G1: <race>" reason
    const withFit = res.owned.filter((c) =>
      c.reasons.some((r) => r.startsWith("Career G1:"))
    );
    expect(withFit.length).toBeGreaterThan(0);
    expect(withFit.every((c) => c.isUntrained)).toBe(true);
  });

  test("aptitude gate drops untrained picks that cannot win the selected course", () => {
    // Aston Machan (1087): Medium aptitude G — unpatchable, cannot win Kyoto 2200
    const machan = charByCharId.get(1087)!;
    expect(machan.aptitude[4]).toBe("G");
    expect(isAptitudeExcluded(machan, kyoto2200Course, 1)).toBe(true);
    // No course selected → no gate
    expect(isAptitudeExcluded(machan, null, 1)).toBe(false);

    const filtered = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      course: kyoto2200Course,
      runningStyle: 1,
      limit: 500,
    });
    expect(filtered.owned.some((c) => c.charId === 1087)).toBe(false);

    // Without a course the same character is recommendable again
    const unfiltered = getSlotRecommendations({ targetCharaId: TARGET_CHARA_ID, limit: 500 });
    expect(unfiltered.owned.some((c) => c.charId === 1087)).toBe(true);
  });

  test("style aptitude gate drops untrained picks unable to run the selected style", () => {
    // Admire Groove (1118): Front (Runner) aptitude G
    const groove = charByCharId.get(1118)!;
    expect(groove.aptitude[6]).toBe("G");
    expect(isAptitudeExcluded(groove, kyoto2200Course, 1)).toBe(true);
    expect(isAptitudeExcluded(groove, kyoto2200Course, 4)).toBe(false);

    const filtered = getSlotRecommendations({
      targetCharaId: TARGET_CHARA_ID,
      course: kyoto2200Course,
      runningStyle: 1,
      limit: 500,
    });
    expect(filtered.owned.some((c) => c.charId === 1118)).toBe(false);
  });
});

describe("Recommended: evolvable inherited uniques come first", () => {
  // The evolved uniques keep their normal version's limits: Stay Gold for Pace Chaser/End Closer,
  // Epiphaneia for Front Runner/Leader, Rhein Kraft only on Hanshin 1600 / Kyoto 2000 / Tokyo 2400.
  const asChaser = { targetCharaId: TARGET_CHARA_ID, course: kyoto2200Course, runningStyle: 3 as const };
  const asRunner = { ...asChaser, runningStyle: 1 as const };
  const kyoto2000Course: Course = { ...kyoto2200Course, id: 10002, trackId: 10008, length: 2000, spurtStart: { meters: 1333 },
    corners: [{ start: 300, end: 700 }, { start: 1300, end: 1700 }],
    straights: [{ start: 0, end: 300, frontType: 1 }, { start: 700, end: 1300, frontType: 2 }, { start: 1700, end: 2000, frontType: 3 }] };

  test("a direct-parent slot evaluates the evolved unique and lists it first", () => {
    const { borrow } = getSlotRecommendations({ ...asChaser, directParent: true, limit: 500 });
    expect(borrow[0].cardId).toBe(113501); // Stay Gold
    expect(borrow[0].evolvedUnique).toBe(true);
    expect(borrow[0].uniqueEval?.skillName).toBe("In Search of Gold");
    expect(borrow.filter((c) => c.evolvedUnique).map((c) => c.cardId)).toEqual([113501]);
  });

  test("an evolved unique counts only where it activates (Epiphaneia for Front Runners)", () => {
    const { borrow } = getSlotRecommendations({ ...asRunner, directParent: true, limit: 500 });
    expect(borrow[0].cardId).toBe(114101);
    expect(borrow[0].evolvedUnique).toBe(true);
    expect(borrow.some((c) => c.cardId === 113501)).toBe(false);
  });

  test("after the evolved uniques, candidates are ordered by unique effect, then compatibility", () => {
    const { borrow } = getSlotRecommendations({ ...asChaser, directParent: true, limit: 500 });
    const rest = borrow.filter((c) => !c.evolvedUnique);
    for (let i = 1; i < rest.length; i++) {
      const [a, b] = [rest[i - 1], rest[i]];
      const scoreA = a.uniqueEval?.score ?? -1, scoreB = b.uniqueEval?.score ?? -1;
      expect(scoreA > scoreB || (scoreA === scoreB && a.totalScore >= b.totalScore)).toBe(true);
    }
  });

  test("each character is offered in its best outfit (Rhein Kraft as Eternal Fairytale, not her first outfit)", () => {
    const { borrow } = getSlotRecommendations({ ...asChaser, course: kyoto2000Course, directParent: true, limit: 500 });
    const rhein = borrow.filter((c) => c.charId === 1109);
    expect(rhein.map((c) => c.cardId)).toEqual([110902]);
    expect(rhein[0].evolvedUnique).toBe(true);
  });

  test("the list cap keeps the evolved unique", () => {
    const { borrow } = getSlotRecommendations({ ...asChaser, directParent: true, limit: 1 });
    expect(borrow.map((c) => c.cardId)).toEqual([113501]);
  });

  test("grandparent slots never get the evolved unique", () => {
    const { borrow } = getSlotRecommendations({ ...asChaser, directParent: false, limit: 500 });
    expect(borrow.some((c) => c.evolvedUnique)).toBe(false);
    expect(borrow.find((c) => c.cardId === 113501)?.uniqueEval?.skillName).toBe("In Search of Gold");
  });
});
