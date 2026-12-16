"use client";

import { useRouter } from "next/navigation";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { DownloadIcon } from "@/app/common/ui/primitives/icons";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { CardsCollectionTab } from "./components/cards-collection-tab";
import { useDatabaseImport } from "./components/database-import-context";
import { OwnedFirstToggle } from "./components/owned-first-toggle";
import { useSupportsCollectionViewModel } from "./view-models/use-supports-collection-view-model";

export function SupportsView() {
  const router = useRouter();
  const databaseImport = useDatabaseImport();
  const { state, commands } = useSupportsCollectionViewModel();
  const {
    cards,
    loading,
    query,
    cardType,
    cardRarity,
    ownershipFilter,
    sortBy,
    ownedFirst,
    filteredCards,
    totalOwned,
    mlbCount,
    getLimitBreak,
  } = state;

  const {
    setQuery,
    setCardType,
    setCardRarity,
    setOwnershipFilter,
    setSortBy,
    setOwnedFirst,
  } = commands;

  return (
    <div className="relative">
      {!loading && (
        <section className="flex flex-col gap-5">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--divider)] pb-4">
            <div>
              <h1 className="text-lg font-semibold text-[var(--ink-1)]">Supports</h1>
              <p className="text-xs text-[var(--ink-2)]">
                Browse every support card, search granted skills, and record limit breaks.
              </p>
            </div>
            <AppButton
              variant="secondary"
              onPress={() => {
                if (databaseImport) {
                  databaseImport.openImport();
                } else {
                  router.push("/import");
                }
              }}
              className="flex items-center gap-1.5"
            >
              <DownloadIcon className="h-4 w-4" /> Sync / Import Data
            </AppButton>
          </header>

          <SurfaceCard padding="md" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[var(--ink-2)]">Owned:</span>
                <strong className="font-mono font-semibold tabular-nums text-[var(--ink-1)]">
                  {totalOwned} / {cards.length}
                </strong>
                <span className="font-mono tabular-nums text-[var(--ink-3)]">· MLB: {mlbCount}</span>
              </div>
              <OwnedFirstToggle isSelected={ownedFirst} onChange={setOwnedFirst} controls="supports-results" />
            </div>

            <PickerSearchBar
              value={query}
              onChange={setQuery}
              label="Search support cards"
              placeholder="Search cards by name, title, Japanese name, or granted skill..."
            />
          </SurfaceCard>

          <CardsCollectionTab
            filteredCards={filteredCards}
            totalCardsCount={cards.length}
            cardType={cardType}
            onCardTypeChange={setCardType}
            cardRarity={cardRarity}
            onCardRarityChange={setCardRarity}
            ownershipFilter={ownershipFilter}
            onOwnershipFilterChange={setOwnershipFilter}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            getLimitBreak={getLimitBreak}
            ownedFirst={ownedFirst}
          />
        </section>
      )}
      <LoadingAnimation active={loading} label="Loading support cards..." />
    </div>
  );
}
