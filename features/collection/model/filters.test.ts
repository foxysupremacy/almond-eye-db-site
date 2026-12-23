import { describe, expect, test } from "bun:test";
import { filterCollectionCards, filterCollectionCharacters, orderOwnedFirst } from "./filters";

describe("collection filters", () => {
  const cards = [
    { id: 1, nameEn: "Fine Motion", nameJp: "ファインモーション", charName: "Fine Motion", type: "wit", rarity: 3 },
    { id: 2, nameEn: "Agnes Tachyon", nameJp: "アグネスタキオン", charName: "Agnes Tachyon", type: "speed", rarity: 2 },
  ];

  test("matches bilingual names and aliases intelligence to wit", () => {
    expect(filterCollectionCards(cards, "ファイン", "intelligence", "all").map((card) => card.id)).toEqual([1]);
  });

  test("combines query, type and rarity filters", () => {
    expect(filterCollectionCards(cards, "agnes", "speed", 2).map((card) => card.id)).toEqual([2]);
    expect(filterCollectionCards(cards, "agnes", "stamina", "all")).toEqual([]);
  });

  test("filters playable characters by localized names and rarity", () => {
    const characters = [
      { id: 1, nameEn: "Special Week", nameJp: "スペシャルウィーク", titleEn: "Special Dreamer", titleJp: "", rarity: 3 },
      { id: 2, nameEn: "Silence Suzuka", nameJp: "サイレンススズカ", titleEn: "", titleJp: "", rarity: 2 },
    ];
    expect(filterCollectionCharacters(characters, "dreamer", "all").map((character) => character.id)).toEqual([1]);
    expect(filterCollectionCharacters(characters, "suzuka", 2).map((character) => character.id)).toEqual([2]);
  });

  test("keeps the unified order by default and only promotes owned entries on demand", () => {
    const entries = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(orderOwnedFirst(entries, (entry) => entry.id === 2, false)).toEqual(entries);
    expect(orderOwnedFirst(entries, (entry) => entry.id === 2, true).map((entry) => entry.id)).toEqual([2, 1, 3]);
  });

  test("filters support cards by granted skill name and ownership filter", () => {
    const richCards = [
      { id: 1, nameEn: "Fine Motion", nameJp: "", charName: "Fine Motion", type: "wit", rarity: 3, hintSkills: [200362], eventSkills: [] },
      { id: 2, nameEn: "Kitasan Black", nameJp: "", charName: "Kitasan Black", type: "speed", rarity: 3, hintSkills: [], eventSkills: [210292] },
    ];
    const skillTextById = new Map<number, string>([
      [200362, "Straight Adept"],
      [210292, "Professor of Curvature"],
    ]);
    const lbMap = new Map<number, number>([[1, 4]]);
    const getLimitBreak = (id: number) => lbMap.get(id);

    expect(filterCollectionCards(richCards, "curvature", "all", "all", { skillTextById }).map((c) => c.id)).toEqual([2]);
    expect(filterCollectionCards(richCards, "", "all", "all", { ownership: "maxed", getLimitBreak }).map((c) => c.id)).toEqual([1]);
    expect(filterCollectionCards(richCards, "", "all", "all", { ownership: "unowned", getLimitBreak }).map((c) => c.id)).toEqual([2]);
  });

  test("filters characters by aptitude grade A/S and ownership filter", () => {
    const richCharacters = [
      { id: 1, nameEn: "Special Week", rarity: 3, aptitude: ["A", "G", "G", "C", "A", "A", "G", "A", "A", "G"] },
      { id: 2, nameEn: "Haru Urara", rarity: 1, aptitude: ["G", "A", "A", "B", "G", "G", "G", "C", "A", "A"] },
    ];
    const ownedMap = new Map<number, [number, number]>([[1, [5, 5]]]);
    const getUmaDetails = (id: number) => ownedMap.get(id);

    expect(filterCollectionCharacters(richCharacters, "", "all", { aptitudeFilter: "dirt" }).map((c) => c.id)).toEqual([2]);
    expect(filterCollectionCharacters(richCharacters, "", "all", { aptitudeFilter: "long" }).map((c) => c.id)).toEqual([1]);
    expect(filterCollectionCharacters(richCharacters, "", "all", { ownership: "maxed", getUmaDetails }).map((c) => c.id)).toEqual([1]);
    expect(filterCollectionCharacters(richCharacters, "", "all", { ownership: "unowned", getUmaDetails }).map((c) => c.id)).toEqual([2]);
  });
});
