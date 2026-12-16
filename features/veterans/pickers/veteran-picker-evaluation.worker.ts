import type { SkillDetail } from "@/lib/data/types";
import type { Course } from "@/lib/skill-engine/types";
import {
  evaluateUniqueSkillFromSkill,
  hasMinimumParentSkillEffect,
} from "@/lib/parenting/unique-eval-pure";
import type { LegacyUniqueEval } from "@/lib/parenting/types";

export interface EvaluationRequest {
  requestId?: number;
  cardIds: number[];
  course: Course | null;
  runningStyle: number | string | null;
  uniqueSkillsById: Record<number, SkillDetail>;
  cardUniqueSkillIds: Record<number, number>;
  firstPlaceInsuranceSkillIds?: number[];
}

interface EvaluationResponse {
  requestId?: number;
  eligibleCardIds: number[];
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
  } = data;
  try {
    const eligibleCardIds: number[] = [];
    const uniqueEvals: Array<[number, LegacyUniqueEval]> = [];
    const eligibilityBySkill = new Map<number, boolean>();
    const evaluationBySkill = new Map<number, LegacyUniqueEval>();
    const insuranceSet = firstPlaceInsuranceSkillIds ? new Set(firstPlaceInsuranceSkillIds) : null;

    for (const cardId of cardIds) {
      const skillId = cardUniqueSkillIds[cardId];
      const skill = skillId ? uniqueSkillsById[skillId] : undefined;
      if (!skill) continue;

      let eligible = eligibilityBySkill.get(skill.id);
      if (eligible === undefined) {
        eligible = hasMinimumParentSkillEffect(skill, course, runningStyle);
        eligibilityBySkill.set(skill.id, eligible);
      }
      if (eligible) eligibleCardIds.push(cardId);

      if (!course) continue;
      let evaluation = evaluationBySkill.get(skill.id);
      if (!evaluation) {
        evaluation = evaluateUniqueSkillFromSkill(skill, course, runningStyle, {
          isFirstPlaceInsurance: insuranceSet ? insuranceSet.has(skill.id) : undefined,
        });
        evaluationBySkill.set(skill.id, evaluation);
      }
      uniqueEvals.push([cardId, evaluation]);
    }
    workerScope.postMessage({ requestId, eligibleCardIds, uniqueEvals });
  } catch (error) {
    workerScope.postMessage({
      requestId,
      eligibleCardIds: [],
      uniqueEvals: [],
      error: error instanceof Error ? error.message : "Could not evaluate picker candidates",
    });
  }
};
