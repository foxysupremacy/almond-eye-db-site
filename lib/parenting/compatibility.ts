// Branch Compatibility Recommender for AlmondEye DB.
// GameTora-style ranked candidates, computed per pedigree slot for the
// parent picker's "Recommended" tab:
// - Parent slots (P1/P2): ranked by affinity with the target trainee.
// - Grandparent slots: ranked by affinity with the trainee + affinity with
//   that branch's parent ("with P1" / "with P2").
// Each slot returns two pools: "owned" (imported HoF veterans + untrained
// roster picks scored as potential veterans) and "borrow" (character templates
// for the run's single friend-borrow slot, which should be maximized).
// Candidates whose inheritable unique evaluates as F-tier for the selected
// track/style (dead accel, style/position mismatch) are filtered out.
// Zero-server, 100% client-side.

import type { CharacterIndexEntry } from "../api";
import {
  characters as charactersList,
  charactersById as characterMap,
  charactersByCharId as characterByCharIdMap,
  characterVariantsByCharId as variantsByCharIdMap,
  getCharacterImageUrl,
} from "../data/store-state";
import type { KyumaruVeteranItem } from "../veterans/types";
import type { Course } from "../skill-engine/types";
import { distanceCategoryForLength } from "../skill-engine/distance-category";
import type { RunningStyle } from "../deck/types";
import {
  calculateAffinity,
  calculatePairAffinity,
  getCharaIdFromCardId,
} from "../lineage/affinity-engine";
import { calculateLineageBlueStars, decodeFactor } from "../lineage/factor-decoder";
import { getDeckAnalysis } from "./deck-analyzer";
import { evaluateUniqueSkill, runningStyleToNum } from "./skill-evaluator";
import type { RatingEnvironment } from "../skill-rating/types";
import {
  getCareerCourseFit,
  getCareerG1Races,
  getCareerG1Saddles,
  getCareerMustWinSaddles,
} from "./career-engine";
import { evaluateParentingMinmax, compareMinmax, type ParentingMinmaxContext } from "./minmax";
import { buildLoopCandidates, type LoopAncestorSlot } from "./loop-planner";
import type { LegacyCandidate, LegacyUniqueEval } from "./types";
import { getParentUnique, hasMinimumParentSkillEffect, isEvolvedParentUnique } from "./unique-effect-filter";


/** Avatar image URL for a character */
export function getCharacterAvatarUrl(charId: number, cardId: number): string {
  return getCharacterImageUrl(charId, cardId, "01");
}

/**
 * Synthesize the veteran stub used when assigning a character template to a
 * slot. Untrained picks are filled with their full career G1 saddle set (the
 * wins the user plans to take); friend-borrow stubs with the must-win subset
 * (a borrowed Uma has those wins by definition).
 */
export function candidateToVeteran(candidate: LegacyCandidate): KyumaruVeteranItem {
  if (candidate.veteran) return candidate.veteran;
  const winSaddles = candidate.isUntrained
    ? getCareerG1Saddles(candidate.charId)
    : getCareerMustWinSaddles(candidate.charId);
  return {
    card_id: candidate.cardId,
    name: candidate.nameEn,
    win_saddle_id_array: winSaddles,
    trained_chara_id: candidate.cardId,
  } as unknown as KyumaruVeteranItem;
}

export type SlotKind = "parent" | "grandparent";

export interface SlotRecommendationOptions {
  targetCharaId: number | null;
  /** True for the two direct-parent slots; only they can pass an evolved succession unique. */
  directParent?: boolean;
  /** For grandparent slots: the branch parent to score against ("with P1"). */
  branchParent?: KyumaruVeteranItem | null;
  /** Extra charIds to exclude (other parent, sibling GP, …). */
  excludedCharIds?: number[];
  course?: Course | null | undefined;
  runningStyle?: RunningStyle | number | null | undefined;
  veterans?: KyumaruVeteranItem[];
  supportCardIds?: (number | null)[];
  limit?: number;
  minmax?: ParentingMinmaxContext & { slot: LoopAncestorSlot };
  /** Rating data for the canonical grade; the Recommended worker builds it from its data slice. */
  ratingEnvironment?: RatingEnvironment;
}

export interface SlotRecommendations {
  /**
   * Owned candidates: imported Hall of Fame veterans (real factors / G1 wins)
   * plus untrained roster picks scored as potential veterans.
   */
  owned: LegacyCandidate[];
  /** Character templates — candidates for the run's single friend-borrow slot. */
  borrow: LegacyCandidate[];
}

interface PoolEntry {
  charId: number;
  cardId: number;
  vet?: KyumaruVeteranItem;
  allRuns?: KyumaruVeteranItem[];
  /** Roster pick with no imported run — scored via its career G1 schedule. */
  isUntrained?: boolean;
}

