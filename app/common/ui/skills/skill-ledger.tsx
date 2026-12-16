"use client";

import { useMemo, useState } from "react";
import { Radio, RadioGroup } from "react-aria-components/RadioGroup";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { MobileFilters } from "@/app/common/ui/controls/mobile-filters";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { AnimatedList } from "@/app/common/ui/primitives/animated-list";
import { Badge } from "@/app/common/ui/primitives/badge";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import { CheckIcon, ClipboardIcon, DownloadIcon } from "@/app/common/ui/primitives/icons";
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
  const [copied, setCopied] = useState(false);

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
      if (mainSourceFilter !== "all" && entry.source !== mainSourceFilter) return false;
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
      if (categoryFilter === "hint" && entry.source !== "hint") return false;
      if (categoryFilter === "event" && entry.source !== "event") return false;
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
    ],
  );

  const filteredCardGroups = useMemo(
    () =>
      cardGroups
        .map((group) => ({ ...group, skills: group.skills.filter(filterEntry) }))
        .filter((group) => group.skills.length > 0 || search.trim() === ""),
    [cardGroups, rarityFilter, search, mainSourceFilter, parentScope, categoryFilter, selectedEffects],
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
        className={`flex items-start gap-3 border-l-4 px-3.5 py-2.5 transition-colors ${getSkillRarityStripeClass(
          entry.rarity,
        )} ${rStyle.bgClass ?? "bg-white dark:bg-[#19191b]"} hover:bg-zinc-100/70 dark:hover:bg-[#232325]/80 ${
          isBanned ? "opacity-60 bg-rose-50/20 dark:bg-rose-950/10" : ""
        } ${isPinned ? "ring-1 ring-inset ring-emerald-500/40" : ""}`}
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
              <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-zinc-700 dark:text-zinc-300">
                {entry.descEn}
              </p>
            )}
            {(iconSources.length > 0 ||
              primarySource ||
              eventGrants.length > 0 ||
              entry.eventMeta ||
              entry.originalGoldSkill) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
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
      {/* Mobile Header + Search */}
      <div className="mb-3 md:hidden">
        <h2 className="mb-2 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          {resolvedTitle} <span className="text-sm font-normal text-zinc-500">({counts.total})</span>
        </h2>
        <PickerSearchBar
          label={`Search ${resolvedTitle}`}
          value={search}
          onChange={setSearch}
          placeholder="Search skills…"
          inputClassName="min-h-11 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] px-3 text-base text-zinc-900 dark:text-zinc-100"
        />
      </div>

      <MobileFilters
        count={
          Number(rarityFilter !== "all") +
          Number(mainSourceFilter !== "all") +
          Number(categoryFilter !== "all") +
          Number(selectedEffects.length > 0)
        }
        summary={`${filtered.length} skills · ${viewMode === "list" ? "unified" : viewMode === "card" ? "by card" : "by parent"}`}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {resolvedTitle}{" "}
                <span className="text-sm font-normal text-zinc-400 dark:text-zinc-500">({counts.total})</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{resolvedSubtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === "main" && onRunningStyleChange && (
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <span className="hidden sm:inline">Style</span>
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

              <div className="hidden w-40 md:block sm:w-44">
                <PickerSearchBar
                  label={`Search ${resolvedTitle}`}
                  value={search}
                  onChange={setSearch}
                  placeholder="Search skills…"
                  inputClassName="min-h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] px-2.5 py-1.5 pr-10 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:text-zinc-100"
                />
              </div>

              {/* Rarity Filter */}
              <RadioGroup
                aria-label="Skill rarity"
                value={rarityFilter}
                onChange={(v) => setRarityFilter(v as RarityFilterKey)}
                orientation="horizontal"
                className="inline-flex flex-wrap rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
              >
                {(
                  [
                    ["all", `All (${counts.total})`],
                    ["white", `White (${counts.white})`],
                    ["gold", `Gold (${counts.gold})`],
                    ["unique", `Unique (${counts.unique})`],
                    ["evolved", `Evolved (${counts.evolved})`],
                  ] as const
                ).map(([value, label]) => (
                  <Radio
                    key={value}
                    value={value}
                    className={`min-h-8 flex items-center rounded-md px-2 py-1 text-xs cursor-pointer whitespace-nowrap outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                      rarityFilter === value
                        ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                        : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    {label}
                  </Radio>
                ))}
              </RadioGroup>

              {/* Main Source Filter */}
              {mode === "main" && (
                <RadioGroup
                  aria-label="Skill source"
                  value={mainSourceFilter}
                  onChange={(v) => setMainSourceFilter(v as "all" | "event" | "hint")}
                  orientation="horizontal"
                  className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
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
                      className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                        mainSourceFilter === value
                          ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      {label}
                    </Radio>
                  ))}
                </RadioGroup>
              )}

              {/* Parent Deck Scope (All / Cards / Parents / Others) */}
              {mode === "parent-deck" && (
                <RadioGroup
                  aria-label="Parent skill scope"
                  value={parentScope}
                  onChange={(v) => setParentScope(v as ParentSourceScope)}
                  orientation="horizontal"
                  className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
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
                      className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                        parentScope === value
                          ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      {label}
                    </Radio>
                  ))}
                </RadioGroup>
              )}

              {/* Pedigree Branch Scope (All / P1 / P2) */}
              {mode === "pedigree" && (
                <RadioGroup
                  aria-label="Pedigree branch"
                  value={pedigreeBranch}
                  onChange={(v) => setPedigreeBranch(v as PedigreeBranchFilter)}
                  orientation="horizontal"
                  className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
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
                      className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                        pedigreeBranch === value
                          ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      {label}
                    </Radio>
                  ))}
                </RadioGroup>
              )}

              {/* View Mode Switcher */}
              <RadioGroup
                aria-label="Skill view mode"
                value={viewMode}
                onChange={(v) => setViewMode(v as SkillLedgerViewMode)}
                orientation="horizontal"
                className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
              >
                <Radio
                  value="list"
                  className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                    viewMode === "list"
                      ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  Unified
                </Radio>
                {(mode === "main" || mode === "parent-deck") && (
                  <Radio
                    value="card"
                    className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                      viewMode === "card"
                        ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                        : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    Group by Card
                  </Radio>
                )}
                {(mode === "parent-deck" || mode === "pedigree") && (
                  <Radio
                    value="parent"
                    className={`min-h-8 flex items-center rounded-md px-2.5 py-1 text-xs cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 transition-colors ${
                      viewMode === "parent"
                        ? "bg-white dark:bg-[#232325] text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs"
                        : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    Group by Parent
                  </Radio>
                )}
              </RadioGroup>

              {/* Export actions for Parent Deck & Pedigree */}
              {mode !== "main" && filtered.length > 0 && (
                <div className="flex items-center gap-1">
                  <AppButton variant="secondary" size="sm" onPress={handleCopyExport}>
                    {copied ? (
                      <CheckIcon className="h-3.5 w-3.5 text-emerald-500" />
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
          </div>

          {/* Secondary Category Filter Tabs + Effect Filter */}
          {(mode === "parent-deck" || mode === "pedigree" || skillDetailsById) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
              {mode !== "main" && (
                <div className="flex flex-wrap items-center gap-1">
                  {(mode === "parent-deck" ? PARENT_CATEGORY_TABS : PEDIGREE_CATEGORY_TABS).map((tab) => {
                    const active = categoryFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`min-h-7 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-zinc-900 text-white font-semibold dark:bg-zinc-100 dark:text-zinc-900"
                            : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#232325] dark:hover:text-zinc-200"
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
      </MobileFilters>

      {/* Body */}
      {loading && !hasDeck ? (
        <LoadingAnimation
          active={loading && !hasDeck}
          variant="inline"
          label="Loading skills…"
          className="mt-4"
        />
      ) : !hasDeck ? (
        <div className="mt-4 border-t border-[var(--border-hairline)] py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
          {emptyMessage ?? "No cards or parents equipped yet."}
        </div>
      ) : viewMode === "card" && cardGroups.length > 0 ? (
        <div className="mt-4 space-y-6">
          {filteredCardGroups.map(({ card, slotIndex, skills: groupSkills }) => {
            const cardLabel = card.nameEn || card.nameJp || `Card #${card.id}`;
            return (
              <div key={card.id} className="pt-2">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] py-2.5">
                  <div className="flex items-center gap-3">
                    {(card.portraitUrl || card.imgUrl) && (
                      <img
                        src={card.portraitUrl || card.imgUrl}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-lg bg-zinc-50 object-contain p-0.5 dark:bg-[#232325]"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          Slot {slotIndex + 1}: {cardLabel}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            RARITY_META[card.rarity]?.chip ??
                            "bg-zinc-200 dark:bg-[#232325] text-zinc-700 dark:text-zinc-300"
                          }`}
                        >
                          {RARITY_META[card.rarity]?.label ?? "R"}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] capitalize text-zinc-500 dark:text-zinc-400">
                          <CardTypeIcon type={card.type} className="h-3.5 w-3.5 object-contain" />
                          <span>{formatCardType(card.type)}</span>
                        </span>
                        {card.nameJp && (
                          <>
                            <span className="text-zinc-300 dark:text-zinc-700">·</span>
                            <span lang="ja" className="text-[11px] text-zinc-400 dark:text-zinc-500">
                              {card.nameJp}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <Badge size="standard" tone="emerald" className="font-bold">
                    {groupSkills.length} skills granted
                  </Badge>
                </div>
                {groupSkills.length === 0 ? (
                  <p className="p-3 text-xs text-zinc-400">No skills match current filter for this card.</p>
                ) : (
                  <AnimatedList
                    rowCount={groupSkills.length}
                    className="divide-y divide-[var(--border-hairline)]"
                  >
                    {groupSkills.map((entry) => renderSkillRow(entry, card.id))}
                  </AnimatedList>
                )}
              </div>
            );
          })}
        </div>
      ) : viewMode === "parent" && parentGroups.length > 0 ? (
        <div className="mt-4 space-y-6">
          {filteredParentGroups.map((group) => (
            <div key={group.slotKey} className="pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] py-2.5">
                <div className="flex items-center gap-3">
                  {group.imgUrl && <CharacterPortrait src={group.imgUrl} className="h-9 w-9" />}
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        size="compact"
                        tone={group.branch === "p2" ? "sky" : "emerald"}
                        uppercase
                        className="font-bold"
                      >
                        {group.slotLabel}
                      </Badge>
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {group.nameEn}
                      </span>
                    </div>
                    {group.nameJp && (
                      <p lang="ja" className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                        {group.nameJp}
                      </p>
                    )}
                  </div>
                </div>
                <Badge size="standard" tone="neutral" className="font-bold">
                  {group.skills.length} skills
                </Badge>
              </div>
              {group.skills.length === 0 ? (
                <p className="p-3 text-xs text-zinc-400">No skills match current filter for this parent.</p>
              ) : (
                <AnimatedList
                  rowCount={group.skills.length}
                  className="divide-y divide-[var(--border-hairline)]"
                >
                  {group.skills.map((entry) => renderSkillRow(entry))}
                </AnimatedList>
              )}
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-4 py-6 text-center text-sm text-zinc-400 dark:text-zinc-500">
          No skills match the selected filters.
        </p>
      ) : (
        <AnimatedList rowCount={filtered.length} className="mt-4 divide-y divide-[var(--border-hairline)]">
          {filtered.map((entry) => renderSkillRow(entry))}
        </AnimatedList>
      )}
    </section>
  );
}

export default SkillLedger;
