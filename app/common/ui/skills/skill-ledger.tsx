"use client";

import { useId, useMemo, useState } from "react";
import { Radio, RadioGroup } from "react-aria-components/RadioGroup";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { AnimatedList } from "@/app/common/ui/primitives/animated-list";
import { Badge } from "@/app/common/ui/primitives/badge";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import {
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  DownloadIcon,
  FilterIcon,
} from "@/app/common/ui/primitives/icons";
import { useSpatialSkillInspector } from "@/app/common/ui/skills/details/skill-hover-card";
import DuplicateSkillBadge from "@/app/common/ui/skills/provenance/duplicate-skill-badge";
import EventChainAttribution from "@/app/common/ui/skills/provenance/event-chain-attribution";
import GoldOriginLabel from "@/app/common/ui/skills/provenance/gold-origin-label";
import {
  type SkillIndicatorDescriptor,
  SkillIndicatorGroup,
  type SkillSourceIconSource,
  SkillSourceIcons,
  SourceBadge,
} from "@/app/common/ui/skills/skill-badges";
import { SkillEffectFilter } from "@/app/common/ui/skills/skill-effect-filter";
import SkillItem from "@/app/common/ui/skills/skill-item";
import {
  getSkillRarityStripeClass,
  getSkillRarityStyle,
  RARITY_META,
} from "@/app/common/ui/skills/skill-rarity";
import type { EventSkillMetadata, SkillDetail } from "@/lib/api";
import { RUNNING_STYLE_OPTIONS } from "@/lib/deck/constants";
import type { RunningStyle } from "@/lib/deck/types";
import type { DuplicateSkillCard } from "@/lib/skills/duplicates";
import { matchesSkillEffectFilter, type SkillEffectCategory } from "@/lib/skills/effects";
import { getRarityCategory, matchesRarityFilter, type RarityFilterKey } from "@/lib/skills/rarity";

export type SkillLedgerMode = "main" | "parent-deck" | "pedigree";
export type SkillLedgerViewMode = "list" | "card" | "parent";
export type ParentSourceScope = "all" | "cards" | "parents" | "others";
export type PedigreeBranchFilter = "all" | "p1" | "p2";

export interface SkillLedgerGrant {
  kind?: "card" | "character";
  cardId: number;
  charId?: number;
  cardName: string;
  slotLabel?: string;
  source?: string;
  eventMeta?: EventSkillMetadata | null;
  originalGoldSkill?: { id?: number; nameEn: string; nameJp?: string };
}

export interface SkillLedgerEntry {
  id: number;
  nameEn: string;
  nameJp?: string;
  descEn?: string;
  iconId?: number | null;
  rarity?: number;
  source?: "hint" | "event" | "unique" | "factor" | string;
  cardId?: number;
  cardName?: string;
  grants?: SkillLedgerGrant[];
  eventMeta?: EventSkillMetadata | null;
  originalGoldSkill?: { id?: number; nameEn: string; nameJp?: string };
  isBanned?: boolean;
  isInheritOnly?: boolean;
  isUniqueTarget?: boolean;
  isDuplicateInMain?: boolean;
  isDuplicateInParent?: boolean;
  canActivate?: boolean;
  activationReason?: string;
  isEvolvedInherit?: boolean;
  isEvolutionAvailable?: boolean;
  sourceLabel?: string;
}

export interface SkillLedgerCardGroup {
  card: {
    id: number;
    nameEn?: string;
    nameJp?: string;
    rarity: number;
    type: string;
    portraitUrl?: string;
    imgUrl?: string;
  };
  slotIndex: number;
  skills: SkillLedgerEntry[];
}

export interface SkillLedgerParentGroup {
  slotKey: string;
  slotLabel: string;
  branch?: "p1" | "p2";
  nameEn: string;
  nameJp?: string;
  imgUrl?: string;
  skills: SkillLedgerEntry[];
}