function evaluateUnique(
  cardId: number,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | null | undefined,
  directParent: boolean,
  ratingEnvironment?: RatingEnvironment,
): LegacyUniqueEval | undefined {
  if (!course) return undefined;
  const evalResult = evaluateUniqueSkill(
    getParentUnique(cardId, { directParent })?.id,
    course,
    runningStyleToNum(runningStyle),
    { ratingEnvironment },
  );
  return {
    skillName: evalResult.skillName,
    category: evalResult.category,
    tier: evalResult.tier,
    badge: evalResult.badge,
    badgeClass: evalResult.badgeClass,
    explanation: evalResult.explanation,
    score: evalResult.score,
  };
}

function isUniqueFiltered(uniqueEval: LegacyUniqueEval | undefined): boolean {
  if (!uniqueEval) return false;
  return (
    uniqueEval.tier === "F" ||
    uniqueEval.category === "dead_accel" ||
    uniqueEval.category === "invalid" ||
    uniqueEval.category === "style_invalid" ||
    uniqueEval.category === "rank_invalid"
  );
}

// CharacterIndexEntry.aptitude indexes: 0 Turf, 1 Dirt, 2 Short, 3 Mile,
// 4 Medium, 5 Long, 6 Front, 7 Pace, 8 Late, 9 End.
const STYLE_APTITUDE_INDEX: Record<number, number> = { 1: 6, 2: 7, 3: 8, 4: 9 };

function distanceAptitudeIndex(course: Course): number {
  const bucket = course.distance || distanceCategoryForLength(course.length);
  return bucket === 1 ? 2 : bucket === 2 ? 3 : bucket === 3 ? 4 : 5;
}

/**
 * Hard gate for untrained picks: exclude characters that cannot realistically
 * win the selected course — G distance aptitude is beyond the standard pink
 * patch limit (see evaluateAptitudePatch), and a G style aptitude cannot run
 * the selected style at all.
 */
export function isAptitudeExcluded(
  chara: CharacterIndexEntry,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | null | undefined
): boolean {
  if (!course) return false;
  const apt = chara.aptitude || [];
  if (apt[course.terrain === 2 ? 1 : 0] === "G") return true;
  if (apt[distanceAptitudeIndex(course)] === "G") return true;
  const styleNum = runningStyleToNum(runningStyle);
  if (styleNum && STYLE_APTITUDE_INDEX[styleNum] != null && apt[STYLE_APTITUDE_INDEX[styleNum]] === "G") {
    return true;
  }
  return false;
}

