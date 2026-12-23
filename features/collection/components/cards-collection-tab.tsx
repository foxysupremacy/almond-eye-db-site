"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import type { CardIndexEntry } from "@/lib/api";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { FilterChip } from "@/app/common/ui/primitives/filter-chip";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import {
  CARD_TYPES,
  type CardTypeKey,
  type OwnershipFilter,
  type SupportSortMode,
} from "@/features/collection/model/types";
import { orderOwnedFirst } from "@/features/collection/model/filters";
import { SupportCardItem } from "./support-card-item";
import { WindowedGrid } from "./windowed-grid";

interface CardsCollectionTabProps {
  filteredCards: CardIndexEntry[];
  cardType: CardTypeKey;
  onCardTypeChange: (t: CardTypeKey) => void;
  cardRarity: number | "all";
  onCardRarityChange: (r: number | "all") => void;
  ownershipFilter: OwnershipFilter;
  onOwnershipFilterChange: (ownership: OwnershipFilter) => void;
  sortBy: SupportSortMode;
  onSortByChange: (sort: SupportSortMode) => void;
  getLimitBreak: (cardId: number) => number | undefined;
  ownedFirst: boolean;
  totalCardsCount?: number;
}

const OWNERSHIP_OPTIONS: readonly { value: OwnershipFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "owned", label: "Owned" },
  { value: "unowned", label: "Unowned" },
  { value: "maxed", label: "MLB" },
];

const RARITY_OPTIONS = [
  { value: "all", label: "All" },
  { value: "3", label: "SSR" },
  { value: "2", label: "SR" },
  { value: "1", label: "R" },
] as const;

export function CardsCollectionTab({
  filteredCards,
  cardType,
  onCardTypeChange,
  cardRarity,
  onCardRarityChange,
  ownershipFilter,
  onOwnershipFilterChange,
  sortBy,
  onSortByChange,
  getLimitBreak,
  ownedFirst,
  totalCardsCount,
}: CardsCollectionTabProps) {
  const router = useRouter();
  const displayedCards = useMemo(
    () => orderOwnedFirst(filteredCards, (card) => getLimitBreak(card.id) !== undefined, ownedFirst),
    [filteredCards, getLimitBreak, ownedFirst],
  );

  const resetKey = `${cardType}|${cardRarity}|${ownershipFilter}|${sortBy}|${ownedFirst}|${filteredCards.length}`;

  return (
    <div className="flex flex-col gap-4">
      {/* Secondary Filters: Type, Rarity, Ownership & Sort */}
      <SurfaceCard variant="subtle" padding="sm" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Card Type Filter Chips */}
          <div role="group" aria-label="Support card type" className="flex flex-wrap items-center gap-1.5">
            {CARD_TYPES.map((t) => {
              const label = t === "all" ? "All Types" : formatCardType(t);
              const displayLabel = label.charAt(0).toUpperCase() + label.slice(1);
              return (
                <FilterChip
                  key={t}
                  active={cardType === t}
                  tone="sakura"
                  onClick={() => onCardTypeChange(t)}
                  icon={t !== "all" ? <CardTypeIcon type={t} className="h-3.5 w-3.5" /> : undefined}
                >
                  {displayLabel}
                </FilterChip>
              );
            })}
          </div>

          {/* Rarity filter */}
          <SegmentedTabs
            ariaLabel="Support card rarity"
            options={RARITY_OPTIONS}
            value={String(cardRarity)}
            onChange={(val) => onCardRarityChange(val === "all" ? "all" : Number(val))}
            size="sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] pt-2.5">
          {/* Ownership filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--ink-2)]">Ownership:</span>
            <SegmentedTabs
              ariaLabel="Support card ownership filter"
              options={OWNERSHIP_OPTIONS}
              value={ownershipFilter}
              onChange={onOwnershipFilterChange}
              size="sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="support-sort" className="text-xs font-medium text-[var(--ink-2)]">
              Sort:
            </label>
            <AppSelect
              id="support-sort"
              value={sortBy}
              onValueChange={(value) => onSortByChange(value as SupportSortMode)}
              label="Sort support cards"
              options={[
                { value: "release", label: "Release: Newest" },
                { value: "rarity", label: "Rarity: SSR → R" },
                { value: "type", label: "Type: Speed → Group" },
              ]}
            />
            <span className="font-mono text-xs tabular-nums text-[var(--ink-3)]">
              {displayedCards.length}
              {totalCardsCount !== undefined ? ` / ${totalCardsCount}` : ""}
            </span>
          </div>
        </div>
      </SurfaceCard>

      {/* Grid Content */}
      {displayedCards.length === 0 ? (
        <SurfaceCard padding="lg" className="py-12 text-center text-sm text-[var(--ink-3)]">
          No cards matched your filter criteria.
        </SurfaceCard>
      ) : (
        <WindowedGrid
          id="supports-results"
          items={displayedCards}
          getKey={(card) => card.id}
          resetKey={resetKey}
          itemLabel="support cards"
          renderItem={(card) => (
            <SupportCardItem
              card={card}
              limitBreak={getLimitBreak(card.id)}
              onSelect={(selected) => router.push(`/supports/${selected.id}`)}
            />
          )}
        />
      )}
    </div>
  );
}
