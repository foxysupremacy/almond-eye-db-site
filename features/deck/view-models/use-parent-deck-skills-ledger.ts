"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  SkillLedgerCardGroup,
  SkillLedgerEntry,
  SkillLedgerParentGroup,
} from "@/app/common/ui/skills/skill-ledger";
import { useDeck } from "@/features/deck/state";
import { useLineageSkills, type DisplayParentSkill } from "@/features/parenting/hooks";
import {
  buildHardToGetSkills,
  mergeParentSkills,
} from "@/features/parenting/skills/model/parent-skill-projections";
import { api, getCharacterImageUrl, type CardIndexEntry, type CharacterIndexEntry, type SkillDetail } from "@/lib/api";
import { deriveSkillsForDeck } from "@/lib/deck/skill-resolver";
import type { DeckSkill } from "@/lib/deck/types";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { evaluateSkillActivation } from "@/lib/parenting/skill-evaluator";
import { isSkillBanned } from "@/lib/pvp/events";
import { buildDuplicateSkillIndex, getDuplicateSkillIds } from "@/lib/skills/duplicates";

function toLedgerEntry(
  s: DisplayParentSkill,
  options: {
    isBanned: boolean;
    canActivate: boolean;
    activationReason?: string;
    isUniqueTarget: boolean;
    isDuplicateInParent: boolean;
  },
): SkillLedgerEntry {
  const firstGrant = s.grants?.[0];
  return {
    id: s.id,
    nameEn: s.nameEn,
    nameJp: s.nameJp,
    descEn: s.descEn,
    iconId: s.iconId,
    rarity: s.rarity,
    source: s.source,
    cardId: firstGrant?.cardId,
    cardName: firstGrant?.cardName ?? s.sourceLabel,
    sourceLabel: s.sourceLabel,
    originalGoldSkill: s.originalGoldSkill,
    isBanned: options.isBanned,
    isInheritOnly: s.isInheritOnly,
    isUniqueTarget: options.isUniqueTarget,
    isDuplicateInMain: s.isDuplicateInMain,
    isDuplicateInParent: options.isDuplicateInParent,
    canActivate: options.canActivate,
    activationReason: options.activationReason,
    isEvolvedInherit: s.isEvolInherit,
    isEvolutionAvailable: s.evolSkillAvailable,
    grants: s.grants?.map((g) => ({
      kind: g.source === "unique" || g.source === "factor" || g.slotLabel ? "character" : "card",
      cardId: g.cardId ?? 0,
      charId: g.charId,
      cardName: g.cardName,
      slotLabel: g.slotLabel,
      source: g.source,
      eventMeta: g.eventMeta ?? null,
      originalGoldSkill: g.originalGoldSkill,
    })),
  };
}

/**
 * Adapter hook projecting Parent Deck + Lineage + Hard-to-Get skills into `SkillLedger`.
 */