function buildCandidate(
  entry: PoolEntry,
  targetCharaId: number,
  branchParent: KyumaruVeteranItem | null,
  course: Course | null | undefined,
  runningStyle: RunningStyle | number | null | undefined,
  minmax: SlotRecommendationOptions["minmax"],
  directParent: boolean,
  ratingEnvironment?: RatingEnvironment,
): LegacyCandidate | null {
  const chara = characterMap.get(entry.cardId) || characterByCharIdMap.get(entry.charId);
  if (!chara) return null;

  if (!hasMinimumParentSkillEffect(getParentUnique(chara.id, { directParent }), course, runningStyle)) return null;

  const uniqueEval = evaluateUnique(chara.id, course, runningStyle, directParent, ratingEnvironment);
  if (isUniqueFiltered(uniqueEval)) return null;

  // Untrained picks are gated: they cannot be trained to win the course.
  if (entry.isUntrained && isAptitudeExcluded(chara, course, runningStyle)) return null;

  // Templates are scored as potential veterans: career G1 objectives become
  // their win set (all G1s for untrained picks the user will optimize, must-win
  // G1s for friend borrows whose Uma has those wins by definition). This lets
  // the standard affinity G1-bonus math apply unchanged.
  const potentialSaddles = entry.isUntrained
    ? getCareerG1Saddles(entry.charId)
    : getCareerMustWinSaddles(entry.charId);
  const vetForScoring = entry.vet ?? {
    card_id: entry.cardId,
    win_saddle_id_array: potentialSaddles,
  };

  const affBreakdown = calculateAffinity(vetForScoring, targetCharaId);
  const affinityScore = affBreakdown.total;

  let pairScore: number | undefined;
  let sharedG1WithBranch = 0;
  if (branchParent) {
    const pair = calculatePairAffinity(vetForScoring, branchParent);
    pairScore = pair.total;
    sharedG1WithBranch = pair.sharedG1Count;
  }

  const totalScore = affinityScore + (pairScore ?? 0);
  // Templates with no relation data and no schedule overlap contribute nothing.
  if (!entry.vet && totalScore <= 0) return null;

  const reasons: string[] = [];
  if (entry.vet) {
    if (affBreakdown.base > 0) reasons.push(`+${affBreakdown.base} Affinity`);
    if (affBreakdown.raceBonus > 0) reasons.push(`+${affBreakdown.raceBonus} G1 Lineage`);
    if (sharedG1WithBranch > 0) reasons.push(`${sharedG1WithBranch} Shared G1s`);
    if ((entry.allRuns?.length ?? 0) > 1) reasons.push(`${entry.allRuns!.length} Runs in HoF`);
  } else {
    if (affBreakdown.base > 0) reasons.push(`+${affBreakdown.base} Affinity`);
    if (sharedG1WithBranch > 0) reasons.push(`${sharedG1WithBranch} Shared G1s w/ Branch`);
    else if (pairScore !== undefined && pairScore > 0) reasons.push(`+${pairScore} With Branch Parent`);
    const courseFit = course ? getCareerCourseFit(entry.charId, course) : [];
    if (courseFit.length > 0) reasons.push(`Career G1: ${courseFit[0].nameEn}`);
    if (entry.isUntrained) reasons.push(`${getCareerG1Races(entry.charId).length} Career G1s`);
  }

  const lineage = entry.vet ? calculateLineageBlueStars(entry.vet) : null;
  const selfFactors = entry.vet
    ? (entry.vet.factor_info_array || []).map((f) => decodeFactor(f.factor_id))
    : [];

  const replacement = minmax ? buildLoopCandidates(entry.vet ? [entry.vet] : [], entry.vet ? [] : [chara]).find((candidate) => entry.vet ? candidate.source === "veteran" : candidate.source === (entry.isUntrained ? "roster-goal" : "borrow-placeholder")) : undefined;
  const factorGoals = { ...minmax?.config.factorGoals };
  if (minmax) delete factorGoals[minmax.slot];
  const minmaxAssessment = minmax && replacement ? evaluateParentingMinmax({ ...minmax, course, runningStyle, ancestors: { ...minmax.ancestors, [minmax.slot]: replacement }, config: { ...minmax.config, factorGoals } }) : undefined;
  const geneticWarnings = minmaxAssessment?.slots.flatMap((slot) => [
    ...slot.actual.map((gene) => `${slot.slot.toUpperCase()}: ${gene.aptitude} genetic present`),
    ...(!slot.useActual ? slot.forecasts.filter((gene) => gene.risk === "guaranteed" || gene.risk === "frequent").map((gene) => `${slot.slot.toUpperCase()}: ${gene.aptitude} ${gene.stars}★ ${gene.risk} risk`) : []),
  ]);
  if (minmaxAssessment) reasons.push(`${minmaxAssessment.score.actualJunk} unwanted genetics · ${minmaxAssessment.score.guaranteed + minmaxAssessment.score.frequent} planned risks · ${minmaxAssessment.score.unknown} unknown`);

  return {
    minmax: minmaxAssessment?.score,
    geneticWarnings,
    charId: entry.charId,
    cardId: entry.cardId,
    nameEn: chara.nameEn,
    nameJp: chara.nameJp,
    titleEn: chara.titleEn,
    avatarUrl: getCharacterAvatarUrl(entry.charId, entry.cardId),
    isVeteran: !!entry.vet,
    isUntrained: entry.isUntrained,
    careerG1Count: entry.vet ? undefined : potentialSaddles.length,
    veteran: entry.vet,
    allRuns: entry.allRuns,
    runCount: entry.allRuns?.length,
    blueStarsTotal: lineage?.total,
    selfBlueFactor: selfFactors.find((f) => f.type === "blue"),
    selfPinkFactor: selfFactors.find((f) => f.type === "pink"),
    affinityScore,
    pairScore,
    totalScore,
    uniqueEval,
    evolvedUnique: isEvolvedParentUnique(chara.id, { directParent }) || undefined,
    reasons,
  };
}

/** 2 = activates on the course, 1 = not evaluated (no course), 0 = does not activate. */
function fireState(uniqueEval: LegacyUniqueEval | undefined): number {
  if (!uniqueEval) return 1;
  return uniqueEval.tier === "F" ? 0 : 2;
}

/**
 * Recommended order, also used for the list cap: evolved succession uniques first (the most value a
 * parent can pass), then uniques that activate, then unique effect on the course, then compatibility.
 * The picker re-sorts for display, so the Minmax sort still orders whatever survives the cap.
 */
function compareRecommendedValue(a: LegacyCandidate, b: LegacyCandidate): number {
  return Number(Boolean(b.evolvedUnique)) - Number(Boolean(a.evolvedUnique)) ||
    fireState(b.uniqueEval) - fireState(a.uniqueEval) ||
    (b.uniqueEval?.score ?? -1) - (a.uniqueEval?.score ?? -1) ||
    b.totalScore - a.totalScore ||
    a.nameEn.localeCompare(b.nameEn);
}

