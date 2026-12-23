import { skillsById } from "@/lib/data/store-state";
import type { CardIndexEntry } from "@/lib/data/types";
import { getDefaultChoiceIndex } from "@/lib/deck/event-choices";
import type { RunningStyle } from "@/lib/deck/types";
import { evaluateSkillActivation } from "@/lib/parenting/skill-evaluator";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import { classifySkillEffects, type SkillEffectCategory } from "@/lib/skills/effects";
import { getInheritableSkillForGold } from "@/lib/skills/rarity";
import type { EvaluatedTargetSkill } from "./card-filter";

export interface ComputeTargetSkillsInput {
  cards: readonly CardIndexEntry[];
  course: Course | null;
  runningStyle: RunningStyle | null;
  raceParams?: Partial<RaceParameters>;
  parentChainChoices?: Record<string, number>;
  mainSkillIdSet: ReadonlySet<number>;
}

/**
 * Pure computation of course-active target skills per support card for Parent Deck mode.
 * Shared by `card-picker-scoring.worker.ts` and the non-Worker test fallback.
 */
export function computeParentCardTargetSkills({
  cards,
  course,
  runningStyle,
  raceParams,
  parentChainChoices,
  mainSkillIdSet,
}: ComputeTargetSkillsInput): [number, EvaluatedTargetSkill[]][] {
  if (!course || cards.length === 0) return [];

  const activationCache = new Map<number, boolean>();
  const checkActivation = (sid: number) => {
    const cached = activationCache.get(sid);
    if (cached !== undefined) return cached;
    const res = evaluateSkillActivation(sid, course, runningStyle, raceParams);
    activationCache.set(sid, res.activates);
    return res.activates;
  };

  const result: [number, EvaluatedTargetSkill[]][] = [];

  for (const c of cards) {
    const cardSkills: EvaluatedTargetSkill[] = [];
    const seenSids = new Set<number>();

    const pushCandidate = (
      rawSid: number,
      source: "hint" | "event",
      eventMeta?: { eventNameEn: string; eventNameJp: string; choiceIndex: number },
    ) => {
      let sid = rawSid;
      const rawSkill = skillsById.get(rawSid);
      if (rawSkill?.rarity === 2) {
        const mapped = getInheritableSkillForGold(rawSid);
        if (!mapped) return;
        sid = mapped.whiteId;
      }
      if (seenSids.has(sid) || mainSkillIdSet.has(sid)) return;
      seenSids.add(sid);

      if (!checkActivation(sid)) return;

      const resolvedSkill = skillsById.get(sid) || rawSkill;
      const categories = resolvedSkill
        ? classifySkillEffects(resolvedSkill)
        : (["other"] as SkillEffectCategory[]);
      cardSkills.push({
        id: sid,
        nameEn: resolvedSkill?.nameEn || `Skill #${sid}`,
        nameJp: resolvedSkill?.nameJp || "",
        source,
        ...(eventMeta ? { eventMeta } : {}),
        categories,
      });
    };

    for (const rawSid of c.hintSkills || []) {
      pushCandidate(rawSid, "hint");
    }

    const handledEventSkillIds = new Set<number>();
    if (c.eventDetails && c.eventDetails.length > 0) {
      for (const ev of c.eventDetails) {
        let chosenChoiceIndex = 1;
        if (ev.choices.length > 1) {
          const choiceKey = `${c.id}:${ev.eventId}`;
          chosenChoiceIndex =
            parentChainChoices?.[choiceKey] ??
            parentChainChoices?.[String(c.id)] ??
            getDefaultChoiceIndex(ev, (sid) => skillsById.get(sid)?.rarity ?? 1);
        }

        for (const ch of ev.choices) {
          for (const sId of ch.skillIds) handledEventSkillIds.add(sId);
        }

        const chosenChoice = ev.choices.find((ch) => ch.index === chosenChoiceIndex) ?? ev.choices[0];
        if (chosenChoice) {
          for (const rawSid of chosenChoice.skillIds) {
            pushCandidate(rawSid, "event", {
              eventNameEn: ev.nameEn,
              eventNameJp: ev.nameJp,
              choiceIndex: chosenChoice.index,
            });
          }
        }
      }
    }

    for (const rawSid of c.eventSkills || []) {
      if (handledEventSkillIds.has(rawSid)) continue;
      pushCandidate(rawSid, "event");
    }

    result.push([c.id, cardSkills]);
  }

  return result;
}
