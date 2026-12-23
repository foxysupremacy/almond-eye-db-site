import type { Course } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { getSlotRecommendations, type SlotRecommendationOptions, type SlotRecommendations } from "@/lib/parenting/compatibility";
import { createWorkerRatingEnvironment } from "@/lib/skill-rating/environment";
import type { RatingEnvironment } from "@/lib/skill-rating/types";
import {
  cards,
  cardsById,
  hydrateWorkerDataSlice,
  skillRatingBenchmarks,
  successionEvolvedSkillByParentCardId,
  uniqueInheritMap,
  type ParentingWorkerDataSlice,
} from "@/lib/data/store-state";
import type { CardIndexEntry } from "@/lib/data/types";

export interface SlotRecommendationsHydrateMessage {
  type: "hydrate";
  slice: ParentingWorkerDataSlice;
}

export interface SlotRecommendationsQueryMessage {
  type?: "query";
  requestId?: number;
  targetCharaId: number;
  minmax?: SlotRecommendationOptions["minmax"];
  branchParent: KyumaruVeteranItem | null;
  excludedCharIds: number[];
  course: Course | null;
  runningStyle: RunningStyle | number | null;
  veterans: KyumaruVeteranItem[];
  supportCardIds: (number | null)[];
  equippedCards?: CardIndexEntry[];
  slice?: ParentingWorkerDataSlice;
}

export type SlotRecommendationsWorkerRequest =
  | SlotRecommendationsHydrateMessage
  | SlotRecommendationsQueryMessage;

interface SlotRecommendationsResponse {
  requestId?: number;
  recommendations: SlotRecommendations;
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<SlotRecommendationsWorkerRequest>) => void) | null;
  postMessage: (value: SlotRecommendationsResponse) => void;
};

function mergeEquippedCards(equippedCards?: CardIndexEntry[]): void {
  if (!equippedCards?.length) return;
  for (const card of equippedCards) {
    if (!cardsById.has(card.id)) {
      cards.push(card);
    }
    cardsById.set(card.id, card);
  }
}

// Rebuilt on each hydrate and kept between queries, so its cached rating sessions survive across slots.
let ratingEnvironment: RatingEnvironment | undefined;

function buildRatingEnvironment(): RatingEnvironment {
  return createWorkerRatingEnvironment({
    benchmarks: skillRatingBenchmarks,
    inheritedSkillIds: [
      ...Object.values(uniqueInheritMap),
      ...[...successionEvolvedSkillByParentCardId.values()].map((skill) => skill.id),
    ],
  });
}

function hydrate(slice: Parameters<typeof hydrateWorkerDataSlice>[0]): void {
  hydrateWorkerDataSlice(slice);
  ratingEnvironment = buildRatingEnvironment();
}

workerScope.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === "hydrate") {
    hydrate(msg.slice);
    return;
  }

  const { requestId, type: _type, slice, equippedCards, ...payload } = msg;
  try {
    if (slice) hydrate(slice);
    mergeEquippedCards(equippedCards);
    // The client hydrates first; build from the data in hand if a query arrives without that.
    if (!ratingEnvironment) ratingEnvironment = buildRatingEnvironment();
    workerScope.postMessage({ requestId, recommendations: getSlotRecommendations({ ...payload, ratingEnvironment }) });
  } catch (error) {
    workerScope.postMessage({
      requestId,
      recommendations: { owned: [], borrow: [] },
      error: error instanceof Error ? error.message : "Recommendation calculation failed",
    });
  }
};
