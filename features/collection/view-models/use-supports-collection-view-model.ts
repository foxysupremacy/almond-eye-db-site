"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type CardIndexEntry } from "@/lib/api";
import { useOwnedCards } from "@/app/common/hooks/use-owned-cards";
import { filterCollectionCards } from "../model/filters";
import type { CardTypeKey, OwnershipFilter, SupportSortMode } from "../model/types";

export interface SupportsCollectionViewModelState {
  readonly cards: CardIndexEntry[];
  readonly loading: boolean;
  readonly query: string;
  readonly cardType: CardTypeKey;
  readonly cardRarity: number | "all";
  readonly ownershipFilter: OwnershipFilter;
  readonly sortBy: SupportSortMode;
  readonly ownedFirst: boolean;
  readonly isImportModalOpen: boolean;
  readonly filteredCards: CardIndexEntry[];
  readonly totalOwned: number;
  readonly mlbCount: number;
  readonly getLimitBreak: (cardId: number | string) => number | undefined;
}

export interface SupportsCollectionViewModelCommands {
  readonly setQuery: (q: string) => void;
  readonly setCardType: (type: CardTypeKey) => void;
  readonly setCardRarity: (rarity: number | "all") => void;
  readonly setOwnershipFilter: (filter: OwnershipFilter) => void;
  readonly setSortBy: (sort: SupportSortMode) => void;
  readonly setOwnedFirst: (val: boolean | ((prev: boolean) => boolean)) => void;
  readonly openImportModal: () => void;
  readonly closeImportModal: () => void;
  readonly setLimitBreak: (cardId: number, lb: number) => void;
  readonly removeCard: (cardId: number) => void;
  readonly reload: () => Promise<void>;
}

export interface SupportsCollectionViewModel {
  readonly state: SupportsCollectionViewModelState;
  readonly commands: SupportsCollectionViewModelCommands;
}

function compareCards(a: CardIndexEntry, b: CardIndexEntry, sortBy: SupportSortMode): number {
  if (sortBy === "rarity") {
    return (
      b.rarity - a.rarity ||
      (b.release || "").localeCompare(a.release || "") ||
      (a.charName || a.nameEn).localeCompare(b.charName || b.nameEn) ||
      a.id - b.id
    );
  }
  if (sortBy === "type") {
    const typeA = a.type || "zzz";
    const typeB = b.type || "zzz";
    return (
      typeA.localeCompare(typeB) ||
      b.rarity - a.rarity ||
      (b.release || "").localeCompare(a.release || "") ||
      a.id - b.id
    );
  }
  return (
    (b.release || "").localeCompare(a.release || "") ||
    b.rarity - a.rarity ||
    (a.charName || a.nameEn).localeCompare(b.charName || b.nameEn) ||
    a.id - b.id
  );
}

export function useSupportsCollectionViewModel(): SupportsCollectionViewModel {
  const [cards, setCards] = useState<CardIndexEntry[]>([]);
  const [skillTextById, setSkillTextById] = useState<Map<number, string>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [cardType, setCardType] = useState<CardTypeKey>("all");
  const [cardRarity, setCardRarity] = useState<number | "all">("all");
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>("all");
  const [sortBy, setSortBy] = useState<SupportSortMode>("release");
  const [ownedFirst, setOwnedFirst] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const { getLimitBreak, setLimitBreak, removeCard, totalOwned, mlbCount } = useOwnedCards();

  const loadData = useCallback(async () => {
    try {
      const [data, skills] = await Promise.all([api.listCardIndex(), api.listSkills()]);
      setCards(data);
      const nextMap = new Map<number, string>();
      for (const skill of skills) {
        nextMap.set(skill.id, `${skill.nameEn} ${skill.nameJp ?? ""}`.trim());
      }
      setSkillTextById(nextMap);
    } catch (error) {
      console.error("Failed to load supports:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCards = useMemo(() => {
    const matching = filterCollectionCards(cards, query, cardType, cardRarity, {
      skillTextById,
      ownership: ownershipFilter,
      getLimitBreak,
    });
    return [...matching].sort((a, b) => compareCards(a, b, sortBy));
  }, [cards, query, cardRarity, cardType, skillTextById, ownershipFilter, getLimitBreak, sortBy]);

  const openImportModal = useCallback(() => setIsImportModalOpen(true), []);
  const closeImportModal = useCallback(() => setIsImportModalOpen(false), []);

  return {
    state: {
      cards,
      loading,
      query,
      cardType,
      cardRarity,
      ownershipFilter,
      sortBy,
      ownedFirst,
      isImportModalOpen,
      filteredCards,
      totalOwned,
      mlbCount,
      getLimitBreak,
    },
    commands: {
      setQuery,
      setCardType,
      setCardRarity,
      setOwnershipFilter,
      setSortBy,
      setOwnedFirst,
      openImportModal,
      closeImportModal,
      setLimitBreak,
      removeCard,
      reload: loadData,
    },
  };
}