function sortCandidates(candidates: LegacyCandidate[]): LegacyCandidate[] {
  return candidates.sort(compareRecommendedValue);
}

/** One candidate per character: the outfit with the most valuable unique (evolved first). */
function bestOutfitPerCharacter(candidates: LegacyCandidate[]): LegacyCandidate[] {
  const best = new Map<number, LegacyCandidate>();
  for (const candidate of candidates) {
    const current = best.get(candidate.charId);
    if (!current || compareRecommendedValue(candidate, current) < 0) best.set(candidate.charId, candidate);
  }
  return [...best.values()];
}

/**
 * Ranked candidates for one pedigree slot, split into owned (HoF veterans) and
 * borrow (character templates) pools.
 */
export function getSlotRecommendations(
  options: SlotRecommendationOptions
): SlotRecommendations {
  const {
    targetCharaId,
    branchParent = null,
    directParent = false,
    excludedCharIds = [],
    course,
    runningStyle,
    veterans = [],
    supportCardIds,
    limit = 20,
    minmax,
    ratingEnvironment,
  } = options;
  if (!targetCharaId) return { owned: [], borrow: [] };

  const excluded = new Set<number>([targetCharaId, ...excludedCharIds]);
  if (branchParent) excluded.add(getCharaIdFromCardId(branchParent.card_id));
  // Deck collision: a character with an equipped support card cannot be trained as a parent.
  for (const cId of getDeckAnalysis(supportCardIds).equippedDeckCharIds) excluded.add(cId);

  // Owned pool: user veterans, best run per character.
  const ownedEntries = new Map<number, PoolEntry>();
  const veteransByCharId = new Map<number, KyumaruVeteranItem[]>();
  for (const vet of veterans) {
    const cId = getCharaIdFromCardId(vet.card_id);
    if (excluded.has(cId)) continue;
    const list = veteransByCharId.get(cId) ?? [];
    list.push(vet);
    veteransByCharId.set(cId, list);
  }
  for (const [cId, runs] of veteransByCharId.entries()) {
    const scored = runs.map((vet) => ({ vet, candidate: buildCandidate({ charId: cId, cardId: vet.card_id, vet }, targetCharaId, branchParent, course, runningStyle, minmax, directParent, ratingEnvironment) }))
      .filter((entry) => entry.candidate !== null);
    if (!scored.length) continue;
    scored.sort((a, b) => compareMinmax(a.candidate?.minmax, b.candidate?.minmax) || calculateLineageBlueStars(b.vet).total - calculateLineageBlueStars(a.vet).total || (b.vet.rank_score || 0) - (a.vet.rank_score || 0));
    const sorted = scored.map((entry) => entry.vet);
    ownedEntries.set(cId, { charId: cId, cardId: sorted[0].card_id, vet: sorted[0], allRuns: sorted });
  }

  // Borrow pool + untrained picks: character templates not covered by a veteran.
  // Untrained picks surface under "Your Umas" for every slot (train-then-use);
  // the same characters stay listed as borrows, where a friend's trained version
  // (with real factors) is strictly better.
  const borrowEntries: PoolEntry[] = [];
  const untrainedEntries: PoolEntry[] = [];
  // Every outfit is evaluated; bestOutfitPerCharacter keeps the one with the most valuable unique.
  for (const [cId, variants] of variantsByCharIdMap.entries()) {
    if (excluded.has(cId) || ownedEntries.has(cId)) continue;
    for (const variant of variants) {
      borrowEntries.push({ charId: cId, cardId: variant.id });
      untrainedEntries.push({ charId: cId, cardId: variant.id, isUntrained: true });
    }
  }

  const build = (entry: PoolEntry) => buildCandidate(entry, targetCharaId, branchParent, course, runningStyle, minmax, directParent, ratingEnvironment);
  const owned: LegacyCandidate[] = [];
  for (const entry of ownedEntries.values()) {
    const c = build(entry);
    if (c) owned.push(c);
  }
  const untrained: LegacyCandidate[] = [];
  for (const entry of untrainedEntries) {
    const c = build(entry);
    if (c) untrained.push(c);
  }
  owned.push(...bestOutfitPerCharacter(untrained));

  const borrow: LegacyCandidate[] = [];
  for (const entry of borrowEntries) {
    const c = build(entry);
    if (c) borrow.push(c);
  }

  return {
    owned: sortCandidates(owned).slice(0, limit),
    borrow: sortCandidates(bestOutfitPerCharacter(borrow)).slice(0, limit),
  };
}
