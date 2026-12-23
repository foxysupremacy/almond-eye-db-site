import {
  cardMetaMap,
  cards,
  cardsById,
  goldToWhiteMap,
  skillIconById,
  skillMetaMap,
  skills,
  skillsById,
  uniqueInheritMap,
  type CardMeta,
  type MappedGoldSkill,
  type SkillMeta,
} from "@/lib/data/store-state";
import type { CardIndexEntry, SkillDetail } from "@/lib/data/types";
import type { DistanceType, RunningStyle, SurfaceType } from "@/lib/deck/types";
import { recommendCardsForParent, type CardRecommendation } from "@/lib/recommendation/engine";
import type { RaceImpactProfile } from "@/lib/race-impact";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import type { EvaluatedTargetSkill, PickerMode } from "../pickers/model/card-filter";
import { computeParentCardTargetSkills } from "../pickers/model/target-skills";

export interface CardPickerWorkerDataSlice {
  cards: CardIndexEntry[];
  skills: SkillDetail[];
  skillMetaMap: Record<string, SkillMeta>;
  goldToWhiteMap: Record<string, MappedGoldSkill>;
  uniqueInheritMap: Record<string, number>;
}

export interface CardPickerHydrateMessage {
  type: "hydrate";
  slice: CardPickerWorkerDataSlice;
}

export interface CardPickerScoreQueryMessage {
  type: "score";
  requestId: number;
  mode: PickerMode;
  computeRecommendations: boolean;
  computeTargetSkills: boolean;
  mainDeckSkillIds: number[];
  equippedCardIds: (number | null)[];
  course: Course | null;
  style: RunningStyle | null;
  distance: DistanceType | null;
  surface: SurfaceType | null;
  raceParams: Partial<RaceParameters>;
  racerCount: number;
  profile: RaceImpactProfile;
  chainChoicesMap: Record<string, number>;
  parentChainChoices: Record<string, number>;
}

export type CardPickerWorkerRequest = CardPickerHydrateMessage | CardPickerScoreQueryMessage;

export interface CardPickerWorkerResponse {
  requestId: number;
  recommendations: CardRecommendation[] | null;
  targetSkills: [number, EvaluatedTargetSkill[]][];
  error?: string;
}

function replaceRecord<T>(target: Record<string, T>, source: Record<string, T>): void {
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

function hydrateCardPickerSlice(slice: CardPickerWorkerDataSlice): void {
  cards.length = 0;
  cards.push(...slice.cards);
  cardsById.clear();
  for (const c of cards) cardsById.set(c.id, c);

  replaceRecord(
    cardMetaMap,
    Object.fromEntries(
      cards.map((c) => [
        String(c.id),
        {
          hints: c.hintSkills,
          events: c.eventSkills,
          eventDetails: c.eventDetails,
          nameEn: c.nameEn,
          nameJp: c.nameJp,
          rarity: c.rarity,
          type: c.type,
          urlName: c.urlName ?? "",
        } satisfies CardMeta,
      ]),
    ),
  );

  skills.length = 0;
  skills.push(...slice.skills);
  skillsById.clear();
  skillIconById.clear();
  for (const s of skills) {
    skillsById.set(s.id, s);
    skillIconById.set(s.id, s.iconId ?? null);
  }

  replaceRecord(skillMetaMap, slice.skillMetaMap);
  replaceRecord(goldToWhiteMap, slice.goldToWhiteMap);
  replaceRecord(uniqueInheritMap, slice.uniqueInheritMap);
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<CardPickerWorkerRequest>) => void) | null;
  postMessage: (message: CardPickerWorkerResponse) => void;
};

workerScope.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === "hydrate") {
    hydrateCardPickerSlice(msg.slice);
    return;
  }

  const {
    requestId,
    mode,
    computeRecommendations,
    computeTargetSkills,
    mainDeckSkillIds,
    equippedCardIds,
    course,
    style,
    distance,
    surface,
    raceParams,
    racerCount,
    profile,
    chainChoicesMap,
    parentChainChoices,
  } = msg;

  try {
    const mainSkillSet = new Set<number>(mainDeckSkillIds);
    const recommendations = computeRecommendations
      ? recommendCardsForParent({
          mainDeckSkillIds: mode === "parent" ? mainSkillSet : new Set(),
          equippedParentCardIds: equippedCardIds,
          course,
          style,
          distance,
          surface,
          limit: 600,
          raceParams,
          racerCount,
          profile,
          chainChoicesMap,
        })
      : null;

    const targetSkills = computeTargetSkills
      ? computeParentCardTargetSkills({
          cards,
          course,
          runningStyle: style,
          raceParams,
          parentChainChoices,
          mainSkillIdSet: mainSkillSet,
        })
      : [];

    workerScope.postMessage({
      requestId,
      recommendations,
      targetSkills,
    });
  } catch (err) {
    workerScope.postMessage({
      requestId,
      recommendations: null,
      targetSkills: [],
      error: err instanceof Error ? err.message : "Card picker scoring failed",
    });
  }
};
