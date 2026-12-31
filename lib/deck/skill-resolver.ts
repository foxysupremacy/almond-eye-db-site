import type { CardIndexEntry, CardSkills } from "../api";
import type { DeckSkill, DeckSkillGrant, ParentDeckSkill } from "./types";
import { resolveCardGrants } from "./card-grants";
import { getInheritableSkillForGold } from "../skills/rarity";

export function deriveSkillsForDeck(
  slotsArr: (CardIndexEntry | null)[],
  isParentDeck: boolean,
  skillsByCard: Record<number, CardSkills | null>,
  chainChoicesMap?: Record<string, number>,
): DeckSkill[] {
  const byId = new Map<number, DeckSkill>();

  slotsArr.forEach((card) => {
    if (!card) return;
    const cs = skillsByCard[card.id];
    if (!cs) return;
    const cardName = card.nameEn || card.nameJp;

    for (const { skill, source, active, eventMeta, originalGoldSkill } of resolveCardGrants(
      card,
      cs,
      isParentDeck,
      chainChoicesMap,
    )) {
      if (!active) continue; // User/default choices exclude every granting option
      const grant: DeckSkillGrant = { cardId: card.id, cardName, source, eventMeta, originalGoldSkill };
      const existing = byId.get(skill.id);
      if (!existing) {
        byId.set(skill.id, {
          id: skill.id,
          nameJp: skill.nameJp,
          nameEn: skill.nameEn,
          descEn: skill.descEn,
          rarity: skill.rarity,
          source,
          cardId: card.id,
          cardName,
          iconId: skill.iconId,
          eventMeta,
          grants: [grant],
        });
      } else if (
        // A gold and its white can come from the same card; keep both so the gold stays named.
        !existing.grants?.some(
          (g) => g.cardId === card.id && g.source === source && g.originalGoldSkill?.id === originalGoldSkill?.id,
        )
      ) {
        existing.grants = [...(existing.grants ?? []), grant];
      }
    }
  });

  return [...byId.values()].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
}

export function deriveMainSkillIdSet(mainSkills: DeckSkill[]): Set<number> {
  const set = new Set<number>();
  mainSkills.forEach((s) => {
    set.add(s.id);
    // If main deck has a gold skill, also mark its base white skill as covered
    if (s.rarity === 2) {
      const mapped = getInheritableSkillForGold(s.id);
      if (mapped) set.add(mapped.whiteId);
    }
  });
  return set;
}

export function deriveMainGrantsBySkillId(mainSkills: DeckSkill[]): Map<number, DeckSkillGrant[]> {
  const map = new Map<number, DeckSkillGrant[]>();
  mainSkills.forEach((s) => {
    if (s.grants) {
      map.set(s.id, s.grants);
      if (s.rarity === 2) {
        const mapped = getInheritableSkillForGold(s.id);
        if (mapped && !map.has(mapped.whiteId)) {
          map.set(mapped.whiteId, s.grants);
        }
      }
    }
  });
  return map;
}

export function deriveParentSkills(
  rawParentSkills: DeckSkill[],
  mainSkillIdSet: Set<number>,
  mainGrantsBySkillId: Map<number, DeckSkillGrant[]>,
): ParentDeckSkill[] {
  return rawParentSkills.map((s) => {
    const isDuplicateInMain = mainSkillIdSet.has(s.id);
    const mainCardGrants = mainGrantsBySkillId.get(s.id);
    // Cards, not grants: one card can grant a skill as a hint and through events.
    const parentDuplicateCount = new Set(s.grants?.map((g) => g.cardId) ?? [s.cardId]).size;
    const isUniqueToParent = !isDuplicateInMain;
    const originalGoldSkill = s.grants?.find((g) => g.originalGoldSkill)?.originalGoldSkill;

    return {
      ...s,
      isDuplicateInMain,
      mainCardGrants,
      parentDuplicateCount,
      isUniqueToParent,
      originalGoldSkill,
    };
  });
}
