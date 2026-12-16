"use client";

import { useRouter } from "next/navigation";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { DownloadIcon } from "@/app/common/ui/primitives/icons";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { CharactersCollectionTab } from "./components/characters-collection-tab";
import { useDatabaseImport } from "./components/database-import-context";
import { OwnedFirstToggle } from "./components/owned-first-toggle";
import { useCharactersCollectionViewModel } from "./view-models/use-characters-collection-view-model";

export function CharactersView() {
  const router = useRouter();
  const databaseImport = useDatabaseImport();
  const { state, commands } = useCharactersCollectionViewModel();
  const {
    characters,
    loading,
    query,
    charaRarity,
    ownershipFilter,
    aptitudeFilter,
    ownedFirst,
    filteredCharacters,
    totalOwned,
    fiveStarCount,
    getUmaDetails,
  } = state;

  const {
    setQuery,
    setCharaRarity,
    setOwnershipFilter,
    setAptitudeFilter,
    setOwnedFirst,
  } = commands;

  return (
    <div className="relative">
      {!loading && (
        <section className="flex flex-col gap-5">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--divider)] pb-4">
            <div>
              <h1 className="text-lg font-semibold text-[var(--ink-1)]">Characters</h1>
              <p className="text-xs text-[var(--ink-2)]">
                Browse every playable costume, base stats, evolution branches, and career G1 schedule.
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
                  {totalOwned} / {characters.length}
                </strong>
                <span className="font-mono tabular-nums text-[var(--ink-3)]">· Max 5★: {fiveStarCount}</span>
              </div>
              <OwnedFirstToggle isSelected={ownedFirst} onChange={setOwnedFirst} controls="characters-results" />
            </div>

            <PickerSearchBar
              value={query}
              onChange={setQuery}
              label="Search characters"
              placeholder="Search characters by name or costume title..."
            />
          </SurfaceCard>

          <CharactersCollectionTab
            filteredCharacters={filteredCharacters}
            totalCharactersCount={characters.length}
            charaRarity={charaRarity}
            onCharaRarityChange={setCharaRarity}
            ownershipFilter={ownershipFilter}
            onOwnershipFilterChange={setOwnershipFilter}
            aptitudeFilter={aptitudeFilter}
            onAptitudeFilterChange={setAptitudeFilter}
            getUmaDetails={getUmaDetails}
            ownedFirst={ownedFirst}
          />
        </section>
      )}
      <LoadingAnimation active={loading} label="Loading characters..." />
    </div>
  );
}
