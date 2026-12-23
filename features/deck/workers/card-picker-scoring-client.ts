import {
  cards,
  goldToWhiteMap,
  skillMetaMap,
  skills,
  uniqueInheritMap,
} from "@/lib/data/registry";
import { getHydrationGeneration } from "@/lib/data/store-state";
import type { DistanceType, RunningStyle, SurfaceType } from "@/lib/deck/types";
import { recommendCardsForParent, type CardRecommendation } from "@/lib/recommendation/engine";
import type { RaceImpactProfile } from "@/lib/race-impact";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import type { EvaluatedTargetSkill, PickerMode } from "../pickers/model/card-filter";
import { computeParentCardTargetSkills } from "../pickers/model/target-skills";
import type {
  CardPickerWorkerDataSlice,
  CardPickerWorkerResponse,
} from "./card-picker-scoring.worker";

export interface CardPickerScoringParams {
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

export interface CardPickerScoringCallbacks {
  onResult: (res: {
    recommendations: CardRecommendation[] | null;
    targetSkills: [number, EvaluatedTargetSkill[]][];
  }) => void;
  onError?: (error: string) => void;
}

let workerInstance: Worker | null = null;
let hydratedGeneration = -1;
let currentRequestId = 0;
let pendingCallback: {
  requestId: number;
  onResult: CardPickerScoringCallbacks["onResult"];
  onError?: (error: string) => void;
} | null = null;

function buildCardPickerSlice(): CardPickerWorkerDataSlice {
  return {
    cards,
    skills,
    skillMetaMap,
    goldToWhiteMap,
    uniqueInheritMap,
  };
}

function getOrCreateWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (!workerInstance) {
    hydratedGeneration = -1;
    workerInstance = new Worker(
      new URL("./card-picker-scoring.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerInstance.onmessage = (event: MessageEvent<CardPickerWorkerResponse>) => {
      const { requestId, recommendations, targetSkills, error } = event.data;
      if (pendingCallback && requestId === pendingCallback.requestId) {
        const cb = pendingCallback;
        pendingCallback = null;
        if (error) {
          cb.onError?.(error);
        } else {
          cb.onResult({ recommendations, targetSkills });
        }
      }
    };
    workerInstance.onerror = (event) => {
      if (pendingCallback) {
        pendingCallback.onError?.(event.message || "Worker error");
        pendingCallback = null;
      }
      workerInstance?.terminate();
      workerInstance = null;
      hydratedGeneration = -1;
    };
  }

  const currentGen = getHydrationGeneration();
  if (hydratedGeneration !== currentGen && cards.length > 0 && skills.length > 0) {
    workerInstance.postMessage({ type: "hydrate", slice: buildCardPickerSlice() });
    hydratedGeneration = currentGen;
  }
  return workerInstance;
}

/**
 * Offload `recommendCardsForParent` + `parentCardTargetSkillsMap` to `card-picker-scoring.worker.ts`,
 * with an inline synchronous fallback for test / non-Worker environments.
 */
export function queryCardPickerScoring(
  params: CardPickerScoringParams,
  callbacks: CardPickerScoringCallbacks,
): () => void {
  const worker = getOrCreateWorker();
  const requestId = ++currentRequestId;

  if (!worker) {
    // Non-Worker environments (SSR, Node, happy-dom tests): compute cleanly on next microtask
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const mainSkillSet = new Set<number>(params.mainDeckSkillIds);
        const recommendations = params.computeRecommendations
          ? recommendCardsForParent({
              mainDeckSkillIds: params.mode === "parent" ? mainSkillSet : new Set(),
              equippedParentCardIds: params.equippedCardIds,
              course: params.course,
              style: params.style,
              distance: params.distance,
              surface: params.surface,
              limit: 600,
              raceParams: params.raceParams,
              racerCount: params.racerCount,
              profile: params.profile,
              chainChoicesMap: params.chainChoicesMap,
            })
          : null;
        const targetSkills = params.computeTargetSkills
          ? computeParentCardTargetSkills({
              cards,
              course: params.course,
              runningStyle: params.style,
              raceParams: params.raceParams,
              parentChainChoices: params.parentChainChoices,
              mainSkillIdSet: mainSkillSet,
            })
          : [];
        callbacks.onResult({ recommendations, targetSkills });
      } catch (err) {
        callbacks.onError?.(err instanceof Error ? err.message : "Card picker scoring failed");
      }
    });
    return () => {
      cancelled = true;
    };
  }

  pendingCallback = {
    requestId,
    onResult: callbacks.onResult,
    onError: callbacks.onError,
  };

  worker.postMessage({
    type: "score",
    requestId,
    ...params,
  });

  return () => {
    if (pendingCallback?.requestId === requestId) {
      pendingCallback = null;
    }
  };
}