export interface SkillLedgerProps {
  mode: SkillLedgerMode;
  skills: readonly SkillLedgerEntry[];
  /** Optional track-active Uma-only skills shown under Parent Deck `Others` scope. */
  otherSkills?: readonly SkillLedgerEntry[];
  cardGroups?: readonly SkillLedgerCardGroup[];
  parentGroups?: readonly SkillLedgerParentGroup[];
  duplicateSkillCardsMap?: ReadonlyMap<number, DuplicateSkillCard[]>;
  duplicateSkillIdSet?: ReadonlySet<number>;
  /** Main mode: skills the selected running style can never trigger; these rows are hidden. */
  styleMismatchIds?: ReadonlySet<number>;
  skillDetailsById?: ReadonlyMap<number, SkillDetail>;
  loading?: boolean;
  hasDeck?: boolean;
  title?: string;
  subtitle?: string;
  runningStyle?: RunningStyle | null;
  onRunningStyleChange?: (style: RunningStyle | null) => void;
  onSelectSkill?: (skill: SkillLedgerEntry) => void;
  onInspectEffectDetails?: (skill: SkillLedgerEntry) => void;
  emptyMessage?: string;
  className?: string;
}

const SOURCE_PILL_LABELS: Record<string, string> = {
  event: "EVENT",
  hint: "HINT",
  unique: "UNIQUE",
  factor: "INHERIT",
};

const PARENT_CATEGORY_TABS = [
  { id: "all", label: "All" },
  { id: "inherit_only", label: "Inherit Only" },
  { id: "unique", label: "Unique Targets" },
  { id: "duplicate", label: "In Main Deck" },
  { id: "parent_duplicate", label: "Parent Dupes" },
  { id: "hint", label: "Card Hints" },
  { id: "event", label: "Card Events" },
  { id: "parent_unique", label: "Parent Unique" },
  { id: "factor", label: "Bloodline Factors" },
] as const;

const PEDIGREE_CATEGORY_TABS = [
  { id: "all", label: "All" },
  { id: "inherit_only", label: "Inherit Only" },
  { id: "unique_target", label: "Unique Targets" },
  { id: "in_main", label: "In Main Deck" },
  { id: "hint", label: "Innate" },
  { id: "event", label: "Events" },
  { id: "unique", label: "Uniques" },
  { id: "factor", label: "Factors" },
] as const;

function formatLedgerExport(title: string, entries: readonly SkillLedgerEntry[]): string {
  const label = (s: SkillLedgerEntry) => s.nameEn?.trim() || s.nameJp?.trim() || "Unknown Skill";
  const sorted = [...entries].sort((a, b) =>
    label(a).localeCompare(label(b), "en", { sensitivity: "base", numeric: true }),
  );
  const lines = sorted.map((s, idx) => {
    const en = s.nameEn?.trim();
    const jp = s.nameJp?.trim();
    const name = en && jp && en !== jp ? `${en} (${jp})` : en || jp || "Skill";
    const source = s.sourceLabel?.trim() || s.cardName?.trim();
    return `${idx + 1}. ${name}${source ? ` — ${source}` : ""}`;
  });
  return [`${title} (${entries.length})`, ...lines].join("\n");
}

function buildIndicators(entry: SkillLedgerEntry): SkillIndicatorDescriptor[] {
  const out: SkillIndicatorDescriptor[] = [];
  if (entry.isBanned) {
    out.push({
      kind: "banned",
      title: "Banned by Special Rule (No Debuffs) - this skill cannot be used and will not activate",
    });
  }
  if (entry.isEvolvedInherit) {
    out.push({
      kind: "evolved-inherit",
      title: "Evolved Inherit: Enhanced succession skill unlocked via direct Parent",
    });
  }
  if (entry.isEvolutionAvailable) {
    out.push({
      kind: "evolution-available",
      title: "Evolves when placed as direct Parent (P1/P2) and owning this character",
    });
  }
  if (entry.isUniqueTarget) {
    out.push({ kind: "unique-target" });
  }
  if (entry.canActivate === false) {
    out.push({
      kind: "no-activation",
      label: entry.activationReason?.toLowerCase().includes("rank") ? "Rank Trap" : undefined,
      title: entry.activationReason || "This skill cannot activate on the selected course or running style",
    });
  }
  if (entry.isDuplicateInMain) {
    out.push({ kind: "in-main-deck" });
  }
  if (entry.isInheritOnly) {
    out.push({
      kind: "inherit-only",
      title: "Inherit Only: Obtained from Uma lineage rather than equipped support cards",
    });
  }
  return out;
}

