"use client";

import { useEffect, useMemo, useState } from "react";
import type { CardIndexEntry, SkillDetail } from "@/lib/api";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";
import { evaluateSkillActivation } from "@/lib/parenting/skill-evaluator";
import { classifySkillEffects, type SkillEffectCategory } from "@/lib/skills/effects";
import { findDuplicateRecommendedCardSkillIds, hideDuplicateRecommendedCardSkills, includeCardsWithAdditionalSkills, projectAdditionalCardSkills, type GameRecommendedCardRow } from "@/features/deck/model/game-recommendation-projections";
import { canPlaceCard } from "@/lib/deck/card-constraints";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import SkillHoverCard from "@/app/common/ui/skills/details/skill-hover-card";
import { RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { FilterChip } from "@/app/common/ui/primitives/filter-chip";

const CARD_TYPE_FILTERS = ["speed", "stamina", "power", "guts", "wit", "friend", "group"] as const;
const INITIAL_CARD_COUNT = 18;
const CARD_COUNT_INCREMENT = 12;

interface GameRecommendedCardListProps {
  rows: GameRecommendedCardRow[];
  allCards: CardIndexEntry[] | null;
  parentSlots: (CardIndexEntry | null)[];
  skillDetailMap: Map<number, SkillDetail>;
  effectFilter: readonly SkillEffectCategory[];
  excludedSkillIds: ReadonlySet<number>;
  course: Course | null;
  runningStyle: RunningStyle | null;
  raceParams?: Partial<RaceParameters>;
  search: string;
  onSearchChange: (search: string) => void;
  onAddCard: (card: CardIndexEntry, slotIndex: number) => void;
}

export function GameRecommendedCardList({
  rows,
  allCards,
  parentSlots,
  skillDetailMap,
  effectFilter,
  excludedSkillIds,
  course,
  runningStyle,
  raceParams,
  search,
  onSearchChange,
  onAddCard,
}: GameRecommendedCardListProps) {
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [hideDuplicates, setHideDuplicates] = useState(false);
  const [visibleCardCount, setVisibleCardCount] = useState(INITIAL_CARD_COUNT);
  const [activeSkillResults, setActiveSkillResults] = useState<{
    countsByCard: Map<number, number>;
    skillsByCard: Map<number, SkillDetail[]>;
  } | null>(null);
  const [isCalculatingTrackSkills, setIsCalculatingTrackSkills] = useState(false);
  const candidateRows = useMemo(
    () => includeCardsWithAdditionalSkills(rows, allCards, new Set(parentSlots.flatMap((card) => card ? [card.id] : []))),
    [rows, allCards, parentSlots],
  );
  useEffect(() => {
    try {
      const saved = localStorage.getItem("almond_ace_finder_card_type");
      if (saved && (CARD_TYPE_FILTERS as readonly string[]).includes(saved)) setTypeFilter(saved);
      setHideDuplicates(localStorage.getItem("almond_ace_finder_hide_card_duplicates") === "true");
    } catch {}
  }, []);

  const additionalCandidatesByCard = useMemo(() => {
    const result = new Map<number, SkillDetail[]>();
    for (const row of candidateRows) {
      if (!row.card) continue;
      const recommendedSkillIds = new Set(row.skills.map((skill) => skill.skillId));
      const candidates = projectAdditionalCardSkills(row.card, recommendedSkillIds, excludedSkillIds, skillDetailMap)
        .filter((skill) => effectFilter.length === 0 || classifySkillEffects(skill).some((effect) => effectFilter.includes(effect)));
      result.set(row.cardId, candidates);
    }
    return result;
  }, [candidateRows, excludedSkillIds, skillDetailMap, effectFilter]);

  const duplicateSkillIds = useMemo(
    () => findDuplicateRecommendedCardSkillIds(candidateRows, additionalCandidatesByCard),
    [candidateRows, additionalCandidatesByCard],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const displayRows = hideDuplicates ? hideDuplicateRecommendedCardSkills(candidateRows, additionalCandidatesByCard) : candidateRows;
    return displayRows.filter(({ card, cardId, skills }) => {
      if (skills.length === 0 && (!course || (additionalCandidatesByCard.get(cardId)?.length ?? 0) === 0)) return false;
      if (typeFilter && (!card || formatCardType(card.type) !== typeFilter)) return false;
      if (!query) return true;
      const searchable = [
        card?.nameEn,
        card?.nameJp,
        card?.titleEn,
        card?.titleJa,
        card?.charName,
        String(cardId),
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchable.includes(query);
    });
  }, [candidateRows, search, typeFilter, hideDuplicates, additionalCandidatesByCard, course]);

  useEffect(() => {
    setVisibleCardCount(INITIAL_CARD_COUNT);
  }, [rows, search, typeFilter, hideDuplicates]);

  useEffect(() => {
    if (!course) {
      setActiveSkillResults(null);
      setIsCalculatingTrackSkills(false);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cursor = 0;
    const countsByCard = new Map<number, number>();
    const skillsByCard = new Map<number, SkillDetail[]>();
    const activationBySkill = new Map<number, boolean>();

    function evaluate(skillId: number): boolean {
      if (!activationBySkill.has(skillId)) {
        activationBySkill.set(skillId, evaluateSkillActivation(skillId, course!, runningStyle, raceParams).activates);
      }
      return activationBySkill.get(skillId) === true;
    }

    function processBatch() {
      if (cancelled) return;
      const batchEnd = Math.min(cursor + 8, filteredRows.length);
      for (; cursor < batchEnd; cursor++) {
        const row = filteredRows[cursor];
        const additional = (additionalCandidatesByCard.get(row.cardId) ?? [])
          .filter((skill) => !hideDuplicates || !duplicateSkillIds.has(skill.id));
        const recommended = row.skills.filter((skill) => !hideDuplicates || !duplicateSkillIds.has(skill.skillId));
        const activeSkillIds = new Set<number>();

        for (const skill of recommended) {
          if (evaluate(skill.skillId)) activeSkillIds.add(skill.skillId);
        }
        for (const skill of additional) {
          if (evaluate(skill.id)) activeSkillIds.add(skill.id);
        }

        countsByCard.set(row.cardId, activeSkillIds.size);
        skillsByCard.set(row.cardId, additional.filter((skill) => activeSkillIds.has(skill.id)));
      }

      if (cursor < filteredRows.length) {
        timer = setTimeout(processBatch, 0);
      } else {
        setActiveSkillResults({ countsByCard, skillsByCard });
        setIsCalculatingTrackSkills(false);
      }
    }

    setActiveSkillResults(null);
    setIsCalculatingTrackSkills(filteredRows.length > 0);
    timer = setTimeout(processBatch, 0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [filteredRows, course, runningStyle, raceParams, additionalCandidatesByCard, hideDuplicates, duplicateSkillIds]);

  const displayRows = useMemo(() => filteredRows.filter((row) => {
    if (row.skills.length > 0) return true;
    return Boolean(course && activeSkillResults?.skillsByCard.get(row.cardId)?.length);
  }), [filteredRows, course, activeSkillResults]);
  const rankedRows = useMemo(() => [...displayRows].sort((a, b) => {
    const activeCountDiff = (activeSkillResults?.countsByCard.get(b.cardId) ?? 0) - (activeSkillResults?.countsByCard.get(a.cardId) ?? 0);
    return activeCountDiff || b.skills.length - a.skills.length ||
      (a.card?.nameEn ?? `Card ${a.cardId}`).localeCompare(b.card?.nameEn ?? `Card ${b.cardId}`, "en") ||
      a.cardId - b.cardId;
  }), [displayRows, activeSkillResults]);
  const visibleRows = useMemo(() => rankedRows.slice(0, visibleCardCount), [rankedRows, visibleCardCount]);

  function changeTypeFilter(next: string | null) {
    setTypeFilter(next);
    try {
      if (next) localStorage.setItem("almond_ace_finder_card_type", next);
      else localStorage.removeItem("almond_ace_finder_card_type");
    } catch {}
  }

  function changeHideDuplicates(next: boolean) {
    setHideDuplicates(next);
    try {
      if (next) localStorage.setItem("almond_ace_finder_hide_card_duplicates", "true");
      else localStorage.removeItem("almond_ace_finder_hide_card_duplicates");
    } catch {}
  }

  const firstEmptySlotIndex = parentSlots.findIndex((card) => card === null);

  return (
    <div>
      <label className="mt-2 block">
        <span className="sr-only">Search recommended cards</span>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search recommended cards…"
          className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-1)] outline-none placeholder:text-[var(--ink-3)] focus:border-[var(--turf)] md:min-h-8"
        />
      </label>

      <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Filter recommended cards by type">
        <span className="mr-0.5 text-[11px] font-medium text-[var(--ink-3)]">Type:</span>
        <FilterChip
          active={typeFilter === null}
          tone="sakura"
          onClick={() => changeTypeFilter(null)}
          className="px-2 text-[11px]"
        >
          All
        </FilterChip>
        {CARD_TYPE_FILTERS.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => changeTypeFilter(typeFilter === type ? null : type)}
            title={`${type.charAt(0).toUpperCase() + type.slice(1)} cards`}
            aria-pressed={typeFilter === type}
            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border p-1 transition-colors md:min-h-8 md:min-w-8 ${
              typeFilter === type
                ? "border-[var(--sakura-fill)] bg-[var(--sakura-soft)]"
                : "border-[var(--line)] bg-[var(--bg-panel)] opacity-70 hover:border-[var(--line-strong)] hover:opacity-100"
            }`}
          >
            <CardTypeIcon type={type} className="h-4 w-4 flex-none object-contain" />
          </button>
        ))}
        <FilterChip
          active={hideDuplicates}
          tone="turf"
          onClick={() => changeHideDuplicates(!hideDuplicates)}
          className="ml-1 px-2.5 text-[11px]"
        >
          Hide duplicates
        </FilterChip>
      </div>

      {rankedRows.length === 0 ? (
        <p className="mt-3 text-xs italic text-[var(--ink-3)]">
          {isCalculatingTrackSkills ? "Checking support-card skills for this track…" : rows.length === 0 && !course ? "No eligible game-recommended support cards for this race and style." : hideDuplicates && search.trim() === "" && !typeFilter ? "No cards have unique recommended or track-active skills with Hide duplicates enabled." : "No cards match this search and card type."}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--divider)]">
          {visibleRows.map(({ cardId, card, skills }) => {
            const canAdd = Boolean(card) && firstEmptySlotIndex >= 0 && canPlaceCard(parentSlots, firstEmptySlotIndex, card!);
            const blockedByUma = Boolean(card) && firstEmptySlotIndex >= 0 && !canPlaceCard(parentSlots, firstEmptySlotIndex, card!);
            const activeCardSkills = activeSkillResults?.skillsByCard.get(cardId) ?? [];
            const activeSkillCount = activeSkillResults?.countsByCard.get(cardId) ?? 0;
            return (
              <li key={cardId} className="flex min-w-0 items-start gap-3 py-2.5">
                <div className="h-12 w-12 flex-none overflow-hidden rounded-lg">
                  {card?.portraitUrl || card?.imgUrl ? (
                    <img src={card.portraitUrl || card.imgUrl} alt={card.nameEn} className="h-full w-full object-contain" loading="lazy" />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-[var(--bg-subtle)] font-mono text-[10px] text-[var(--ink-3)]">#{cardId}</div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {card && (
                      <span className={`flex-none rounded-md px-1.5 py-0.5 text-[10px] font-bold ${RARITY_META[card.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"}`}>
                        {RARITY_META[card.rarity]?.label ?? "R"}
                      </span>
                    )}
                    {card && <CardTypeIcon type={card.type} className="h-4 w-4 flex-none object-contain" />}
                    <div className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-xs font-semibold text-[var(--ink-1)]">
                        {card?.nameEn || `Card #${cardId}`}
                      </span>
                      {card?.nameJp && (
                        <span lang="ja" className="mt-0.5 block truncate text-[11px] font-normal text-[var(--ink-3)]">{card.nameJp}</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {skills.map((skill) => {
                      const detail = skillDetailMap.get(skill.skillId);
                      const name = detail?.nameEn || `Skill ${skill.skillId}`;
                      return (
                        <SkillHoverCard
                          key={skill.skillId}
                          skillId={skill.skillId}
                          fallbackSkill={{ nameEn: name, nameJp: detail?.nameJp ?? "", rarity: detail?.rarity, iconId: detail?.iconId }}
                          cardName={card?.nameEn}
                        >
                          <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-1)]">
                            <SkillIcon iconId={detail?.iconId} name={name} className="h-3.5 w-3.5 flex-none object-contain" />
                            <span className="max-w-[150px] truncate">{name}</span>
                          </span>
                        </SkillHoverCard>
                      );
                    })}
                  </div>
                  {activeCardSkills.length > 0 && (
                    <div className="mt-1.5">
                      <p className="mb-1 text-[10px] font-semibold text-[var(--turf-ink)]">Also activates on this track</p>
                      <div className="flex flex-wrap gap-1">
                        {activeCardSkills.map((skill) => (
                          <SkillHoverCard
                            key={skill.id}
                            skillId={skill.id}
                            fallbackSkill={{ nameEn: skill.nameEn, nameJp: skill.nameJp, rarity: skill.rarity, iconId: skill.iconId }}
                            cardName={card?.nameEn}
                          >
                            <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 text-[10px] text-[var(--turf-ink)]">
                              <SkillIcon iconId={skill.iconId} name={skill.nameEn} className="h-3.5 w-3.5 flex-none object-contain" />
                              <span className="max-w-[150px] truncate">{skill.nameEn}</span>
                            </span>
                          </SkillHoverCard>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-none flex-col items-end gap-1 self-center">
                  <span className="whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-[var(--turf-ink)]">
                    <span title={course ? "Distinct skills from this card that activate on the selected track and style" : "Game-recommended skills; select a track to count activatable skills"}>
                      +{course ? (isCalculatingTrackSkills || !activeSkillResults ? "…" : activeSkillCount) : skills.length} skills
                    </span>
                  </span>
                  {blockedByUma && <span className="text-[10px] font-medium text-[var(--gold-dark)]">Uma in Parent</span>}
                  {card && (
                    <AppButton
                      type="button"
                      variant="primary"
                      isDisabled={!canAdd}
                      onPress={() => canAdd && onAddCard(card, firstEmptySlotIndex)}
                      title={blockedByUma ? "Another card for this Uma is already in the Parent Deck" : undefined}
                    >
                      {firstEmptySlotIndex < 0 ? "Full" : blockedByUma ? "Unavailable" : `+ Slot ${firstEmptySlotIndex + 1}`}
                    </AppButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rankedRows.length > visibleCardCount && (
        <AppButton
          type="button"
          variant="quiet"
          onPress={() => setVisibleCardCount((count) => count + CARD_COUNT_INCREMENT)}
          className="mt-2 text-[var(--turf-ink)]"
        >
          Show more cards ({rankedRows.length - visibleCardCount} remaining)
        </AppButton>
      )}
    </div>
  );
}
