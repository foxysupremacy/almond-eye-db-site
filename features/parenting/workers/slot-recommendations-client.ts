import type { Course } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import type { SlotRecommendationOptions, SlotRecommendations } from "@/lib/parenting/compatibility";
import {
  affinityData,
  cardsById,
  careersByCharId,
  characters,
  compactFactors,
  g1Calendar,
  skillsById,
  skillRatingBenchmarks,
  skillsInherit,
  successionEvolvedSkillByParentCardId,
  successionFactors,
  uniqueInheritMap,
} from "@/lib/data/registry";
import { getHydrationGeneration, type ParentingWorkerDataSlice } from "@/lib/data/store-state";
import type { CardIndexEntry, SkillDetail } from "@/lib/data/types";

export interface SlotRecommendationsParams {
  targetCharaId: number;
  minmax?: SlotRecommendationOptions["minmax"];
  branchParent: KyumaruVeteranItem | null;
  excludedCharIds: number[];
  course: Course | null;
  runningStyle: RunningStyle | number | null;
  veterans: KyumaruVeteranItem[];
  supportCardIds: (number | null)[];
}

export type SlotRecommendationsResult = SlotRecommendations;

export interface SlotRecommendationsQueryOptions {
  onResult: (res: SlotRecommendationsResult) => void;
  onError: (error: string) => void;
}

let workerInstance: Worker | null = null;
let hydratedGeneration = -1;
let currentRequestId = 0;
let pendingCallback: {
  requestId: number;
  onResult: (res: SlotRecommendationsResult) => void;
  onError: (error: string) => void;
} | null = null;

export function buildParentingWorkerSlice(): ParentingWorkerDataSlice {
  const inheritSkillIds = new Set<number>(skillsInherit.map((s) => s.id));
  for (const id of Object.values(uniqueInheritMap)) inheritSkillIds.add(id);
  for (const c of characters) {
    if (c.uniqueSkillId) inheritSkillIds.add(c.uniqueSkillId);
  }
  const successionEvo = [...successionEvolvedSkillByParentCardId].map(([parentCardId, skill]) => {
    inheritSkillIds.add(skill.id);
    return { parentCardId, skillId: skill.id };
  });
  const relevantSkills: SkillDetail[] = [];
  for (const id of inheritSkillIds) {
    const s = skillsById.get(id);
    if (s) relevantSkills.push(s);
  }

  return {
    characters,
    affinityData,
    careersByCharId,
    uniqueInheritMap,
    skills: relevantSkills,
    successionFactors,
    compactFactors,
    g1Calendar,
    cards: [],
    successionEvo,
    skillRatingBenchmarks,
  };
}

function getEquippedCards(supportCardIds: (number | null)[]): CardIndexEntry[] {
  const out: CardIndexEntry[] = [];
  for (const id of supportCardIds) {
    if (!id) continue;
    const card = cardsById.get(id);
    if (card) out.push(card);
  }
  return out;
}

function getOrCreateWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (!workerInstance) {
    hydratedGeneration = -1;
    workerInstance = new Worker(
      new URL("./slot-recommendations.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerInstance.onmessage = (event: MessageEvent<{
      requestId?: number;
      recommendations: SlotRecommendationsResult;
      error?: string;
    }>) => {
      const { requestId, recommendations, error } = event.data;
      if (pendingCallback && (requestId === undefined || requestId === pendingCallback.requestId)) {
        const cb = pendingCallback;
        pendingCallback = null;
        if (error) {
          cb.onError(error);
        } else {
          cb.onResult(recommendations);
        }
      }
    };
    workerInstance.onerror = (event) => {
      if (pendingCallback) {
        pendingCallback.onError(event.message || "Worker error occurred");
        pendingCallback = null;
      }
      workerInstance?.terminate();
      workerInstance = null;
      hydratedGeneration = -1;
    };
  }
  const currentGen = getHydrationGeneration();
  if (hydratedGeneration !== currentGen) {
    workerInstance.postMessage({ type: "hydrate", slice: buildParentingWorkerSlice() });
    hydratedGeneration = currentGen;
  }
  return workerInstance;
}

export function querySlotRecommendations(
  params: SlotRecommendationsParams,
  options: SlotRecommendationsQueryOptions,
): () => void {
  const worker = getOrCreateWorker();
  if (!worker) {
    options.onError("Web Workers are not supported in this environment");
    return () => {};
  }
  const requestId = ++currentRequestId;
  pendingCallback = {
    requestId,
    onResult: options.onResult,
    onError: options.onError,
  };
  worker.postMessage({
    type: "query",
    requestId,
    ...params,
    equippedCards: getEquippedCards(params.supportCardIds),
  });
  return () => {
    if (pendingCallback?.requestId === requestId) {
      pendingCallback = null;
    }
  };
}
