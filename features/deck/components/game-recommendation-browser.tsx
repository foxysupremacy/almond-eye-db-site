"use client";

import { useEffect, useMemo, useState } from "react";
import type { CardIndexEntry, PvpRaceFitAssistance, PvpRecommendedRace, SkillDetail } from "@/lib/api";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import type { PvpEvent } from "@/lib/pvp/events";
import { filterRecommendedSkillsByStyle, getRecommendedRace } from "@/lib/pvp/recommendations";
import type { RunningStyle } from "@/lib/deck/types";
import type { SkillEffectCategory } from "@/lib/skills/effects";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components/Tabs";
import { EFFECT_CATEGORIES } from "@/app/common/ui/skills/skill-effects";
import { SkillEffectFilter } from "@/app/common/ui/skills/skill-effect-filter";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import SkillHoverCard from "@/app/common/ui/skills/details/skill-hover-card";
import { Badge } from "@/app/common/ui/primitives/badge";
import { ScanTextIcon } from "@/app/common/ui/primitives/icons";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { SkillScannerDialog } from "@/features/skill-scan";
import { GameRecommendedCardList } from "@/features/deck/components/game-recommended-card-list";
import { filterRecommendedSkillsByEffect, projectGameRecommendedCards, projectTrackActiveFallbackSkills } from "@/features/deck/model/game-recommendation-projections";

interface GameRecommendedBrowserProps {
  activePvpEvent: PvpEvent | null;
  activeCourseId: number | null;
  course: Course | null;
  raceParams?: Partial<RaceParameters>;
  runningStyle: RunningStyle | null;
  pvpRecommendationEvents: PvpRaceFitAssistance[];
  activeMasterChallengeRace: PvpRecommendedRace | null;
  allCards: CardIndexEntry[] | null;
  skillDetailMap: Map<number, SkillDetail>;
  excludedSkillIds: ReadonlySet<number>;
  parentSlots: (CardIndexEntry | null)[];
  onAddCard: (card: CardIndexEntry, slotIndex: number) => void;
}

const INITIAL_SKILL_COUNT = 36;

