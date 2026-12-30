"use client";

// The 6-slot support-card deck. Each slot opens a popover (CardPickerPopover)
// that lists ALL cards with search + sort; picking fills the slot.
// Supports mode="main" (default) and mode="parent" (for Parent Deck farming).

import { useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { MobileSheet } from "@/app/common/ui/controls/mobile-sheet";
import { AlertCircleIcon, ZapIcon } from "@/app/common/ui/primitives/icons";
import type { CardIndexEntry, CardSkills, CharacterIndexEntry } from "@/lib/api";
import type { DeckSlotSize } from "@/lib/deck/slot-size-pref";
import { DECK_SIZE } from "@/lib/deck/constants";
import CardPickerPopover from "@/features/deck/pickers/card-picker-popover";
import { RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import CardChainSelector from "@/features/deck/components/card-chain-selector";
import CardSkillsSheet from "@/features/deck/components/card-skills-sheet";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import { CardArtImage } from "@/app/common/ui/cards/card-art-image";
import { findCharConflict, isTraineeCard } from "@/lib/deck/card-constraints";
import { isNonInheritableSkill } from "@/lib/skills/rarity";
import { deckSlotTransitionName } from "@/app/common/motion/view-transition";
import { useDeckPickerViewModel } from "@/features/deck/view-models/use-deck-picker-view-model";

function cardLabel(card: CardIndexEntry) {
  return card.nameEn || card.nameJp;
}

const SLOT_SIZE_OPTIONS: readonly { value: DeckSlotSize; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "large", label: "Large" },
];

/** Compact / Large segmented control; the choice is shared by Main and Parent Deck. */
function SlotSizeToggle({ value, onChange }: { value: DeckSlotSize; onChange: (size: DeckSlotSize) => void }) {
  return (
    <div
      role="group"
      aria-label="Card size"
      className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1"
    >
      {SLOT_SIZE_OPTIONS.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs transition-colors duration-150 md:min-h-7 ${
              active
                ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                : "font-medium text-[var(--ink-2)] hover:text-[var(--ink-1)]"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Marks the deck's borrowed card; rentals are always MLB (lib/deck/rental.ts). */
function RentalBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`rounded-md border border-black/15 bg-[var(--gold)] px-1.5 py-0.5 text-[9px] font-bold text-[#2E1F08] shadow-xs ${className}`}
      title="Rental slot: borrowed from another player, always MLB"
    >
      Rental · MLB
    </span>
  );
}

interface CompactSlotGridProps {
  isParent: boolean;
  rentalSlot: number | null;
  activeSlots: readonly (CardIndexEntry | null)[];
  /** The slots used for same-uma conflict checks (the deck being edited). */
  deckSlots: readonly (CardIndexEntry | null)[];
  targetChara: CharacterIndexEntry | null;
  mainCardIdSet: ReadonlySet<number>;
  onOpenCard: (slotIndex: number) => void;
  onPickSlot: (slotIndex: number) => void;
}

/**
 * One row of six face-cropped tiles on desktop (3×2 on phones). Selecting a
 * filled tile opens the slot sheet (event choices, inspect, replace, remove).
 */
function CompactSlotGrid({ isParent, rentalSlot, activeSlots, deckSlots, targetChara, mainCardIdSet, onOpenCard, onPickSlot }: CompactSlotGridProps) {
  const filled = activeSlots.filter(Boolean).length;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-6" aria-label={isParent ? "Parent support deck" : "Main support deck"}>
        {Array.from({ length: DECK_SIZE }, (_, index) => {
          const card = activeSlots[index];
          const traineeConflict = Boolean(card && !isParent && isTraineeCard(card, targetChara));
          const charConflict = card ? findCharConflict(deckSlots as CardIndexEntry[], index, card) : null;
          const inMain = Boolean(isParent && card && mainCardIdSet.has(card.id));
          const isRental = rentalSlot === index;
          const border = traineeConflict
            ? "border-[var(--danger-fill)] ring-2 ring-[var(--danger)]/30"
            : charConflict
              ? "border-[var(--gold)] ring-2 ring-[var(--gold)]/30"
              : card
                ? "border-[var(--line)] hover:border-[var(--sakura)] hover:shadow-[var(--card-shadow-hover)]"
                : "border-dashed border-[var(--line-strong)] hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)]";
          return (
            <button
              key={index}
              type="button"
              aria-label={card ? `Edit slot ${index + 1}: ${cardLabel(card)}` : `Pick Slot ${index + 1}`}
              onClick={() => (card ? onOpenCard(index) : onPickSlot(index))}
              style={{ viewTransitionName: deckSlotTransitionName(index) }}
              className={`group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border bg-[var(--bg-panel)] text-left shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow,transform] duration-150 active:scale-[0.98] ${border}`}
            >
              {card ? (
                <>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-subtle)]">
                    <CardArtImage src={card.imgUrl} fallbackSrc={card.portraitUrl} alt="" loading="lazy" className="block h-full w-full select-none object-cover object-top" />
                    <span className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${RARITY_META[card.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"}`}>
                      {RARITY_META[card.rarity]?.label ?? "R"}
                    </span>
                    <CardTypeIcon type={card.type} className="absolute right-1.5 top-1.5 h-5 w-5 flex-none object-contain" />
                    {inMain && !traineeConflict && !charConflict && (
                      <span className="absolute bottom-1.5 right-1.5 rounded-md border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--gold-dark)] shadow-xs">
                        In Main
                      </span>
                    )}
                    {isRental && !traineeConflict && !charConflict && <RentalBadge className="absolute bottom-1.5 left-1.5" />}
                    {traineeConflict && (
                      <span className="absolute inset-x-0 bottom-0 bg-[var(--danger-fill)] px-1 py-0.5 text-center text-[10px] font-semibold text-white" title="The trainee's own card cannot be used in the Main Deck.">
                        Trainee card
                      </span>
                    )}
                    {!traineeConflict && charConflict && (
                      <span
                        className="absolute inset-x-0 bottom-0 bg-[var(--gold)] px-1 py-0.5 text-center text-[10px] font-semibold text-[#2E1F08]"
                        title={`Same uma as "${charConflict.nameEn || charConflict.nameJp}" — two different cards of one uma cannot be active at once.`}
                      >
                        Same uma twice
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 px-2.5 py-1.5">
                    <p className="truncate text-xs font-semibold text-[var(--ink-1)]">{cardLabel(card)}</p>
                    <p lang="ja" className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">{card.nameJp}</p>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex aspect-[4/3] w-full items-center justify-center text-[var(--ink-3)] transition-colors group-hover:text-[var(--sakura-text)]">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-dashed border-current text-lg font-light">+</span>
                  </span>
                  <span className="min-w-0 px-2.5 py-1.5">
                    <span className="block truncate text-xs font-semibold text-[var(--ink-2)]">Slot {index + 1}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]">{isRental ? "Rental · any card, MLB" : "Empty"}</span>
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[var(--ink-2)]">{filled} of 6 cards · Select a card for event choices and skills</p>
    </div>
  );
}

export interface DeckPickerProps {
  mode?: "main" | "parent";
}

/** Skill count on a slot; matches the rows CardSkillsSheet lists in the same mode. */
function countListedSkills(cardSkills: CardSkills | null | undefined, mode: "main" | "parent"): number {
  const all = [...(cardSkills?.hintSkills ?? []), ...(cardSkills?.eventSkills ?? [])];
  return mode === "parent" ? all.filter((s) => !isNonInheritableSkill(s)).length : all.length;
}

export default function DeckPicker({ mode = "main" }: DeckPickerProps) {
  const { state, commands } = useDeckPickerViewModel(mode);
  const [pickerTab, setPickerTab] = useState<"cards" | "recommendations">("cards");
  const {
    isParent,
    activeSlots,
    openSlot,
    mobileSlot,
    mobileCard,
    inspectCard,
    targetChara,
    hasMainDeck,
    hasParentDeck,
    mainCardIdSet,
    skillsByCard,
    parentSlots,
    mainSlots,
    slotSize,
    rentalSlot,
  } = state;

  return (
    <section className="flex flex-col gap-4">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink-1)]">
            {isParent ? "Parent Support Deck" : "Support Deck"}
          </h2>
          <p className="text-sm text-[var(--ink-2)]">
            {isParent
              ? "Pick 6 cards to farm parent inheritance skills that your Main Deck does not have."
              : "Pick 6 support cards. The skills they grant become your active deck pool."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlotSizeToggle value={slotSize} onChange={commands.setSlotSize} />
          {isParent && (
            <AppButton
              type="button"
              variant="secondary"
              onPress={() => {
                setPickerTab("recommendations");
                const firstEmpty = activeSlots.findIndex((c) => c === null);
                commands.openSlotPicker(firstEmpty >= 0 ? firstEmpty : 0);
              }}
              className="border-[var(--turf-line)] text-[var(--turf-ink)] hover:border-[var(--turf)] hover:bg-[var(--turf-soft)]"
              title="Browse track-active and game-recommended skills & cards"
            >
              <ZapIcon className="h-3.5 w-3.5" />
              <span>Track &amp; Game Recs</span>
            </AppButton>
          )}
          {isParent && hasMainDeck && (
            <AppButton
              type="button"
              variant="secondary"
              onPress={commands.copyMainToParent}
              title="Copy the 6 cards from your Main Deck into the Parent Deck"
            >
              Copy from Main
            </AppButton>
          )}
          {isParent && hasParentDeck && (
            <AppButton
              type="button"
              variant="secondary"
              onPress={commands.clearParent}
              className="text-[var(--ink-2)] hover:border-[var(--danger-line)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:hover:text-[var(--danger-ink)]"
            >
              Clear Parent Deck
            </AppButton>
          )}
        </div>
      </div>

      {slotSize === "compact" ? (
        <CompactSlotGrid
          isParent={isParent}
          rentalSlot={rentalSlot}
          activeSlots={activeSlots}
          deckSlots={isParent ? parentSlots : mainSlots}
          targetChara={targetChara}
          mainCardIdSet={mainCardIdSet}
          onOpenCard={commands.openMobileSlot}
          onPickSlot={(slot) => {
            setPickerTab("cards");
            commands.openSlotPicker(slot);
          }}
        />
      ) : (
      <>
      <div className="grid grid-cols-3 gap-2 lg:hidden" aria-label={isParent ? "Parent support deck" : "Main support deck"}>
        {Array.from({ length: DECK_SIZE }, (_, index) => {
          const card = activeSlots[index];
          const conflict = card && (findCharConflict(activeSlots as CardIndexEntry[], index, card) || (!isParent && isTraineeCard(card, targetChara)));
          return (
            <button
              key={index}
              type="button"
              aria-label={card ? `Edit slot ${index + 1}: ${cardLabel(card)}` : `Pick Slot ${index + 1}`}
              onClick={() => {
                if (card) commands.openMobileSlot(index);
                else {
                  setPickerTab("cards");
                  commands.openSlotPicker(index);
                }
              }}
              style={{ viewTransitionName: deckSlotTransitionName(index) }}
              className={`relative flex min-h-32 min-w-0 flex-col overflow-hidden rounded-xl border bg-[var(--bg-panel)] text-left shadow-[var(--card-shadow)] transition-colors duration-150 ${
                conflict ? "border-[var(--danger-fill)] ring-1 ring-[var(--danger)]/30" : "border-[var(--line)] hover:border-[var(--sakura)]"
              }`}
            >
              {card ? (
                <>
                  <div className="relative w-full overflow-hidden bg-[var(--bg-subtle)]">
                    <CardArtImage src={card.imgUrl} fallbackSrc={card.portraitUrl} alt="" className="block h-auto w-full object-contain" />
                    <span className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${RARITY_META[card.rarity]?.chip}`}>{RARITY_META[card.rarity]?.label}</span>
                    <CardTypeIcon type={card.type} className="absolute right-1.5 top-1.5 h-5 w-5 object-contain" />
                    {rentalSlot === index && !conflict && <RentalBadge className="absolute bottom-1.5 left-1.5" />}
                    {conflict && <span className="absolute inset-x-0 bottom-0 bg-[var(--danger-fill)] px-1 py-0.5 text-center text-[10px] font-semibold text-white">Card conflict</span>}
                  </div>
                  <div className="w-full min-w-0 p-2">
                    <p className="truncate text-xs font-semibold text-[var(--ink-1)]">{cardLabel(card)}</p>
                    <p lang="ja" className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">{card.nameJp}</p>
                  </div>
                </>
              ) : (
                <span className="flex flex-1 flex-col items-center justify-center gap-2 self-stretch px-2 py-5 text-[var(--ink-3)]">
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-dashed border-[var(--line-strong)] text-xl">+</span>
                  <span className="text-xs text-[var(--ink-2)]">{rentalSlot === index ? "Rental slot" : `Slot ${index + 1}`}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="-mt-2 text-xs text-[var(--ink-2)] lg:hidden">{activeSlots.filter(Boolean).length} of 6 cards · Tap a card for choices and skills</p>

      {/* 6-Slot Grid */}
      <div className="hidden lg:grid grid-cols-2 min-[1100px]:grid-cols-[repeat(3,208px)] justify-center justify-items-center gap-2 sm:gap-3.5 max-w-[440px] min-[1100px]:max-w-none mx-auto">
        {Array.from({ length: DECK_SIZE }, (_, i) => i).map((slotIndex) => {
          const card = activeSlots[slotIndex];
          const isInMain = isParent && card && mainCardIdSet.has(card.id);
          const isTraineeConflict = Boolean(!isParent && card && isTraineeCard(card, targetChara));
          const charConflict = card
            ? findCharConflict((isParent ? parentSlots : mainSlots) as CardIndexEntry[], slotIndex, card)
            : null;

          return (
            <div
              key={slotIndex}
              style={{ viewTransitionName: deckSlotTransitionName(slotIndex) }}
              className={`group relative flex w-full max-w-[208px] flex-col overflow-hidden rounded-xl bg-[var(--bg-panel)] shadow-[var(--card-shadow)] transition-[border-color,box-shadow] duration-150 ${
                isTraineeConflict
                  ? "border-2 border-[var(--danger-fill)] ring-2 ring-[var(--danger)]/30"
                  : charConflict
                  ? "border-2 border-[var(--gold)] ring-2 ring-[var(--gold)]/30"
                  : "border border-[var(--line)] hover:border-[var(--sakura)] hover:shadow-[var(--card-shadow-hover)]"
              }`}
            >
              {card ? (
                <div className="flex flex-1 flex-col p-0">
                  {/* Edge-to-Edge Artwork (zero gaps left & right, natural aspect ratio) */}
                  <div className="relative w-full overflow-hidden rounded-t-xl bg-[var(--bg-subtle)]">
                    {isTraineeConflict && (
                      <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-center gap-1 bg-[var(--danger-fill)] text-white text-[10px] font-bold text-center py-0.5 shadow-xs">
                        <AlertCircleIcon className="h-3 w-3 shrink-0" />
                        <span>Trainee card prohibited</span>
                      </div>
                    )}
                    {charConflict && (
                      <div
                        className="absolute top-0 inset-x-0 z-30 flex items-center justify-center gap-1 bg-[var(--gold)] text-[#2E1F08] text-[10px] font-bold text-center py-0.5 shadow-xs"
                        title={`Same uma as "${charConflict.nameEn || charConflict.nameJp}" — two different cards of one uma cannot be active at once.`}
                      >
                        <AlertCircleIcon className="h-3 w-3 shrink-0" />
                        <span>Same uma equipped twice</span>
                      </div>
                    )}
                    <CardArtImage
                      src={card.imgUrl}
                      fallbackSrc={card.portraitUrl}
                      alt={cardLabel(card)}
                      className="w-full h-auto block object-contain select-none"
                      loading="lazy"
                    />
                    {isInMain && (
                      <span className="absolute top-2 right-2 z-20 rounded-md border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-2 py-0.5 text-[9px] font-bold text-[var(--gold-dark)] shadow-xs">
                        In Main
                      </span>
                    )}
                    {rentalSlot === slotIndex && <RentalBadge className="absolute bottom-2 left-2 z-20" />}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-2 sm:p-3 gap-2 sm:gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${RARITY_META[card.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"}`}>
                          {RARITY_META[card.rarity]?.label ?? "R"}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate text-[11px] text-[var(--ink-3)] capitalize">
                          <CardTypeIcon type={card.type} className="h-3.5 w-3.5 object-contain flex-none" />
                          <span>{formatCardType(card.type)}</span>
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-semibold text-[var(--ink-1)]" title={cardLabel(card)}>
                        {cardLabel(card)}
                      </p>
                      <p lang="ja" className="truncate text-[11px] text-[var(--ink-3)]">{card.nameJp}</p>
                    </div>

                    {/* Compacted Chain Picker + Picked Chain Skills (or SR/R fallback) */}
                    <CardChainSelector card={card} mode={mode} />

                    <div className="flex items-center justify-between pt-1.5 border-t border-[var(--divider)]">
                      <button
                        type="button"
                        onClick={() => commands.inspectCard(card)}
                        className="text-[11px] font-semibold text-[var(--turf-ink)] hover:underline cursor-pointer"
                        title="Click to view and inspect all skills from this card"
                      >
                        {skillsByCard[card.id]
                          ? `${countListedSkills(skillsByCard[card.id], mode)} skills ↗`
                          : "Inspect skills ↗"}
                      </button>
                      <span className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-pressed={rentalSlot === slotIndex}
                          className={`text-[11px] font-medium cursor-pointer transition-colors ${
                            rentalSlot === slotIndex
                              ? "text-[var(--gold-dark)] font-semibold"
                              : "text-[var(--ink-3)] hover:text-[var(--gold-dark)]"
                          }`}
                          onClick={() => commands.toggleRental(slotIndex)}
                          title={rentalSlot === slotIndex ? "Stop treating this card as the borrowed rental" : "Treat this card as the borrowed rental (always MLB)"}
                        >
                          {rentalSlot === slotIndex ? "unmark rental" : "rental"}
                        </button>
                        <button
                          type="button"
                          className="text-[11px] font-medium text-[var(--ink-3)] hover:text-[var(--danger-text)] cursor-pointer transition-colors"
                          onClick={() => commands.removeCard(slotIndex)}
                        >
                          remove
                        </button>
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 min-h-[260px] sm:min-h-[330px] items-center justify-center p-2 sm:p-3">
                  <div className="relative w-full">
                    <button
                      type="button"
                      className="flex w-full flex-col items-center justify-center gap-2 sm:gap-2.5 rounded-xl border border-dashed border-[var(--line-strong)] p-3.5 sm:p-5 text-[var(--ink-3)] hover:border-[var(--sakura)] hover:text-[var(--sakura-text)] hover:bg-[var(--sakura-soft)]/50 cursor-pointer transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98]"
                      onClick={() => {
                        setPickerTab("cards");
                        commands.openSlotPicker(slotIndex);
                      }}
                    >
                      <span className="grid h-8 w-8 sm:h-10 sm:w-10 place-items-center rounded-lg border border-dashed border-current text-base sm:text-xl font-light">
                        +
                      </span>
                      <span className="text-[10px] sm:text-xs font-semibold">Pick Slot {slotIndex + 1}</span>
                      {rentalSlot === slotIndex && <span className="text-[10px] font-semibold text-[var(--gold-dark)]">Rental · any card, MLB</span>}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      </>
      )}

      <MobileSheet open={mobileSlot !== null && Boolean(mobileCard)} onClose={commands.closeMobileSlot} title={mobileCard ? cardLabel(mobileCard) : "Support card"}>
        {mobileCard && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img src={mobileCard.portraitUrl} alt="" className="h-16 w-16 rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover" />
              <div className="min-w-0">
                <p className="font-semibold text-[var(--ink-1)]">{cardLabel(mobileCard)}</p>
                <p lang="ja" className="mt-0.5 text-xs text-[var(--ink-3)]">{mobileCard.nameJp}</p>
                <p className="mt-1 text-xs text-[var(--ink-2)]">{RARITY_META[mobileCard.rarity]?.label} · {formatCardType(mobileCard.type)}</p>
              </div>
            </div>
            <div className="border-t border-[var(--divider)] pt-4">
              <p className="mb-3 text-sm font-semibold text-[var(--ink-1)]">Event choices</p>
              <CardChainSelector card={mobileCard} mode={mode} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <AppButton
                type="button"
                variant="secondary"
                size="md"
                onPress={commands.inspectCard ? () => { commands.inspectCard(mobileCard); commands.closeMobileSlot(); } : undefined}
              >
                Inspect skills
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="md"
                onPress={commands.replaceFromMobile}
              >
                Replace card
              </AppButton>
            </div>
            <AppButton
              type="button"
              variant="secondary"
              size="md"
              aria-pressed={rentalSlot === mobileSlot}
              className="w-full"
              onPress={() => { if (mobileSlot !== null) commands.toggleRental(mobileSlot); }}
            >
              {rentalSlot === mobileSlot ? "Unmark rental" : "Mark as rental (borrowed, MLB)"}
            </AppButton>
            <AppButton
              type="button"
              variant="quiet"
              size="md"
              className="w-full text-[var(--danger-text)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:hover:text-[var(--danger-ink)]"
              onPress={commands.removeFromMobile}
            >
              Remove from deck
            </AppButton>
          </div>
        )}
      </MobileSheet>

      {/* Support Card Picker Modal */}
      {openSlot !== null && (
        <CardPickerPopover
          mode={mode}
          slotIndex={openSlot}
          initialAsRental={openSlot === rentalSlot}
          initialTab={pickerTab}
          onPick={commands.pickCard}
          onClose={() => {
            setPickerTab("cards");
            commands.closeSlotPicker();
          }}
        />
      )}

      {/* Expanded Card Skills Sheet */}
      {inspectCard && (
        <CardSkillsSheet
          card={inspectCard}
          isOpen={Boolean(inspectCard)}
          onClose={commands.closeInspect}
          mode={mode}
        />
      )}
    </section>
  );
}
