import type { Course } from "@/lib/skill-engine/types";
import type { SkillDetail } from "@/lib/data/types";
import { charactersByCharId, charactersById } from "@/lib/data/registry";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { isFirstPlaceInsuranceUnique } from "@/lib/parenting/skill-evaluator";
import type { LegacyUniqueEval } from "@/lib/parenting/types";
import { getParentUnique } from "@/lib/parenting/unique-effect-filter";
import { workerRatingData } from "@/lib/skill-rating/application";

export interface VeteranEvaluationParams {
  cardIds: number[];
  course: Course | null;
  runningStyle: number | string | null;
  /** Direct-parent slot: an evolvable outfit passes its evolved succession unique. */
  directParent: boolean;
}

export interface VeteranEvaluationResult {
  uniqueEvals: Array<[number, LegacyUniqueEval]>;
}

export interface VeteranEvaluationQueryOptions {
  onResult: (res: VeteranEvaluationResult) => void;
  onError: (error: string) => void;
}

let workerInstance: Worker | null = null;
let currentRequestId = 0;
let pendingCallback: {
  requestId: number;
  onResult: (res: VeteranEvaluationResult) => void;
  onError: (error: string) => void;
} | null = null;

function buildVeteranEvaluationSlice(cardIds: number[], directParent: boolean) {
  const uniqueSkillsById: Record<number, SkillDetail> = {};
  const cardUniqueSkillIds: Record<number, number> = {};
  const firstPlaceInsuranceSkillIds: number[] = [];
  const seenInsurance = new Set<number>();

  for (const cardId of cardIds) {
    const character =
      charactersById.get(cardId) ?? charactersByCharId.get(getCharaIdFromCardId(cardId));
    const skill = character ? getParentUnique(character.id, { directParent }) : undefined;
    if (!skill) continue;

    cardUniqueSkillIds[cardId] = skill.id;
    if (!uniqueSkillsById[skill.id]) {
      uniqueSkillsById[skill.id] = skill;
      if (!seenInsurance.has(skill.id) && isFirstPlaceInsuranceUnique(skill.id)) {
        seenInsurance.add(skill.id);
        firstPlaceInsuranceSkillIds.push(skill.id);
      }
    }
  }

  return { uniqueSkillsById, cardUniqueSkillIds, firstPlaceInsuranceSkillIds };
}

function getOrCreateWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL("../pickers/veteran-picker-evaluation.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerInstance.onmessage = (event: MessageEvent<{
      requestId?: number;
      uniqueEvals: Array<[number, LegacyUniqueEval]>;
      error?: string;
    }>) => {
      const { requestId, uniqueEvals, error } = event.data;
      if (pendingCallback && (requestId === undefined || requestId === pendingCallback.requestId)) {
        const cb = pendingCallback;
        pendingCallback = null;
        if (error) {
          cb.onError(error);
        } else {
          cb.onResult({ uniqueEvals });
        }
      }
    };
    workerInstance.onerror = (event) => {
      if (pendingCallback) {
        pendingCallback.onError(event.message || "Could not evaluate picker candidates");
        pendingCallback = null;
      }
      workerInstance?.terminate();
      workerInstance = null;
    };
  }
  return workerInstance;
}

export function queryVeteranEvaluation(
  params: VeteranEvaluationParams,
  options: VeteranEvaluationQueryOptions,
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
  const slice = buildVeteranEvaluationSlice(params.cardIds, params.directParent);
  worker.postMessage({ requestId, ...params, ...slice, rating: workerRatingData() });
  return () => {
    if (pendingCallback?.requestId === requestId) {
      pendingCallback = null;
    }
  };
}
