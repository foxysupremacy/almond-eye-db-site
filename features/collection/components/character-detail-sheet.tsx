"use client";

import { CollectionDetailSurface } from "./collection-detail-surface";
import { Link as AriaLink } from "react-aria-components/Link";
import { AppButton } from "@/app/common/ui/controls/app-button";


import { AppSelect } from "@/app/common/ui/controls/app-select";

import React, { useEffect, useMemo, useState } from "react";
import {
  type CharacterIndexEntry,
  type CharacterEvolutionDetail,
  type SkillDetail,
  api,
  getCharacterImageUrl,
  uniqueInheritMap,
} from "@/lib/api";
import { useDeck } from "@/features/deck/state";
import { useParentingSetup } from "@/features/parenting/hooks";
import { getCareerG1Races, type CareerG1Race } from "@/lib/parenting/career-engine";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import {
  evaluateSkillActivation,
  getRecommendedStyleForKit,
} from "@/lib/parenting/skill-evaluator";
import type { RunningStyle } from "@/lib/deck/types";
import { getSkillRarityStyle } from "@/app/common/ui/skills/skill-rarity";
import { Badge } from "@/app/common/ui/primitives/badge";
import { AptitudeGradeGrid, getAptitudeGradeStyle } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { StatBarsPanel } from "@/app/common/ui/primitives/stat-bars-panel";
import {
  AlertTriangleIcon,
  CheckIcon,
  LineageIcon,
  StarIcon,
  TrophyIcon,
  XIcon,
} from "@/app/common/ui/primitives/icons";

interface CharacterDetailSheetProps {
  character: CharacterIndexEntry | null;
  isOpen: boolean;
  onClose: () => void;
  details: [number, number] | undefined;
  onSetUmaDetails: (charaId: number, stars: number, talent: number) => void;
  onRemoveUma: (charaId: number) => void;
  /** Render inside the canonical /characters/:id route rather than a modal. */
  page?: boolean;
  backHref?: string;
}

