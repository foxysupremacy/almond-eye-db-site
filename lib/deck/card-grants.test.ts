import { describe, expect, test } from "bun:test";
import type { CardIndexEntry, CardSkills, SkillSummary } from "../api";
import { skillsById } from "../data/store-state";
import { listCardSkillRows } from "./card-grants";

// Real gold -> white pair from lib/data/generated/gold-to-white.json.
const PHANTOM = 203751;
const CHASE_MY_SHADOW = 203752;

function skill(overrides: Partial<SkillSummary> & { id: number }): SkillSummary {
  return {
    nameJp: `jp-${overrides.id}`,
    nameEn: `en-${overrides.id}`,
    rarity: 1,
    iconId: 20000,
    ...overrides,
  };
}

/** A card with one two-choice chain event; each choice grants the given skills. */
function branchingCard(choice1: number[], choice2: number[]): CardIndexEntry {
  return {
    id: 1,
    nameEn: "Card",
    nameJp: "カード",
    eventDetails: [
      {
        eventId: 5,
        nameEn: "Ev",
        nameJp: "Ev",
        choices: [
          { index: 1, textEn: "a", textJp: "a", skillIds: choice1 },
          { index: 2, textEn: "b", textJp: "b", skillIds: choice2 },
        ],
      },
    ],
  } as unknown as CardIndexEntry;
}

const onChoice = (choiceIndex: number) => ({ eventId: 5, choiceIndex }) as SkillSummary["eventMeta"];
const plainCard = { id: 1, nameEn: "Card", nameJp: "カード" } as CardIndexEntry;

function skills(eventSkills: SkillSummary[], hintSkills: SkillSummary[]): CardSkills {
  return { eventSkills, hintSkills };
}

describe("listCardSkillRows", () => {
  for (const isParentDeck of [true, false]) {
    test(`${isParentDeck ? "parent" : "main"} deck: a skill granted by hint and event is one row with both sources`, () => {
      const rows = listCardSkillRows(
        plainCard,
        skills([skill({ id: 100 })], [skill({ id: 100 })]),
        isParentDeck,
      );
      expect(rows.map((r) => r.skill.id)).toEqual([100]);
      expect(rows[0].grants.map((g) => g.source)).toEqual(["event", "hint"]);
      expect(rows[0].source).toBe("event");
    });
  }

  test("parent deck: a gold becomes its white version, with the white's own icon and description", () => {
    const gold = skill({
      id: PHANTOM,
      rarity: 2,
      nameEn: "Phantom",
      nameJp: "残影",
      iconId: 1,
      descEn: "gold text",
    });
    const [row, ...rest] = listCardSkillRows(plainCard, skills([gold], []), true);
    const white = skillsById.get(CHASE_MY_SHADOW);
    expect(rest).toEqual([]);
    expect(row.skill).toMatchObject({
      id: CHASE_MY_SHADOW,
      rarity: 1,
      nameEn: "Chase my shadow",
      iconId: white?.iconId,
      descEn: white?.descEn,
    });
    expect(row.grants[0].originalGoldSkill).toEqual({ id: PHANTOM, nameEn: "Phantom", nameJp: "残影" });
  });

  test("parent deck: white event, gold event and hint of one skill share a row that keeps the gold", () => {
    const rows = listCardSkillRows(
      plainCard,
      skills(
        [skill({ id: CHASE_MY_SHADOW }), skill({ id: PHANTOM, rarity: 2 })],
        [skill({ id: CHASE_MY_SHADOW })],
      ),
      true,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].grants.map((g) => [g.source, g.originalGoldSkill?.id])).toEqual([
      ["event", undefined],
      ["event", PHANTOM],
      ["hint", undefined],
    ]);
  });

  test("main deck: gold and white stay separate skills", () => {
    const rows = listCardSkillRows(
      plainCard,
      skills([skill({ id: PHANTOM, rarity: 2 })], [skill({ id: CHASE_MY_SHADOW })]),
      false,
    );
    expect(rows.map((r) => r.skill.id)).toEqual([PHANTOM, CHASE_MY_SHADOW]);
  });

  test("parent deck: skills no parent can pass on are left out", () => {
    const badged = skill({ id: 300, iconId: 2010010 });
    const goldWithoutWhite = skill({ id: 999999, rarity: 2 });
    const cardSkills = skills([badged, goldWithoutWhite], [skill({ id: 301 })]);
    expect(listCardSkillRows(plainCard, cardSkills, true).map((r) => r.skill.id)).toEqual([301]);
    expect(listCardSkillRows(plainCard, cardSkills, false)).toHaveLength(3);
  });

  test("a skill only on an unpicked choice stays listed as inactive", () => {
    const card = branchingCard([100], [200]);
    const cardSkills = skills(
      [skill({ id: 100, eventMeta: onChoice(1) }), skill({ id: 200, eventMeta: onChoice(2) })],
      [],
    );
    const active = listCardSkillRows(card, cardSkills, true, { "1:5": 2 }).map((r) => [r.skill.id, r.active]);
    expect(active).toEqual([
      [100, false],
      [200, true],
    ]);
  });

  test("a hint keeps the skill active, and in the hint section, when its event choice is unpicked", () => {
    const card = branchingCard([100], [200]);
    const cardSkills = skills([skill({ id: 100, eventMeta: onChoice(1) })], [skill({ id: 100 })]);
    const [row] = listCardSkillRows(card, cardSkills, true, { "1:5": 2 });
    expect(row.active).toBe(true);
    expect(row.source).toBe("hint");
    // Sources in use come first.
    expect(row.grants.map((g) => [g.source, g.active])).toEqual([
      ["hint", true],
      ["event", false],
    ]);
  });

  test("the default choice follows the gold even for a card that is not equipped", () => {
    const card = branchingCard([100], [PHANTOM]);
    const cardSkills = skills(
      [skill({ id: 100, eventMeta: onChoice(1) }), skill({ id: PHANTOM, rarity: 2, eventMeta: onChoice(2) })],
      [],
    );
    const active = listCardSkillRows(card, cardSkills, true).map((r) => [r.skill.id, r.active]);
    expect(active).toEqual([
      [100, false],
      [CHASE_MY_SHADOW, true],
    ]);
  });
});
