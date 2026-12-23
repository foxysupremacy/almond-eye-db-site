"use client";
import { AnimatedList } from "@/app/common/ui/primitives/animated-list";
import { MobileFilters } from "@/app/common/ui/controls/mobile-filters";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";

import { useMemo, useEffect, useState } from "react";
import { useDeck } from "@/features/deck/state";
import type { DeckSkill, ParentDeckSkill } from "@/lib/deck/types";
import { useParentingSetup, useLineageSkills, type DisplayParentSkill } from "@/features/parenting/hooks";
import {
  matchesRarityFilter,
  type RarityFilterKey,
} from "@/lib/skills/rarity";
import { getSkillRarityStyle, RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import SkillHoverCard from "@/app/common/ui/skills/details/skill-hover-card";
import SkillItem from "@/app/common/ui/skills/skill-item";
import { api, getCharacterImageUrl, type CardIndexEntry, type CharacterIndexEntry, type SkillDetail } from "@/lib/api";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { isSkillBanned, getPvpRaceParameters } from "@/lib/pvp/events";
import { evaluateSkillActivation, type SkillActivationResult } from "@/lib/parenting/skill-evaluator";
import { deriveSkillsForDeck } from "@/lib/deck/skill-resolver";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import DuplicateSkillBadge from "@/app/common/ui/skills/provenance/duplicate-skill-badge";
import { SkillIndicatorGroup, SkillSourceIcons } from "@/app/common/ui/skills/skill-badges";
import { Badge } from "@/app/common/ui/primitives/badge";
import { FilterChip } from "@/app/common/ui/primitives/filter-chip";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { buildDuplicateSkillIndex, getDuplicateSkillIds } from "@/lib/skills/duplicates";
import EventChainAttribution from "@/app/common/ui/skills/provenance/event-chain-attribution";
import { SkillEffectFilter } from "@/app/common/ui/skills/skill-effect-filter";
import type { SkillEffectCategory } from "@/lib/skills/effects";
import { matchesSkillEffectFilter } from "@/lib/skills/effects";
import { buildHardToGetSkills, filterParentSkills, goldOriginOf, mergeParentSkills, sortParentSkillsForFarming } from "./model/parent-skill-projections";
import GoldOriginLabel from "@/app/common/ui/skills/provenance/gold-origin-label";
import { parentSkillPickerAdapter } from "./model/parent-skill-state";
import { exportFileName, formatSkillExport } from "./model/parent-skill-export";
import { usePickerController } from "@/app/common/hooks/use-picker-controller";

export type { DisplayParentSkill };

const FILTER_EXPORT_LABELS: Record<string, string> = {
  inherit_only: "Inherit Only",
  unique: "Unique Targets",
  duplicate: "In Main Deck",
  parent_duplicate: "Parent Dupes",
  hint: "Card Hints",
  event: "Card Events",
  parent_unique: "Parent Unique",
  factor: "Bloodline Factors",
};


interface ParentSkillListProps {
  onNavigateToParenting?: () => void;
}

function ParentSkillStatusIndicators({
  banned = false,
  evolved = false,
  evolutionAvailable = false,
  uniqueTarget = false,
  canActivate = true,
  activationReason,
  inMainDeck = false,
  inheritOnly = false,
  density = "compact",
}: {
  banned?: boolean;
  evolved?: boolean;
  evolutionAvailable?: boolean;
  uniqueTarget?: boolean;
  canActivate?: boolean;
  activationReason?: string;
  inMainDeck?: boolean;
  inheritOnly?: boolean;
  density?: "compact" | "standard";
}) {
  return <SkillIndicatorGroup density={density} indicators={[
    ...(banned ? [{ kind: "banned" as const, title: "Banned by Special Rule (No Debuffs) - this skill cannot be used and will not activate" }] : []),
    ...(evolved ? [{ kind: "evolved-inherit" as const, title: "Evolved Inherit: Enhanced succession skill (+0.15 Speed, +0.20 Accel) unlocked via direct Parent" }] : []),
    ...(evolutionAvailable ? [{ kind: "evolution-available" as const, title: "Evolves to enhanced inherit skill (+0.15 Speed, +0.20 Accel) when placed as direct Parent (P1/P2) and owning this character" }] : []),
    ...(uniqueTarget ? [{ kind: "unique-target" as const }] : []),
    ...(!canActivate ? [{ kind: "no-activation" as const, label: activationReason?.toLowerCase().includes("rank") ? "Rank Trap" : undefined, title: activationReason || "This skill cannot activate on the selected course or running style" }] : []),
    ...(inMainDeck ? [{ kind: "in-main-deck" as const }] : []),
    ...(inheritOnly ? [{ kind: "inherit-only" as const, title: "Inherit Only: Cannot be obtained from any Support Card in your decks; only inherited from Uma lineage" }] : []),
  ]} />;
}

export default function ParentSkillList({ onNavigateToParenting }: ParentSkillListProps) {
  const {
    parentSkills,
    parentSlots,
    mainSlots,
    loading,
    activePvpEvent,
    activeRaceParameters,
    activePreset,
    skillsByCard,
    mainSkillIdSet,
    course,
    runningStyle,
  } = useDeck();
  const { setup } = useParentingSetup();
  const {
    lineageUniqueSkills,
    bloodlineFactorSkills,
    pedigreeSkills,
    pedigreeSlots,
    charaByCardIdMap,
    p1Chara,
    p2Chara,
  } = useLineageSkills();
  const [hardToGetData, setHardToGetData] = useState<{
    skills: SkillDetail[];
    cards: CardIndexEntry[];
    characters: CharacterIndexEntry[];
  } | null>(null);
  const [hardToGetEffects, setHardToGetEffects] = useState<SkillEffectCategory[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.listSkills(), api.listCardIndex(), api.listCharacters()])
      .then(([skills, cards, characters]) => {
        if (!cancelled) setHardToGetData({ skills, cards, characters });
      })
      .catch((error) => console.error("Failed to load Uma skill sources", error));
    return () => { cancelled = true; };
  }, []);

  // Map each parent card slot to its exact granted skills (respecting chosen chain branches & white downgrade)
  const parentCardSkillsMap = useMemo(() => {
    const map = new Map<number, DeckSkill[]>();
    parentSlots.forEach((card) => {
      if (!card) return;
      const cSkills = deriveSkillsForDeck(
        [card],
        true,
        skillsByCard,
        activePreset.parentChainChoices
      );
      map.set(card.id, cSkills);
    });
    return map;
  }, [parentSlots, skillsByCard, activePreset.parentChainChoices]);

  // Map skillId -> all parent cards that provide this skill
  const parentDuplicateCardsMap = useMemo(() => {
    return buildDuplicateSkillIndex(
      parentSlots.flatMap((card) => {
        if (!card) return [];
        return [{
          card: {
            cardId: card.id,
            cardName: card.nameEn || card.nameJp || `Card #${card.id}`,
            cardNameJp: card.nameJp,
            rarity: card.rarity,
            type: card.type,
            portraitUrl: card.portraitUrl,
            imgUrl: card.imgUrl,
          },
          grants: (parentCardSkillsMap.get(card.id) || []).map((s) => ({
            id: s.id,
            source: s.source,
            eventMeta: s.grants?.find((g) => g.cardId === card.id)?.eventMeta ?? null,
            originalGoldSkill: s.grants?.find((g) => g.cardId === card.id)?.originalGoldSkill,
          })),
        }];
      })
    );
  }, [parentSlots, parentCardSkillsMap]);

  // Track skills appearing in more than one parent support card
  const parentCardDuplicateSkillIdSet = useMemo(() => {
    return getDuplicateSkillIds(parentDuplicateCardsMap);
  }, [parentDuplicateCardsMap]);

  // Combine All Skills (Support Cards + Full Pedigree Umas + Bloodline Factors)
  const unifiedSkillList = useMemo(
    () => mergeParentSkills(parentSkills, pedigreeSkills),
    [parentSkills, pedigreeSkills],
  );

  const raceParams = activeRaceParameters;

  const hardToGetSkills = useMemo(() => {
    if (!hardToGetData || !course) return [];
    return buildHardToGetSkills(
      hardToGetData.skills,
      hardToGetData.cards,
      hardToGetData.characters,
      (skillId) => evaluateSkillActivation(skillId, course, runningStyle, raceParams).activates,
    );
  }, [hardToGetData, course, runningStyle, raceParams]);
  const hardToGetSkillDetails = useMemo(
    () => new Map((hardToGetData?.skills ?? []).map((skill) => [skill.id, skill])),
    [hardToGetData],
  );

  // Precompute activation results for all parent & lineage skills under current course & style
  const activationMap = useMemo(() => {
    const map = new Map<number, SkillActivationResult>();
    const checkSkill = (id: number) => {
      if (!map.has(id)) {
        map.set(id, evaluateSkillActivation(id, course, runningStyle, raceParams));
      }
    };
    unifiedSkillList.forEach((s) => checkSkill(s.id));
    parentCardSkillsMap.forEach((skills) => skills.forEach((s) => checkSkill(s.id)));
    return map;
  }, [unifiedSkillList, parentCardSkillsMap, course, runningStyle, raceParams]);

  const isSkillUniqueTarget = (s: { id: number; isUniqueToParent?: boolean; isDuplicateInMain?: boolean }) => {
    if (s.isDuplicateInMain) return false;
    if (s.isUniqueToParent === false) return false;
    const act = activationMap.get(s.id);
    return act ? act.activates : true;
  };

  const hasParentDeck = parentSlots.some(Boolean);
  const hasLineage = Boolean(setup.parent1 || setup.parent2);

  const inheritOnlyCount = useMemo(
    () => unifiedSkillList.filter((s) => s.isInheritOnly).length,
    [unifiedSkillList],
  );
  const uniqueCount = useMemo(
    () => unifiedSkillList.filter((s) => isSkillUniqueTarget(s)).length,
    [unifiedSkillList, activationMap],
  );
  const duplicateCount = useMemo(
    () => unifiedSkillList.filter((s) => s.isDuplicateInMain).length,
    [unifiedSkillList],
  );
  const parentDupeCount = useMemo(
    () => unifiedSkillList.filter((s) => parentCardDuplicateSkillIdSet.has(s.id)).length,
    [unifiedSkillList, parentCardDuplicateSkillIdSet],
  );

  const uniqueTargetIds = useMemo(
    () => new Set(unifiedSkillList.filter(isSkillUniqueTarget).map((skill) => skill.id)),
    [unifiedSkillList, activationMap],
  );
  const pickerInput = useMemo(() => ({
    skills: unifiedSkillList,
    options: {
      uniqueTargetIds,
      duplicateInParentIds: parentCardDuplicateSkillIdSet,
    },
  }), [unifiedSkillList, uniqueTargetIds, parentCardDuplicateSkillIdSet]);
  const { state, view, dispatch } = usePickerController(parentSkillPickerAdapter, pickerInput);
  const { filter, sourceFilter, rarityFilter, viewMode, search } = state;
  const categoryFiltered = sourceFilter === "hard_to_get"
    ? filterParentSkills(hardToGetSkills, {
        filter,
        sourceFilter: "all",
        rarityFilter,
        search,
        uniqueTargetIds: new Set(hardToGetSkills.map((skill) => skill.id)),
        duplicateInParentIds: new Set(),
      })
    : view.filteredSkills;
  const skillActivates = (skillId: number) =>
    (activationMap.get(skillId) ?? evaluateSkillActivation(skillId, course, runningStyle, raceParams)).activates;
  // Card/parent groups share the per-card unique-target rule used by their badges.
  const groupFarmingRules = {
    activates: skillActivates,
    isUniqueTarget: (s: { id: number }) => !mainSkillIdSet.has(s.id),
    isInMainDeck: (s: { id: number }) => mainSkillIdSet.has(s.id),
  };
  const filtered = sortParentSkillsForFarming(
    sourceFilter === "hard_to_get" && hardToGetEffects.length > 0
      ? categoryFiltered.filter((skill) => matchesSkillEffectFilter(hardToGetSkillDetails.get(skill.id), hardToGetEffects))
      : categoryFiltered,
    {
      activates: skillActivates,
      isUniqueTarget: (s) => Boolean(s.isUniqueToParent) && !s.isDuplicateInMain,
      isInMainDeck: (s) => Boolean(s.isDuplicateInMain),
    },
  );

  const [copied, setCopied] = useState(false);
  const exportTitle = sourceFilter === "hard_to_get"
    ? "Hard to Get"
    : filter === "all" ? "All Possible Skills" : (FILTER_EXPORT_LABELS[filter] ?? "Skills");
  const buildExportText = () => formatSkillExport(exportTitle, filtered);
  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(buildExportText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("Failed to copy skill list", error);
    }
  };
  const handleDownloadExport = () => {
    const blob = new Blob([buildExportText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(exportTitle);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Persist the selected view without putting browser storage in the reducer.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("almond_skill_view_mode");
      if (stored === "card" || stored === "parent" || stored === "list") {
        dispatch({ type: "viewModeChanged", value: stored });
      }
    } catch {}
  }, [dispatch]);
  useEffect(() => {
    try {
      localStorage.setItem("almond_skill_view_mode", viewMode);
    } catch {}
  }, [viewMode]);

  return (
    <section className="mt-8">
      <div className="mb-3 md:hidden">
        <h2 className="mb-2 text-lg font-semibold text-[var(--ink-1)]">Inheritable skills <span className="font-mono text-sm font-normal tabular-nums text-[var(--ink-3)]">({unifiedSkillList.length})</span></h2>
        <input aria-label="Search skills" value={search} onChange={(event) => dispatch({ type: "searchChanged", value: event.target.value })} placeholder="Search skills…" className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3 text-base text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none focus:border-[var(--turf-fill)]" />
      </div>
      <MobileFilters count={Number(sourceFilter !== "all") + Number(filter !== "all")} summary={`${filtered.length} skills · ${viewMode === "card" ? "by card" : "unified list"}`}>
      {/* Header & Controls */}
      <div className="flex flex-col gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[var(--ink-1)]">
              {sourceFilter === "hard_to_get" ? "Hard to Get" : "All Possible Skills"} <span className="font-mono text-sm font-normal tabular-nums text-[var(--ink-3)]">({sourceFilter === "hard_to_get" ? hardToGetSkills.length : unifiedSkillList.length})</span>
            </h2>
            <Badge size="compact" tone={sourceFilter === "hard_to_get" ? "gold" : "turf"}>
              {sourceFilter === "hard_to_get" ? "Track + Uma" : "Cards + Lineage"}
            </Badge>
          </div>
          <p className="text-sm text-[var(--ink-2)]">
            {sourceFilter === "hard_to_get" ? (
              "Skills that activate on the selected course, have no support card source, and can be inherited from the Uma sources shown below."
            ) : hasParentDeck || hasLineage ? (
              <>
                <span className="font-semibold tabular-nums text-[var(--turf-ink)]">{uniqueCount} total targets</span> to farm ·{" "}
                <span className="font-semibold tabular-nums text-[var(--gold-dark)]">{duplicateCount} overlapping</span> with Main Deck.
              </>
            ) : (
              "Add support cards or plan parent characters to view all possible inheritable skills."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => dispatch({ type: "searchChanged", value: e.target.value })}
            placeholder="Search all skills…"
            className="hidden md:block w-36 sm:w-44 min-h-8 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none transition-colors focus:border-[var(--turf-fill)]"
          />

          {/* Source Toggle */}
          <SegmentedTabs
            ariaLabel="Skill sources"
            value={sourceFilter}
            onChange={(value) => dispatch({ type: "sourceFilterChanged", value })}
            options={[
              { value: "all", label: "All Sources" },
              { value: "cards", label: "Cards Only" },
              { value: "lineage", label: "Parents Only" },
              { value: "hard_to_get", label: "Others", title: "Track active skills available from Uma lineage but not from any support card" },
            ]}
          />

          {/* View Mode Toggle (Unified List vs Group by Card vs Group by Parent) */}
          {sourceFilter !== "hard_to_get" && (
            <SegmentedTabs
              ariaLabel="View mode"
              value={viewMode}
              onChange={(value) => dispatch({ type: "viewModeChanged", value })}
              options={[
                { value: "list", label: "Unified List" },
                { value: "card", label: "Group by Card" },
                { value: "parent", label: "Group by Parent" },
              ]}
            />
          )}

          {/* Export the skills currently listed (respects filter, source, rarity and search) */}
          <div className="flex items-center gap-1.5 md:ml-auto">
            <AppButton
              variant="secondary"
              size="sm"
              isDisabled={filtered.length === 0}
              onPress={handleCopyExport}
              title={`Copy the ${filtered.length} listed skills as text`}
            >
              {copied ? "Copied" : `Copy list (${filtered.length})`}
            </AppButton>
            <AppButton
              variant="secondary"
              size="sm"
              isDisabled={filtered.length === 0}
              onPress={handleDownloadExport}
              title={`Download the ${filtered.length} listed skills as a .txt file`}
            >
              Download .txt
            </AppButton>
          </div>
        </div>
      </div>

      {sourceFilter === "hard_to_get" && (
        <div className="mt-3 border-t border-[var(--divider)] pt-3">
          <SkillEffectFilter
            selectedEffects={hardToGetEffects}
            onToggle={(category) => setHardToGetEffects((current) => current.includes(category)
              ? current.filter((effect) => effect !== category)
              : [...current, category])}
            onClear={() => setHardToGetEffects([])}
            ariaLabel="Filter hard-to-get skills by effect"
          />
        </div>
      )}

      {/* Filter Tabs Row */}
      {sourceFilter !== "hard_to_get" && <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-[var(--divider)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChip active={filter === "all"} tone="sakura" count={unifiedSkillList.length} onClick={() => dispatch({ type: "filterChanged", value: "all" })}>
            All
          </FilterChip>
          <FilterChip active={filter === "inherit_only"} tone="sakura" count={inheritOnlyCount} onClick={() => dispatch({ type: "filterChanged", value: "inherit_only" })}>
            Inherit Only
          </FilterChip>
          <FilterChip active={filter === "unique"} tone="turf" count={uniqueCount} onClick={() => dispatch({ type: "filterChanged", value: "unique" })}>
            Unique Targets
          </FilterChip>
          <FilterChip active={filter === "duplicate"} tone="gold" count={duplicateCount} onClick={() => dispatch({ type: "filterChanged", value: "duplicate" })}>
            In Main Deck
          </FilterChip>
          {parentDupeCount > 0 && (
            <FilterChip active={filter === "parent_duplicate"} tone="sakura" count={parentDupeCount} onClick={() => dispatch({ type: "filterChanged", value: "parent_duplicate" })}>
              Parent Dupes
            </FilterChip>
          )}
          <FilterChip active={filter === "hint"} tone="turf" onClick={() => dispatch({ type: "filterChanged", value: "hint" })}>
            Card Hints
          </FilterChip>
          <FilterChip active={filter === "event"} tone="sakura" onClick={() => dispatch({ type: "filterChanged", value: "event" })}>
            Card Events
          </FilterChip>
          {lineageUniqueSkills.length > 0 && (
            <FilterChip active={filter === "parent_unique"} tone="gold" count={lineageUniqueSkills.length} onClick={() => dispatch({ type: "filterChanged", value: "parent_unique" })}>
              Parent Unique
            </FilterChip>
          )}
          {bloodlineFactorSkills.length > 0 && (
            <FilterChip active={filter === "factor"} tone="turf" count={bloodlineFactorSkills.length} onClick={() => dispatch({ type: "filterChanged", value: "factor" })}>
              Bloodline Factors
            </FilterChip>
          )}
        </div>
      </div>}

      </MobileFilters>
      {/* Skill List Body */}
      {sourceFilter !== "hard_to_get" && loading && !hasParentDeck && !hasLineage ? (
        <LoadingAnimation
          active={loading && !hasParentDeck && !hasLineage}
          variant="inline"
          label="Loading skills…"
          className="mt-4"
        />
      ) : unifiedSkillList.length === 0 && sourceFilter !== "hard_to_get" ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-subtle)]/50 p-8 text-center text-sm text-[var(--ink-2)]">
          No skills in pool yet. Add cards above or configure parents in Parenting to view all possible skills.
        </div>
      ) : sourceFilter === "hard_to_get" && !course ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-subtle)]/50 p-6 text-center text-sm text-[var(--ink-2)]">
          Select a course and running style to find track active skills that can be inherited from Uma but are unavailable from support cards.
        </div>
      ) : sourceFilter === "hard_to_get" && !hardToGetData ? (
        <LoadingAnimation
          active={!hardToGetData}
          variant="inline"
          label="Loading Uma skill sources…"
          className="mt-4"
        />
      ) : filtered.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--ink-3)]">No skills match the selected filter.</p>
      ) : sourceFilter === "hard_to_get" ? (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
            <h3 className="font-semibold text-[var(--ink-1)]">Hard-to-get skills on this track</h3>
            <span className="text-xs text-[var(--ink-2)] tabular-nums">{filtered.length} skills · no support card source · sources shown below</span>
          </div>
          <AnimatedList rowCount={filtered.length} className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)] overflow-hidden">
            {filtered.map((skill) => {
              const isBanned = isSkillBanned(skill.id, activePvpEvent);
              const sources = (skill.grants ?? []).map((grant) => ({
                kind: "character" as const,
                cardId: grant.cardId,
                charId: grant.charId,
                name: grant.cardName,
                label: grant.source,
              }));
              return (
                <li key={skill.id} className="px-4 py-3">
                  <SkillItem skill={{ ...skill, cardName: skill.sourceLabel }} size="md" isBanned={isBanned} isParentMode>
                    {skill.descEn && <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--ink-2)]">{skill.descEn}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--ink-3)]">
                      <span className="font-medium text-[var(--ink-2)]">Source</span>
                      <SkillSourceIcons sources={sources} />
                    </div>
                  </SkillItem>
                </li>
              );
            })}
          </AnimatedList>
        </div>
      ) : viewMode === "card" || viewMode === "parent" ? (
        <div className="mt-4 space-y-6">
          {/* Helper blocks for Cards Section & Lineage Section */}
          {(() => {
            const cardsSection = sourceFilter !== "lineage" && (
              <div className="space-y-4">
                {parentSlots.map((card, slotIdx) => {
                  if (!card) return null;
                  const allCardSkills = parentCardSkillsMap.get(card.id) || [];
                  const cFiltered = sortParentSkillsForFarming(allCardSkills, groupFarmingRules).filter((s) => {
                    const act = activationMap.get(s.id) ?? evaluateSkillActivation(s.id, course, runningStyle, raceParams);
                    const canAct = act.activates;
                    const isDupe = mainSkillIdSet.has(s.id);
                    if (filter === "unique" && (isDupe || !canAct)) return false;
                    if (filter === "duplicate" && !isDupe) return false;
                    if (filter === "parent_duplicate" && !parentCardDuplicateSkillIdSet.has(s.id)) return false;
                    if (filter === "hint" && s.source !== "hint") return false;
                    if (filter === "event" && s.source !== "event") return false;
                    if (filter === "parent_unique" || filter === "factor") return false;
                    if (!matchesRarityFilter(s.rarity, rarityFilter)) return false;
                    const q = search.trim().toLowerCase();
                    if (q && !`${s.nameEn} ${s.nameJp} ${s.descEn ?? ""}`.toLowerCase().includes(q)) {
                      return false;
                    }
                    return true;
                  });

                  const cardLabel = card.nameEn || card.nameJp;

                  return (
                    <SurfaceCard
                      key={`parent-slot-${card.id}-${slotIdx}`}
                      variant="default"
                      className="overflow-hidden"
                    >
                      {/* Card Slot Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-subtle)]/75 border-b border-[var(--divider)]">
                        <div className="flex items-center gap-3">
                          <img
                            src={card.portraitUrl || card.imgUrl}
                            alt=""
                            className="h-10 w-10 object-contain shrink-0 rounded-lg bg-[var(--bg-panel)] border border-[var(--line)] p-0.5"
                            loading="lazy"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[var(--ink-1)]">
                                Slot {slotIdx + 1}: {cardLabel}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
                                  RARITY_META[card.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"
                                }`}
                              >
                                {RARITY_META[card.rarity]?.label ?? "R"}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-2)] capitalize">
                                <CardTypeIcon type={card.type} className="h-3.5 w-3.5 object-contain" />
                                <span>{formatCardType(card.type)}</span>
                              </span>
                              {card.nameJp && (
                                <>
                                  <span className="text-[var(--line-strong)]">·</span>
                                  <span lang="ja" className="text-[11px] text-[var(--ink-3)]">{card.nameJp}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-[var(--ink-2)]">
                          <Badge size="standard" tone="turf">
                            {cFiltered.length} skills granted
                          </Badge>
                        </div>
                      </div>

                      {/* Card Skills List */}
                      {cFiltered.length === 0 ? (
                        <p className="text-xs text-[var(--ink-3)] p-3">No skills match current filter for this card.</p>
                      ) : (
                        <AnimatedList rowCount={cFiltered.length} className="divide-y divide-[var(--divider)]">
                          {cFiltered.map((s) => {
                            const isBanned = isSkillBanned(s.id, activePvpEvent);
                            const isDupeInMain = mainSkillIdSet.has(s.id);
                            const isDupeInParent = parentCardDuplicateSkillIdSet.has(s.id);
                            const activation = activationMap.get(s.id) ?? evaluateSkillActivation(s.id, course, runningStyle, raceParams);
                            const canActivate = activation.activates;
                            const isUniqueTarget = !isDupeInMain && canActivate;
                            const goldOrigin = goldOriginOf(s);

                            return (
                              <li
                                key={`${card.id}-${s.id}-${s.source}`}
                                className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)] ${
                                  isBanned
                                    ? "opacity-60 bg-[var(--danger-soft)]/35"
                                    : !canActivate
                                      ? "opacity-75 bg-[var(--bg-subtle)]/40"
                                      : isDupeInMain
                                        ? "bg-[var(--gold-soft)]/35"
                                        : ""
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <SkillItem
                                    skill={{ ...s, cardName: cardLabel, cardId: card.id }}
                                    size="sm"
                                    isBanned={isBanned}
                                    isParentMode={true}
                                    trailing={
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <ParentSkillStatusIndicators
                                          banned={isBanned}
                                          evolved={"isEvolInherit" in s && Boolean((s as { isEvolInherit?: boolean }).isEvolInherit)}
                                          evolutionAvailable={"evolSkillAvailable" in s && Boolean((s as { evolSkillAvailable?: boolean }).evolSkillAvailable)}
                                          uniqueTarget={isUniqueTarget}
                                          canActivate={canActivate}
                                          activationReason={activation.reason}
                                          inMainDeck={isDupeInMain}
                                        />

                                        {isDupeInParent && (
                                          <DuplicateSkillBadge
                                            cards={parentDuplicateCardsMap.get(s.id) || []}
                                            currentCardId={card.id}
                                            skillName={s.nameEn}
                                            variant="sky"
                                          />
                                        )}
                                      </div>
                                    }
                                  >
                                    {s.descEn && (
                                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-2)]">
                                        {s.descEn}
                                      </p>
                                    )}
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      <SkillSourceIcons sources={[{ kind: "card", cardId: card.id, name: cardLabel }]} />
                                      {goldOrigin && <GoldOriginLabel gold={goldOrigin} />}
                                    </div>
                                  </SkillItem>

                                  {/* Event Choice guidance */}
                                  {s.grants
                                    ?.filter((g) => g.eventMeta)
                                    .map((g, eventIdx) => {
                                      return (
                                        <div key={eventIdx} className="mt-1"><EventChainAttribution eventMeta={g.eventMeta!} /></div>
                                      );
                                    })}
                                </div>
                              </li>
                            );
                          })}
                        </AnimatedList>
                      )}
                    </SurfaceCard>
                  );
                })}
              </div>
            );

            const lineageSection = sourceFilter !== "cards" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink-1)]">
                      Granted via Parents (Lineage &amp; Bloodline Factors)
                    </h3>
                    <Badge size="compact" tone="violet">
                      Inherited Uniques &amp; Sparks
                    </Badge>
                  </div>
                  {onNavigateToParenting && (
                    <AppButton variant="quiet" size="sm" onPress={onNavigateToParenting} className="text-[var(--turf-ink)]">
                      Configure in Parenting →
                    </AppButton>
                  )}
                </div>

                {!pedigreeSlots.some((s) => s.cardId && s.vet) ? (
                  <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-subtle)]/50 p-6 text-center">
                    <p className="text-sm font-semibold text-[var(--ink-1)]">
                      No Parent Characters Configured
                    </p>
                    <p className="text-xs text-[var(--ink-2)] mt-1 max-w-md mx-auto">
                      Assign Parent 1 and Parent 2 above or in the Parenting tab to evaluate their inheritable Unique Skills (white inherit) and sparkable Bloodline Factors.
                    </p>
                    {onNavigateToParenting && (
                      <div className="mt-3 flex justify-center">
                        <AppButton variant="primary" size="sm" onPress={onNavigateToParenting}>
                          Configure in Parenting →
                        </AppButton>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {pedigreeSlots.map((slot) => {
                      if (!slot.cardId || !slot.vet) return null;
                      const chara = charaByCardIdMap.get(slot.cardId);
                      const charaId = chara ? chara.charId : getCharaIdFromCardId(slot.cardId);
                      const avatarUrl = getCharacterImageUrl(charaId, slot.cardId);
                      const charaName = chara?.nameEn || chara?.nameJp || `${slot.slotLabel} Character`;

                      const parentSkillsList = sortParentSkillsForFarming(pedigreeSkills, groupFarmingRules)
                        .filter((s) => s.grants?.some((g) => g.slotLabel === slot.slotLabel))
                        .filter((s) => {
                          const act = activationMap.get(s.id) ?? evaluateSkillActivation(s.id, course, runningStyle, raceParams);
                          const canAct = act.activates;
                          const isDupe = mainSkillIdSet.has(s.id);
                          if (filter === "unique" && (isDupe || !canAct)) return false;
                          if (filter === "duplicate" && !isDupe) return false;
                          if (filter === "parent_duplicate" && !parentCardDuplicateSkillIdSet.has(s.id)) return false;
                          if (filter === "hint" && s.source !== "hint") return false;
                          if (filter === "event" && s.source !== "event") return false;
                          if (filter === "parent_unique" && s.source !== "unique") return false;
                          if (filter === "factor" && s.source !== "factor") return false;
                          if (!matchesRarityFilter(s.rarity, rarityFilter)) return false;
                          const q = search.trim().toLowerCase();
                          if (q && !`${s.nameEn} ${s.nameJp} ${s.descEn ?? ""}`.toLowerCase().includes(q)) {
                            return false;
                          }
                          return true;
                        });

                      const isP1 = slot.tag.startsWith("P1");

                      return (
                        <SurfaceCard
                          key={slot.tag}
                          variant="default"
                          className="overflow-hidden"
                        >
                          {/* Parent Header */}
                          <div
                            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--divider)] ${
                              isP1
                                ? "bg-[var(--turf-soft)]/50"
                                : "bg-[var(--bg-subtle)]/75"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={avatarUrl}
                                alt=""
                                className="h-10 w-10 object-contain shrink-0 rounded-lg bg-[var(--bg-panel)] p-0.5 border border-[var(--line)]"
                                loading="lazy"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-[var(--ink-1)]">
                                    {slot.slotLabel}: {charaName}
                                  </span>
                                  <Badge size="compact" tone={isP1 ? "turf" : "sky"}>
                                    {slot.isParent ? "Direct Parent" : "Grandparent"} ({slot.tag})
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[11px] text-[var(--ink-2)]">
                                    {slot.isParent
                                      ? "Inherits unique skill, innate/awakening, events & bloodline factors"
                                      : "Inherits unique skill & bloodline factors"}
                                  </span>
                                  {chara?.nameJp && (
                                    <>
                                      <span className="text-[var(--line-strong)]">·</span>
                                      <span lang="ja" className="text-[11px] text-[var(--ink-3)]">{chara.nameJp}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-2)]">
                              <Badge size="standard" tone={isP1 ? "turf" : "sky"}>
                                {parentSkillsList.length} skills inherited
                              </Badge>
                            </div>
                          </div>

                          {/* Inherited Skills List */}
                          {parentSkillsList.length === 0 ? (
                            <p className="text-xs text-[var(--ink-3)] p-3">No skills match current filter for this parent.</p>
                          ) : (
                            <AnimatedList rowCount={parentSkillsList.length} className="divide-y divide-[var(--divider)]">
                              {parentSkillsList.map((s, idx) => {
                                const isBanned = isSkillBanned(s.id, activePvpEvent);
                                const isDupeInMain = mainSkillIdSet.has(s.id);
                                const activation = activationMap.get(s.id) ?? evaluateSkillActivation(s.id, course, runningStyle, raceParams);
                                const canActivate = activation.activates;
                                const isUniqueTarget = !isDupeInMain && canActivate;
                                const goldOrigin = goldOriginOf(s);
                                const slotGrant = s.grants?.find((g) => g.slotLabel === slot.slotLabel);
                                const otherGrants =
                                  s.grants?.filter((g) => g.slotLabel !== slot.slotLabel) ?? [];
                                const otherGrantsBySlot = otherGrants.reduce<
                                  Map<string, {
                                    slotLabel: string;
                                    slotTag?: string;
                                    cardId?: number;
                                    charId?: number;
                                    avatarUrl?: string;
                                    cardName: string;
                                    sources: string[];
                                  }>
                                >((map, g) => {
                                  const key = g.slotTag || g.slotLabel || g.cardName;
                                  const existing = map.get(key);
                                  if (!existing) {
                                    map.set(key, {
                                      slotLabel: g.slotLabel || "",
                                      slotTag: g.slotTag,
                                      cardId: g.cardId,
                                      charId: g.charId,
                                      avatarUrl: g.avatarUrl,
                                      cardName: g.cardName,
                                      sources: [g.source],
                                    });
                                  } else {
                                    if (!existing.sources.includes(g.source)) {
                                      existing.sources.push(g.source);
                                    }
                                  }
                                  return map;
                                }, new Map());
                                const uniqueOtherGrants = Array.from(otherGrantsBySlot.values());

                                return (
                                  <li
                                    key={`${slot.tag}-${s.id}-${s.source}-${idx}`}
                                    className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)] ${
                                      isBanned
                                        ? "opacity-60 bg-[var(--danger-soft)]/35"
                                        : !canActivate
                                          ? "opacity-75 bg-[var(--bg-subtle)]/40"
                                          : isDupeInMain
                                            ? "bg-[var(--gold-soft)]/35"
                                            : ""
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <SkillItem
                                        skill={{ ...s, cardName: slotGrant ? `Via: ${slotGrant.source}` : s.sourceLabel }}
                                        size="sm"
                                        isBanned={isBanned}
                                        isParentMode={true}
                                        trailing={
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <ParentSkillStatusIndicators
                                              banned={isBanned}
                                              evolved={Boolean(s.isEvolInherit || slotGrant?.isEvolInherit)}
                                              evolutionAvailable={Boolean(s.evolSkillAvailable || slotGrant?.evolSkillAvailable)}
                                              uniqueTarget={isUniqueTarget}
                                              canActivate={canActivate}
                                              activationReason={activation.reason}
                                              inMainDeck={isDupeInMain}
                                              inheritOnly={Boolean(s.isInheritOnly)}
                                            />
                                          </div>
                                        }
                                      >
                                        {s.descEn && (
                                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-2)]">
                                            {s.descEn}
                                          </p>
                                        )}
                                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--ink-3)]">
                                          <SkillSourceIcons
                                            sources={[slotGrant, ...uniqueOtherGrants].filter(Boolean).map((grant) => ({
                                              kind: "character" as const,
                                              cardId: grant?.cardId,
                                              charId: grant?.charId,
                                              name: grant?.cardName ?? s.sourceLabel,
                                              label: grant?.slotLabel,
                                            }))}
                                          />
                                          {goldOrigin && <GoldOriginLabel gold={goldOrigin} />}
                                        </div>
                                      </SkillItem>
                                    </div>
                                  </li>
                                );
                              })}
                            </AnimatedList>
                          )}
                        </SurfaceCard>
                      );
                    })}
                  </div>
                )}
              </div>
            );

            if (viewMode === "parent") {
              return (
                <>
                  {lineageSection}
                  {cardsSection}
                </>
              );
            }

            return (
              <>
                {cardsSection}
                {lineageSection}
              </>
            );
          })()}
        </div>
      ) : (
        <AnimatedList rowCount={filtered.length} className="mt-4 space-y-2">
          {filtered.map((s, idx) => {
            const rStyle = getSkillRarityStyle(s.rarity);
            const isBanned = isSkillBanned(s.id, activePvpEvent);
            const activation = activationMap.get(s.id) ?? evaluateSkillActivation(s.id, course, runningStyle, raceParams);
            const canActivate = activation.activates;
            const isUniqueTarget = s.isUniqueToParent && !s.isDuplicateInMain && canActivate;
            const goldOrigin = goldOriginOf(s);

            return (
              <li
                key={`${s.id}-${s.source}-${idx}`}
                className={`flex items-start gap-3 px-4 py-3 rounded-xl border transition-colors ${
                  rStyle.borderClass
                } ${
                  isBanned
                    ? "opacity-60 bg-[var(--danger-soft)]/35 border-[var(--danger-line)]"
                    : !canActivate
                      ? "opacity-75 bg-[var(--bg-subtle)]/50 border-[var(--line)]"
                      : s.isDuplicateInMain
                        ? "bg-[var(--gold-soft)]/35"
                        : rStyle.bgClass ?? "bg-[var(--bg-panel)]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <SkillItem
                    skill={{ ...s, cardName: s.sourceLabel }}
                    size="md"
                    isBanned={isBanned}
                    isParentMode={true}
                    trailing={
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SkillIndicatorGroup density="standard" indicators={[
                          ...(isBanned ? [{ kind: "banned" as const, title: "Banned by Special Rule (No Debuffs) - this skill cannot be used and will not activate" }] : []),
                          ...(s.isEvolInherit ? [{ kind: "evolved-inherit" as const, title: "Evolved Inherit: Enhanced succession skill (+0.15 Speed, +0.20 Accel) unlocked via direct Parent" }] : []),
                          ...(s.evolSkillAvailable ? [{ kind: "evolution-available" as const, title: "Evolves to enhanced inherit skill (+0.15 Speed, +0.20 Accel) when placed as direct Parent (P1/P2) and owning this character" }] : []),
                          ...(isUniqueTarget ? [{ kind: "unique-target" as const }] : []),
                          ...(!canActivate ? [{ kind: "no-activation" as const, label: activation.reason?.toLowerCase().includes("rank") ? "Rank Trap" : undefined, title: activation.reason || "This skill cannot activate on the selected course or running style" }] : []),
                          ...(s.isDuplicateInMain ? [{ kind: "in-main-deck" as const }] : []),
                          ...(s.isInheritOnly ? [{ kind: "inherit-only" as const, title: "Inherit Only: Cannot be obtained from any Support Card in your decks; only inherited from Uma lineage" }] : []),
                        ]} />
                        {s.parentDuplicateCount && s.parentDuplicateCount > 1 ? (
                          <DuplicateSkillBadge
                            cards={parentDuplicateCardsMap.get(s.id) || []}
                            skillName={s.nameEn}
                            variant="sky"
                          />
                        ) : null}
                      </div>
                    }
                  >
                    {/* Description */}
                    {s.descEn && (
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--ink-2)]">{s.descEn}</p>
                    )}

                    {/* Source Attribution */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--ink-3)]">
                      <SkillSourceIcons
                        sources={(s.grants ?? []).map((grant) => ({
                          kind: (grant as { charId?: number }).charId ? "character" as const : "card" as const,
                          cardId: grant.cardId,
                          charId: (grant as { charId?: number }).charId,
                          name: grant.cardName,
                          label: (grant as { slotLabel?: string }).slotLabel,
                        }))}
                      />

                      {goldOrigin && <GoldOriginLabel gold={goldOrigin} />}

                      {/* Event Choice Guidance */}
                      {s.grants
                        ?.filter((g) => g.eventMeta)
                        .map((g, eventIdx) => {
                          return <EventChainAttribution key={eventIdx} eventMeta={g.eventMeta!} />;
                        })}

                      {s.isDuplicateInMain && s.mainCardGrants && s.mainCardGrants.length > 0 && (
                        <SkillSourceIcons
                          sources={s.mainCardGrants.map((grant) => ({ kind: "card" as const, cardId: grant.cardId, name: grant.cardName, label: "Main Deck" }))}
                          className="border-l border-[var(--gold)]/50 pl-2"
                        />
                      )}
                    </div>
                  </SkillItem>
                </div>
              </li>
            );
          })}
        </AnimatedList>
      )}
    </section>
  );
}
