"use client";

import { CollectionDetailSurface } from "./collection-detail-surface";
import { Link as AriaLink } from "react-aria-components/Link";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";


import React, { useEffect, useState } from "react";
import {
  type CardIndexEntry,
  type CardSkills,
  type SkillSummary,
  type SupportCardEffectsBlob,
  api,
} from "@/lib/api";
import { useDeck } from "@/features/deck/state";
import { findCharConflict } from "@/lib/deck/card-constraints";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import {
  evaluateSkillActivation,
  runningStyleToNum,
} from "@/lib/parenting/skill-evaluator";
import { getPvpRaceParameters, isSkillBanned } from "@/lib/pvp/events";
import { getSkillRarityStyle, RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import { Badge } from "@/app/common/ui/primitives/badge";
import EventChainAttribution from "@/app/common/ui/skills/provenance/event-chain-attribution";
import { ChainArrowIcon } from "@/app/common/ui/skills/provenance/chain-arrow-icon";
import {
  AlertTriangleIcon,
  ChevronLeftIcon,
  CheckIcon,
  SparklesIcon,
  TrophyIcon,
  XIcon,
} from "@/app/common/ui/primitives/icons";

interface SupportCardDetailSheetProps {
  card: CardIndexEntry | null;
  isOpen: boolean;
  onClose: () => void;
  limitBreak: number | undefined;
  onSetLimitBreak: (cardId: number, lb: number) => void;
  onRemoveCard: (cardId: number) => void;
  /** Render inside the canonical /supports/:id route rather than a modal. */
  page?: boolean;
  backHref?: string;
}

const LB_LABELS = ["0 LB", "1 LB", "2 LB", "3 LB", "MLB"] as const;

export function SupportCardDetailSheet({
  card,
  isOpen,
  onClose,
  limitBreak,
  onSetLimitBreak,
  onRemoveCard,
  page = false,
  backHref = "/supports",
}: SupportCardDetailSheetProps) {
  const {
    course,
    runningStyle,
    activePvpEvent,
    activeRaceParameters,
    trackDetail,
    mainSlots,
    setMainCard,
    parentSlots,
    setParentCard,
  } = useDeck();
  const raceParams = activeRaceParameters;

  const [loadedSkills, setLoadedSkills] = useState<CardSkills | null>(null);
  const [cardEffectsBlob, setCardEffectsBlob] = useState<SupportCardEffectsBlob | null>(null);
  const [loading, setLoading] = useState(false);
  const [deckNotice, setDeckNotice] = useState<string | null>(null);

  const isOwned = limitBreak !== undefined;
  const currentLb = limitBreak !== undefined ? limitBreak : 4; // Default to MLB for preview

  useEffect(() => {
    setDeckNotice(null);
  }, [card?.id]);

  // Fetch card skills & support effects
  useEffect(() => {
    if (!isOpen || !card) return;

    let mounted = true;
    setLoading(true);

    Promise.all([
      api.cardSkills(card.id),
      api.cardSupportEffects(card.id),
    ])
      .then(([skills, effects]) => {
        if (!mounted) return;
        setLoadedSkills(skills);
        setCardEffectsBlob(effects || null);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load card details:", err);
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, card?.id]);




  if (!isOpen || !card) return null;

  const hintSkills = loadedSkills?.hintSkills || [];
  const baseEventSkills = loadedSkills?.eventSkills || [];
  const eventSkillById = new Map(baseEventSkills.map((skill) => [skill.id, skill]));
  const expandedEventSkills: SkillSummary[] = [];
  const occurrenceIds = new Set<number>();

  // Keep one row per event-choice occurrence. A skill can intentionally be
  // granted by several choices, so collapsing by skill id would hide valid
  // branches from the card detail view.
  for (const event of card.eventDetails ?? []) {
    for (const choice of event.choices) {
      for (const skillId of choice.skillIds) {
        const skill = eventSkillById.get(skillId);
        if (!skill) continue;
        occurrenceIds.add(skillId);
        expandedEventSkills.push({
          ...skill,
          eventMeta: {
            eventId: event.eventId,
            eventNameEn: event.nameEn,
            eventNameJp: event.nameJp,
            choiceIndex: choice.index,
            choiceTextEn: choice.textEn,
            choiceTextJp: choice.textJp,
            totalChoices: event.choices.length,
            eventType: event.eventType,
            chainStep: event.chainStep,
            statSummary: choice.statSummary,
          },
        });
      }
    }
  }

  const eventSkills = [
    ...expandedEventSkills,
    ...baseEventSkills.filter((skill) => !occurrenceIds.has(skill.id)),
  ];
  // The rows repeat a skill for each way the card grants it; the totals count it once.
  const grantedSkillIds = [...new Set([...hintSkills, ...eventSkills].map((s) => s.id))];

  function evaluateSkill(skillId: number) {
    if (!course) {
      return {
        activates: false,
        reason: "No track selected on Global Track Bar",
      };
    }
    return evaluateSkillActivation(skillId, course, runningStyle, raceParams);
  }

  const activatingSkillCount = grantedSkillIds.filter((id) => evaluateSkill(id).activates).length;

  function renderSkillRow(s: SkillSummary, source: "hint" | "event", showEventMeta = true) {
    const rStyle = getSkillRarityStyle(s.rarity);
    const isBanned = isSkillBanned(s.id, activePvpEvent);
    const evalResult = evaluateSkill(s.id);
    const activates = evalResult.activates;

    return (
      <div
        key={`${s.id}-${source}`}
        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${rStyle.bgClass ?? "bg-[var(--bg-panel)]"} hover:brightness-[0.98] dark:hover:brightness-110`}
      >
        <div className="min-w-0 flex-1">
          <SkillHoverCard
            skillId={s.id}
            fallbackSkill={s}
            cardName={card?.nameEn || ""}
            cardId={card?.id}
            isParentMode={false}
            className="group inline-flex min-w-0 cursor-pointer items-center gap-2.5"
          >
            {/* 1. Vertically centered icon */}
            <SkillIcon
              iconId={s.iconId}
              name={s.nameEn}
              className="h-7 w-7 flex-none shrink-0 object-contain drop-shadow-2xs"
            />

            {/* 2. Stacked Bilingual Text Container */}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {isBanned && (
                  <Badge size="compact" tone="sakura" emphasis="solid" className="font-bold">
                    Banned
                  </Badge>
                )}
                <span
                  className={`text-sm font-semibold leading-snug text-[var(--ink-1)] transition-colors group-hover:text-[var(--turf-ink)] ${
                    isBanned ? "line-through text-[var(--ink-3)]" : ""
                  }`}
                >
                  {s.nameEn}
                </span>
                <span className="text-[10px] text-[var(--ink-3)] opacity-60 transition-opacity group-hover:opacity-100">
                  ↗
                </span>
              </div>

              {s.nameJp && (
                <p
                  lang="ja"
                  className={`mt-0.5 text-xs font-normal leading-tight text-[var(--ink-3)] ${
                    isBanned ? "line-through" : ""
                  }`}
                >
                  {s.nameJp}
                </p>
              )}
            </div>
          </SkillHoverCard>

          {s.descEn && (
            <p className="mt-1 line-clamp-2 pl-9 text-[11px] leading-normal text-[var(--ink-2)]">
              {s.descEn}
            </p>
          )}

          {showEventMeta && s.eventMeta && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-9 text-[10px] text-[#5B3B8C] dark:text-[#D9C6F7]">
              <EventChainAttribution eventMeta={s.eventMeta} />
              {s.eventMeta.statSummary && (
                <span className="rounded-md bg-[#F2ECFA] px-1.5 py-0.5 font-semibold text-[#5B3B8C] dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7]">
                  {s.eventMeta.statSummary}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Course Activation Status Badge */}
        <div className="flex-none shrink-0">
          {course ? (
            activates ? (
              <Badge
                size="standard"
                tone="turf"
                icon={<CheckIcon className="h-3 w-3" />}
                className="font-semibold"
                title={evalResult.evalResult?.verdictSummary || "Fires on target course"}
              >
                Active
              </Badge>
            ) : (
              <Badge
                size="standard"
                tone="sakura"
                icon={<AlertTriangleIcon className="h-3 w-3" />}
                className="font-semibold"
                title={evalResult.reason || "Does not activate on target course"}
              >
                {evalResult.reason?.toLowerCase().includes("rank") ? "Rank Trap" : "No Fire"}
              </Badge>
            )
          ) : (
            <span className="text-[10px] italic text-[var(--ink-3)]">No track set</span>
          )}
        </div>
      </div>
    );
  }

  const chainGroups = new Map<
    string,
    { step: number; choice: number; choiceText: string; eventId: number; skills: SkillSummary[] }
  >();
  const standaloneEventSkills: SkillSummary[] = [];

  for (const skill of eventSkills) {
    const meta = skill.eventMeta;
    if (meta?.eventType === "chain" && meta.chainStep) {
      const key = `${meta.eventId}:${meta.choiceIndex}`;
      const existing = chainGroups.get(key);
      if (existing) {
        // A malformed/duplicated skill id can occur more than once in one
        // choice. Keep one row within that branch, while preserving the same
        // skill when it is offered by a different choice.
        if (!existing.skills.some((groupSkill) => groupSkill.id === skill.id)) {
          existing.skills.push(skill);
        }
      } else {
        chainGroups.set(key, {
          step: meta.chainStep,
          choice: meta.choiceIndex,
          choiceText: meta.choiceTextEn || meta.choiceTextJp,
          eventId: meta.eventId,
          skills: [skill],
        });
      }
    } else {
      standaloneEventSkills.push(skill);
    }
  }

  const orderedChainGroups = [...chainGroups.values()].sort(
    (a, b) => a.step - b.step || a.choice - b.choice || a.eventId - b.eventId,
  );

  return (
    <CollectionDetailSurface
      page={page}
      isOpen={isOpen}
      onClose={onClose}
      title={card.charName || card.nameEn}
      ariaLabel={card.charName || card.nameEn}
      header={
        <div className="shrink-0 flex-none bg-[var(--bg-panel)]">
          {/* Solid Turf Hero Header */}
          <div className="relative border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] px-4 pb-5 pt-4 text-[var(--topbar-ink)] sm:px-6">
            {!page && (
              <div className="absolute right-3 top-3 z-20 sm:right-4 sm:top-4">
                <AppButton
                  variant="quiet"
                  onPress={onClose}
                  className="cursor-pointer rounded-lg border border-[var(--topbar-ink)]/20 bg-black/20 p-1.5 text-[var(--topbar-ink)] hover:bg-black/35 hover:text-[var(--topbar-ink)]"
                  iconOnly
                  aria-label="Close"
                >
                  <XIcon className="h-4 w-4" />
                </AppButton>
              </div>
            )}

            {/* Centered Large Card Art */}
            <div className="relative mx-auto flex aspect-[3/4] w-44 items-center justify-center overflow-hidden rounded-xl border border-[var(--topbar-ink)]/20 bg-black/20 shadow-[var(--float-shadow)] sm:w-48">
              <img
                src={card.imgUrl || card.portraitUrl}
                alt={card.nameEn}
                className="h-full w-full select-none object-cover"
                onError={(e) => {
                  if (card.portraitUrl && e.currentTarget.src !== card.portraitUrl) {
                    e.currentTarget.src = card.portraitUrl;
                  }
                }}
              />
            </div>

            {/* Rarity & Card Type Pill Row */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Badge
                size="compact"
                tone={card.rarity === 3 ? "gold" : card.rarity === 2 ? "sky" : "neutral"}
                emphasis="solid"
                className="font-bold"
              >
                {card.rarity === 3 ? "SSR" : card.rarity === 2 ? "SR" : "R"}
              </Badge>
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--topbar-wash)]/15 px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--topbar-ink)]">
                <CardTypeIcon type={card.type} className="h-3.5 w-3.5" />
                <span>{formatCardType(card.type)}</span>
              </span>
              {card.release && (
                <span className="font-mono text-[11px] tabular-nums text-[var(--topbar-ink)]/80">
                  • {card.release}
                </span>
              )}
            </div>

            {/* English Card Name */}
            <h3
              id="card-detail-title"
              className="mt-1.5 text-center text-xl font-bold leading-snug text-[var(--topbar-ink)] sm:text-2xl"
            >
              {card.charName || card.nameEn}
            </h3>

            {/* Subtitle / Japanese Name directly below */}
            {(card.titleEn || card.titleJa || card.nameJp) && (
              <p className="mt-0.5 text-center text-xs font-medium leading-tight text-[var(--topbar-accent)] sm:text-sm">
                {card.titleEn || card.titleJa || card.nameJp}
              </p>
            )}
          </div>

          {/* Limit Break Stepper + Ownership Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] bg-[var(--bg-panel)] px-4 py-3 text-xs sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--ink-2)]">Limit Break:</span>
              <div className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1">
                {[0, 1, 2, 3, 4].map((step) => (
                  <AppButton
                    key={step}
                    aria-pressed={isOwned && limitBreak === step}
                    variant="quiet"
                    onPress={() => onSetLimitBreak(card.id, step)}
                    title={`Set to ${step === 4 ? "MLB" : `${step} LB`}`}
                    className={`min-h-7 w-11 rounded-lg px-1 py-1 font-mono text-[10px] font-semibold tabular-nums md:min-h-7 ${
                      isOwned && limitBreak === step
                        ? step === 4
                          ? "border border-black/15 bg-[var(--gold)] text-[#2E1F08] font-bold shadow-[var(--btn-sheen)] hover:bg-[var(--gold-hover)]"
                          : "border border-black/15 bg-[var(--turf-fill)] text-white shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)]"
                        : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                    }`}
                  >
                    {LB_LABELS[step]}
                  </AppButton>
                ))}
              </div>
            </div>

            <div>
              {isOwned ? (
                <AppButton
                  variant="quiet"
                  onPress={() => onRemoveCard(card.id)}
                  className="text-[var(--danger-dark)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:text-[var(--danger-ink)]"
                >
                  <XIcon className="h-3.5 w-3.5" /> Remove from Owned
                </AppButton>
              ) : (
                <AppButton
                  variant="primary"
                  onPress={() => onSetLimitBreak(card.id, 4)}
                >
                  + Add to Owned (MLB)
                </AppButton>
              )}
            </div>
          </div>

          {/* Add to Deck Actions Row */}
          {(() => {
            const existingMainSlot = mainSlots.findIndex((s) => s?.id === card.id);
            const emptyMainSlot = mainSlots.findIndex((s) => s === null);
            const mainConflict = findCharConflict(
              mainSlots,
              emptyMainSlot >= 0 ? emptyMainSlot : -1,
              card,
            );
            const canAddMain = existingMainSlot === -1 && emptyMainSlot >= 0 && !mainConflict;

            const existingParentSlot = parentSlots.findIndex((s) => s?.id === card.id);
            const emptyParentSlot = parentSlots.findIndex((s) => s === null);
            const parentConflict = findCharConflict(
              parentSlots,
              emptyParentSlot >= 0 ? emptyParentSlot : -1,
              card,
            );
            const canAddParent = existingParentSlot === -1 && emptyParentSlot >= 0 && !parentConflict;

            return (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--divider)] bg-[var(--bg-raised)] px-4 py-2.5 text-xs sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  {existingMainSlot >= 0 ? (
                    <Badge size="standard" tone="turf" icon={<CheckIcon className="h-3 w-3" />} className="font-semibold">
                      In Main Deck (Slot {existingMainSlot + 1})
                    </Badge>
                  ) : (
                    <AppButton
                      variant="primary"
                      size="sm"
                      isDisabled={!canAddMain}
                      onPress={() => {
                        if (emptyMainSlot < 0 || mainConflict) return;
                        setMainCard(emptyMainSlot, card);
                        setDeckNotice(`Added to Main Deck (Slot ${emptyMainSlot + 1})`);
                      }}
                      title={
                        mainConflict
                          ? `Same Uma already in Main Deck (${mainConflict.charName || mainConflict.nameEn})`
                          : emptyMainSlot < 0
                            ? "Main Deck is full (6/6)"
                            : `Add to Main Deck Slot ${emptyMainSlot + 1}`
                      }
                    >
                      + Add to Deck
                    </AppButton>
                  )}

                  {existingParentSlot >= 0 ? (
                    <Badge size="standard" tone="sky" icon={<CheckIcon className="h-3 w-3" />} className="font-semibold">
                      In Parent Deck (Slot {existingParentSlot + 1})
                    </Badge>
                  ) : (
                    <AppButton
                      variant="secondary"
                      size="sm"
                      isDisabled={!canAddParent}
                      onPress={() => {
                        if (emptyParentSlot < 0 || parentConflict) return;
                        setParentCard(emptyParentSlot, card);
                        setDeckNotice(`Added to Parent Deck (Slot ${emptyParentSlot + 1})`);
                      }}
                      title={
                        parentConflict
                          ? `Same Uma already in Parent Deck (${parentConflict.charName || parentConflict.nameEn})`
                          : emptyParentSlot < 0
                            ? "Parent Deck is full (6/6)"
                            : `Add to Parent Deck Slot ${emptyParentSlot + 1}`
                      }
                    >
                      + Parent Deck
                    </AppButton>
                  )}

                  {deckNotice && (
                    <span role="status" className="text-[11px] font-semibold text-[var(--turf-ink)]">
                      {deckNotice}
                    </span>
                  )}
                  {existingMainSlot === -1 && !canAddMain && (
                    <span className="text-[11px] text-[var(--ink-3)]">
                      {mainConflict
                        ? `Same Uma already in Main Deck`
                        : "Main Deck full (6/6)"}
                    </span>
                  )}
                </div>

                <AriaLink
                  href={existingParentSlot >= 0 && existingMainSlot === -1 ? "/deck/parent" : "/deck"}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--turf-ink)] hover:underline"
                >
                  Open Deck →
                </AriaLink>
              </div>
            );
          })()}

          {/* Track Compatibility Bar */}
          <div className="flex items-center justify-between border-b border-[var(--divider)] bg-[var(--bg-subtle)] px-4 py-2 text-xs sm:px-6">
            <div className="flex min-w-0 items-center gap-1.5">
              <TrophyIcon className="h-3.5 w-3.5 flex-none text-[var(--gold-dark)] dark:text-[var(--gold)]" />
              <span className="truncate font-semibold text-[var(--ink-1)]">
                {course
                  ? `${trackDetail?.nameEn || "Target Course"} ${course.length}m`
                  : "Active Course: None"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--ink-2)]">
              <span>{activatingSkillCount}/{grantedSkillIds.length} Active</span>
            </div>
          </div>
        </div>
      }
    >
      {/* Continuous Scroll: Skills first, then Training Effects */}
      <div className="divide-y divide-[var(--divider)]">
        {/* Section 1: Skills & Track */}
        <div>
          {/* Event Skills Section */}
          {eventSkills.length > 0 && (
            <div>
              <div className="bg-[#F2ECFA] px-4 py-1.5 text-xs font-semibold text-[#5B3B8C] dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7]">
                Event Skills ({eventSkills.length})
              </div>
              {orderedChainGroups.map((group) => (
                <section key={`${group.eventId}:${group.choice}`}>
                  <div className="flex min-w-0 items-center gap-1.5 border-b border-[var(--divider)] bg-[var(--bg-raised)] px-4 py-2 text-[11px] text-[#5B3B8C] dark:text-[#D9C6F7]">
                    <span className="shrink-0 font-semibold">Chain {group.step}</span>
                    <ChainArrowIcon step={group.step} size="sm" className="text-[#5B3B8C] dark:text-[#D9C6F7]" />
                    <span className="shrink-0 font-semibold">Choice {group.choice}</span>
                    <span className="min-w-0 truncate opacity-80">{group.choiceText}</span>
                  </div>
                  <div className="ml-3 border-l-2 border-[#6C44A8]/35 pl-2">
                    {group.skills.map((skill) => renderSkillRow(skill, "event", false))}
                  </div>
                </section>
              ))}
              {standaloneEventSkills.map((s) => renderSkillRow(s, "event"))}
            </div>
          )}

          {/* Hint Skills Section */}
          {hintSkills.length > 0 && (
            <div>
              <div className="bg-[var(--turf-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--turf-ink)]">
                Hint Skills ({hintSkills.length})
              </div>
              {hintSkills.map((s) => renderSkillRow(s, "hint"))}
            </div>
          )}

          {loading && !loadedSkills && (
            <LoadingAnimation
              active={loading && !loadedSkills}
              label="Loading skills and effects..."
              size="md"
              fill={false}
              className="py-16"
            />
          )}
        </div>

        {/* Section 2: Training Effects (Support Effects) */}
        <div className="pt-1">
          <div className="flex items-center justify-between bg-[var(--gold-soft)] px-4 py-2 text-xs font-semibold text-[var(--gold-dark)]">
            <span>Training Effects ({cardEffectsBlob?.effects.length || 0})</span>
            <span className="text-[11px] font-normal text-[var(--ink-2)]">
              Active: <strong className="font-mono font-semibold text-[var(--gold-dark)]">{LB_LABELS[currentLb]}</strong>
            </span>
          </div>

          {/* Unique Effect Card: Left-accent stripe */}
          {cardEffectsBlob?.uniqueEffect && (
            <div className="border-l-4 border-[var(--gold)] bg-[var(--gold-soft)]/55 p-3.5 sm:px-4">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--gold-dark)]">
                <SparklesIcon className="h-3.5 w-3.5 text-[var(--gold-dark)]" />
                <span>Unique Effect (Lv {cardEffectsBlob.uniqueEffect.lv} Unlock)</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-1)]">
                {cardEffectsBlob.uniqueEffect.textEn || cardEffectsBlob.uniqueEffect.textJp}
              </p>
              {cardEffectsBlob.uniqueEffect.textJp && cardEffectsBlob.uniqueEffect.textEn !== cardEffectsBlob.uniqueEffect.textJp && (
                <p lang="ja" className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  {cardEffectsBlob.uniqueEffect.textJp}
                </p>
              )}
            </div>
          )}

          {/* Flat Effects Table */}
          {cardEffectsBlob?.effects && cardEffectsBlob.effects.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--bg-subtle)] text-[11px] text-[var(--ink-2)]">
                    <th className="px-3.5 py-2.5 font-semibold sm:px-4">Effect</th>
                    {LB_LABELS.map((label, idx) => (
                      <th
                        key={label}
                        className={`min-w-12 px-2 py-2 text-center font-mono font-semibold ${
                          idx === currentLb
                            ? "bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                            : ""
                        }`}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--divider)]">
                  {cardEffectsBlob.effects.map((eff) => (
                    <tr
                      key={eff.type}
                      className="transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <td className="px-3.5 py-2.5 sm:px-4">
                        <span className="block font-semibold leading-snug text-[var(--ink-1)]">
                          {eff.nameEn}
                        </span>
                        {eff.nameJp && (
                          <span lang="ja" className="block text-[11px] leading-tight text-[var(--ink-3)]">
                            {eff.nameJp}
                          </span>
                        )}
                      </td>
                      {eff.values.map((v, idx) => {
                        const isCurrent = idx === currentLb;
                        const isUnlocked = v > 0;
                        return (
                          <td
                            key={idx}
                            className={`px-2 py-2 text-center font-mono text-xs tabular-nums ${
                              isCurrent
                                ? "bg-[var(--gold-soft)]/70 font-bold text-[var(--gold-dark)]"
                                : isUnlocked
                                  ? "text-[var(--ink-1)]"
                                  : "text-[var(--ink-3)]/50"
                            }`}
                          >
                            {isUnlocked ? v : "-"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(!cardEffectsBlob || cardEffectsBlob.effects.length === 0) && !loading && (
            <p className="py-8 text-center text-xs text-[var(--ink-3)]">
              No training effects data available for this support card.
            </p>
          )}
        </div>
      </div>
    </CollectionDetailSurface>
  );
}
