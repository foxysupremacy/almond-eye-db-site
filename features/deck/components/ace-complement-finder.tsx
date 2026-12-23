"use client";

// Ace Complement Finder (Parent Deck):
// Given the active CM/LOH race (or manual course) and a running style, this panel
// 1. computes the activating-skills list — skills the ace (main) deck + parent-inherited uniques
//    will ACTIVATE for that style, and
// 2. browses game-recommended skills and groups their support-card sources,
//    excluding skills already present in the Ace/lineage and Parent cards.

import { useEffect, useMemo, useState } from "react";
import { useDeck } from "@/features/deck/state";
import { RUNNING_STYLE_LABELS, DISTANCE_LABELS, SURFACE_LABELS } from "@/lib/deck/constants";
import { doesSkillFireOnCourse } from "@/lib/recommendation/engine";
import { useLineageSkills } from "@/features/parenting/hooks";
import type { CardIndexEntry, SkillDetail } from "@/lib/api";
import { api } from "@/lib/api";
import { GameRecommendedBrowser } from "@/features/deck/components/game-recommendation-browser";
import type { RunningStyle } from "@/lib/deck/types";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import SkillHoverCard from "@/app/common/ui/skills/details/skill-hover-card";
import { ZapIcon, ChevronDownIcon } from "@/app/common/ui/primitives/icons";
import { FilterChip } from "@/app/common/ui/primitives/filter-chip";
import { AppButton } from "@/app/common/ui/controls/app-button";

const STYLE_IDS = [1, 2, 3, 4, 5] as const;

interface AceSkillEntry {
  id: number;
  nameEn: string;
  nameJp: string;
  iconId?: number | null;
  rarity?: number;
  source: "card" | "unique";
  sourceLabel: string;
  /** true = activates for this style on this course, null = not enough data to evaluate */
  fires: boolean | null;
}

