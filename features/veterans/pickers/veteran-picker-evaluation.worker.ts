import type { SkillDetail } from "@/lib/data/types";
import type { Course } from "@/lib/skill-engine/types";
import { evaluateUniqueSkillFromSkill } from "@/lib/parenting/unique-eval-pure";
import type { LegacyUniqueEval } from "@/lib/parenting/types";
import { createWorkerRatingEnvironment, type WorkerRatingData } from "@/lib/skill-rating/environment";
import type { RatingEnvironment } from "@/lib/skill-rating/types";

export interface EvaluationRequest {
  requestId?: number;
  cardIds: number[];
  course: Course | null;
  runningStyle: number | string | null;
  uniqueSkillsById: Record<number, SkillDetail>;
  cardUniqueSkillIds: Record<number, number>;
  firstPlaceInsuranceSkillIds?: number[];
  /** Benchmarks and inherited ids for the canonical grade (workers cannot read the registry). */
  rating: WorkerRatingData;
}

// Kept between requests (rebuilt only when the data changes), so cached rating sessions are reused.
let ratingEnvironment: RatingEnvironment | undefined;
let ratingEnvironmentKey = "";

function environmentFor(rating: WorkerRatingData): RatingEnvironment {
  const key = `${rating.benchmarks.modelVersion ?? ""}|${rating.inheritedSkillIds.length}`;
  if (!ratingEnvironment || key !== ratingEnvironmentKey) {
    ratingEnvironment = createWorkerRatingEnvironment(rating);
    ratingEnvironmentKey = key;
  }
  return ratingEnvironment;
}

interface EvaluationResponse {
  requestId?: number;
  uniqueEvals: Array<[number, LegacyUniqueEval]>;
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<EvaluationRequest>) => void) | null;
  postMessage(value: EvaluationResponse): void;
};

workerScope.onmessage = ({ data }) => {
  const {
    requestId,
    cardIds,
    course,
    runningStyle,
    uniqueSkillsById,
    cardUniqueSkillIds,
    firstPlaceInsuranceSkillIds,
    rating,
  } = data;
  try {
    const environment = environmentFor(rating);
    const uniqueEvals: Array<[number, LegacyUniqueEval]> = [];
    const evaluationBySkill = new Map<number, LegacyUniqueEval>();
    const insuranceSet = firstPlaceInsuranceSkillIds ? new Set(firstPlaceInsuranceSkillIds) : null;

    for (const cardId of cardIds) {
      const skillId = cardUniqueSkillIds[cardId];
      const skill = skillId ? uniqueSkillsById[skillId] : undefined;
      if (!skill) continue;

      // Manual tabs list every character; only Recommended filters by unique strength (lib/parenting/compatibility.ts).
      if (!course) continue;
      let evaluation = evaluationBySkill.get(skill.id);
      if (!evaluation) {
        evaluation = evaluateUniqueSkillFromSkill(skill, course, runningStyle, {
          isFirstPlaceInsurance: insuranceSet ? insuranceSet.has(skill.id) : undefined,
          ratingEnvironment: environment,
        });
        evaluationBySkill.set(skill.id, evaluation);
      }
      uniqueEvals.push([cardId, evaluation]);
    }
    workerScope.postMessage({ requestId, uniqueEvals });
  } catch (error) {
    workerScope.postMessage({
      requestId,
      uniqueEvals: [],
      error: error instanceof Error ? error.message : "Could not evaluate picker candidates",
    });
  }
};