function toIconSources(entry: SkillLedgerEntry): SkillSourceIconSource[] {
  const grants = entry.grants?.length
    ? entry.grants
    : entry.cardId
      ? [{ cardId: entry.cardId, cardName: entry.cardName ?? "" }]
      : [];
  return grants
    .filter((g) => Boolean(g.cardId))
    .map((g) => ({
      kind:
        g.kind === "character" || g.source === "unique" || g.source === "factor"
          ? ("character" as const)
          : ("card" as const),
      cardId: g.cardId,
      charId: g.charId,
      name: g.cardName,
      label: g.slotLabel,
    }));
}

/**
 * `entry.source` is only the first grant, so also check whether another card grants the
 * skill this way. Character grants reuse "hint"/"event" and do not count as cards.
 */
function matchesCardSource(entry: SkillLedgerEntry, source: "hint" | "event"): boolean {
  return (
    entry.source === source ||
    Boolean(entry.grants?.some((g) => g.kind !== "character" && g.source === source))
  );
}

function matchesSearch(entry: SkillLedgerEntry, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return `${entry.nameEn} ${entry.nameJp ?? ""} ${entry.descEn ?? ""} ${entry.cardName ?? ""}`
    .toLowerCase()
    .includes(q);
}

/**
 * Unified v2 SkillLedger replacing the 4 separate skill lists (`main`, `parent-deck`, `pedigree`, inherited summary).
 * Implements Section 0 Core Skill Row UI (rarity surface tint, centered SkillIcon, EN + ↗ + JP lang="ja" >=11px,
 * 1-2 line description, bottom provenance strip without numeric `#id`).
 */
