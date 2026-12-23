"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import type { CharacterIndexEntry } from "@/lib/api";
import { orderOwnedFirst } from "@/features/collection/model/filters";
import type {
  CharacterAptitudeFilter,
  CharacterSortMode,
  OwnershipFilter,
} from "@/features/collection/model/types";
import { CharacterItem } from "./character-item";
import { WindowedGrid } from "./windowed-grid";

interface CharactersCollectionTabProps {
  filteredCharacters: CharacterIndexEntry[];
  totalCharactersCount: number;
  charaRarity: number | "all";
  onCharaRarityChange: (r: number | "all") => void;
  ownershipFilter: OwnershipFilter;
  onOwnershipFilterChange: (ownership: OwnershipFilter) => void;
  aptitudeFilter: CharacterAptitudeFilter;
  onAptitudeFilterChange: (aptitude: CharacterAptitudeFilter) => void;
  getUmaDetails: (charaId: number) => [number, number] | undefined;
  ownedFirst: boolean;
}

const APTITUDE_SORT_GROUPS = {
  distance: [2, 3, 4, 5],
  style: [6, 7, 8, 9],
} as const;

const OWNERSHIP_OPTIONS: readonly { id: OwnershipFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "owned", label: "Owned" },
  { id: "unowned", label: "Unowned" },
  { id: "maxed", label: "5★" },
];

const APTITUDE_FILTER_OPTIONS: readonly { value: CharacterAptitudeFilter; label: string }[] = [
  { value: "all", label: "All Aptitudes" },
  { value: "turf", label: "Surface: Turf (A/S)" },
  { value: "dirt", label: "Surface: Dirt (A/S)" },
  { value: "short", label: "Distance: Short (A/S)" },
  { value: "mile", label: "Distance: Mile (A/S)" },
  { value: "medium", label: "Distance: Medium (A/S)" },
  { value: "long", label: "Distance: Long (A/S)" },
  { value: "runner", label: "Style: Runner (A/S)" },
  { value: "leader", label: "Style: Leader (A/S)" },
  { value: "betweener", label: "Style: Betweener (A/S)" },
  { value: "chaser", label: "Style: Chaser (A/S)" },
];

function compareByAptitudeGroup(a: CharacterIndexEntry, b: CharacterIndexEntry, indices: readonly number[]) {
  const key = (character: CharacterIndexEntry) => {
    const grades = indices.map((index) => (character.aptitude?.[index] || "-").toUpperCase());
    const aIndex = grades.findIndex((grade) => grade === "A" || grade === "S");
    const bestIndex = aIndex >= 0 ? aIndex : grades.findIndex((grade) => grade !== "-");
    const gradeRank = { S: 0, A: 1, B: 2, C: 3, D: 4 } as Record<string, number>;
    const bestGrade = bestIndex >= 0 ? gradeRank[grades[bestIndex]] ?? 9 : 9;
    return [bestIndex >= 0 ? bestIndex : indices.length, bestGrade] as const;
  };

  const [aIndex, aGrade] = key(a);
  const [bIndex, bGrade] = key(b);
  return aIndex - bIndex || aGrade - bGrade;
}

export function CharactersCollectionTab({
  filteredCharacters,
  totalCharactersCount,
  charaRarity,
  onCharaRarityChange,
  ownershipFilter,
  onOwnershipFilterChange,
  aptitudeFilter,
  onAptitudeFilterChange,
  getUmaDetails,
  ownedFirst,
}: CharactersCollectionTabProps) {
  const [sortMode, setSortMode] = useState<CharacterSortMode>("release");
  const router = useRouter();

  const sortedCharacters = useMemo(() => {
    return [...filteredCharacters].sort((a, b) => {
      if (sortMode === "release") {
        const releaseOrder = (b.release || "").localeCompare(a.release || "");
        return releaseOrder || a.nameEn.localeCompare(b.nameEn) || a.id - b.id;
      }

      const aptitudeOrder = compareByAptitudeGroup(a, b, APTITUDE_SORT_GROUPS[sortMode]);
      return aptitudeOrder || (b.release || "").localeCompare(a.release || "") || a.nameEn.localeCompare(b.nameEn);
    });
  }, [filteredCharacters, sortMode]);

  const displayedCharacters = useMemo(
    () => orderOwnedFirst(sortedCharacters, (character) => getUmaDetails(character.id) !== undefined, ownedFirst),
    [getUmaDetails, ownedFirst, sortedCharacters],
  );

  const resetKey = `${charaRarity}|${ownershipFilter}|${aptitudeFilter}|${sortMode}|${ownedFirst}|${filteredCharacters.length}`;

  const starOptions = useMemo(
    () => [
      { value: "all", label: "All" },
      { value: "3", label: "3★" },
      { value: "2", label: "2★" },
      { value: "1", label: "1★" },
    ] as const,
    [],
  );

  const ownershipOptions = useMemo(
    () => OWNERSHIP_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label })),
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Secondary Filters: Stars, Ownership, Aptitude, Sort */}
      <SurfaceCard variant="subtle" padding="sm" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--ink-2)]">Stars:</span>
            <SegmentedTabs
              ariaLabel="Character initial stars"
              options={starOptions}
              value={String(charaRarity)}
              onChange={(val) => onCharaRarityChange(val === "all" ? "all" : Number(val))}
              size="sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--ink-2)]">Ownership:</span>
            <SegmentedTabs
              ariaLabel="Character ownership filter"
              options={ownershipOptions}
              value={ownershipFilter}
              onChange={onOwnershipFilterChange}
              size="sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] pt-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="character-aptitude-filter" className="text-xs font-medium text-[var(--ink-2)]">
              Aptitude:
            </label>
            <AppSelect
              id="character-aptitude-filter"
              value={aptitudeFilter}
              onValueChange={(value) => onAptitudeFilterChange(value as CharacterAptitudeFilter)}
              label="Filter by aptitude"
              options={APTITUDE_FILTER_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="character-sort" className="text-xs font-medium text-[var(--ink-2)]">
              Sort:
            </label>
            <AppSelect
              id="character-sort"
              value={sortMode}
              onValueChange={(value) => setSortMode(value as CharacterSortMode)}
              label="Sort characters"
              options={[
                { value: "release", label: "Release: Newest" },
                { value: "distance", label: "Distance: Aptitude A" },
                { value: "style", label: "Style: Aptitude A" },
              ]}
            />
            <span className="font-mono text-xs tabular-nums text-[var(--ink-3)]">
              {displayedCharacters.length} / {totalCharactersCount}
            </span>
          </div>
        </div>
      </SurfaceCard>

      {/* Characters Grid */}
      {displayedCharacters.length === 0 ? (
        <SurfaceCard padding="lg" className="py-12 text-center text-sm text-[var(--ink-3)]">
          No characters matched your filter criteria.
        </SurfaceCard>
      ) : (
        <WindowedGrid
          id="characters-results"
          items={displayedCharacters}
          getKey={(character) => character.id}
          resetKey={resetKey}
          itemLabel="characters"
          renderItem={(character) => (
            <CharacterItem
              character={character}
              details={getUmaDetails(character.id)}
              onSelect={(selected) => router.push(`/characters/${selected.id}`)}
            />
          )}
        />
      )}
    </div>
  );
}