export default function AceComplementFinder({
  onPickCard,
  embedded = false,
}: {
  onPickCard?: (card: CardIndexEntry, slotIndex: number) => void;
  embedded?: boolean;
}) {
  const {
    mainSkills,
    mainSkillIdSet,
    parentSlots,
    setParentCard,
    course,
    trackDetail,
    activeCourseRow,
    runningStyle,
    allCards,
    activePvpEvent,
    activeRaceParameters,
    pvpRecommendationEvents,
    activeMasterChallengeEvent,
    activeMasterChallengeRace,
  } = useDeck();
  const { lineageUniqueSkills, bloodlineFactorSkills } = useLineageSkills();

  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isSkillListOpen, setIsSkillListOpen] = useState(true);
  // null = follow the deck's running style; otherwise compare another style
  const [styleOverride, setStyleOverride] = useState<RunningStyle | null>(null);
  const effectiveStyle = styleOverride ?? runningStyle;
  // Full skill details for recommendation skill display and effect classification
  const [skillDetailMap, setSkillDetailMap] = useState<Map<number, SkillDetail>>(() => new Map());
  useEffect(() => {
    api
      .listSkills()
      .then((skills) => setSkillDetailMap(new Map(skills.map((s) => [s.id, s]))))
      .catch(console.error);
  }, []);

  const raceParams = activeRaceParameters;

  // ----- Activating skills: ace deck card skills + inherited uniques, evaluated per style/course -----
  const aceSkillEntries = useMemo<AceSkillEntry[]>(() => {
    if (!course || !effectiveStyle) return [];
    const cardEntries: AceSkillEntry[] = mainSkills.map((s) => ({
      id: s.id,
      nameEn: s.nameEn,
      nameJp: s.nameJp,
      iconId: s.iconId,
      rarity: s.rarity,
      source: "card",
      sourceLabel: `Card (${s.cardName})`,
      fires: doesSkillFireOnCourse(s.id, course, effectiveStyle, raceParams),
    }));
    const uniqueEntries: AceSkillEntry[] = lineageUniqueSkills.map((s) => ({
      id: s.id,
      nameEn: s.nameEn,
      nameJp: s.nameJp,
      iconId: s.iconId,
      rarity: s.rarity,
      source: "unique",
      sourceLabel: s.sourceLabel,
      fires: doesSkillFireOnCourse(s.id, course, effectiveStyle, raceParams),
    }));
    return [...cardEntries, ...uniqueEntries];
  }, [mainSkills, lineageUniqueSkills, course, effectiveStyle, raceParams]);

  const firesCount = aceSkillEntries.filter((s) => s.fires === true).length;

  function handleAddCard(card: CardIndexEntry, slotIndex: number) {
    if (onPickCard) onPickCard(card, slotIndex);
    else setParentCard(slotIndex, card);
  }

  const raceTitle = activeMasterChallengeEvent
    ? `Master Challenge #${activeMasterChallengeEvent.eventId}`
    : activePvpEvent
    ? activePvpEvent.name
    : trackDetail && activeCourseRow
      ? `${trackDetail.nameEn} ${activeCourseRow.length}m (${DISTANCE_LABELS[activeCourseRow.distance as keyof typeof DISTANCE_LABELS]?.split(" ")[0]} ${SURFACE_LABELS[activeCourseRow.terrain as keyof typeof SURFACE_LABELS]})`
      : "Target Race";

  const hasAceData = mainSkills.length > 0 || lineageUniqueSkills.length > 0;
  const excludedRecommendationSkillIds = useMemo(() => new Set([
    ...mainSkillIdSet,
    ...lineageUniqueSkills.map((skill) => skill.id),
    ...bloodlineFactorSkills.map((skill) => skill.id),
  ]), [mainSkillIdSet, lineageUniqueSkills, bloodlineFactorSkills]);

  return (
    <section
      className={
        embedded
          ? "p-3 sm:p-4"
          : "rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-4 shadow-[var(--card-shadow)] sm:p-5"
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--divider)] pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ZapIcon className="h-4 w-4 flex-none text-[var(--turf-ink)]" />
            <h3 className="text-sm font-semibold text-[var(--ink-1)]">
              Track &amp; Game Recommendations
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[var(--ink-2)]">
            Skills your ace deck + inherited uniques activate for{" "}
            <span className="font-semibold text-[var(--ink-1)]">{raceTitle}</span>
            {effectiveStyle ? (
              <>
                {" "}· <span className="font-semibold text-[var(--ink-1)]">{RUNNING_STYLE_LABELS[effectiveStyle as keyof typeof RUNNING_STYLE_LABELS]}</span>
              </>
            ) : null}
            . Search game-recommended skills or group their sources by support card.
          </p>
        </div>

        {!embedded && (
          <AppButton
            type="button"
            variant="secondary"
            onPress={() => setIsPanelOpen((prev) => !prev)}
            aria-expanded={isPanelOpen}
          >
            <span>{isPanelOpen ? "Collapse" : "Expand"}</span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 transition-transform duration-200 ${isPanelOpen ? "rotate-180" : ""}`}
            />
          </AppButton>
        )}
      </div>

      {(embedded || isPanelOpen) && (
        <div>
          {/* Style override selector */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--ink-3)]">Style:</span>
            <FilterChip
              active={styleOverride === null}
              tone="sakura"
              onClick={() => setStyleOverride(null)}
              className="px-2.5 text-[11px]"
            >
              Deck{runningStyle ? ` (${RUNNING_STYLE_LABELS[runningStyle]})` : ""}
            </FilterChip>
            {STYLE_IDS.map((id) => (
              <FilterChip
                key={id}
                active={styleOverride === id}
                tone="turf"
                onClick={() => setStyleOverride(id)}
                className="px-2.5 text-[11px]"
              >
                {RUNNING_STYLE_LABELS[id]}
              </FilterChip>
            ))}
          </div>

          <GameRecommendedBrowser
            activePvpEvent={activePvpEvent}
            activeCourseId={activeCourseRow?.id ?? null}
            course={course}
            raceParams={raceParams}
            runningStyle={effectiveStyle}
            pvpRecommendationEvents={pvpRecommendationEvents}
            activeMasterChallengeRace={activeMasterChallengeRace}
            allCards={allCards}
            skillDetailMap={skillDetailMap}
            excludedSkillIds={excludedRecommendationSkillIds}
            parentSlots={parentSlots}
            onAddCard={handleAddCard}
          />

          {!course ? (
            <p className="mt-4 text-xs italic text-[var(--ink-3)]">
              Pick a race (CM/LOH preset or any course) in the bar above to evaluate skill activation.
            </p>
          ) : !hasAceData ? (
            <p className="mt-4 text-xs italic text-[var(--ink-3)]">
              Build your Main Deck (ace) and set Parent lineage in the Parenting tab to compute activating skills.
            </p>
          ) : (
            <>
              {/* Activating skills (ace deck + inherited uniques) */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setIsSkillListOpen((prev) => !prev)}
                  className="group mb-1.5 flex w-full cursor-pointer items-center justify-between gap-2 text-[11px] font-medium text-[var(--ink-2)]"
                  aria-expanded={isSkillListOpen}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronDownIcon
                      className={`h-3 w-3 flex-none transition-transform duration-200 ${isSkillListOpen ? "rotate-180" : ""}`}
                    />
                    <span className="transition-colors group-hover:text-[var(--ink-1)]">
                      Ace &amp; Inherited Skills — Activating ({firesCount}/{aceSkillEntries.length})
                    </span>
                  </span>
                  <span className="font-semibold text-[var(--turf-ink)]">highlighted = triggers</span>
                </button>
                {isSkillListOpen && (
                  <div className="flex flex-wrap gap-1">
                  {aceSkillEntries.map((s) => (
                    <SkillHoverCard
                      key={`${s.source}-${s.id}`}
                      skillId={s.id}
                      fallbackSkill={{ nameEn: s.nameEn, nameJp: s.nameJp, rarity: s.rarity, iconId: s.iconId }}
                    >
                      <span
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                          s.fires === true
                            ? "border-[var(--turf-line)] bg-[var(--turf-soft)] font-semibold text-[var(--turf-ink)]"
                            : s.fires === false
                              ? "border-[var(--line)] bg-[var(--bg-subtle)] text-[var(--ink-3)]"
                              : "border-dashed border-[var(--line-strong)] bg-[var(--bg-panel)] text-[var(--ink-2)]"
                        }`}
                        title={`${s.nameEn} — ${s.sourceLabel}${s.fires === true ? " • Activates for this style" : s.fires === false ? " • Does not activate for this style" : " • Activation unknown"}`}
                      >
                        {s.fires === true && (
                          <ZapIcon className="h-2.5 w-2.5 flex-none text-[var(--turf-ink)]" />
                        )}
                        <SkillIcon iconId={s.iconId} name={s.nameEn} className="h-3.5 w-3.5 flex-none object-contain" />
                        <span className="text-[9px] text-[var(--ink-3)]">
                          [{s.source === "card" ? "A" : "U"}]
                        </span>
                        <span className="max-w-[130px] truncate">{s.nameEn}</span>
                      </span>
                    </SkillHoverCard>
                  ))}
                  </div>
                )}
                <p className="mt-1.5 text-[10px] text-[var(--ink-3)]">
                  [A] = ace deck card skill · [U] = uma-inherited unique · dimmed = does not trigger for this style
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
