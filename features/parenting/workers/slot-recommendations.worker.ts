import type { Course } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { getSlotRecommendations, type SlotRecommendationOptions, type SlotRecommendations } from "@/lib/parenting/compatibility";
import {
  cards,
  cardsById,
  hydrateWorkerDataSlice,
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

workerScope.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === "hydrate") {
    hydrateWorkerDataSlice(msg.slice);
    return;
  }

  const { requestId, type: _type, slice, equippedCards, ...payload } = msg;
  try {
    if (slice) hydrateWorkerDataSlice(slice);
    mergeEquippedCards(equippedCards);
    workerScope.postMessage({ requestId, recommendations: getSlotRecommendations(payload) });
  } catch (error) {
    workerScope.postMessage({
      requestId,
      recommendations: { owned: [], borrow: [] },
      error: error instanceof Error ? error.message : "Recommendation calculation failed",
    });
  }
};
