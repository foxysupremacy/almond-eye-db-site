"use client";

import { AppSelect } from "@/app/common/ui/controls/app-select";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { Tabs, TabList, Tab, TabPanel } from "react-aria-components/Tabs";
import { useState, useMemo, useEffect } from "react";
import { type CharacterIndexEntry, getCharacterImageUrl } from "@/lib/api";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { veteranRankIconSrc } from "@/lib/veterans/rank-icon";
import { calculateAffinity } from "@/lib/lineage/affinity-engine";
import { decodeFactor, calculateLineageBlueStars } from "@/lib/lineage/factor-decoder";
import type { LegacyCandidate } from "@/lib/parenting";
import {
  charactersById,
} from "@/lib/api";
import SkillItem from "@/app/common/ui/skills/skill-item";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { TIER_CHIP_CLASSES } from "@/app/common/ui/skills/skill-badges";
import { Badge } from "@/app/common/ui/primitives/badge";
import {
  SORT_LABELS,
  recommendedCountLabel,
  searchRecommended,
  sortRecommended,
  type VeteranPickerSort,
  type WhiteUniqueInfo,
} from "@/features/veterans/model/picker-utils";
import { type OwnedUmaEntry } from "@/features/veterans/model/picker-projections";
import { createCharacterVeteranTemplate } from "@/features/veterans/model/character-template";
import { type VeteranPickerTab } from "@/features/veterans/model/picker-state";
import { useVeteranPickerViewModel } from "../view-models/use-veteran-picker-view-model";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { getParentUnique } from "@/lib/parenting/unique-effect-filter";
import { charactersByCharId } from "@/lib/api";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  LinkIcon,
  StarIcon,
  TrophyIcon,
  XIcon,
} from "@/app/common/ui/primitives/icons";

export interface PickerRecommendations {
  owned: LegacyCandidate[];
  borrow: LegacyCandidate[];
  /** True when the run's single friend-borrow slot is already occupied. */
  borrowUsed: boolean;
  /** Which training run this slot belongs to, e.g. "P1 training run". */
  runLabel?: string;
  /** e.g. "with P1 — Special Week" for grandparent slots. */
  contextNote?: string;
}

interface VeteranPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectVeteran: (vet: KyumaruVeteranItem) => void;
  onSelectCharacterTemplate?: (chara: CharacterIndexEntry) => void;
  onSelectCandidate?: (candidate: LegacyCandidate) => void;
  recommendations?: PickerRecommendations;
  recommendationsLoading?: boolean;
  recommendationsError?: string | null;
  targetCharaId: number | null;
  excludedCharId?: number | null;
  slotLabel: string;
  veterans: KyumaruVeteranItem[];
  characters: CharacterIndexEntry[];
  /** The other fixed uma for shared-G1 context (branch parent for GP slots, other parent otherwise). */
  contextParent?: KyumaruVeteranItem | null;
  minmaxEnabled?: boolean;
  initialTab?: "recommended" | "owned" | "veterans" | "templates";
  /** Picking Parent 1 or 2: evolvable outfits pass their evolved succession unique. */
  directParent?: boolean;
}

type PickerTab = VeteranPickerTab;
type SortBy = VeteranPickerSort;

/** The unique this outfit passes on as a parent: the evolved succession skill for a direct parent, else the white inherit. */
function resolveWhiteUnique(cardId: number, directParent: boolean): WhiteUniqueInfo | null {
  const chara =
    charactersById.get(cardId) ?? charactersByCharId.get(getCharaIdFromCardId(cardId));
  if (!chara?.uniqueSkillId) return null;
  const raw = getParentUnique(chara.id, { directParent });
  if (!raw) return null;
  return {
    skillId: raw.id,
    nameEn: raw.nameEn,
    nameJp: raw.nameJp,
    rarity: raw.rarity,
    iconId: raw.iconId ?? null,
  };
}

function TierChip({ tier, title }: { tier: string; title?: string }) {
  return <Badge size="compact" className={`font-black ${TIER_CHIP_CLASSES[tier] ?? TIER_CHIP_CLASSES.C}`} title={title}>
      {tier}
    </Badge>;
}