export function GameRecommendedBrowser({
  activePvpEvent,
  activeCourseId,
  course,
  raceParams,
  runningStyle,
  pvpRecommendationEvents,
  activeMasterChallengeRace,
  allCards,
  skillDetailMap,
  excludedSkillIds,
  parentSlots,
  onAddCard,
}: GameRecommendedBrowserProps) {
  const [search, setSearch] = useState("");
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_SKILL_COUNT);
  const [expandedSkillId, setExpandedSkillId] = useState<number | null>(null);
  const [activeView, setActiveView] = useState<"skills" | "cards">("skills");
  const [cardSearch, setCardSearch] = useState("");
  const [effectFilter, setEffectFilter] = useState<SkillEffectCategory[]>([]);
  const [effectFilterHydrated, setEffectFilterHydrated] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("almond_ace_finder_effect_filter");
      if (raw) {
        const allowed = new Set(EFFECT_CATEGORIES.map((category) => category.id));
        setEffectFilter((JSON.parse(raw) as SkillEffectCategory[]).filter((category) => allowed.has(category)));
      }
    } catch {} finally {
      setEffectFilterHydrated(true);
    }
  }, []);

  const pvpRecommendationRace = useMemo(() => {
    if (activeMasterChallengeRace || !activePvpEvent?.recommendationEventId) return null;
    return getRecommendedRace(
      pvpRecommendationEvents,
      activePvpEvent.recommendationEventId,
      activeCourseId,
      activePvpEvent.recommendationEventSubId,
      activePvpEvent.recommendationEventType,
    );
  }, [activeMasterChallengeRace, activeCourseId, activePvpEvent, pvpRecommendationEvents]);
  const recommendationRace = activeMasterChallengeRace ?? pvpRecommendationRace;
  const cardById = useMemo(() => new Map((allCards ?? []).map((card) => [card.id, card])), [allCards]);
  const styleSkills = useMemo(
    () => filterRecommendedSkillsByStyle(recommendationRace?.recommendedSkills ?? [], runningStyle),
    [recommendationRace, runningStyle],
  );
  const hasStyleRecommendations = styleSkills.length > 0;
  const isFallback = !hasStyleRecommendations;
  const fallbackSkills = useMemo(() => hasStyleRecommendations ? [] : projectTrackActiveFallbackSkills({
    allCards,
    course,
    runningStyle,
    raceParams,
    excludedSkillIds,
    parentSlots,
    skillDetailMap,
  }), [hasStyleRecommendations, allCards, course, runningStyle, raceParams, excludedSkillIds, parentSlots, skillDetailMap]);
  const visibleSourceSkills = isFallback ? fallbackSkills : styleSkills;
  const effectFilteredSkills = useMemo(
    () => filterRecommendedSkillsByEffect(visibleSourceSkills, effectFilter, skillDetailMap),
    [visibleSourceSkills, effectFilter, skillDetailMap],
  );
  const cardRows = useMemo(() => projectGameRecommendedCards({
    skills: styleSkills,
    excludedSkillIds,
    excludedCardIds: new Set(parentSlots.flatMap((card) => card ? [card.id] : [])),
    effectFilter,
    skillDetailMap,
    allCards,
  }), [styleSkills, excludedSkillIds, parentSlots, effectFilter, skillDetailMap, allCards]);
  const recommendedSkills = useMemo(() => {
    const eligible = effectFilteredSkills;
    const query = search.trim().toLocaleLowerCase();
    if (!query) return eligible;
    return eligible.filter((entry) => {
      const skill = skillDetailMap.get(entry.skillId);
      return `${skill?.nameEn ?? `Skill ${entry.skillId}`} ${skill?.nameJp ?? ""} ${entry.skillId}`
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [effectFilteredSkills, search, skillDetailMap]);

  useEffect(() => {
    setVisibleCount(INITIAL_SKILL_COUNT);
    setExpandedSkillId(null);
  }, [recommendationRace, runningStyle, search, effectFilter]);

  useEffect(() => {
    if (!effectFilterHydrated) return;
    try {
      if (effectFilter.length) localStorage.setItem("almond_ace_finder_effect_filter", JSON.stringify(effectFilter));
      else localStorage.removeItem("almond_ace_finder_effect_filter");
    } catch {}
  }, [effectFilter, effectFilterHydrated]);

  function toggleEffectFilter(category: SkillEffectCategory) {
    setEffectFilter((current) => current.includes(category)
      ? current.filter((entry) => entry !== category)
      : [...current, category]);
  }

  return (
    <section className="mt-4 border-t border-[var(--divider)] pt-3" aria-label={isFallback ? "Track-active skill suggestions" : "Game recommendations"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-semibold text-[var(--ink-1)]">{isFallback ? "Track-Active Skills" : "Game Recommendations"}</h4>
          <Badge size="compact" tone={isFallback ? "turf" : "sky"}>{isFallback ? "Track data" : "Game data"}</Badge>
        </div>
        <span className="text-[11px] text-[var(--ink-3)]">
          {course
            ? activeView === "skills"
              ? `${recommendedSkills.length} skills for ${runningStyle ? "selected style" : "all styles"}`
              : `${cardRows.length} ${isFallback ? "eligible" : "game-recommended"} cards`
            : "Select a course"}
        </span>
      </div>

      <Tabs
        aria-label="Game recommendations view"
        selectedKey={activeView}
        onSelectionChange={(key) => { if (key === "skills" || key === "cards") setActiveView(key); }}
        className="mt-2"
      >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--divider)] pb-2">
        <TabList className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1">
          <Tab id="skills" className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-2.5 text-center text-xs font-medium text-[var(--ink-2)] outline-none transition-colors hover:text-[var(--ink-1)] data-[selected]:bg-[var(--bg-panel)] data-[selected]:font-semibold data-[selected]:text-[var(--ink-1)] data-[selected]:shadow-[var(--card-shadow)] data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-7">By Skill</Tab>
          <Tab id="cards" className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-2.5 text-center text-xs font-medium text-[var(--ink-2)] outline-none transition-colors hover:text-[var(--ink-1)] data-[selected]:bg-[var(--bg-panel)] data-[selected]:font-semibold data-[selected]:text-[var(--ink-1)] data-[selected]:shadow-[var(--card-shadow)] data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] md:min-h-7">By Card</Tab>
        </TabList>
        <span className="text-[11px] font-medium text-[var(--ink-3)]">Effect filters apply to both views</span>
      </div>

      <div className="mt-2">
        <SkillEffectFilter
          selectedEffects={effectFilter}
          onToggle={toggleEffectFilter}
          onClear={() => setEffectFilter([])}
          ariaLabel="Filter recommendations by skill effect"
        />
      </div>

      <TabPanel id="cards" className="mt-2 outline-none">
      {!course ? (
        <p className="text-xs text-[var(--ink-3)]">
          Select a course to find skills that can activate on it.
        </p>
      ) : (
        <GameRecommendedCardList
          rows={cardRows}
          allCards={allCards}
          parentSlots={parentSlots}
          skillDetailMap={skillDetailMap}
          effectFilter={effectFilter}
          excludedSkillIds={excludedSkillIds}
          course={course}
          runningStyle={runningStyle}
          raceParams={raceParams}
          search={cardSearch}
          onSearchChange={setCardSearch}
          onAddCard={onAddCard}
        />
      )}
      </TabPanel>
      <TabPanel id="skills" aria-label={isFallback ? "Track-active skills" : "Game recommended skills"} className="mt-2 outline-none">
        {!course ? (
          <p className="text-xs text-[var(--ink-3)]">Select a course to find skills that can activate on it.</p>
        ) : !isFallback && runningStyle === 5 ? (
          <p className="text-xs text-[var(--ink-3)]">The game data does not include a separate Runaway style recommendation.</p>
        ) : (
          <>
          <div className="mt-2 flex items-center gap-2">
            <label className="block min-w-0 flex-1">
              <span className="sr-only">Search game recommended skills</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={isFallback ? "Search track-active skills…" : "Search game recommended skills…"}
                className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-1)] outline-none placeholder:text-[var(--ink-3)] focus:border-[var(--turf)] md:min-h-8"
              />
            </label>
            <AppButton variant="secondary" onPress={() => setIsScannerOpen(true)} title="Scan a Japanese skill name from a screenshot">
              <ScanTextIcon className="h-3.5 w-3.5" />Scan
            </AppButton>
          </div>
          <SkillScannerDialog
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onUseSkill={(skill) => setSearch(skill.nameJp)}
            useSkillLabel="Search this list"
          />

          {recommendedSkills.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--ink-3)]">{isFallback ? "No eligible support-card skills activate on this track and style." : "No game recommended skills match this style and search."}</p>
          ) : (
            <>
              <ul className="mt-1 divide-y divide-[var(--divider)]">
                {recommendedSkills.slice(0, visibleCount).map((entry) => {
                  const detail = skillDetailMap.get(entry.skillId);
                  const skillName = detail?.nameEn || `Skill ${entry.skillId}`;
                  const sourceCardIds = isFallback
                    ? entry.supportCardIds.filter((id) => !parentSlots.some((card) => card?.id === id))
                    : entry.supportCardIds;
                  const sourceCards = sourceCardIds
                    .map((id) => ({ id, card: cardById.get(id) }))
                    .sort((a, b) => Number(Boolean(b.card)) - Number(Boolean(a.card)));
                  const expanded = expandedSkillId === entry.skillId;
                  return (
                    <li key={entry.skillId} className="py-2">
                      <div className="flex min-w-0 items-center justify-between gap-3">
                        <SkillHoverCard
                          skillId={entry.skillId}
                          fallbackSkill={{
                            nameEn: detail?.nameEn ?? skillName,
                            nameJp: detail?.nameJp ?? "",
                            rarity: detail?.rarity,
                            iconId: detail?.iconId,
                          }}
                          className="group inline-flex min-w-0 cursor-pointer items-center gap-2"
                        >
                          <SkillIcon iconId={detail?.iconId} name={skillName} className="h-6 w-6 flex-none object-contain" />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold leading-snug text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                              {skillName}
                            </span>
                            {detail?.nameJp && (
                              <span lang="ja" className="mt-0.5 block truncate text-[11px] font-normal leading-tight text-[var(--ink-3)]">
                                {detail.nameJp}
                              </span>
                            )}
                          </span>
                        </SkillHoverCard>
                        <button
                          type="button"
                          onClick={() => setExpandedSkillId(expanded ? null : entry.skillId)}
                          aria-expanded={expanded}
                          className="min-h-11 flex-none cursor-pointer rounded-lg px-2 text-[11px] font-semibold text-[#245F94] transition-colors hover:bg-[#EAF3FC] dark:text-[#9FD0F8] dark:hover:bg-[#549EE0]/15 md:min-h-8"
                        >
                          Support cards ({sourceCards.length})
                        </button>
                      </div>
                      {expanded && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 pl-8">
                          {sourceCards.length > 0 ? sourceCards.map(({ id, card }) => (
                            <span
                              key={id}
                              title={card ? `${card.nameEn}${card.nameJp ? ` · ${card.nameJp}` : ""}` : `Card ${id} is not in the local card registry`}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-1 text-[10px] text-[var(--ink-1)]"
                            >
                              {card?.portraitUrl || card?.imgUrl ? (
                                <img src={card.portraitUrl || card.imgUrl} alt="" className="h-6 w-6 flex-none rounded-md object-contain" loading="lazy" />
                              ) : (
                                <span className="grid h-6 w-6 flex-none place-items-center rounded-md bg-[var(--bg-panel)] font-mono text-[9px] text-[var(--ink-3)]">#{id}</span>
                              )}
                              <span className="truncate">{card?.nameEn || `Card #${id}`}</span>
                            </span>
                          )) : (
                            <span className="text-[11px] text-[var(--ink-3)]">No support card source listed.</span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {recommendedSkills.length > visibleCount && (
                <AppButton
                  type="button"
                  variant="quiet"
                  onPress={() => setVisibleCount((count) => count + INITIAL_SKILL_COUNT)}
                  className="mt-2 text-[var(--turf-ink)]"
                >
                  Show more ({recommendedSkills.length - visibleCount} remaining)
                </AppButton>
              )}
            </>
          )}
          </>
        )}
      </TabPanel>
      </Tabs>
    </section>
  );
}
