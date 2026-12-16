import type { CardTypeKey, CharacterAptitudeFilter, OwnershipFilter } from "./types";

export interface FilterableCard {
  id: number;
  nameEn?: string | null;
  nameJp?: string | null;
  titleEn?: string | null;
  charName?: string | null;
  type?: string | null;
  rarity: number;
  eventSkills?: readonly number[];
  hintSkills?: readonly number[];
  eventDetails?: readonly { choices: readonly { skillIds: readonly number[] }[] }[];
}

export interface FilterableCharacter {
  id: number;
  nameEn?: string | null;
  nameJp?: string | null;
  titleEn?: string | null;
  titleJp?: string | null;
  rarity: number;
  aptitude?: readonly string[];
}

export interface CardFilterOptions {
  skillTextById?: ReadonlyMap<number, string>;
  ownership?: OwnershipFilter;
  getLimitBreak?: (cardId: number) => number | undefined;
}

export interface CharacterFilterOptions {
  ownership?: OwnershipFilter;
  getUmaDetails?: (charaId: number) => [number, number] | undefined;
  aptitudeFilter?: CharacterAptitudeFilter;
}

const APTITUDE_INDEX_MAP: Record<Exclude<CharacterAptitudeFilter, "all">, number> = {
  turf: 0,
  dirt: 1,
  short: 2,
  mile: 3,
  medium: 4,
  long: 5,
  runner: 6,
  leader: 7,
  betweener: 8,
  chaser: 9,
};

function collectCardSkillIds(card: FilterableCard): number[] {
  const ids = new Set<number>();
  for (const id of card.eventSkills ?? []) ids.add(id);
  for (const id of card.hintSkills ?? []) ids.add(id);
  for (const ev of card.eventDetails ?? []) {
    for (const ch of ev.choices) {
      for (const id of ch.skillIds) ids.add(id);
    }
  }
  return [...ids];
}

export function filterCollectionCards<T extends FilterableCard>(
  cards: readonly T[],
  query: string,
  cardType: CardTypeKey,
  cardRarity: number | "all",
  options?: CardFilterOptions,
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  const ownership = options?.ownership ?? "all";
  const getLimitBreak = options?.getLimitBreak;
  const skillTextById = options?.skillTextById;

  return cards.filter((card) => {
    if (ownership !== "all" && getLimitBreak) {
      const lb = getLimitBreak(card.id);
      if (ownership === "owned" && lb === undefined) return false;
      if (ownership === "unowned" && lb !== undefined) return false;
      if (ownership === "maxed" && lb !== 4) return false;
    }

    if (normalizedQuery) {
      const parts: string[] = [
        card.nameEn ?? "",
        card.nameJp ?? "",
        card.titleEn ?? "",
        card.charName ?? "",
      ];
      if (skillTextById) {
        for (const sid of collectCardSkillIds(card)) {
          const text = skillTextById.get(sid);
          if (text) parts.push(text);
        }
      }
      const searchableText = parts.filter(Boolean).join(" ").toLowerCase();
      if (!searchableText.includes(normalizedQuery)) return false;
    }

    if (
      cardType !== "all" &&
      card.type !== cardType &&
      !(cardType === "intelligence" && card.type === "wit")
    ) {
      return false;
    }
    return cardRarity === "all" || card.rarity === cardRarity;
  });
}

export function filterCollectionCharacters<T extends FilterableCharacter>(
  characters: readonly T[],
  query: string,
  characterRarity: number | "all",
  options?: CharacterFilterOptions,
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  const ownership = options?.ownership ?? "all";
  const getUmaDetails = options?.getUmaDetails;
  const aptitudeFilter = options?.aptitudeFilter ?? "all";

  return characters.filter((character) => {
    if (ownership !== "all" && getUmaDetails) {
      const details = getUmaDetails(character.id);
      if (ownership === "owned" && details === undefined) return false;
      if (ownership === "unowned" && details !== undefined) return false;
      if (ownership === "maxed" && (!details || details[0] !== 5)) return false;
    }

    if (aptitudeFilter !== "all") {
      const idx = APTITUDE_INDEX_MAP[aptitudeFilter];
      const grade = (character.aptitude?.[idx] ?? "").toUpperCase();
      if (grade !== "S" && grade !== "A") return false;
    }

    if (normalizedQuery) {
      const searchableText = [
        character.nameEn,
        character.nameJp,
        character.titleEn,
        character.titleJp,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!searchableText.includes(normalizedQuery)) return false;
    }
    return characterRarity === "all" || character.rarity === characterRarity;
  });
}

/** Keeps the current data order unless the user explicitly prioritizes ownership. */
export function orderOwnedFirst<T>(items: T[], isOwned: (item: T) => boolean, ownedFirst: boolean): T[] {
  if (!ownedFirst) return items;
  return [...items].sort((a, b) => Number(isOwned(b)) - Number(isOwned(a)));
}