function RecommendedRow({
  rank,
  candidate,
  isBorrow,
  borrowUsed,
  whiteUnique,
  onSelect,
}: {
  rank: number;
  candidate: LegacyCandidate;
  isBorrow: boolean;
  borrowUsed: boolean;
  whiteUnique: WhiteUniqueInfo | null;
  onSelect: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] px-2.5 py-2 shadow-[var(--card-shadow)] transition-colors hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)]"
    >
      <span className="w-5 shrink-0 text-right font-mono text-xs font-bold tabular-nums text-[var(--ink-3)]">{rank}.</span>

      <img
        src={getCharacterImageUrl(candidate.charId, candidate.cardId, "01")}
        alt={candidate.nameEn}
        className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover object-top"
      />

      <div className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-[var(--ink-1)]">
          {candidate.nameEn}
        </span>
        {whiteUnique && (
          <SkillItem
            skill={{
              id: whiteUnique.skillId,
              nameEn: whiteUnique.nameEn,
              nameJp: whiteUnique.nameJp,
              rarity: whiteUnique.rarity,
              iconId: whiteUnique.iconId,
              cardName: `${candidate.nameEn} · ${candidate.evolvedUnique ? "evolved inherit" : "white inherit"}`,
            }}
            size="xs"
            isParentMode
            titleClassName="!text-[10px]"
            subtitleClassName="!text-[8px]"
            className="mt-0.5"
          />
        )}
        {candidate.reasons.length > 0 && (
          <span className="block truncate text-[10px] text-[var(--ink-2)]">
            {candidate.reasons.join(" · ")}
          </span>
        )}
        {candidate.geneticWarnings && candidate.geneticWarnings.length > 0 && (
          <p className="mt-0.5 text-[10px] text-[var(--gold-dark)]" title={candidate.geneticWarnings.join("; ")}>
            <AlertTriangleIcon className="mr-1 inline h-3 w-3 shrink-0" />
            {candidate.geneticWarnings[0]}
            {candidate.geneticWarnings.length > 1 ? ` (+${candidate.geneticWarnings.length - 1})` : ""}
          </p>
        )}
        {isBorrow && borrowUsed && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--gold-dark)]">
            <AlertTriangleIcon className="h-3 w-3 shrink-0" />
            This run&apos;s friend borrow is already used
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {candidate.evolvedUnique && (
          <Badge size="compact" emphasis="solid" tone="sakura" className="font-bold" title="As a direct parent this outfit passes its evolved inherited unique (assumes you own the outfit)">
            Evolved
          </Badge>
        )}
        {candidate.uniqueEval && (
          <TierChip tier={candidate.uniqueEval.tier ?? "Unrated"} title={candidate.uniqueEval.explanation} />
        )}
        {isBorrow ? (
          <Badge size="compact" emphasis="solid" tone={borrowUsed ? "neutral" : "gold"} className="font-bold">
            Borrow
          </Badge>
        ) : candidate.isUntrained ? (
          <Badge size="compact" emphasis="solid" tone="indigo" className="font-bold" title="Owned but not yet trained — train this Uma to use it here (no borrow needed)">
            Untrained
          </Badge>
        ) : (
          <Badge size="compact" emphasis="solid" tone="turf" className="font-bold" title="Imported Hall of Fame veteran">
            HoF{candidate.blueStarsTotal ? ` · ${candidate.blueStarsTotal}★` : ""}
          </Badge>
        )}

        <span className="shrink-0 font-mono text-base font-bold tabular-nums text-[var(--gold-dark)] dark:text-[var(--gold)]">
          {candidate.totalScore}
        </span>

        <AppButton
          variant="secondary"
          size="sm"
          onPress={onSelect}
          className="shrink-0 group-hover:border-black/15 group-hover:bg-[var(--turf-fill)] group-hover:text-white"
        >
          Select →
        </AppButton>
      </div>
    </div>
  );
}