export function CharacterDetailSheet({
  character,
  isOpen,
  onClose,
  details,
  onSetUmaDetails,
  onRemoveUma,
  page = false,
  backHref = "/characters",
}: CharacterDetailSheetProps) {
  const { course, activeRaceParameters, trackDetail } = useDeck();
  const { setup: parentingSetup, setTargetChara } = useParentingSetup();
  const raceParams = activeRaceParameters;

  const [evolutions, setEvolutions] = useState<CharacterEvolutionDetail[]>([]);
  const [loadedSkillsMap, setLoadedSkillsMap] = useState<Map<number, SkillDetail>>(new Map());
  const [careerG1Races, setCareerG1Races] = useState<CareerG1Race[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<RunningStyle | null>(null);

  // Ignore runningStyle from globalTrackBar; automatically recommend best style based on kit & aptitudes
  const recommendedStyle: RunningStyle = useMemo(() => {
    if (!character) return 1;
    return getRecommendedStyleForKit(character, evolutions, course, raceParams);
  }, [character, evolutions, course, raceParams]);

  // Reset selectedStyle when character changes or sheet opens
  useEffect(() => {
    if (isOpen) {
      setSelectedStyle(null);
    }
  }, [isOpen, character?.id]);


  // Fetch character evolutions and resolved skill details
  useEffect(() => {
    if (!isOpen || !character) return;

    let isCurrent = true;
    api.characterEvolutions(character.id).then((evols) => {
      if (isCurrent) {
        setEvolutions(evols);
        setCareerG1Races(getCareerG1Races(character.charId));
      }
    });

    api.listSkills().then((allSkills) => {
      if (!isCurrent) return;
      const map = new Map<number, SkillDetail>();
      for (const s of allSkills) {
        map.set(s.id, s);
      }
      setLoadedSkillsMap(map);
      setCareerG1Races(getCareerG1Races(character.charId));
    });

    return () => {
      isCurrent = false;
    };
  }, [isOpen, character?.id, character?.charId]);



  if (!isOpen || !character) return null;

  const isOwned = details !== undefined;
  const [currentStars, currentTalent] = details || [character.rarity || 3, 1];

  const inheritSkillId = character.uniqueSkillId
    ? uniqueInheritMap[String(character.uniqueSkillId)]
    : null;

  const activeStyle: RunningStyle = selectedStyle ?? recommendedStyle;

  // Track evaluation helper
  function evaluateSkill(skillId: number) {
    if (!course) {
      return {
        activates: false,
        reason: "No active track selected on Global Track Bar",
      };
    }
    return evaluateSkillActivation(skillId, course, activeStyle, raceParams);
  }

  // Calculate track compatibility score
  const allKitSkillIds: number[] = [
    ...(character.uniqueSkillId ? [character.uniqueSkillId] : []),
    ...(character.innateSkills || []),
    ...(character.awakeningSkills || []),
    ...evolutions.map((e) => e.skillId),
  ];

  let activatingCount = 0;
  for (const sid of allKitSkillIds) {
    if (evaluateSkill(sid).activates) activatingCount++;
  }

  const compatibilityPercent =
    allKitSkillIds.length > 0
      ? Math.round((activatingCount / allKitSkillIds.length) * 100)
      : 0;

  const compatibilityTier =
    compatibilityPercent >= 80
      ? "Tier S"
      : compatibilityPercent >= 60
        ? "Tier A"
        : compatibilityPercent >= 40
          ? "Tier B"
          : "Suboptimal";

  // Render a standard skill row adhering strictly to DESIGN.md
  function renderSkillRow(
    skillId: number,
    labelBadge?: { text: string; className: string },
    isIndented = false
  ) {
    const s = loadedSkillsMap.get(skillId);
    const rStyle = getSkillRarityStyle(s?.rarity);
    const evalResult = evaluateSkill(skillId);
    const activates = evalResult.activates;

    const nameEn = s?.nameEn || `Skill #${skillId}`;
    const nameJp = s?.nameJp || "";
    const descEn = s?.descEn || "";
    const iconId = s?.iconId ?? null;
    return (
      <div
        key={skillId}
        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
          isIndented
            ? "ml-4 border-l-2 border-[var(--sakura)] bg-[var(--sakura-soft)]/45 sm:ml-6"
            : ""
        } ${rStyle.bgClass ?? "bg-[var(--bg-panel)]"} hover:brightness-[0.98] dark:hover:brightness-110`}
      >
        <div className="min-w-0 flex-1">
          <SkillHoverCard
            skillId={skillId}
            fallbackSkill={
              s
                ? {
                    nameEn: s.nameEn,
                    nameJp: s.nameJp,
                    rarity: s.rarity,
                    iconId: s.iconId,
                  }
                : undefined
            }
            cardName={character?.nameEn || ""}
            isParentMode={false}
            runningStyle={activeStyle}
            raceParams={raceParams}
            className="group inline-flex min-w-0 cursor-pointer items-center gap-2.5"
          >
            {/* 1. Vertically centered icon */}
            <SkillIcon
              iconId={iconId}
              name={nameEn}
              className="h-7 w-7 flex-none shrink-0 object-contain drop-shadow-2xs"
            />

            {/* 2. 2-line title block: English top, Japanese bottom */}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {labelBadge && (
                  <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${labelBadge.className}`}>
                    {labelBadge.text}
                  </span>
                )}
                <span className="text-sm font-semibold leading-snug text-[var(--ink-1)] transition-colors group-hover:text-[var(--turf-ink)]">
                  {nameEn}
                </span>
                <span className="text-[10px] text-[var(--ink-3)] opacity-60 transition-opacity group-hover:opacity-100">
                  ↗
                </span>
              </div>
              {nameJp && (
                <p lang="ja" className="mt-0.5 text-xs font-normal leading-tight text-[var(--ink-3)]">
                  {nameJp}
                </p>
              )}
            </div>
          </SkillHoverCard>

          {descEn && (
            <p className="mt-1 line-clamp-2 pl-9 text-[11px] leading-normal text-[var(--ink-2)]">
              {descEn}
            </p>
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

  // Group awakening skills: Lv 2 White, Lv 3 Gold + Evolved, Lv 4 White, Lv 5 Gold + Evolved
  const lv1Skills = character.innateSkills || [];
  const lv2Skill = character.awakeningSkills?.[0];
  const lv3Skill = character.awakeningSkills?.[1];
  const lv4Skill = character.awakeningSkills?.[2];
  const lv5Skill = character.awakeningSkills?.[3];

  const lv3Evolutions = evolutions.filter((e) => e.rank === 3);
  const lv5Evolutions = evolutions.filter((e) => e.rank === 5);

  return (
    <CollectionDetailSurface
      page={page}
      isOpen={isOpen}
      onClose={onClose}
      title={character.nameEn}
      ariaLabel={character.nameEn}
      header={
        <div className="shrink-0 flex-none bg-[var(--bg-panel)]">
          {/* 1. Solid Turf Hero Banner */}
          <div className="relative flex min-h-[190px] items-stretch justify-between overflow-hidden border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] px-4 py-5 text-[var(--topbar-ink)] sm:min-h-[220px] sm:px-6 md:min-h-[236px]">
            {/* Left Column: Character Meta & Names */}
            <div className="relative z-10 flex max-w-[65%] min-w-0 flex-col justify-center sm:max-w-[60%]">
              {(character.titleEn || character.titleJp) && (
                <div className="mb-0.5 truncate text-xs font-medium text-[var(--topbar-accent)] sm:text-sm">
                  [{character.titleEn || character.titleJp}]
                </div>
              )}
              <h3
                id="chara-detail-title"
                className="text-2xl font-bold leading-tight tracking-tight text-[var(--topbar-ink)] sm:text-3xl md:text-4xl"
              >
                {character.nameEn}
              </h3>
              {character.nameJp && (
                <p lang="ja" className="mt-1 text-xs font-medium leading-snug text-[var(--topbar-ink)]/80 sm:text-sm">
                  {character.nameJp}
                </p>
              )}

              {/* Rarity Stars */}
              <div className="my-2 flex items-center gap-1" aria-label={`${character.rarity} stars`}>
                {Array.from({ length: character.rarity || 3 }).map((_, i) => (
                  <StarIcon
                    key={i}
                    className="h-4 w-4 fill-[var(--topbar-star)] text-[var(--topbar-star)]"
                  />
                ))}
              </div>

              {/* Release date */}
              {character.release && (
                <p className="text-xs text-[var(--topbar-ink)]/80">
                  Release date <span className="ml-1 font-mono font-medium tabular-nums text-[var(--topbar-ink)]">{character.release}</span>
                </p>
              )}
            </div>

            {/* Right Stand Portrait Art */}
            <div className="pointer-events-none absolute bottom-0 right-2 top-1 z-10 flex h-full max-w-[42%] items-end justify-end sm:right-6 sm:max-w-[40%]">
              <img
                src={character.imgUrl}
                alt={character.nameEn}
                className="h-[105%] max-w-none select-none object-contain object-bottom drop-shadow-md sm:max-w-full"
                onError={(e) => {
                  e.currentTarget.src = getCharacterImageUrl(
                    character.charId,
                    character.id,
                    "01"
                  );
                }}
              />
            </div>

            {/* Top Right Action Button (Close button in modal mode) */}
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
          </div>

          {/* 2. Star & Talent Steppers + Ownership Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] bg-[var(--bg-panel)] px-4 py-3 text-xs sm:px-6">
            <div className="flex flex-wrap items-center gap-4">
              {/* Star Stepper */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--ink-2)]">Stars:</span>
                <div className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <AppButton
                      key={s}
                      aria-pressed={isOwned && currentStars === s}
                      variant="quiet"
                      onPress={() => onSetUmaDetails(character.id, s, currentTalent)}
                      className={`h-7 min-h-7 w-7 rounded-lg p-0 font-mono text-[11px] font-semibold tabular-nums md:min-h-7 ${
                        isOwned && s <= currentStars
                          ? "border border-black/15 bg-[var(--gold)] text-[#2E1F08] shadow-[var(--btn-sheen)] hover:bg-[var(--gold-hover)]"
                          : "text-[var(--ink-3)] hover:text-[var(--ink-1)]"
                      }`}
                    >
                      {s}
                    </AppButton>
                  ))}
                </div>
              </div>

              {/* Talent Stepper */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--ink-2)]">Awakening:</span>
                <AppSelect
                  value={String(isOwned ? currentTalent : 1)}
                  onValueChange={(value) =>
                    onSetUmaDetails(
                      character.id,
                      currentStars,
                      Number(value)
                    )
                  }
                  className=""
                  label="Awakening level"
                  options={[1, 2, 3, 4, 5, 6, 7].map((lvl) => ({
                    value: String(lvl),
                    label: `Lv ${lvl}`,
                  }))}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwned ? (
                <AppButton
                  variant="quiet"
                  onPress={() => onRemoveUma(character.id)}
                  className="text-[var(--danger-dark)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:text-[var(--danger-ink)]"
                >
                  <XIcon className="h-3.5 w-3.5" /> Remove from Owned
                </AppButton>
              ) : (
                <AppButton
                  variant="primary"
                  onPress={() => onSetUmaDetails(character.id, character.rarity, 5)}
                >
                  + Add to Owned (Lv 5)
                </AppButton>
              )}

              <AriaLink
                href="/parenting"
                onPress={() => {
                  setTargetChara({ charId: character.charId, cardId: character.id });
                  if (!page) onClose();
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 ${
                  parentingSetup.targetCharaCardId === character.id
                    ? "border-[var(--line-strong)] bg-[var(--bg-subtle)] text-[var(--ink-1)] hover:bg-[var(--bg-raised)]"
                    : "border-black/15 bg-[var(--turf-fill)] text-white shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)]"
                }`}
              >
                <LineageIcon className="h-3.5 w-3.5" />
                <span>
                  {parentingSetup.targetCharaCardId === character.id ? "Active Trainee →" : "Set as Trainee →"}
                </span>
              </AriaLink>
            </div>
          </div>

          {/* 3. Base Stats, Growth Rates & Aptitudes (Pakadb StatBarsPanel + AptitudeGradeGrid) */}
          <div className="grid grid-cols-1 gap-4 border-b border-[var(--divider)] bg-[var(--bg-panel)] px-4 py-4 sm:px-6 md:grid-cols-2">
            {character.baseStats && character.baseStats.length >= 5 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[var(--ink-2)]">Base Stats:</span>
                <StatBarsPanel
                  stats={character.baseStats}
                  growthRates={character.growthRates}
                />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Aptitudes</span>
              <AptitudeGradeGrid aptitude={character.aptitude} mode="expanded" />
            </div>
          </div>
        </div>
      }
    >
        {/* Track Compatibility Banner & Running Style Selector */}
        <div className="flex shrink-0 flex-none flex-col gap-2.5 border-b border-[var(--divider)] bg-[var(--bg-subtle)] px-4 py-3 text-xs sm:px-6">
          {/* Row 1: Target Track & Overall Compatibility */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <TrophyIcon className="h-3.5 w-3.5 flex-none text-[var(--gold-dark)] dark:text-[var(--gold)]" />
              <span className="truncate font-semibold text-[var(--ink-1)]">
                {course
                  ? `${trackDetail?.nameEn || "Target Course"} ${course.length}m ${course.terrain === 2 ? "Dirt" : "Turf"}`
                  : "Active Course: Default / None"}
              </span>
            </div>

            <div className="flex flex-none items-center gap-2">
              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-2)]">
                {activatingCount}/{allKitSkillIds.length} Active
              </span>
              <Badge
                size="compact"
                tone={compatibilityTier === "Tier S" ? "gold" : compatibilityTier === "Tier A" ? "turf" : "neutral"}
                className="font-bold"
              >
                {compatibilityTier}
              </Badge>
            </div>
          </div>

          {/* Row 2: Running Style Selector (Auto-recommended from kit, ignores Global Track Bar) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                Eval style:
              </span>
              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-1">
                {([
                  { id: 1 as RunningStyle, name: "Runner", aptIdx: 6 },
                  { id: 2 as RunningStyle, name: "Leader", aptIdx: 7 },
                  { id: 3 as RunningStyle, name: "Betweener", aptIdx: 8 },
                  { id: 4 as RunningStyle, name: "Chaser", aptIdx: 9 },
                ] as const).map((st) => {
                  const isActive = activeStyle === st.id;
                  const isRec = recommendedStyle === st.id;
                  const aptGrade = character.aptitude?.[st.aptIdx] || "-";
                  const gradeStyle = getAptitudeGradeStyle(aptGrade);

                  return (
                    <AppButton
                      key={st.id}
                      aria-pressed={activeStyle === st.id}
                      variant="quiet"
                      onPress={() => setSelectedStyle(st.id)}
                      className={`min-h-7 gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold md:min-h-7 ${
                        isActive
                          ? "bg-[var(--bg-subtle)] text-[var(--turf-ink)] shadow-[var(--card-shadow)]"
                          : "text-[var(--ink-2)] hover:text-[var(--ink-1)]"
                      }`}
                    >
                      <span>{st.name}</span>
                      <span
                        style={{ backgroundColor: gradeStyle.bgVar }}
                        className={`inline-flex h-4 min-w-4 items-center justify-center rounded-md px-1 text-[9px] font-bold leading-none ${gradeStyle.textClass}`}
                      >
                        {aptGrade}
                      </span>
                      {isRec && (
                        <span className="rounded-md bg-[var(--gold-soft)] px-1 py-0.5 text-[9px] font-bold leading-none text-[var(--gold-dark)]">
                          Auto
                        </span>
                      )}
                    </AppButton>
                  );
                })}
              </div>
            </div>

            {selectedStyle !== null && selectedStyle !== recommendedStyle && (
              <AppButton
                variant="quiet"
                onPress={() => setSelectedStyle(null)}
                className="text-[11px] font-semibold text-[var(--turf-ink)] hover:underline"
                title="Reset to recommended style based on character kit"
              >
                Reset to Auto (Rec)
              </AppButton>
            )}
          </div>
        </div>

        {/* Skills List Surface */}
        <div className="divide-y divide-[var(--divider)]">
          {/* 1. Unique Skill Section */}
          {character.uniqueSkillId && (
            <div>
              <div className="flex items-center gap-1.5 bg-[var(--game-pink-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]">
                <StarIcon className="h-3.5 w-3.5" />
                <span>Unique Skill (固有スキル)</span>
              </div>
              {renderSkillRow(character.uniqueSkillId, {
                text: "Base Unique",
                className: "bg-[var(--pill-unique-bg)] text-[var(--pill-unique-fg)]",
              })}
              {inheritSkillId &&
                renderSkillRow(inheritSkillId, {
                  text: "Inherit",
                  className: "bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]",
                }, true)}
            </div>
          )}

          {/* 2. Awakening Skills & Evolved Skills */}
          <div>
            <div className="bg-[var(--bg-subtle)] px-4 py-1.5 text-xs font-semibold text-[var(--ink-2)]">
              Awakening & Evolved Skills (覚醒・進化スキル)
            </div>

            {/* Innate Lv 1 Skills */}
            {lv1Skills.map((sid) =>
              renderSkillRow(sid, {
                text: "Lv 1",
                className: "bg-[var(--bg-subtle)] text-[var(--ink-2)] border border-[var(--line)]",
              })
            )}

            {/* Lv 2 Skill */}
            {lv2Skill &&
              renderSkillRow(lv2Skill, {
                text: "Lv 2",
                className: "bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]",
              })}

            {/* Lv 3 Gold Skill + Evolved Branch */}
            {lv3Skill && (
              <div>
                {renderSkillRow(lv3Skill, {
                  text: "Lv 3 Gold",
                  className: "bg-[var(--gold)] text-[#2E1F08]",
                })}
                {lv3Evolutions.map((ev) =>
                  renderSkillRow(
                    ev.skillId,
                    {
                      text: `Evol${ev.branchTag ? ` [${ev.branchTag}]` : ""}`,
                      className: "bg-[var(--pill-event-bg)] text-[var(--pill-event-fg)]",
                    },
                    true
                  )
                )}
              </div>
            )}

            {/* Lv 4 Skill */}
            {lv4Skill &&
              renderSkillRow(lv4Skill, {
                text: "Lv 4",
                className: "bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]",
              })}

            {/* Lv 5 Gold Skill + Evolved Branch */}
            {lv5Skill && (
              <div>
                {renderSkillRow(lv5Skill, {
                  text: "Lv 5 Gold",
                  className: "bg-[var(--gold)] text-[#2E1F08]",
                })}
                {lv5Evolutions.map((ev) =>
                  renderSkillRow(
                    ev.skillId,
                    {
                      text: `Evol${ev.branchTag ? ` [${ev.branchTag}]` : ""}`,
                      className: "bg-[var(--pill-event-bg)] text-[var(--pill-event-fg)]",
                    },
                    true
                  )
                )}
              </div>
            )}
          </div>

          {/* 3. Event Skills */}
          {(character.eventSkills || []).length > 0 && (
            <div>
              <div className="bg-[#F2ECFA] px-4 py-1.5 text-xs font-semibold text-[#5B3B8C] dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7]">
                Training Event Skills
              </div>
              {character.eventSkills!.map((sid) =>
                renderSkillRow(sid, {
                  text: "Event",
                  className: "bg-[var(--pill-event-bg)] text-[var(--pill-event-fg)]",
                })
              )}
            </div>
          )}

          {/* 4. Career G1 Schedule */}
          <div>
            <div className="flex items-center justify-between bg-[var(--turf-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--turf-ink)]">
              <span className="inline-flex items-center gap-1.5">
                <TrophyIcon className="h-3.5 w-3.5" />
                Career G1 Schedule
              </span>
              <span className="font-mono tabular-nums">{careerG1Races.length} races</span>
            </div>
            {careerG1Races.length === 0 ? (
              <p className="px-4 py-4 text-xs text-[var(--ink-3)]">
                No career G1 objective schedule recorded for this character.
              </p>
            ) : (
              <div className="grid grid-cols-1 divide-y divide-[var(--divider)] bg-[var(--divider)] sm:grid-cols-2 sm:gap-px sm:divide-y-0">
                {careerG1Races.map((race, idx) => {
                  const distLabel =
                    race.distance === 1
                      ? "Sprint"
                      : race.distance === 2
                        ? "Mile"
                        : race.distance === 3
                          ? "Medium"
                          : "Long";
                  const surfaceLabel = race.terrain === 2 ? "Dirt" : "Turf";
                  return (
                    <div
                      key={`${race.raceId}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-[var(--bg-panel)] px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--ink-1)]">
                          {race.nameEn}
                        </p>
                        <p className="text-[11px] text-[var(--ink-2)]">
                          {surfaceLabel} · {distLabel}
                        </p>
                      </div>
                      {race.mustWin ? (
                        <Badge size="compact" tone="gold" className="shrink-0 font-semibold">
                          Required
                        </Badge>
                      ) : (
                        <Badge size="compact" tone="neutral" className="shrink-0 font-medium">
                          Objective
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
    </CollectionDetailSurface>
  );
}