export function useParentDeckSkillsLedger() {
  const {
    parentSkills,
    parentSlots,
    loading,
    activePvpEvent,
    activeRaceParameters,
    activePreset,
    skillsByCard,
    mainSkillIdSet,
    course,
    runningStyle,
  } = useDeck();

  const {
    pedigreeSkills,
    pedigreeSlots,
    charaByCardIdMap,
  } = useLineageSkills();

  const [catalog, setCatalog] = useState<{
    skills: SkillDetail[];
    cards: CardIndexEntry[];
    characters: CharacterIndexEntry[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.listSkills(), api.listCardIndex(), api.listCharacters()])
      .then(([skills, cards, characters]) => {
        if (!cancelled) setCatalog({ skills, cards, characters });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const skillDetailsById = useMemo(
    () => new Map((catalog?.skills ?? []).map((s) => [s.id, s])),
    [catalog],
  );

  const parentCardSkillsMap = useMemo(() => {
    const map = new Map<number, DeckSkill[]>();
    for (const card of parentSlots) {
      if (!card) continue;
      map.set(
        card.id,
        deriveSkillsForDeck([card], true, skillsByCard, activePreset.parentChainChoices),
      );
    }
    return map;
  }, [parentSlots, skillsByCard, activePreset.parentChainChoices]);

  const duplicateSkillCardsMap = useMemo(() => {
    return buildDuplicateSkillIndex(
      parentSlots.flatMap((card) => {
        if (!card) return [];
        return [
          {
            card: {
              cardId: card.id,
              cardName: card.nameEn || card.nameJp || `Card #${card.id}`,
              cardNameJp: card.nameJp,
              rarity: card.rarity,
              type: card.type,
              portraitUrl: card.portraitUrl,
              imgUrl: card.imgUrl,
            },
            grants: (parentCardSkillsMap.get(card.id) ?? []).map((s) => ({
              id: s.id,
              source: s.source,
              eventMeta: s.grants?.find((g) => g.cardId === card.id)?.eventMeta ?? null,
              originalGoldSkill: s.grants?.find((g) => g.cardId === card.id)?.originalGoldSkill,
            })),
          },
        ];
      }),
    );
  }, [parentSlots, parentCardSkillsMap]);

  const duplicateSkillIdSet = useMemo(
    () => getDuplicateSkillIds(duplicateSkillCardsMap),
    [duplicateSkillCardsMap],
  );

  const unifiedSkillList = useMemo(
    () => mergeParentSkills(parentSkills, pedigreeSkills),
    [parentSkills, pedigreeSkills],
  );

  const activationMap = useMemo(() => {
    const map = new Map<number, { activates: boolean; reason?: string }>();
    const check = (id: number) => {
      if (!map.has(id)) {
        const res = evaluateSkillActivation(id, course, runningStyle, activeRaceParameters);
        map.set(id, { activates: res.activates, reason: res.reason });
      }
    };
    for (const s of unifiedSkillList) check(s.id);
    for (const list of parentCardSkillsMap.values()) {
      for (const s of list) check(s.id);
    }
    return map;
  }, [unifiedSkillList, parentCardSkillsMap, course, runningStyle, activeRaceParameters]);

  const ledgerSkills = useMemo<SkillLedgerEntry[]>(() => {
    return unifiedSkillList.map((s) => {
      const act = activationMap.get(s.id);
      const canActivate = act ? act.activates : true;
      const isUniqueTarget = !s.isDuplicateInMain && s.isUniqueToParent !== false && canActivate;
      return toLedgerEntry(s, {
        isBanned: isSkillBanned(s.id, activePvpEvent),
        canActivate,
        activationReason: act?.reason,
        isUniqueTarget,
        isDuplicateInParent: duplicateSkillIdSet.has(s.id),
      });
    });
  }, [unifiedSkillList, activationMap, activePvpEvent, duplicateSkillIdSet]);

  const otherSkills = useMemo<SkillLedgerEntry[]>(() => {
    if (!catalog || !course) return [];
    const hardToGet = buildHardToGetSkills(
      catalog.skills,
      catalog.cards,
      catalog.characters,
      (skillId) => evaluateSkillActivation(skillId, course, runningStyle, activeRaceParameters).activates,
    );
    return hardToGet.map((s) =>
      toLedgerEntry(s, {
        isBanned: isSkillBanned(s.id, activePvpEvent),
        canActivate: true,
        isUniqueTarget: true,
        isDuplicateInParent: false,
      }),
    );
  }, [catalog, course, runningStyle, activeRaceParameters, activePvpEvent]);

  const cardGroups = useMemo<SkillLedgerCardGroup[]>(() => {
    return parentSlots.flatMap((card, slotIndex) => {
      if (!card) return [];
      const list = parentCardSkillsMap.get(card.id) ?? [];
      return [
        {
          card: { ...card, type: card.type ?? "unknown" },
          slotIndex,
          skills: list.map((s) => {
            const act = activationMap.get(s.id);
            const canActivate = act ? act.activates : true;
            const inMain = mainSkillIdSet.has(s.id);
            return {
              id: s.id,
              nameEn: s.nameEn,
              nameJp: s.nameJp,
              descEn: s.descEn,
              iconId: s.iconId,
              rarity: s.rarity,
              source: s.source,
              cardId: card.id,
              cardName: card.nameEn || card.nameJp,
              originalGoldSkill: s.grants?.find((g) => g.cardId === card.id)?.originalGoldSkill,
              isBanned: isSkillBanned(s.id, activePvpEvent),
              isUniqueTarget: !inMain && canActivate,
              isDuplicateInMain: inMain,
              isDuplicateInParent: duplicateSkillIdSet.has(s.id),
              canActivate,
              activationReason: act?.reason,
              grants: s.grants?.map((g) => ({
                kind: "card" as const,
                cardId: g.cardId,
                cardName: g.cardName,
                source: g.source,
                eventMeta: g.eventMeta ?? null,
                originalGoldSkill: g.originalGoldSkill,
              })),
            } satisfies SkillLedgerEntry;
          }),
        },
      ];
    });
  }, [parentSlots, parentCardSkillsMap, activationMap, mainSkillIdSet, activePvpEvent, duplicateSkillIdSet]);

  const parentGroups = useMemo<SkillLedgerParentGroup[]>(() => {
    return pedigreeSlots.flatMap((slot) => {
      if (!slot.vet) return [];
      const chara = charaByCardIdMap.get(slot.vet.card_id);
      const charId = chara?.charId ?? getCharaIdFromCardId(slot.vet.card_id);
      const slotSkills = ledgerSkills.filter((entry) =>
        entry.grants?.some((g) => g.slotLabel === slot.slotLabel),
      );
      return [
        {
          slotKey: slot.tag,
          slotLabel: slot.slotLabel,
          branch: slot.tag.startsWith("P2") ? "p2" : "p1",
          nameEn: chara?.nameEn || ("name" in slot.vet && slot.vet.name ? slot.vet.name : slot.slotLabel),
          nameJp: chara?.nameJp,
          imgUrl: getCharacterImageUrl(charId, slot.vet.card_id),
          skills: slotSkills,
        },
      ];
    });
  }, [pedigreeSlots, charaByCardIdMap, ledgerSkills]);

  const hasDeck = parentSlots.some(Boolean) || pedigreeSkills.length > 0;

  return {
    skills: ledgerSkills,
    otherSkills,
    cardGroups,
    parentGroups,
    duplicateSkillCardsMap,
    duplicateSkillIdSet,
    skillDetailsById,
    loading,
    hasDeck,
  };
}