function RecommendedTabContent({
  recommendations,
  sortBy,
  search,
  directParent,
  onSelect,
}: {
  recommendations: PickerRecommendations;
  sortBy: SortBy;
  directParent: boolean;
  search: string;
  onSelect: (candidate: LegacyCandidate) => void;
}) {
  const { borrowUsed, runLabel, contextNote } = recommendations;
  const owned = useMemo(
    () => sortRecommended(searchRecommended(recommendations.owned, search), sortBy),
    [recommendations.owned, search, sortBy]
  );
  const borrow = useMemo(
    () => sortRecommended(searchRecommended(recommendations.borrow, search), sortBy),
    [recommendations.borrow, search, sortBy]
  );

  const borrowBadgeLabel = borrowUsed
    ? `1/1 borrow used${runLabel ? ` · ${runLabel}` : ""}`
    : `1 borrow available${runLabel ? ` · ${runLabel}` : ""}`;

  if (owned.length === 0 && borrow.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-[var(--ink-3)]">
        {search.trim() ? "No recommended candidates match the search." : "No recommended candidates. All characters may be filtered out by the track/style rule."}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {contextNote && (
        <p className="rounded-lg border border-[var(--turf-line)] bg-[var(--turf-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--turf-ink)]">
          {contextNote}
        </p>
      )}

      <section>
        <h4 className="mb-1.5 text-xs font-semibold text-[var(--ink-1)]">
          Your Umas <span className="font-mono font-medium tabular-nums text-[var(--ink-3)]">({owned.length})</span>
        </h4>
        {owned.length === 0 ? (
          <p className="px-1 py-1.5 text-[11px] text-[var(--ink-3)]">
            No imported veterans or promising untrained Umas for this slot. Use a friend borrow below.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {owned.map((c, i) => (
              <RecommendedRow
                key={c.charId}
                rank={i + 1}
                candidate={c}
                whiteUnique={resolveWhiteUnique(c.cardId, directParent)}
                isBorrow={false}
                borrowUsed={false}
                onSelect={() => onSelect(c)}
              />
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-1.5 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[var(--ink-1)]">
            Friend Borrow <span className="font-mono font-medium tabular-nums text-[var(--ink-3)]">({borrow.length})</span>
          </h4>
          <Badge size="compact" emphasis="solid" tone={borrowUsed ? "neutral" : "gold"} className="font-bold">
            {borrowBadgeLabel}
          </Badge>
        </div>
        {borrow.length === 0 ? (
          <p className="px-1 py-1.5 text-[11px] text-[var(--ink-3)]">
            No borrow candidates with affinity data for this slot.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {borrow.map((c, i) => (
              <RecommendedRow
                key={c.charId}
                rank={i + 1}
                candidate={c}
                whiteUnique={resolveWhiteUnique(c.cardId, directParent)}
                isBorrow
                borrowUsed={borrowUsed}
                onSelect={() => onSelect(c)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** One row in the Owned Umas tab — a collection-owned (not-yet-trained) uma. */
function OwnedUmaRow({
  entry,
  onSelect,
}: {
  entry: OwnedUmaEntry;
  onSelect: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] px-2.5 py-2 shadow-[var(--card-shadow)] transition-colors hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)]"
    >
      <img
        src={getCharacterImageUrl(entry.chara.charId, entry.chara.id, "01")}
        alt={entry.chara.nameEn}
        className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover object-top"
      />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-semibold text-[var(--ink-1)]">
            {entry.chara.nameEn}
          </span>
          <span className="shrink-0 text-[9px] font-semibold text-[var(--gold-dark)] dark:text-[var(--gold)]">
            {"★".repeat(entry.ownedRarity)}
          </span>
          <span
            className="shrink-0 font-mono text-[9px] font-semibold tabular-nums text-[var(--ink-3)]"
            title="Talent level from your Collection"
          >
            T{entry.ownedTalent}
          </span>
        </div>

        {entry.whiteUnique && (
          <SkillItem
            skill={{
              id: entry.whiteUnique.skillId,
              nameEn: entry.whiteUnique.nameEn,
              nameJp: entry.whiteUnique.nameJp,
              rarity: entry.whiteUnique.rarity,
              iconId: entry.whiteUnique.iconId,
              cardName: `${entry.chara.nameEn} · white inherit`,
            }}
            size="xs"
            isParentMode
            titleClassName="!text-[10px]"
            subtitleClassName="!text-[8px]"
            className="mt-0.5"
          />
        )}

        <span className="inline-flex flex-wrap items-center gap-1 truncate text-[10px] text-[var(--ink-2)]">
          <LinkIcon className="h-3 w-3 shrink-0" />
          <span>
            {entry.sharedG1WithParent} G1 w/ parent · {entry.sharedG1WithTrainee} G1 w/ trainee ·
          </span>
          <TrophyIcon className="h-3 w-3 shrink-0 text-[var(--gold-dark)] dark:text-[var(--gold)]" />
          <span>{entry.careerG1Count} Career G1s</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {entry.uniqueEval && (
          <TierChip tier={entry.uniqueEval.tier ?? "Unrated"} title={entry.uniqueEval.explanation} />
        )}
        {entry.hasHofRuns ? (
          <Badge size="compact" emphasis="solid" tone="turf" className="font-bold" title="This Uma also has imported Hall of Fame runs">
            HoF
          </Badge>
        ) : (
          <Badge size="compact" emphasis="solid" tone="indigo" className="font-bold" title="Owned but not yet trained — train this Uma to use it here (no borrow needed)">
            Untrained
          </Badge>
        )}

        <span className="shrink-0 font-mono text-base font-bold tabular-nums text-[var(--gold-dark)] dark:text-[var(--gold)]">
          +{entry.affTotal}
        </span>

        <AppButton
          variant="secondary"
          size="sm"
          onPress={onSelect}
          className="shrink-0 group-hover:border-black/15 group-hover:bg-[var(--turf-fill)] group-hover:text-white"
        >
          Select →
        </AppButton>
      </div>
    </div>
  );
}

function OwnedTabContent({
  entries,
  hasMore,
  hasTarget,
  onSelect,
  onShowMore,
}: {
  entries: OwnedUmaEntry[];
  hasMore: boolean;
  hasTarget: boolean;
  onSelect: (entry: OwnedUmaEntry) => void;
  onShowMore: () => void;
}) {
  if (!hasTarget) {
    return (
      <div className="py-16 text-center text-xs text-[var(--ink-3)]">
        Select a target trainee first to score your owned Umas.
      </div>
    );
  }
  if (entries.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-[var(--ink-3)]">
        No owned Umas match. Mark Umas as owned in the Collection to see them here.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-[var(--turf-line)] bg-[var(--turf-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--turf-ink)]">
        Owned Umas from your Collection — scored as potential parents via their career G1
        schedule. Selecting one uses your own Uma (no friend borrow needed).
      </p>
      <div className="flex flex-col gap-1.5">
        {entries.map((entry) => (
          <OwnedUmaRow key={entry.chara.id} entry={entry} onSelect={() => onSelect(entry)} />
        ))}
      </div>
      {hasMore && <ShowMoreButton onClick={onShowMore} />}
    </div>
  );
}

function ShowMoreButton({ onClick }: { onClick: () => void }) {
  return (
    <AppButton
      variant="secondary"
      onPress={onClick}
      className="w-full"
    >
      Show more
    </AppButton>
  );
}

export default function VeteranPickerModal({
  isOpen,
  onClose,
  onSelectVeteran,
  onSelectCharacterTemplate,
  onSelectCandidate,
  recommendations,
  recommendationsLoading = false,
  recommendationsError = null,
  targetCharaId,
  excludedCharId,
  slotLabel,
  veterans,
  characters,
  contextParent,
  initialTab,
  minmaxEnabled = false,
  directParent = false,
}: VeteranPickerModalProps) {
  const { state: vmState, commands: vmCommands } = useVeteranPickerViewModel({
    isOpen,
    targetCharaId,
    excludedCharId,
    contextParent,
    veterans,
    characters,
    minmaxEnabled,
    initialTab,
    directParent,
  });

  const {
    activeTab,
    sortBy,
    sortAvailable,
    search,
    normalizedSearch,
    activeTabProjection,
    isProjectionReady,
    evaluationError,
    charaMap,
    course,
    runningStyle,
    expandedCharId,
  } = vmState;

  const {
    setActiveTab,
    setSortBy,
    setSearch,
    setExpandedCharId,
  } = vmCommands;

  const hasRecommendations = Boolean(recommendations || recommendationsLoading || recommendationsError);
  const [visibleLimit, setVisibleLimit] = useState(36);

  useEffect(() => {
    setVisibleLimit(36);
  }, [activeTab, normalizedSearch]);

  const { ownedUmaEntries, unifiedVeterans, processedTemplates, uniqueEvalByCardId } = activeTabProjection;
  const tabContentError = activeTab !== "recommended" ? evaluationError : null;
  const tabContentLoading = activeTab !== "recommended" && !isProjectionReady && !tabContentError;

  const handleSelectOwnedUma = (entry: OwnedUmaEntry) => {
    if (onSelectCandidate) {
      // Untrained-style candidate: full career G1 saddle set, consumes no borrow.
      onSelectCandidate({
        charId: entry.chara.charId,
        cardId: entry.chara.id,
        nameEn: entry.chara.nameEn,
        nameJp: entry.chara.nameJp,
        titleEn: entry.chara.titleEn,
        avatarUrl: getCharacterImageUrl(entry.chara.charId, entry.chara.id),
        isVeteran: false,
        isUntrained: true,
        careerG1Count: entry.careerG1Count,
        affinityScore: entry.affBase,
        totalScore: entry.affTotal,
        uniqueEval: entry.uniqueEval,
        reasons: [],
      });
    } else if (onSelectCharacterTemplate) {
      onSelectCharacterTemplate(entry.chara);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AppDialog
      isOpen={isOpen}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={`Select ${slotLabel}`}
      ariaLabel={`Select ${slotLabel}`}
      size="lg"
      className="h-[85dvh]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      header={
        <div className="flex items-center justify-between border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] px-5 py-3.5 text-[var(--topbar-ink)]">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-[var(--topbar-ink)]">
                Select {slotLabel}
              </h3>
              <Badge size="compact" tone="gold" emphasis="solid" className="font-mono font-semibold tabular-nums">
                {activeTab === "recommended"
                  ? recommendations ? recommendedCountLabel(recommendations, search) : recommendationsError ? "Unavailable" : "Loading…"
                  : tabContentLoading ? "Loading…" : activeTab === "veterans"
                  ? `${unifiedVeterans.length} Umas (${veterans.length} Runs)`
                  : activeTab === "owned"
                    ? `${ownedUmaEntries.length} Owned`
                    : `${processedTemplates.length} Characters`}
              </Badge>
            </div>
            <p className="text-xs text-[var(--topbar-ink)]/80">
              {targetCharaId
                ? `Sorted by ${SORT_LABELS[sortBy]}.`
                : "Select a horse from your Hall of Fame or character roster."}
            </p>
          </div>
          <AppButton
            variant="quiet"
            onPress={onClose}
            iconOnly
            aria-label="Close veteran picker"
            className="rounded-lg border border-[var(--topbar-ink)]/20 bg-black/20 text-[var(--topbar-ink)] hover:bg-black/35 hover:text-[var(--topbar-ink)]"
          >
            <XIcon className="h-4 w-4" />
          </AppButton>
        </div>
      }
    >
      <Tabs selectedKey={activeTab} onSelectionChange={(key) => setActiveTab(key as PickerTab)} className="flex min-h-0 flex-1 flex-col">
        {/* Source Tabs & Controls */}
        <div className="flex flex-col gap-2.5 border-b border-[var(--divider)] bg-[var(--bg-subtle)] p-3">
          <TabList aria-label="Candidate sources" className={`grid w-full grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] p-1 ${hasRecommendations ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
            {hasRecommendations && (
              <Tab
                id="recommended"
                className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-center text-[11px] font-semibold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 ${
                  activeTab === "recommended"
                    ? "bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                    : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                }`}
              >
                <StarIcon className="mr-1 inline h-3.5 w-3.5 text-[var(--gold-dark)] dark:text-[var(--gold)]" /> Recommended
              </Tab>
            )}
            <Tab
              id="owned"
              className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-center text-[11px] font-semibold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 ${
                activeTab === "owned"
                  ? "bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                  : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              Owned Umas
            </Tab>
            <Tab
              id="veterans"
              className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-center text-[11px] font-semibold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 ${
                activeTab === "veterans"
                  ? "bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                  : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              My Hall of Fame ({veterans.length})
            </Tab>
            <Tab
              id="templates"
              className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-center text-[11px] font-semibold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 ${
                activeTab === "templates"
                  ? "bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                  : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              All Character Templates
            </Tab>
          </TabList>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_13.5rem]">
            <PickerSearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by name..."
            />
            <AppSelect
              value={sortBy}
              onValueChange={(value) => setSortBy(value as SortBy)}
              className="w-full"
              label="Sort candidates"
              triggerLabel="Sort"
              options={[...(minmaxEnabled ? [{ value: "minmax", label: SORT_LABELS.minmax, disabled: !sortAvailable.minmax }] : []), { value: "affinity", label: SORT_LABELS.affinity, disabled: !sortAvailable.affinity }, { value: "rank_score", label: SORT_LABELS.rank_score, disabled: !sortAvailable.rank_score }, { value: "blue_stars", label: SORT_LABELS.blue_stars, disabled: !sortAvailable.blue_stars }, { value: "skill_effect", label: SORT_LABELS.skill_effect, disabled: !sortAvailable.skill_effect }, { value: "unique_tier", label: SORT_LABELS.unique_tier, disabled: !sortAvailable.unique_tier }]}
            />
          </div>
        </div>

        {/* Content Body */}
        <TabPanel id={activeTab} className="min-h-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-4 outline-none">
          {activeTab === "recommended" && recommendations ? (
            <RecommendedTabContent
              recommendations={recommendations}
              sortBy={sortBy}
              search={search}
              directParent={directParent}
              onSelect={(candidate) => {
                if (onSelectCandidate) {
                  onSelectCandidate(candidate);
                  onClose();
                }
              }}
            />
          ) : activeTab === "recommended" && recommendationsLoading ? (
            <LoadingAnimation
              active={recommendationsLoading}
              label="Ranking candidates for this slot…"
              size="md"
              fill={false}
              className="py-16"
            />
          ) : activeTab === "recommended" && recommendationsError ? (
            <div className="py-16 text-center text-xs text-[var(--danger-dark)] dark:text-[var(--danger-ink)]" role="alert">
              {recommendationsError}
            </div>
          ) : tabContentError ? (
            <div className="py-16 text-center text-xs text-[var(--danger-dark)] dark:text-[var(--danger-ink)]" role="alert">
              {tabContentError}
            </div>
          ) : tabContentLoading ? (
            <LoadingAnimation
              active={tabContentLoading}
              label="Preparing candidates…"
              size="md"
              fill={false}
              className="py-16"
            />
          ) : activeTab === "owned" ? (
            <OwnedTabContent
              entries={ownedUmaEntries.slice(0, visibleLimit)}
              hasMore={ownedUmaEntries.length > visibleLimit}
              hasTarget={targetCharaId !== null}
              onSelect={handleSelectOwnedUma}
              onShowMore={() => setVisibleLimit((count) => count + 36)}
            />
          ) : activeTab === "veterans" ? (
            unifiedVeterans.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--ink-3)]">
                No veterans match the search or criteria.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {unifiedVeterans.slice(0, visibleLimit).map((group) => {
                  const vet = group.bestVet;
                  const charId = group.charId;
                  const avatarUrl = group.avatarUrl;
                  const lineage = calculateLineageBlueStars(vet);
                  const selfFactors = (vet.factor_info_array || []).map((f) => decodeFactor(f.factor_id));
                  const blueFactor = selfFactors.find((f) => f.type === "blue");
                  const pinkFactor = selfFactors.find((f) => f.type === "pink");
                  const rankIconSrc = veteranRankIconSrc(vet.rank);
                  const isExpanded = expandedCharId === charId;

                  return (
                    <div
                      key={charId}
                      className={`rounded-xl border shadow-[var(--card-shadow)] transition-colors ${
                        isExpanded
                          ? "border-[var(--turf)] bg-[var(--bg-panel)] ring-1 ring-[var(--turf)]/30"
                          : "border-[var(--line)] bg-[var(--bg-panel)] hover:border-[var(--line-strong)]"
                      }`}
                    >
                      {/* Primary Uma Header Card */}
                      <div className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-center sm:p-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)]">
                            <img
                              src={avatarUrl}
                              alt={group.nameEn}
                              className="h-full w-full object-contain filter drop-shadow-2xs"
                              loading="lazy"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.opacity = "0";
                              }}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="truncate text-xs font-semibold text-[var(--ink-1)]">
                                {group.nameEn}
                              </h4>
                              {group.affinity !== null && (
                                <span className="shrink-0 rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[var(--turf-ink)]">
                                  +{group.affinity} Aff
                                </span>
                              )}
                              {group.runCount > 1 && (
                                <Badge size="standard" tone="blue" className="font-semibold">
                                  {group.runCount} Runs in HoF
                                </Badge>
                              )}
                            </div>

                            <p className="mt-0.5 truncate text-[10px] text-[var(--ink-2)]">
                              {group.titleEn || `Costume ${group.cardId}`}
                            </p>

                            {/* Representative factors */}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <div className="flex items-center gap-1">
                                <img
                                  src={rankIconSrc}
                                  alt={`Rank ${vet.rank}`}
                                  className="h-3.5 w-auto object-contain"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                                <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--ink-1)]">
                                  {vet.rank_score?.toLocaleString()} pts
                                </span>
                              </div>

                              <span className="inline-flex items-center gap-1 rounded-md border border-[#549EE0]/35 bg-[var(--pill-inherit-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--pill-inherit-fg)]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#3A84C8]" aria-hidden="true" />
                                {lineage.total}★ Blue
                              </span>
                              {blueFactor && (
                                <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-2)]">
                                  {blueFactor.name} {"★".repeat(blueFactor.stars)}
                                </span>
                              )}
                              {pinkFactor && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--game-pink-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--game-pink)]" aria-hidden="true" />
                                  {pinkFactor.name} {"★".repeat(pinkFactor.stars)}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--ink-3)]">
                                <TrophyIcon className="h-3 w-3 text-[var(--gold-dark)] dark:text-[var(--gold)]" />
                                {vet.win_saddle_id_array?.length || 0} Wins
                              </span>
                            </div>

                            {/* Inheritable white unique (hover for full skill popover) + right-aligned rating / provenance */}
                            {group.whiteUnique && (
                              <SkillItem
                                skill={{
                                  id: group.whiteUnique.skillId,
                                  nameEn: group.whiteUnique.nameEn,
                                  nameJp: group.whiteUnique.nameJp,
                                  rarity: group.whiteUnique.rarity,
                                  iconId: group.whiteUnique.iconId,
                                  cardName: `${group.nameEn} · white inherit`,
                                }}
                                size="xs"
                                isParentMode
                                titleClassName="!text-[10px]"
                                subtitleClassName="!text-[8px]"
                                className="mt-1.5"
                                trailing={
                                  <>
                                    {group.uniqueEval && (
                                      <TierChip
                                        tier={group.uniqueEval.tier ?? "Unrated"}
                                        title={group.uniqueEval.explanation}
                                      />
                                    )}
                                    <Badge size="compact" emphasis="solid" tone="turf" className="font-bold" title="Imported Hall of Fame veteran">
                                      HoF
                                    </Badge>
                                  </>
                                }
                              />
                            )}
                          </div>
                        </div>

                        {/* Actions: Select or Expand */}
                        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                          {group.runCount > 1 && (
                            <AppButton
                              variant="secondary"
                              size="sm"
                              onPress={() => setExpandedCharId(isExpanded ? null : charId)}
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUpIcon className="h-3.5 w-3.5" />
                                  <span>Hide Runs</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDownIcon className="h-3.5 w-3.5" />
                                  <span>View {group.runCount} Runs</span>
                                </>
                              )}
                            </AppButton>
                          )}

                          <AppButton
                            variant="primary"
                            size="sm"
                            onPress={() => {
                              onSelectVeteran(vet);
                              onClose();
                            }}
                          >
                            {group.runCount > 1 ? "Select Best Run →" : "Select →"}
                          </AppButton>
                        </div>
                      </div>

                      {/* Expandable Accordion: List all runs for this Uma */}
                      {isExpanded && group.runCount > 1 && (
                        <div className="flex flex-col gap-2 rounded-b-xl border-t border-[var(--divider)] bg-[var(--bg-subtle)] p-3 animate-in fade-in duration-200 ease-out-quart">
                          <p className="px-1 text-[11px] font-semibold text-[var(--ink-2)]">
                            Select a specific training run for {group.nameEn}:
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            {group.runs.map((run, idx) => {
                              const runLineage = calculateLineageBlueStars(run);
                              const runSelfFactors = (run.factor_info_array || []).map((f) => decodeFactor(f.factor_id));
                              const runBlue = runSelfFactors.find((f) => f.type === "blue");
                              const runPink = runSelfFactors.find((f) => f.type === "pink");
                              const runRankIcon = veteranRankIconSrc(run.rank);
                              const isPrimary = idx === 0;

                              return (
                                <div
                                  key={run.trained_chara_id || idx}
                                  className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-2.5 shadow-[var(--card-shadow)] transition-colors hover:border-[var(--sakura)]"
                                >
                                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                                    <span className="w-14 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-3)]">
                                      Run #{idx + 1}
                                      {isPrimary && (
                                        <span className="ml-1 text-[9px] font-bold text-[var(--turf-ink)]">
                                          (Best)
                                        </span>
                                      )}
                                    </span>

                                    <div className="flex shrink-0 items-center gap-1">
                                      <img
                                        src={runRankIcon}
                                        alt={`Rank ${run.rank}`}
                                        className="h-3.5 w-auto object-contain"
                                        onError={(e) => {
                                          e.currentTarget.style.display = "none";
                                        }}
                                      />
                                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-1)]">
                                        {run.rank_score?.toLocaleString()} pts
                                      </span>
                                    </div>

                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#549EE0]/35 bg-[var(--pill-inherit-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--pill-inherit-fg)]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#3A84C8]" aria-hidden="true" />
                                      {runLineage.total}★ Blue
                                    </span>

                                    {runBlue && (
                                      <span className="shrink-0 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-2)]">
                                        {runBlue.name} {"★".repeat(runBlue.stars)}
                                      </span>
                                    )}

                                    {runPink && (
                                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--game-pink-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--game-pink)]" aria-hidden="true" />
                                        {runPink.name} {"★".repeat(runPink.stars)}
                                      </span>
                                    )}

                                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--ink-3)]">
                                      <TrophyIcon className="h-3 w-3 text-[var(--gold-dark)] dark:text-[var(--gold)]" />
                                      {run.win_saddle_id_array?.length || 0} Wins
                                    </span>
                                  </div>

                                  <AppButton
                                    variant="secondary"
                                    size="sm"
                                    onPress={() => {
                                      onSelectVeteran(run);
                                      onClose();
                                    }}
                                    className="ml-2 shrink-0"
                                  >
                                    Use Run #{idx + 1}
                                  </AppButton>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {unifiedVeterans.length > visibleLimit && (
                  <ShowMoreButton onClick={() => setVisibleLimit((count) => count + 36)} />
                )}
              </div>
            )
          ) : (
            processedTemplates.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--ink-3)]">
                No character templates match the search.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {processedTemplates.slice(0, visibleLimit).map((chara) => {
                  const avatarUrl = getCharacterImageUrl(chara.charId, chara.id);
                  const affResult = targetCharaId
                    ? calculateAffinity({ card_id: chara.id }, targetCharaId)
                    : null;
                  const whiteUnique = resolveWhiteUnique(chara.id, directParent);
                  const uniqueEval = uniqueEvalByCardId.get(chara.id);

                  return (
                    <div
                      key={chara.id}
                      className="group grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-2.5 text-left shadow-[var(--card-shadow)] transition-colors hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)]">
                        <img
                          src={avatarUrl}
                          alt={chara.nameEn}
                          className="h-full w-full object-contain filter drop-shadow-2xs transition-transform duration-200 ease-out-quart group-hover:scale-105"
                          loading="lazy"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.opacity = "0";
                          }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="truncate text-xs font-semibold text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                            {chara.nameEn}
                          </h4>
                          {affResult && (
                            <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-[var(--turf-ink)]">
                              +{affResult.total}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[10px] text-[var(--ink-2)]">
                          {chara.titleEn || chara.titleJp || `Costume ${chara.variant}`}
                        </p>
                        <span className="text-[10px] font-semibold text-[var(--gold-dark)] dark:text-[var(--gold)]">
                          {"★".repeat(chara.rarity)}
                        </span>
                        {whiteUnique && (
                          <SkillItem
                            skill={{
                              id: whiteUnique.skillId,
                              nameEn: whiteUnique.nameEn,
                              nameJp: whiteUnique.nameJp,
                              rarity: whiteUnique.rarity,
                              iconId: whiteUnique.iconId,
                              cardName: `${chara.nameEn} · white inherit`,
                            }}
                            size="xs"
                            isParentMode
                            titleClassName="!text-[10px]"
                            subtitleClassName="!text-[8px]"
                            className="mt-1"
                          />
                        )}
                      </div>
                      {whiteUnique && (
                        <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-1.5">
                          {uniqueEval && (
                            <TierChip tier={uniqueEval.tier ?? "Unrated"} title={uniqueEval.explanation} />
                          )}
                          <Badge size="compact" emphasis="solid" tone="indigo" className="font-bold" title="Owned but not yet trained">
                            Untrained
                          </Badge>
                        </div>
                      )}
                      <AppButton
                        variant="secondary"
                        className="col-span-2 w-full"
                        aria-label={`Select ${chara.nameEn} template`}
                        onPress={() => {
                          if (onSelectCharacterTemplate) {
                            onSelectCharacterTemplate(chara);
                          } else {
                            // convert character to minimal veteran stub
                            onSelectVeteran(createCharacterVeteranTemplate(chara));
                          }
                          onClose();
                        }}
                      >
                        Select
                      </AppButton>
                    </div>
                  );
                })}
                {processedTemplates.length > visibleLimit && (
                  <div className="col-span-full">
                    <ShowMoreButton onClick={() => setVisibleLimit((count) => count + 36)} />
                  </div>
                )}
              </div>
            )
          )}
        </TabPanel>
      </Tabs>
    </AppDialog>
  );
}
