"use client";

import { useMemo } from "react";
import {
  SkillLedger,
  type SkillLedgerCardGroup,
  type SkillLedgerEntry,
} from "@/app/common/ui/skills/skill-ledger";
import { useDeck } from "@/features/deck/state";
import { useDeckSkillListViewModel } from "@/features/deck/view-models/use-deck-skill-list-view-model";
import type { DeckSkill } from "@/lib/deck/types";
import { isSkillBanned } from "@/lib/pvp/events";

function toMainLedgerEntry(s: DeckSkill, banned: boolean): SkillLedgerEntry {
  return {
    id: s.id,
    nameEn: s.nameEn,
    nameJp: s.nameJp,
    descEn: s.descEn,
    iconId: s.iconId,
    rarity: s.rarity,
    source: s.source,
    cardId: s.cardId,
    cardName: s.cardName,
    isBanned: banned,
    grants: s.grants?.map((g) => ({
      kind: "card" as const,
      cardId: g.cardId,
      cardName: g.cardName,
      source: g.source,
      eventMeta: g.eventMeta ?? null,
      originalGoldSkill: g.originalGoldSkill,
    })),
  };
}

export default function SkillList() {
  const { activePvpEvent } = useDeck();
  const { state, commands } = useDeckSkillListViewModel();
  const {
    mainSkills,
    mainSlots,
    loading,
    runningStyle,
    hasDeck,
    cardSkillsMap,
    duplicateSkillCardsMap,
    duplicateSkillIdSet,
    styleMismatchIds,
  } = state;

  const ledgerSkills = useMemo<SkillLedgerEntry[]>(
    () => mainSkills.map((s) => toMainLedgerEntry(s, isSkillBanned(s.id, activePvpEvent))),
    [mainSkills, activePvpEvent],
  );

  const cardGroups = useMemo<SkillLedgerCardGroup[]>(() => {
    return mainSlots.flatMap((card, slotIndex) => {
      if (!card) return [];
      const skills = (cardSkillsMap.get(card.id) ?? []).map((s) =>
        toMainLedgerEntry(s, isSkillBanned(s.id, activePvpEvent)),
      );
      return [{ card: { ...card, type: card.type ?? "unknown" }, slotIndex, skills }];
    });
  }, [mainSlots, cardSkillsMap, activePvpEvent]);

  return (
    <SkillLedger
      mode="main"
      title="Deck skills"
      subtitle={
        hasDeck
          ? "Union of event and hint skills across your equipped cards. Hover to preview or click to pin in Spatial Inspector."
          : "Add cards above to view granted skills."
      }
      skills={ledgerSkills}
      cardGroups={cardGroups}
      duplicateSkillCardsMap={duplicateSkillCardsMap}
      duplicateSkillIdSet={duplicateSkillIdSet}
      styleMismatchIds={styleMismatchIds}
      loading={loading}
      hasDeck={hasDeck}
      runningStyle={runningStyle as 1 | 2 | 3 | 4 | 5 | null}
      onRunningStyleChange={commands.setRunningStyle}
      emptyMessage="No cards equipped yet. Add cards above to view granted skills."
    />
  );
}
