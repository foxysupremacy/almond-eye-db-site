// What one support card grants, per skill the deck actually ends up with.
//
// The deck skill lists and the card skill sheet both read from here, so a skill is
// counted the same way everywhere: once, with every way the card grants it.

import type { CardIndexEntry, CardSkills, EventSkillMetadata, SkillSummary } from "../api";
import { skillsById } from "../data/store-state";
import { getInheritableSkillForGold, isNonInheritableSkill } from "../skills/rarity";
import { resolveActiveEventSource } from "./event-choices";

export interface CardSkillGrant {
  /** The granted skill; in a Parent Deck a gold is replaced by its white version. */
  skill: SkillSummary;
  source: "event" | "hint";
  /** False when the skill sits on an event choice that is not selected. */
  active: boolean;
  eventMeta?: EventSkillMetadata;
  /** Parent Deck only: the gold this white is passed on from. */
  originalGoldSkill?: { id: number; nameEn: string; nameJp: string };
}

export interface CardSkillRow {
  skill: SkillSummary;
  /** Every way the card grants the skill, the ones in use first. */
  grants: CardSkillGrant[];
  /** The leading grant's source. */
  source: "event" | "hint";
  /** False only when every grant sits on an unselected choice. */
  active: boolean;
}

/** The white version a parent passes on for a gold, or null when it has none. */
function inheritedWhiteOf(gold: SkillSummary): SkillSummary | null {
  const mapped = getInheritableSkillForGold(gold.id);
  if (!mapped) return null;
  const white = skillsById.get(mapped.whiteId);
  return {
    id: mapped.whiteId,
    nameEn: mapped.whiteNameEn,
    nameJp: mapped.whiteNameJp,
    descEn: white?.descEn ?? gold.descEn,
    rarity: 1,
    isRCard: gold.isRCard,
    iconId: white?.iconId ?? gold.iconId,
  };
}

/** Every grant on a card, hints first, including the ones on unselected choices. */
export function resolveCardGrants(
  card: CardIndexEntry,
  cardSkills: CardSkills,
  isParentDeck: boolean,
  chainChoices?: Record<string, number>,
): CardSkillGrant[] {
  const grants: CardSkillGrant[] = [];
  // Parents only pass on what is inheritable.
  const isListed = (s: SkillSummary) => !isParentDeck || !isNonInheritableSkill(s);

  // Hints are always white skills.
  for (const skill of cardSkills.hintSkills) {
    if (isListed(skill)) grants.push({ skill, source: "hint", active: true, eventMeta: skill.eventMeta });
  }

  const rarityOf = (id: number) => cardSkills.eventSkills.find((s) => s.id === id)?.rarity ?? 1;
  for (const granted of cardSkills.eventSkills) {
    if (!isListed(granted)) continue;
    const isGold = isParentDeck && granted.rarity === 2;
    const skill = isGold ? inheritedWhiteOf(granted) : granted;
    if (!skill) continue;
    // Attribute the grant to the option that is actually selected.
    const { active, meta } = resolveActiveEventSource(card, granted, chainChoices, rarityOf);
    grants.push({
      skill,
      source: "event",
      active,
      eventMeta: meta,
      originalGoldSkill: isGold
        ? { id: granted.id, nameEn: granted.nameEn, nameJp: granted.nameJp }
        : undefined,
    });
  }

  return grants;
}

/** One row per skill on a card, event skills first. Row count does not depend on event choices. */
export function listCardSkillRows(
  card: CardIndexEntry,
  cardSkills: CardSkills,
  isParentDeck: boolean,
  chainChoices?: Record<string, number>,
): CardSkillRow[] {
  const bySkill = new Map<number, CardSkillGrant[]>();
  const eventsFirst = resolveCardGrants(card, cardSkills, isParentDeck, chainChoices).sort(
    (a, b) => Number(a.source === "hint") - Number(b.source === "hint"),
  );
  for (const grant of eventsFirst) {
    bySkill.set(grant.skill.id, [...(bySkill.get(grant.skill.id) ?? []), grant]);
  }
  return [...bySkill.values()].map((list) => {
    const grants = list.sort((a, b) => Number(b.active) - Number(a.active));
    return { skill: grants[0].skill, grants, source: grants[0].source, active: grants[0].active };
  });
}
