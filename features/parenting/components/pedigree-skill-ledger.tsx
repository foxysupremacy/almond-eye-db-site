"use client";

import { useMemo } from "react";
import {
  SkillLedger,
  type SkillLedgerEntry,
  type SkillLedgerParentGroup,
} from "@/app/common/ui/skills/skill-ledger";
import { useDeck } from "@/features/deck/state";
import { useLineageSkills } from "@/features/parenting/hooks";
import { getCharacterImageUrl } from "@/lib/api";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { evaluateSkillActivation } from "@/lib/parenting/skill-evaluator";
import { isSkillBanned } from "@/lib/pvp/events";

/**
 * Pedigree inheritable skills section powered by the unified v2 SkillLedger
 * (`pedigree` mode with All / P1 / P2 branch filter, Group by Parent vs Unified,
 * Core Skill Row UI without `#id`, and SpatialSkillInspector integration).
 */
export function PedigreeSkillLedger() {
  const { course, runningStyle, activePvpEvent, activeRaceParameters, mainSkillIdSet } = useDeck();
  const { pedigreeSkills, pedigreeSlots, charaByCardIdMap, skillsById } = useLineageSkills();

  const hasConfiguredPedigree = useMemo(
    () => pedigreeSlots.some((slot) => Boolean(slot.cardId)),
    [pedigreeSlots],
  );

  const ledgerEntries = useMemo<SkillLedgerEntry[]>(() => {
    return pedigreeSkills.map((skill) => {
      const activation = evaluateSkillActivation(
        skill.id,
        course,
        runningStyle,
        activeRaceParameters,
      );
      const isDuplicateInMain = skill.isDuplicateInMain ?? mainSkillIdSet.has(skill.id);
      const isUniqueTarget = !isDuplicateInMain && activation.activates;

      return {
        id: skill.id,
        nameEn: skill.nameEn,
        nameJp: skill.nameJp,
        descEn: skill.descEn,
        rarity: skill.rarity,
        iconId: skill.iconId,
        source: skill.source,
        sourceLabel: skill.sourceLabel,
        originalGoldSkill: skill.originalGoldSkill,
        isBanned: isSkillBanned(skill.id, activePvpEvent),
        isInheritOnly: skill.isInheritOnly,
        isDuplicateInMain,
        isUniqueTarget,
        canActivate: activation.activates,
        activationReason: activation.reason,
        isEvolvedInherit: skill.isEvolInherit,
        isEvolutionAvailable: skill.evolSkillAvailable,
        grants: (skill.grants ?? []).map((grant) => ({
          kind: "character" as const,
          cardId: grant.cardId ?? 0,
          charId: grant.charId,
          cardName: grant.cardName,
          slotLabel: grant.slotLabel,
          source: grant.source,
          eventMeta: grant.eventMeta,
          originalGoldSkill: grant.originalGoldSkill,
        })),
      };
    });
  }, [pedigreeSkills, course, runningStyle, activeRaceParameters, mainSkillIdSet, activePvpEvent]);

  const parentGroups = useMemo<SkillLedgerParentGroup[]>(() => {
    return pedigreeSlots
      .filter((slot): slot is typeof slot & { cardId: number } => Boolean(slot.cardId))
      .map((slot) => {
        const chara = charaByCardIdMap.get(slot.cardId);
        const charaId = chara ? chara.charId : getCharaIdFromCardId(slot.cardId);
        const branch = slot.tag.startsWith("P1") ? ("p1" as const) : ("p2" as const);
        const slotSkills = ledgerEntries
          .filter((entry) => entry.grants?.some((g) => g.slotLabel === slot.slotLabel))
          .map((entry) => {
            const rawSkill = pedigreeSkills.find((s) => s.id === entry.id);
            const rawGrant = rawSkill?.grants?.find((g) => g.slotLabel === slot.slotLabel);
            if (!rawGrant) return entry;
            return {
              ...entry,
              isEvolvedInherit: Boolean(entry.isEvolvedInherit || rawGrant.isEvolInherit),
              isEvolutionAvailable: Boolean(entry.isEvolutionAvailable || rawGrant.evolSkillAvailable),
            };
          });

        return {
          slotKey: slot.tag,
          slotLabel: slot.slotLabel,
          branch,
          nameEn: chara?.nameEn || chara?.nameJp || `${slot.slotLabel} Character`,
          nameJp: chara?.nameJp,
          imgUrl: getCharacterImageUrl(charaId, slot.cardId),
          skills: slotSkills,
        };
      });
  }, [pedigreeSlots, charaByCardIdMap, ledgerEntries, pedigreeSkills]);

  return (
    <SkillLedger
      mode="pedigree"
      skills={ledgerEntries}
      parentGroups={parentGroups}
      skillDetailsById={skillsById}
      hasDeck={hasConfiguredPedigree}
      className="mt-0"
      emptyMessage="Choose Parent 1 and Parent 2 above to discover all skills inheritable from their innate kits, awakening levels, training events, uniques, and bloodline factors."
    />
  );
}