export function SkillLedger({
  mode,
  skills,
  otherSkills = [],
  cardGroups = [],
  parentGroups = [],
  duplicateSkillCardsMap,
  duplicateSkillIdSet,
  styleMismatchIds,
  skillDetailsById,
  loading = false,
  hasDeck = true,
  title,
  subtitle,
  runningStyle,
  onRunningStyleChange,
  onSelectSkill,
  onInspectEffectDetails,
  emptyMessage,
  className = "",
}: SkillLedgerProps) {
  const spatial = useSpatialSkillInspector();

  const [search, setSearch] = useState("");
  const [rarityFilter, setRarityFilter] = useState<RarityFilterKey>("all");
  const [mainSourceFilter, setMainSourceFilter] = useState<"all" | "event" | "hint">("all");
  const [parentScope, setParentScope] = useState<ParentSourceScope>("all");
  const [pedigreeBranch, setPedigreeBranch] = useState<PedigreeBranchFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedEffects, setSelectedEffects] = useState<SkillEffectCategory[]>([]);
  const [viewMode, setViewMode] = useState<SkillLedgerViewMode>(mode === "pedigree" ? "parent" : "list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const tier2Id = useId();

  const advancedFilterCount =
    (mode === "main" ? Number(mainSourceFilter !== "all") + Number(runningStyle != null) : 0) +
    (mode === "parent-deck" ? Number(parentScope !== "all") : 0) +
    (mode !== "main" ? Number(categoryFilter !== "all") : 0) +
    selectedEffects.length;
  const tier2Expanded = filtersOpen || advancedFilterCount > 0;

  const activePool = mode === "parent-deck" && parentScope === "others" ? otherSkills : skills;

  const counts = useMemo(() => {
    let white = 0;
    let gold = 0;
    let unique = 0;
    let evolved = 0;
    for (const s of activePool) {
      const cat = getRarityCategory(s.rarity);
      if (cat === "gold") gold++;
      else if (cat === "unique") unique++;
      else if (cat === "evolved") evolved++;
      else white++;
    }
    return { total: activePool.length, white, gold, unique, evolved };
  }, [activePool]);

  const filterEntry = (entry: SkillLedgerEntry): boolean => {
    if (!matchesRarityFilter(entry.rarity, rarityFilter)) return false;
    if (!matchesSearch(entry, search.trim())) return false;

    if (mode === "main") {
      if (mainSourceFilter !== "all" && !matchesCardSource(entry, mainSourceFilter)) return false;
      if (styleMismatchIds?.has(entry.id)) return false;
    }

    if (mode === "parent-deck") {
      if (parentScope === "cards") {
        const isCard =
          entry.source === "hint" ||
          entry.source === "event" ||
          Boolean(
            entry.grants?.some(
              (g) => g.kind !== "character" && g.source !== "unique" && g.source !== "factor",
            ),
          );
        if (!isCard) return false;
      } else if (parentScope === "parents") {
        const isParent =
          entry.source === "unique" ||
          entry.source === "factor" ||
          Boolean(
            entry.grants?.some(
              (g) => g.kind === "character" || g.source === "unique" || g.source === "factor",
            ),
          );
        if (!isParent) return false;
      }

      if (categoryFilter === "inherit_only" && !entry.isInheritOnly) return false;
      if (categoryFilter === "unique" && !entry.isUniqueTarget) return false;
      if (categoryFilter === "duplicate" && !entry.isDuplicateInMain) return false;
      if (
        categoryFilter === "parent_duplicate" &&
        !entry.isDuplicateInParent &&
        !duplicateSkillIdSet?.has(entry.id)
      )
        return false;
      if (categoryFilter === "hint" && !matchesCardSource(entry, "hint")) return false;
      if (categoryFilter === "event" && !matchesCardSource(entry, "event")) return false;
      if (categoryFilter === "parent_unique" && entry.source !== "unique") return false;
      if (categoryFilter === "factor" && entry.source !== "factor") return false;
    }

    if (mode === "pedigree") {
      if (pedigreeBranch === "p1") {
        const hasP1 = entry.grants?.some(
          (g) => g.slotLabel?.includes("Parent 1") || g.slotLabel?.includes("P1"),
        );
        if (!hasP1) return false;
      } else if (pedigreeBranch === "p2") {
        const hasP2 = entry.grants?.some(
          (g) => g.slotLabel?.includes("Parent 2") || g.slotLabel?.includes("P2"),
        );
        if (!hasP2) return false;
      }

      if (categoryFilter === "inherit_only" && !entry.isInheritOnly) return false;
      if (categoryFilter === "unique_target" && !entry.isUniqueTarget) return false;
      if (categoryFilter === "in_main" && !entry.isDuplicateInMain) return false;
      if (categoryFilter === "hint" && entry.source !== "hint") return false;
      if (categoryFilter === "event" && entry.source !== "event") return false;
      if (categoryFilter === "unique" && entry.source !== "unique") return false;
      if (categoryFilter === "factor" && entry.source !== "factor") return false;
    }

    if (selectedEffects.length > 0 && skillDetailsById) {
      const detail = skillDetailsById.get(entry.id);
      if (!matchesSkillEffectFilter(detail, selectedEffects)) return false;
    }

    return true;
  };

  const filtered = useMemo(
    () => activePool.filter(filterEntry),
    [
      activePool,
      rarityFilter,
      search,
      mainSourceFilter,
      parentScope,
      pedigreeBranch,
      categoryFilter,
      selectedEffects,
      skillDetailsById,
      duplicateSkillIdSet,
      styleMismatchIds,
    ],
  );

  const filteredCardGroups = useMemo(
    () =>
      cardGroups
        .map((group) => ({ ...group, skills: group.skills.filter(filterEntry) }))
        .filter((group) => group.skills.length > 0 || search.trim() === ""),
    [
      cardGroups,
      rarityFilter,
      search,
      mainSourceFilter,
      parentScope,
      categoryFilter,
      selectedEffects,
      styleMismatchIds,
    ],
  );

  const filteredParentGroups = useMemo(
    () =>
      parentGroups
        .filter((group) =>
          mode === "pedigree" && pedigreeBranch !== "all" ? group.branch === pedigreeBranch : true,
        )
        .map((group) => ({ ...group, skills: group.skills.filter(filterEntry) }))
        .filter((group) => group.skills.length > 0 || search.trim() === ""),
    [parentGroups, mode, pedigreeBranch, rarityFilter, search, parentScope, categoryFilter, selectedEffects],
  );

  const dupVariant = mode === "main" ? "amber" : "sky";
  const resolvedTitle =
    title ??
    (mode === "main"
      ? "Deck skills"
      : mode === "parent-deck"
        ? "Parent & Lineage Skills"
        : "Pedigree Inheritable Skills");
  const resolvedSubtitle =
    subtitle ??
    (mode === "main"
      ? "Union of event and hint skills across your equipped cards. Hover to preview or click to inspect."
      : mode === "parent-deck"
        ? "Skills obtainable from Parent support cards, pedigree uniques, and bloodline factors."
        : "Skills inheritable from Parent 1 and Parent 2 branches.");

  const exportTitle = `${resolvedTitle}${categoryFilter !== "all" ? ` · ${categoryFilter}` : ""}`;
  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(formatLedgerExport(exportTitle, filtered));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in non-secure contexts
    }
  };
  const handleDownloadExport = () => {
    const blob = new Blob([formatLedgerExport(exportTitle, filtered)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${mode}-skills.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderSkillRow = (entry: SkillLedgerEntry, contextCardId?: number) => {
    const rStyle = getSkillRarityStyle(entry.rarity);
    const isBanned = Boolean(entry.isBanned);
    const dupCards = duplicateSkillCardsMap?.get(entry.id) ?? [];
    const showDupBadge = dupCards.length > 1 || Boolean(duplicateSkillIdSet?.has(entry.id));
    const indicators = buildIndicators(entry);
    const iconSources = toIconSources(entry);
    const eventGrants = entry.grants?.filter((g) => g.eventMeta) ?? [];
    const primarySource = entry.source && SOURCE_PILL_LABELS[entry.source] ? entry.source : null;
    const isPinned = spatial?.pinnedTarget?.skillId === entry.id;

    return (
      <li
        key={`${contextCardId ?? "u"}-${entry.id}-${entry.source ?? "s"}`}
        className={`flex items-start gap-3 border-l-4 px-4 py-3 transition-colors ${getSkillRarityStripeClass(
          entry.rarity,
        )} ${rStyle.bgClass ?? "bg-[var(--bg-panel)]"} hover:brightness-[0.985] dark:hover:brightness-[1.06] ${
          isBanned ? "opacity-60 bg-rose-50/25 dark:bg-rose-950/15" : ""
        } ${isPinned ? "ring-1 ring-inset ring-[var(--turf)]" : ""}`}
      >
        <div className="min-w-0 flex-1">
          <SkillItem
            skill={{
              id: entry.id,
              iconId: entry.iconId,
              nameEn: entry.nameEn,
              nameJp: entry.nameJp,
              descEn: entry.descEn,
              rarity: entry.rarity,
              cardId: entry.cardId ?? contextCardId,
              cardName: entry.cardName,
            }}
            size={contextCardId ? "sm" : "md"}
            isBanned={isBanned}
            isParentMode={mode !== "main"}
            onClick={() => {
              onSelectSkill?.(entry);
              spatial?.pinSkill({
                key: `ledger-${entry.id}`,
                skillId: entry.id,
                anchor: document.body,
                fallbackSkill: {
                  nameEn: entry.nameEn,
                  nameJp: entry.nameJp,
                  rarity: entry.rarity,
                  iconId: entry.iconId,
                },
                cardName: entry.cardName,
                cardId: entry.cardId ?? contextCardId,
                duplicateCards: dupCards.length > 0 ? dupCards : undefined,
                isParentMode: mode !== "main",
              });
            }}
            onInspectEffect={
              onInspectEffectDetails || spatial?.course
                ? () => {
                    if (onInspectEffectDetails) onInspectEffectDetails(entry);
                    else spatial?.openEffectDetails(entry.id);
                  }
                : undefined
            }
            trailing={
              indicators.length > 0 || showDupBadge ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <SkillIndicatorGroup indicators={indicators} />
                  {showDupBadge && (
                    <DuplicateSkillBadge
                      cards={dupCards}
                      currentCardId={contextCardId}
                      skillName={entry.nameEn}
                      variant={dupVariant}
                    />
                  )}
                </div>
              ) : undefined
            }
          >
            {entry.descEn && (
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--ink-1)]/90">
                {entry.descEn}
              </p>
            )}
            {(iconSources.length > 0 ||
              primarySource ||
              eventGrants.length > 0 ||
              entry.eventMeta ||
              entry.originalGoldSkill) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--ink-2)]">
                {iconSources.length > 0 && <SkillSourceIcons sources={iconSources} iconClassName="h-5 w-5" />}
                {primarySource && eventGrants.length === 0 && !entry.eventMeta && (
                  <SourceBadge
                    source={primarySource}
                    label={SOURCE_PILL_LABELS[primarySource]}
                    density="compact"
                  />
                )}
                {eventGrants.map((g, idx) =>
                  g.eventMeta ? <EventChainAttribution key={`${g.cardId}-${idx}`} eventMeta={g.eventMeta} /> : null,
                )}
                {eventGrants.length === 0 && entry.eventMeta && (
                  <EventChainAttribution eventMeta={entry.eventMeta} />
                )}
                {entry.originalGoldSkill && <GoldOriginLabel gold={entry.originalGoldSkill} />}
              </div>
            )}
          </SkillItem>
        </div>
      </li>
    );
  };

  return (
    <section aria-label={resolvedTitle} className={`mt-6 ${className}`}>
      {/* Ledger Title Header */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink-1)]">
            {resolvedTitle}{" "}
            <span className="font-mono text-sm font-normal tabular-nums text-[var(--ink-3)]">
              ({counts.total})
            </span>
          </h2>
          <p className="text-xs text-[var(--ink-2)]">{resolvedSubtitle}</p>
        </div>
      </div>

      {/* Turf Craft Crisp Panel Shell (12px panel / 8px controls / 6px badges) */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
        {/* Tier 1 Filter Rail (Always Visible) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--divider)] px-3.5 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="w-full sm:w-52">
              <PickerSearchBar
                label={`Search ${resolvedTitle}`}
                value={search}
                onChange={setSearch}
                placeholder="Search skills…"
                inputClassName="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 pr-9 text-base text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none focus:border-[var(--sakura)] md:min-h-8 md:text-xs"
              />
            </div>

            {/* Rarity Chips (Active = Sakura Fill >= 5.3:1) */}
            <RadioGroup
              aria-label="Skill rarity"
              value={rarityFilter}
              onChange={(v) => setRarityFilter(v as RarityFilterKey)}
              orientation="horizontal"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ["all", "All", counts.total],
                  ["white", "White", counts.white],
                  ["gold", "Gold", counts.gold],
                  ["unique", "Unique", counts.unique],
                  ["evolved", "Evolved", counts.evolved],
                ] as const
              ).map(([value, label, count]) => (
                <Radio
                  key={value}
                  value={value}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs cursor-pointer whitespace-nowrap outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--sakura)] transition-colors md:min-h-8 ${
                    rarityFilter === value
                      ? "border-black/10 bg-[var(--sakura-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                      : "border-[var(--line)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      rarityFilter === value ? "text-white/90" : "text-[var(--ink-3)]"
                    }`}
                  >
                    ({count})
                  </span>
                </Radio>
              ))}
            </RadioGroup>

            {/* Pedigree Branch Scope (All / P1 / P2) */}
            {mode === "pedigree" && (
              <RadioGroup
                aria-label="Pedigree branch"
                value={pedigreeBranch}
                onChange={(v) => setPedigreeBranch(v as PedigreeBranchFilter)}
                orientation="horizontal"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1 text-xs font-medium"
              >
                {(
                  [
                    ["all", "All"],
                    ["p1", "P1"],
                    ["p2", "P2"],
                  ] as const
                ).map(([value, label]) => (
                  <Radio
                    key={value}
                    value={value}
                    className={`flex min-h-9 items-center rounded-lg px-2.5 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-7 ${
                      pedigreeBranch === value
                        ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                        : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                    }`}
                  >
                    {label}
                  </Radio>
                ))}
              </RadioGroup>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Progressive Disclosure Toggle for Tier 2 */}
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={tier2Expanded}
              aria-controls={tier2Id}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf)] md:min-h-8 ${
                tier2Expanded
                  ? "border-[var(--turf-line)] bg-[var(--turf-soft)] font-semibold text-[var(--turf-ink)]"
                  : "border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
              }`}
            >
              <FilterIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Filters</span>
              {advancedFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-md bg-[var(--sakura-fill)] px-1 font-mono text-[10px] font-semibold tabular-nums text-white">
                  {advancedFilterCount}
                </span>
              )}
              <ChevronDownIcon className={`h-3.5 w-3.5 shrink-0 ${tier2Expanded ? "rotate-180" : ""}`} />
            </button>

            {/* View Mode Segmented Control (12px outer rail -> 8px inner tabs) */}
            <RadioGroup
              aria-label="Skill view mode"
              value={viewMode}
              onChange={(v) => setViewMode(v as SkillLedgerViewMode)}
              orientation="horizontal"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1 text-xs font-medium"
            >
              <Radio
                value="list"
                className={`flex min-h-9 items-center rounded-lg px-2.5 text-xs cursor-pointer whitespace-nowrap outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-7 ${
                  viewMode === "list"
                    ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                    : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                }`}
              >
                Unified
              </Radio>
              {(mode === "main" || mode === "parent-deck") && (
                <Radio
                  value="card"
                  className={`flex min-h-9 items-center rounded-lg px-2.5 text-xs cursor-pointer whitespace-nowrap outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-7 ${
                    viewMode === "card"
                      ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                      : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                  }`}
                >
                  By Card
                </Radio>
              )}
              {(mode === "parent-deck" || mode === "pedigree") && (
                <Radio
                  value="parent"
                  className={`flex min-h-9 items-center rounded-lg px-2.5 text-xs cursor-pointer whitespace-nowrap outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-7 ${
                    viewMode === "parent"
                      ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                      : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                  }`}
                >
                  By Parent
                </Radio>
              )}
            </RadioGroup>
          </div>
        </div>

        {/* Tier 2 Collapsible Advanced Filter Drawer */}
        <div
          id={tier2Id}
          hidden={!tier2Expanded}
          className={
            tier2Expanded
              ? "flex flex-col gap-2.5 border-b border-[var(--divider)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs"
              : "hidden"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              {mode === "main" && onRunningStyleChange && (
                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-2)]">
                  <span>Style</span>
                  <AppSelect
                    value={String(runningStyle ?? "")}
                    onValueChange={(value) =>
                      onRunningStyleChange(value === "" ? null : (Number(value) as RunningStyle))
                    }
                    label="Running style"
                    options={RUNNING_STYLE_OPTIONS.map((o) => ({
                      value: String(o.value ?? ""),
                      label: o.label,
                    }))}
                  />
                </label>
              )}

              {/* Main Source Filter */}
              {mode === "main" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--ink-3)]">Source</span>
                  <RadioGroup
                    aria-label="Skill source"
                    value={mainSourceFilter}
                    onChange={(v) => setMainSourceFilter(v as "all" | "event" | "hint")}
                    orientation="horizontal"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {(
                      [
                        ["all", "All Sources"],
                        ["event", "Event"],
                        ["hint", "Hint"],
                      ] as const
                    ).map(([value, label]) => (
                      <Radio
                        key={value}
                        value={value}
                        className={`inline-flex min-h-11 items-center rounded-lg border px-2.5 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-8 ${
                          mainSourceFilter === value
                            ? "border-black/10 bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                            : "border-[var(--line)] bg-[var(--bg-panel)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
                        }`}
                      >
                        {label}
                      </Radio>
                    ))}
                  </RadioGroup>
                </div>
              )}

              {/* Parent Deck Scope (All / Cards / Parents / Others) */}
              {mode === "parent-deck" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--ink-3)]">Scope</span>
                  <RadioGroup
                    aria-label="Parent skill scope"
                    value={parentScope}
                    onChange={(v) => setParentScope(v as ParentSourceScope)}
                    orientation="horizontal"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {(
                      [
                        ["all", "All"],
                        ["cards", "Cards"],
                        ["parents", "Parents"],
                        ["others", "Others"],
                      ] as const
                    ).map(([value, label]) => (
                      <Radio
                        key={value}
                        value={value}
                        className={`inline-flex min-h-11 items-center rounded-lg border px-2.5 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] transition-colors md:min-h-8 ${
                          parentScope === value
                            ? "border-black/10 bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                            : "border-[var(--line)] bg-[var(--bg-panel)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
                        }`}
                      >
                        {label}
                      </Radio>
                    ))}
                  </RadioGroup>
                </div>
              )}
            </div>

            {/* Export actions for Parent Deck & Pedigree */}
            {mode !== "main" && filtered.length > 0 && (
              <div className="flex items-center gap-1.5">
                <AppButton variant="secondary" size="sm" onPress={handleCopyExport}>
                  {copied ? (
                    <CheckIcon className="h-3.5 w-3.5 text-[var(--turf)]" />
                  ) : (
                    <ClipboardIcon className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? "Copied" : `Copy (${filtered.length})`}</span>
                </AppButton>
                <AppButton
                  variant="secondary"
                  size="sm"
                  onPress={handleDownloadExport}
                  title="Download .txt"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                  <span>.txt</span>
                </AppButton>
              </div>
            )}
          </div>

          {/* Secondary Category Filter Tabs + Effect Filter */}
          {(mode === "parent-deck" || mode === "pedigree" || skillDetailsById) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--divider)] pt-2.5">
              {mode !== "main" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--ink-3)]">Category</span>
                  {(mode === "parent-deck" ? PARENT_CATEGORY_TABS : PEDIGREE_CATEGORY_TABS).map((tab) => {
                    const active = categoryFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`min-h-11 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer md:min-h-8 ${
                          active
                            ? "border-black/10 bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                            : "border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {skillDetailsById && (
                <SkillEffectFilter
                  selectedEffects={selectedEffects}
                  onToggle={(cat) =>
                    setSelectedEffects((prev) =>
                      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
                    )
                  }
                  onClear={() => setSelectedEffects([])}
                />
              )}
            </div>
          )}
        </div>

        {/* Body */}
        {loading && !hasDeck ? (
          <LoadingAnimation
            active={loading && !hasDeck}
            variant="inline"
            label="Loading skills…"
            className="py-6"
          />
        ) : !hasDeck ? (
          <div className="py-10 text-center text-xs text-[var(--ink-3)]">
            {emptyMessage ?? "No cards or parents equipped yet."}
          </div>
        ) : viewMode === "card" && cardGroups.length > 0 ? (
          <div className="divide-y divide-[var(--line)]">
            {filteredCardGroups.map(({ card, slotIndex, skills: groupSkills }) => {
              const cardLabel = card.nameEn || card.nameJp || `Card #${card.id}`;
              return (
                <div key={card.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] bg-[var(--bg-subtle)]/70 px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      {(card.portraitUrl || card.imgUrl) && (
                        <img
                          src={card.portraitUrl || card.imgUrl}
                          alt=""
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] object-contain p-0.5"
                        />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--ink-1)]">
                            Slot {slotIndex + 1}: {cardLabel}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              RARITY_META[card.rarity]?.chip ??
                              "bg-[var(--bg-subtle)] text-[var(--ink-2)]"
                            }`}
                          >
                            {RARITY_META[card.rarity]?.label ?? "R"}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] capitalize text-[var(--ink-2)]">
                            <CardTypeIcon type={card.type} className="h-3.5 w-3.5 object-contain" />
                            <span>{formatCardType(card.type)}</span>
                          </span>
                          {card.nameJp && (
                            <>
                              <span className="text-[var(--ink-3)]">·</span>
                              <span lang="ja" className="text-[11px] text-[var(--ink-2)]">
                                {card.nameJp}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <Badge size="standard" tone="emerald" className="font-semibold">
                      {groupSkills.length} skills granted
                    </Badge>
                  </div>
                  {groupSkills.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-[var(--ink-3)]">
                      No skills match current filter for this card.
                    </p>
                  ) : (
                    <AnimatedList
                      rowCount={groupSkills.length}
                      className="divide-y divide-[var(--divider)]"
                    >
                      {groupSkills.map((entry) => renderSkillRow(entry, card.id))}
                    </AnimatedList>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === "parent" && parentGroups.length > 0 ? (
          <div className="divide-y divide-[var(--line)]">
            {filteredParentGroups.map((group) => (
              <div key={group.slotKey}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] bg-[var(--bg-subtle)]/70 px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {group.imgUrl && <CharacterPortrait src={group.imgUrl} className="h-9 w-9" />}
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge
                          size="compact"
                          tone={group.branch === "p2" ? "sky" : "emerald"}
                          uppercase
                          className="font-semibold"
                        >
                          {group.slotLabel}
                        </Badge>
                        <span className="text-xs font-semibold text-[var(--ink-1)]">
                          {group.nameEn}
                        </span>
                      </div>
                      {group.nameJp && (
                        <p lang="ja" className="mt-0.5 text-[11px] text-[var(--ink-2)]">
                          {group.nameJp}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge size="standard" tone="neutral" className="font-semibold">
                    {group.skills.length} skills
                  </Badge>
                </div>
                {group.skills.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[var(--ink-3)]">
                    No skills match current filter for this parent.
                  </p>
                ) : (
                  <AnimatedList
                    rowCount={group.skills.length}
                    className="divide-y divide-[var(--divider)]"
                  >
                    {group.skills.map((entry) => renderSkillRow(entry))}
                  </AnimatedList>
                )}
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-3)]">
            No skills match the selected filters.
          </p>
        ) : (
          <AnimatedList rowCount={filtered.length} className="divide-y divide-[var(--divider)]">
            {filtered.map((entry) => renderSkillRow(entry))}
          </AnimatedList>
        )}
      </div>
    </section>
  );
}

export default SkillLedger;
