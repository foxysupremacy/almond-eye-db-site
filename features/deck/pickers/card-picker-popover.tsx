"use client";

import { AppSelect } from "@/app/common/ui/controls/app-select";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { Radio, RadioGroup } from "react-aria-components/RadioGroup";
import { ToggleButton } from "react-aria-components/ToggleButton";
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import { CardTargetSkillSearch } from "./card-target-skill-search";
import { useEffect, useRef, useState } from "react";
import type { CardIndexEntry } from "@/lib/api";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import { EFFECT_CATEGORIES } from "@/app/common/ui/skills/skill-effects";
import AceComplementFinder from "@/features/deck/components/ace-complement-finder";
import CardSkillsSheet from "@/features/deck/components/card-skills-sheet";
import { cardCharacterKey, isTraineeCard } from "@/lib/deck/card-constraints";
import { RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { TargetIcon, CheckIcon, XIcon, ChevronDownIcon } from "@/app/common/ui/primitives/icons";
import { Badge } from "@/app/common/ui/primitives/badge";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { CARD_PICKER_TYPES, type CardPickerSort, type CardPickerType } from "./model/card-filter";
import { useCardPickerViewModel } from "@/features/deck/view-models/use-card-picker-view-model";
import { OwnershipChip } from "@/features/deck/components/parent-auto-pick-preview";

const INITIAL_VISIBLE_CARDS = 48;
const VISIBLE_CARDS_STEP = 48;

function cardLabel(card: CardIndexEntry) {
  return card.nameEn || card.nameJp;
}

function CardPickerSkeleton({ active, mode, label }: { active: boolean; mode: "main" | "parent"; label: string }) {
  return (
    <LoadingAnimation
      active={active}
      label={label}
      size="md"
      fallback={<CardPickerSkeletonRows mode={mode} label={label} />}
    />
  );
}

function CardPickerSkeletonRows({ mode, label }: { mode: "main" | "parent"; label: string }) {
  return (
    <div role="status" aria-label={label} aria-live="polite" className="divide-y divide-[var(--divider)]">
      <span className="sr-only">{label}</span>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex items-center gap-3 px-3 py-2.5 sm:px-3.5 animate-pulse">
          <div className="h-10 w-10 flex-none rounded-lg bg-[var(--bg-subtle)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-4 w-7 flex-none rounded-md bg-[var(--bg-subtle)]" />
                <span className={`h-3.5 rounded-md bg-[var(--bg-subtle)] ${index % 3 === 0 ? "w-24 sm:w-36" : "w-20 sm:w-28"}`} />
              </div>
              <div className="flex flex-none items-center gap-2">
                {mode === "parent" && <span className="hidden h-4 w-16 rounded-md bg-[var(--bg-subtle)] sm:block" />}
                <span className="h-4 w-11 rounded-md bg-[var(--bg-subtle)]" />
                <span className="h-5 w-5 rounded-md bg-[var(--bg-subtle)]" />
                <span className="hidden h-5 w-12 rounded-md bg-[var(--bg-subtle)] sm:block" />
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="h-2.5 w-32 max-w-[55%] rounded-md bg-[var(--bg-subtle)]" />
              <span className="hidden h-2.5 w-24 rounded-md bg-[var(--bg-subtle)] sm:block" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CardPickerPopover({
  onPick,
  onClose,
  mode = "main",
  slotIndex,
  initialAsRental = false,
  initialTab = "cards",
}: {
  onPick: (card: CardIndexEntry, options?: { readonly asRental?: boolean }) => void;
  onClose: () => void;
  mode?: "main" | "parent";
  slotIndex?: number | null;
  /** The slot being filled is the deck's rental slot. */
  initialAsRental?: boolean;
  initialTab?: "cards" | "recommendations";
}) {
  const { state, commands } = useCardPickerViewModel({
    mode,
    slotIndex,
    onPick,
    onClose,
    initialAsRental,
  });

  const [activeTab, setActiveTab] = useState<"cards" | "recommendations">(
    mode === "parent" ? initialTab : "cards",
  );
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_CARDS);

  const {
    cards,
    pickerState,
    filteredCards,
    inspectCard,
    recommendationsMap,
    parentCardTargetSkillsMap,
    cardMatchedSelectedSkillsMap,
    searchedSkills,
    mainCardIdSet,
    parentCardIdSet,
    occupiedCharMap,
    targetChara,
    getLimitBreak,
    totalOwned,
    asRental,
    onlyOwnedApplied,
  } = state;

  const { query, sort, type, selectedEffects, selectedSkills, skillMatchMode, skillQuery, isSkillPanelOpen } = pickerState;

  const searchBoxRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_CARDS);
  }, [query, sort, type, selectedEffects, selectedSkills, skillMatchMode, onlyOwnedApplied, asRental]);

  const visibleCards = filteredCards.slice(0, visibleCount);
  const hasMoreCards = visibleCount < filteredCards.length;

  return (
    <>
      <AppDialog
        isOpen
        onOpenChange={(open) => { if (!open) commands.close(); }}
        title="Pick Support Card"
        ariaLabel="Pick Support Card"
        size="full"
        dialogRef={panelRef}
        header={<></>}
        bodyClassName="contents"
        className="text-left overscroll-contain touch-pan-y"
      >
        {/* Mobile drag handle */}
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-md bg-[var(--line-strong)] sm:hidden" />

        {/* Header: Tab Switcher (Parent mode) + Close */}
        <div className="border-b border-[var(--divider)] bg-[var(--bg-subtle)]/70 p-3">
          {mode === "parent" && (
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <SegmentedTabs
                ariaLabel="Card picker views"
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { value: "cards", label: "All Cards" },
                  { value: "recommendations", label: "Track & Game Recs" },
                ]}
              />
              {activeTab === "recommendations" && (
                <AppButton variant="quiet" iconOnly onPress={commands.close} aria-label="Close support card picker">
                  <XIcon className="h-4 w-4" />
                </AppButton>
              )}
            </div>
          )}

          {activeTab === "cards" && (
            <>
              <div className="flex items-center gap-2">
                <PickerSearchBar
                  inputRef={searchBoxRef}
                  value={query}
                  onChange={commands.setQuery}
                  placeholder="Search cards by English or Japanese name…"
                  label="Search support cards"
                  autoFocus
                  inputClassName="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3 text-base text-[var(--ink-1)] outline-none placeholder:text-[var(--ink-3)] focus:border-[var(--turf)] sm:min-h-8 sm:px-2.5 sm:py-1.5 sm:text-[13px]"
                />
                <AppButton variant="quiet" iconOnly onPress={commands.close} aria-label="Close support card picker">
                  <XIcon className="h-4 w-4" />
                </AppButton>
              </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <AppSelect
              value={sort}
              onValueChange={(value) => commands.setSort(value as CardPickerSort)}
              className="min-h-11 flex-1 sm:flex-none md:min-h-8"
              label="Sort cards"
              options={[
                { value: "recommended", label: "Sort: Recommended" },
                ...(mode === "parent" ? [{ value: "targetSkills", label: "Sort: Target Skills" }] : []),
                { value: "release", label: "Sort: Release Date" },
                { value: "rarity", label: "Sort: Rarity" },
                { value: "type", label: "Sort: Type" },
              ]}
            />

            <ToggleButton
              isSelected={asRental}
              onChange={commands.toggleRental}
              aria-label="Use as rental (any card, MLB)"
              className={`min-h-11 md:min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] ${
                asRental
                  ? "border-[var(--gold)]/50 bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                  : "border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
              }`}
            >
              <span className="inline-flex items-center gap-1">
                {asRental && <CheckIcon className="h-3 w-3" />}
                <span>Rental · MLB</span>
              </span>
            </ToggleButton>

            {totalOwned > 0 && !asRental && (
              <ToggleButton
                isSelected={onlyOwnedApplied}
                onChange={commands.toggleOwnership}
                className={`min-h-11 md:min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] ${
                  onlyOwnedApplied
                    ? "border-[var(--gold)]/50 bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                    : "border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
                }`}
              >
                {onlyOwnedApplied ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckIcon className="h-3 w-3" />
                    <span>Owned Only</span>
                  </span>
                ) : (
                  "Filter: All Cards"
                )}
              </ToggleButton>
            )}

            <span className="ml-auto text-[11px] font-medium text-[var(--ink-3)]">
              {mode === "parent" ? "Parent Deck Mode" : "Support Deck Mode"}
            </span>
          </div>

          {asRental && (
            <p className="mt-1.5 text-[11px] text-[var(--ink-2)]">
              Borrowing from another player: any card works and counts as MLB. One rental per deck.
            </p>
          )}

          {/* Type Filter Chips */}
          <RadioGroup
            aria-label="Support card type"
            value={type}
            onChange={(value) => commands.setType(value as CardPickerType)}
            orientation="horizontal"
            className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
          >
            {CARD_PICKER_TYPES.map((t) => (
              <Radio
                key={t}
                value={t}
                aria-label={formatCardType(t)}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs outline-none transition-colors duration-150 data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-8 ${
                  type === t
                    ? "border-black/15 bg-[var(--sakura-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                    : "border-[var(--line)] bg-[var(--bg-panel)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
                }`}
              >
                {t !== "all" && <CardTypeIcon type={t} className="h-3.5 w-3.5 object-contain" />}
                <span className="capitalize">{formatCardType(t)}</span>
              </Radio>
            ))}
          </RadioGroup>

          {/* Skill Effect Filter Chips */}
          <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <AppButton variant={selectedEffects.length === 0 ? "primary" : "quiet"} onPress={commands.clearEffects}>
              All Effects
            </AppButton>
            <ToggleButtonGroup
              aria-label="Filter cards by skill effect"
              selectionMode="multiple"
              selectedKeys={selectedEffects}
              onSelectionChange={(keys) => {
                const next = Array.from(keys) as (typeof EFFECT_CATEGORIES)[number]["id"][];
                for (const category of EFFECT_CATEGORIES) {
                  if (next.includes(category.id) !== selectedEffects.includes(category.id)) {
                    commands.toggleEffect(category.id);
                  }
                }
              }}
              className="flex items-center gap-1.5"
            >
              {EFFECT_CATEGORIES.map((category) => (
                <ToggleButton
                  key={category.id}
                  id={category.id}
                  aria-description={category.description}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] px-2.5 text-[11px] font-semibold text-[var(--ink-2)] outline-none transition-colors duration-150 hover:border-[var(--line-strong)] hover:text-[var(--ink-1)] data-[selected]:border-black/15 data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[selected]:shadow-[var(--btn-sheen)] data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-8"
                >
                  <span className={`h-1.5 w-1.5 rounded-md ${category.dotColor}`} />
                  {category.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>

          {/* Multi-Skill Filter (Parent Mode only) */}
          {mode === "parent" && (
            <div className="mt-2 border-t border-[var(--divider)] pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--ink-1)]">
                    <TargetIcon className="h-3.5 w-3.5 text-[var(--turf-ink)]" />
                    <span>Filter by Skills</span>
                  </span>
                  {selectedSkills.length > 0 && (
                    <Badge size="compact" tone="turf" className="font-bold">
                      {selectedSkills.length} selected
                    </Badge>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {selectedSkills.length > 1 && (
                    <RadioGroup
                      aria-label="Target skill matching"
                      value={skillMatchMode}
                      onChange={(value) => commands.setSkillMatchMode(value as "OR" | "AND")}
                      orientation="horizontal"
                      className="inline-flex gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-1"
                    >
                      <Radio
                        value="OR"
                        className="flex min-h-9 cursor-pointer items-center rounded-lg px-2 text-[11px] font-semibold text-[var(--ink-2)] outline-none transition-colors data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-7"
                      >
                        ANY (OR)
                      </Radio>
                      <Radio
                        value="AND"
                        className="flex min-h-9 cursor-pointer items-center rounded-lg px-2 text-[11px] font-semibold text-[var(--ink-2)] outline-none transition-colors data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-7"
                      >
                        ALL (AND)
                      </Radio>
                    </RadioGroup>
                  )}

                  {selectedSkills.length > 0 && (
                    <button
                      type="button"
                      onClick={commands.clearSkills}
                      className="cursor-pointer text-[11px] font-semibold text-[var(--ink-2)] transition-colors hover:text-[var(--sakura-text)]"
                    >
                      Clear all
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={commands.toggleSkillPanel}
                    className="cursor-pointer rounded-lg p-1 text-[var(--ink-3)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-1)]"
                    aria-label={isSkillPanelOpen ? "Collapse skill panel" : "Expand skill panel"}
                  >
                    <ChevronDownIcon
                      className={`h-3.5 w-3.5 transform transition-transform ${isSkillPanelOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>
              </div>

              {isSkillPanelOpen && (
                <div className="mt-2 space-y-2">
                  <CardTargetSkillSearch
                    query={skillQuery}
                    results={searchedSkills as Parameters<typeof CardTargetSkillSearch>[0]["results"]}
                    selected={selectedSkills}
                    onQueryChange={commands.setSkillQuery}
                    onAdd={commands.addSkill}
                    onRemove={commands.removeSkill}
                  />
                </div>
              )}
            </div>
          )}
            </>
          )}
        </div>

        {/* Body: Track & Game Recs tab OR Virtualized Cards List */}
        {mode === "parent" && activeTab === "recommendations" ? (
          <div className="relative flex-1 overflow-y-auto overscroll-contain">
            <AceComplementFinder
              embedded
              onPickCard={(card) => commands.pickCard(card)}
            />
          </div>
        ) : (
        <div
          onScroll={(e) => {
            if (!hasMoreCards) return;
            const el = e.currentTarget;
            if (el.scrollTop + el.clientHeight >= el.scrollHeight - 400) {
              setVisibleCount((prev) => Math.min(filteredCards.length, prev + VISIBLE_CARDS_STEP));
            }
          }}
          className="relative flex-1 overflow-y-auto overscroll-contain divide-y divide-[var(--divider)]"
        >
          {(!cards || (sort === "recommended" && !recommendationsMap)) ? null : filteredCards.length === 0 ? (
            <p className="p-4 text-[13px] text-[var(--ink-3)]">{query ? "No matches found." : "No cards."}</p>
          ) : (
            <>
            <ul className="divide-y divide-[var(--divider)]">
              {visibleCards.map((c) => {
                const isInMain = mainCardIdSet.has(c.id);
                const isInParent = parentCardIdSet.has(c.id);

                const cardTargetSkills = parentCardTargetSkillsMap.get(c.id) ?? [];
                const displaySkills = selectedEffects.length > 0
                  ? cardTargetSkills.filter((s) => s.categories.some((cat) => selectedEffects.includes(cat)))
                  : cardTargetSkills;
                const targetSkillsCount = displaySkills.length;

                const isTraineeBlocked = mode === "main" && isTraineeCard(c, targetChara);
                const occupantIds = occupiedCharMap.get(cardCharacterKey(c));
                const isCharConflict = Boolean(occupantIds && !occupantIds.has(c.id));
                const isDisabled = isTraineeBlocked || isCharConflict;
                const targetSkillsTitle = displaySkills
                  .map(
                    (s) =>
                      `• ${s.nameEn}${
                        s.eventMeta
                          ? ` (${s.eventMeta.eventNameEn || s.eventMeta.eventNameJp}${s.eventMeta.choiceIndex ? ` - Choice ${s.eventMeta.choiceIndex}` : ""})`
                          : ` (Hint)`
                      }`,
                  )
                  .join("\n");
                const showTargetSkills = mode === "parent" && targetSkillsCount > 0;
                const matchedInfo = cardMatchedSelectedSkillsMap.get(c.id);
                const hasMatchedSkills = Boolean(mode === "parent" && selectedSkills.length > 0 && matchedInfo && matchedInfo.count > 0);
                const lb = getLimitBreak(c.id);

                return (
                  <li
                    key={c.id}
                    className={`flex items-center gap-2 px-3 py-2.5 transition-colors sm:px-3.5 ${
                      isTraineeBlocked
                        ? "border-l-2 border-[var(--danger-fill)] bg-[var(--danger-soft)]/50 opacity-65"
                        : isCharConflict
                        ? "opacity-60"
                        : "hover:bg-[var(--bg-raised)]"
                    }`}
                  >
                    {/* Single primary row action button (fixes 4-button/row tab stops) */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isDisabled) return;
                        commands.pickCard(c);
                      }}
                      disabled={isDisabled}
                      aria-label={
                        isTraineeBlocked
                          ? `Cannot select Trainee card ${cardLabel(c)}`
                          : isCharConflict
                          ? `${cardLabel(c)} unavailable: this uma is already equipped on another card`
                          : `Select ${cardLabel(c)}`
                      }
                      className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] ${
                        isDisabled ? "cursor-not-allowed" : "cursor-pointer"
                      }`}
                    >
                      <img
                        src={c.portraitUrl || c.imgUrl}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-lg object-contain"
                        loading="lazy"
                      />

                      <div className="min-w-0 flex-1">
                        {/* Row 1: Rarity + Name + Badges | Matched + Target Skills + Same Uma + Ownership + Type Icon */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                RARITY_META[c.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"
                              }`}
                            >
                              {RARITY_META[c.rarity]?.label ?? "R"}
                            </span>
                            <span className="truncate text-[13px] font-semibold text-[var(--ink-1)]">
                              {cardLabel(c)}
                            </span>
                            {isTraineeBlocked && (
                              <span className="shrink-0 rounded-md border border-[var(--danger-line)] bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--danger-dark)] dark:text-[var(--danger-ink)]">
                                Trainee Card (Prohibited)
                              </span>
                            )}
                            {isInMain && (
                              <span className="shrink-0 rounded-md border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--gold-dark)]">
                                In Main
                              </span>
                            )}
                            {isInParent && (
                              <span className="shrink-0 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-2)]">
                                Equipped
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {hasMatchedSkills && (
                              <span
                                className="hidden shrink-0 items-center gap-1 rounded-md bg-[var(--turf-fill)] px-1.5 py-0.5 text-[11px] font-bold text-white shadow-2xs sm:inline-flex"
                                title={matchedInfo?.matchedSkills.map((s) => `• ${s.nameEn || s.nameJp}`).join("\n")}
                              >
                                <CheckIcon className="h-3 w-3" />
                                <span>{matchedInfo!.count}/{selectedSkills.length} Skills</span>
                              </span>
                            )}
                            {showTargetSkills && (
                              <span
                                className="hidden rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--turf-ink)] sm:inline-flex"
                                title={targetSkillsTitle}
                              >
                                +{targetSkillsCount} target skill{targetSkillsCount > 1 ? "s" : ""}
                              </span>
                            )}
                            {isCharConflict && (
                              <span
                                className="hidden shrink-0 rounded-md border border-[var(--line-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-2)] sm:inline-flex"
                                title="This uma is already equipped on another card in your decks — two different cards of the same uma cannot be active at once."
                              >
                                Same Uma
                              </span>
                            )}
                            <OwnershipChip limitBreak={lb} />
                            <span
                              className="inline-flex items-center gap-1 text-xs text-[var(--ink-2)] capitalize"
                              title={`${formatCardType(c.type)} type`}
                            >
                              <CardTypeIcon type={c.type} className="h-4 w-4 object-contain" />
                            </span>
                          </div>
                        </div>

                        {/* Mobile-only line */}
                        {(hasMatchedSkills || showTargetSkills || isCharConflict) && (
                          <div className="mt-1.5 flex items-center gap-1.5 sm:hidden">
                            {hasMatchedSkills && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--turf-fill)] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                                <CheckIcon className="h-2.5 w-2.5" />
                                <span>{matchedInfo!.count}/{selectedSkills.length} Skills</span>
                              </span>
                            )}
                            {showTargetSkills && (
                              <span
                                className="inline-flex rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--turf-ink)]"
                                title={targetSkillsTitle}
                              >
                                +{targetSkillsCount} target skill{targetSkillsCount > 1 ? "s" : ""}
                              </span>
                            )}
                            {isCharConflict && (
                              <span
                                className="inline-flex shrink-0 rounded-md border border-[var(--line-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-2)]"
                                title="This uma is already equipped on another card in your decks — two different cards of the same uma cannot be active at once."
                              >
                                Same Uma
                              </span>
                            )}
                          </div>
                        )}

                        {/* Matched skills pill row */}
                        {hasMatchedSkills && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {matchedInfo!.matchedSkills.map((s) => (
                              <span
                                key={s.id}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--turf-ink)]"
                              >
                                <SkillIcon iconId={s.iconId} name={s.nameEn} size={12} className="h-3 w-3 shrink-0 object-contain" />
                                <span className="max-w-[130px] truncate sm:max-w-[200px]">{s.nameEn || s.nameJp}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Row 2: Japanese descriptor | Release date */}
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span lang="ja" className="flex-1 truncate text-[11px] text-[var(--ink-3)]">
                            {c.nameJp}
                          </span>
                          {c.release && (
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                              Release: {c.release}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Sibling secondary action: Skills ↗ */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        commands.openInspect(c);
                      }}
                      className="min-h-8 shrink-0 self-start cursor-pointer rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-2)] transition-colors hover:border-[var(--turf)] hover:bg-[var(--turf-soft)] hover:text-[var(--turf-ink)]"
                      title="Quickly inspect all skills and events from this card"
                    >
                      Skills ↗
                    </button>
                  </li>
                );
              })}
            </ul>
            {hasMoreCards && (
              <div className="flex items-center justify-center py-3">
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onPress={() => setVisibleCount((prev) => Math.min(filteredCards.length, prev + VISIBLE_CARDS_STEP))}
                >
                  Show more ({filteredCards.length - visibleCount} remaining)
                </AppButton>
              </div>
            )}
            </>
          )}
          <CardPickerSkeleton
            active={!cards || (sort === "recommended" && !recommendationsMap)}
            mode={mode}
            label={!cards ? "Loading support cards" : "Ranking recommendations"}
          />
        </div>
        )}
      </AppDialog>

      {/* Quick Card Skills Sheet Modal */}
      {inspectCard && (
        <CardSkillsSheet
          card={inspectCard}
          isOpen={Boolean(inspectCard)}
          onClose={commands.closeInspect}
          mode={mode}
          onPick={(picked) => {
            commands.closeInspect();
            commands.pickCard(picked);
          }}
        />
      )}
    </>
  );
}
