"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Link as AriaLink } from "react-aria-components/Link";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { AptitudeGradeGrid } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { Badge } from "@/app/common/ui/primitives/badge";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { DeckIcon, LinkIcon, TargetIcon, TrophyIcon, XIcon } from "@/app/common/ui/primitives/icons";
import { SegmentedTabs, type SegmentedTabOption } from "@/app/common/ui/primitives/segmented-tabs";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import SkillItem from "@/app/common/ui/skills/skill-item";
import {
  getSkillRarityStripeClass,
  getSkillRarityStyle,
  RARITY_META,
} from "@/app/common/ui/skills/skill-rarity";
import { useDeck } from "@/features/deck/state";
import { useParentingSetup } from "@/features/parenting/hooks";
import { buildPartnerCardModel, PartnerShareSheet, usePartnerShareViewModel } from "@/features/partner";
import { type CharacterIndexEntry, charactersById, getCharacterImageUrl, skillsById } from "@/lib/api";
import { decodeFactor, type DecodedFactor } from "@/lib/lineage/factor-decoder";
import {
  evaluateVeteranTargetFactors,
  extractActiveParentTargetSkills,
} from "@/lib/lineage/parent-factor-matcher";
import { localizeSpark } from "@/lib/lineage/spark-names";
import { getInheritableSkillForGold, getInheritableSkillForUnique } from "@/lib/skills/rarity";
import { veteranRankIconSrc } from "@/lib/veterans/rank-icon";
import type { KyumaruFactorInfo, KyumaruLearnedSkill, KyumaruVeteranItem } from "@/lib/veterans/types";

interface TrainedUmaModalProps {
  isOpen: boolean;
  onClose: () => void;
  veteran: KyumaruVeteranItem | null;
  runs?: KyumaruVeteranItem[];
  initialRunIndex?: number;
  character?: CharacterIndexEntry | null;
}

type ModalTab = "skills" | "factors" | "details";
type LineageScope = "self" | "parent1" | "parent2";

export default function TrainedUmaModal({
  isOpen,
  onClose,
  veteran,
  runs = [],
  initialRunIndex = 0,
  character,
}: TrainedUmaModalProps) {
  const { setParent1, setParent2 } = useParentingSetup();
  const { parentSkills, course, runningStyle, activeRaceParameters } = useDeck();
  const [parentNotice, setParentNotice] = useState<string | null>(null);
  const [activeRunIndex, setActiveRunIndex] = useState(initialRunIndex);
  const [activeTab, setActiveTab] = useState<ModalTab>("skills");
  const [lineageScope, setLineageScope] = useState<LineageScope>("self");
  const [skillQuery, setSkillQuery] = useState("");

  useEffect(() => {
    setActiveRunIndex(initialRunIndex);
    setActiveTab("skills");
    setLineageScope("self");
    setSkillQuery("");
  }, [veteran, initialRunIndex, isOpen]);

  const currentRun = useMemo(() => {
    if (runs.length > 0 && runs[activeRunIndex]) {
      return runs[activeRunIndex];
    }
    return veteran;
  }, [runs, activeRunIndex, veteran]);

  const shareVm = usePartnerShareViewModel(currentRun);

  const partnerModel = useMemo(
    () => (currentRun ? buildPartnerCardModel(currentRun) : null),
    [currentRun],
  );

  const charaMeta = useMemo(() => {
    if (character) return character;
    if (currentRun) {
      return charactersById.get(currentRun.card_id) || null;
    }
    return null;
  }, [character, currentRun]);

  const parent1Chara = useMemo(() => {
    const p1 = currentRun?.succession_chara_array?.find((p) => p.position_id === 10);
    if (!p1) return null;
    return {
      chara: charactersById.get(p1.card_id) || null,
      cardId: p1.card_id,
      factors: p1.factor_info_array || [],
    };
  }, [currentRun]);

  const parent2Chara = useMemo(() => {
    const p2 = currentRun?.succession_chara_array?.find((p) => p.position_id === 20);
    if (!p2) return null;
    return {
      chara: charactersById.get(p2.card_id) || null,
      cardId: p2.card_id,
      factors: p2.factor_info_array || [],
    };
  }, [currentRun]);

  const raceParams = activeRaceParameters;
  const activeTargetSkillsMap = useMemo(() => {
    return extractActiveParentTargetSkills(parentSkills, course, runningStyle, raceParams);
  }, [parentSkills, course, runningStyle, raceParams]);
  const hasTargetSkills = activeTargetSkillsMap.size > 0;

  const targetFactorMatch = useMemo(() => {
    if (!currentRun || !hasTargetSkills) return { count: 0, matchedSkills: [] };
    return evaluateVeteranTargetFactors(currentRun, activeTargetSkillsMap);
  }, [currentRun, activeTargetSkillsMap, hasTargetSkills]);

  const isTargetSkill = (sid: number): boolean => {
    if (!hasTargetSkills) return false;
    if (activeTargetSkillsMap.has(sid)) return true;
    const gold = getInheritableSkillForGold(sid);
    if (gold && activeTargetSkillsMap.has(gold.whiteId)) return true;
    const uniq = getInheritableSkillForUnique(sid);
    if (uniq && activeTargetSkillsMap.has(uniq)) return true;
    return false;
  };

  const isTargetFactor = (f: DecodedFactor): boolean => {
    if (!hasTargetSkills || !f.skillIds) return false;
    return f.skillIds.some((sid) => isTargetSkill(sid));
  };

  const scopedFactors: DecodedFactor[] = useMemo(() => {
    if (!currentRun) return [];
    let factorArray: KyumaruFactorInfo[] = [];
    if (lineageScope === "self") {
      factorArray = currentRun.factor_info_array || [];
    } else if (lineageScope === "parent1") {
      factorArray = parent1Chara?.factors || [];
    } else if (lineageScope === "parent2") {
      factorArray = parent2Chara?.factors || [];
    }
    return factorArray.map((f) => localizeSpark(decodeFactor(f.factor_id)));
  }, [currentRun, lineageScope, parent1Chara, parent2Chara]);

  const factorGroups = useMemo(() => {
    const blue: DecodedFactor[] = [];
    const pink: DecodedFactor[] = [];
    const green: DecodedFactor[] = [];
    const white: DecodedFactor[] = [];

    for (const f of scopedFactors) {
      if (f.type === "blue") blue.push(f);
      else if (f.type === "pink") pink.push(f);
      else if (f.type === "green") green.push(f);
      else white.push(f);
    }

    green.sort((a, b) => {
      const aIsTarget = isTargetFactor(a) ? 0 : 1;
      const bIsTarget = isTargetFactor(b) ? 0 : 1;
      if (aIsTarget !== bIsTarget) return aIsTarget - bIsTarget;
      return b.stars - a.stars;
    });

    white.sort((a, b) => {
      const aIsTarget = isTargetFactor(a) ? 0 : 1;
      const bIsTarget = isTargetFactor(b) ? 0 : 1;
      if (aIsTarget !== bIsTarget) return aIsTarget - bIsTarget;
      const order = (cat?: string) => (cat === "skill" ? 1 : cat === "race" ? 2 : cat === "scenario" ? 3 : 4);
      return order(a.category) - order(b.category) || b.stars - a.stars || a.name.localeCompare(b.name);
    });

    return { blue, pink, green, white };
  }, [scopedFactors, hasTargetSkills, activeTargetSkillsMap]);

  const learnedSkillsList = useMemo(() => {
    if (!currentRun?.skill_array) return [];
    const q = skillQuery.trim().toLowerCase();

    const list = currentRun.skill_array.map((item: KyumaruLearnedSkill) => {
      const skill = skillsById.get(item.skill_id);
      return {
        skillId: item.skill_id,
        level: item.level,
        skill,
        nameEn: skill?.nameEn || "Unknown Skill",
        nameJp: skill?.nameJp || "",
        descEn: skill?.descEn || "",
        rarity: skill?.rarity ?? 1,
        iconId: skill?.iconId ?? null,
      };
    });

    list.sort((a, b) => {
      return (b.rarity || 1) - (a.rarity || 1) || b.level - a.level || a.nameEn.localeCompare(b.nameEn);
    });

    if (!q) return list;
    return list.filter(
      (s) =>
        s.nameEn.toLowerCase().includes(q) ||
        s.nameJp.toLowerCase().includes(q) ||
        s.descEn.toLowerCase().includes(q),
    );
  }, [currentRun, skillQuery]);

  const lineageScopeOptions = useMemo<readonly SegmentedTabOption<LineageScope>[]>(() => {
    const opts: SegmentedTabOption<LineageScope>[] = [
      {
        value: "self",
        label: `Self Factors (${currentRun?.factor_info_array?.length || 0})`,
      },
    ];
    if (parent1Chara) {
      opts.push({
        value: "parent1",
        label: `P1: ${parent1Chara.chara?.nameEn || "Parent 1"} (${parent1Chara.factors.length})`,
      });
    }
    if (parent2Chara) {
      opts.push({
        value: "parent2",
        label: `P2: ${parent2Chara.chara?.nameEn || "Parent 2"} (${parent2Chara.factors.length})`,
      });
    }
    return opts;
  }, [currentRun, parent1Chara, parent2Chara]);

  if (!isOpen || !currentRun || !partnerModel) return null;

  const charId = charaMeta?.charId || 0;
  const cardId = currentRun.card_id;
  const avatarUrl = charId && cardId ? getCharacterImageUrl(charId, cardId) : "";
  const nameEn = charaMeta?.nameEn || currentRun.name || partnerModel.nameEn;
  const nameJp = charaMeta?.nameJp || partnerModel.nameJp;
  const titleEn = charaMeta?.titleEn || charaMeta?.titleJp || partnerModel.titleEn || `Costume ${cardId}`;

  const rankIconSrc = veteranRankIconSrc(currentRun.rank);
  const totalSkillsCount = currentRun.skill_array?.length || 0;
  const totalFactorsCount = currentRun.factor_info_array?.length || 0;
  const supportCount = partnerModel.supportCards.length;
  const winsCount = partnerModel.wins.length;

  return (
    <AppDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={nameEn}
      ariaLabel={nameEn}
      size="full"
      overlayClassName="z-[350]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      header={
        <div className="bg-[var(--bg-panel)]">
          {/* Solid Turf Hero Bar */}
          <div className="border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] p-4 text-[var(--topbar-ink)]">
            <div className="flex items-start justify-between gap-3">
              {/* Uma Identity */}
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/15 p-0.5">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={nameEn}
                      className="h-full w-full origin-top translate-y-[2%] scale-[1.65] object-contain filter drop-shadow-xs"
                    />
                  ) : (
                    <BrandMark className="h-8 w-8 opacity-80" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-base font-bold leading-snug text-[var(--topbar-ink)]">
                      {nameEn}
                    </h3>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--topbar-accent)]">
                    {titleEn}
                    {nameJp && (
                      <span lang="ja" className="ml-1.5 text-[var(--topbar-ink)]/75">
                        {nameJp}
                      </span>
                    )}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <img
                      src={rankIconSrc}
                      alt={`Rank ${currentRun.rank}`}
                      className="h-4 w-auto object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <span className="font-mono text-xs font-bold tracking-tight tabular-nums text-[var(--topbar-ink)]">
                      {currentRun.rank_score?.toLocaleString()} pts
                    </span>
                    {currentRun.create_time && (
                      <span className="ml-0.5 font-mono text-[10px] tabular-nums text-[var(--topbar-ink)]/75">
                        • {currentRun.create_time}
                      </span>
                    )}
                    {runs.length > 1 && (
                      <span className="ml-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--topbar-ink)]/85">
                        Run #{activeRunIndex + 1} of {runs.length}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Parenting, Share & Close Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {parentNotice && (
                  <span className="rounded-md border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--topbar-ink)] animate-in fade-in duration-150">
                    {parentNotice}
                  </span>
                )}

                <AppButton
                  variant="quiet"
                  onPress={() => {
                    setParent1(currentRun);
                    setParentNotice("Assigned Parent 1!");
                    setTimeout(() => setParentNotice(null), 2500);
                  }}
                  className="rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--topbar-ink)] hover:bg-[var(--topbar-wash)]/25 hover:text-[var(--topbar-ink)]"
                  title="Assign to Parent 1 in Parenting Hub"
                >
                  + P1
                </AppButton>
                <AppButton
                  variant="quiet"
                  onPress={() => {
                    setParent2(currentRun);
                    setParentNotice("Assigned Parent 2!");
                    setTimeout(() => setParentNotice(null), 2500);
                  }}
                  className="rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--topbar-ink)] hover:bg-[var(--topbar-wash)]/25 hover:text-[var(--topbar-ink)]"
                  title="Assign to Parent 2 in Parenting Hub"
                >
                  + P2
                </AppButton>
                <AppButton
                  variant="quiet"
                  onPress={shareVm.commands.open}
                  className="rounded-lg border border-black/15 bg-[var(--gold)] px-2.5 py-1 text-xs font-semibold text-[#2E1F08] shadow-[var(--btn-sheen)] hover:bg-[var(--gold-hover)] hover:text-[#2E1F08]"
                  title="Share this trained uma as a partner card"
                >
                  <LinkIcon className="h-3.5 w-3.5" /> Share
                </AppButton>

                <AppButton
                  variant="quiet"
                  onPress={onClose}
                  className="rounded-lg border border-[var(--topbar-ink)]/20 bg-black/20 p-1.5 text-[var(--topbar-ink)] hover:bg-black/35 hover:text-[var(--topbar-ink)]"
                  iconOnly
                  aria-label="Close"
                >
                  <XIcon className="h-4 w-4" />
                </AppButton>
              </div>
            </div>

            {/* Multi-Run Switcher */}
            {runs.length > 1 && (
              <div className="mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-[var(--topbar-ink)]/15 pb-0.5 pt-2.5 scrollbar-none">
                <span className="mr-1 shrink-0 text-[11px] font-medium text-[var(--topbar-ink)]/80">Runs:</span>
                {runs.map((r, idx) => (
                  <AppButton
                    key={r.trained_chara_id || idx}
                    aria-pressed={activeRunIndex === idx}
                    variant="quiet"
                    onPress={() => setActiveRunIndex(idx)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      activeRunIndex === idx
                        ? "bg-[var(--topbar-active-bg)] text-[var(--topbar-active-ink)] hover:bg-[var(--topbar-active-bg)] hover:text-[var(--topbar-active-ink)]"
                        : "border border-[var(--topbar-ink)]/20 bg-[var(--topbar-wash)]/10 text-[var(--topbar-ink)] hover:bg-[var(--topbar-wash)]/20 hover:text-[var(--topbar-ink)]"
                    }`}
                  >
                    <span>#{idx + 1}</span>
                    {idx === 0 && <span className="ml-1 text-[10px] opacity-80">(Top)</span>}
                    <span className="ml-1.5 font-mono font-bold tabular-nums">{r.rank_score?.toLocaleString()}</span>
                  </AppButton>
                ))}
              </div>
            )}
          </div>

          {/* 5 Stats & Aptitudes Shelf */}
          <div className="space-y-3 border-b border-[var(--divider)] bg-[var(--bg-subtle)] px-4 py-3">
            {/* 5 Stats Grid */}
            <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-2 text-center shadow-[var(--card-shadow)]">
              {partnerModel.stats.map((stat, idx) => {
                const statVars = ["var(--st-spd)", "var(--st-sta)", "var(--st-pwr)", "var(--st-gut)", "var(--st-wit)"];
                return (
                  <div key={stat.label} className="flex flex-col items-center">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--ink-2)]">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statVars[idx] }} aria-hidden="true" />
                      <span>{stat.label}</span>
                    </div>
                    <div className="font-mono text-xs font-bold tabular-nums text-[var(--ink-1)]">
                      {stat.value}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Aptitudes Shelf using AptitudeGradeGrid */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { title: "Surface:", items: partnerModel.aptitudes.surface, cols: 2 as const },
                { title: "Distance:", items: partnerModel.aptitudes.distance, cols: 4 as const },
                { title: "Style:", items: partnerModel.aptitudes.style, cols: 4 as const },
              ].map((group) => (
                <div key={group.title} className="space-y-1">
                  <span className="block text-[11px] font-medium text-[var(--ink-3)]">
                    {group.title}
                  </span>
                  <AptitudeGradeGrid
                    items={group.items.map((apt) => ({
                      label: apt.label,
                      shortLabel: apt.label.slice(0, 3),
                      grade: apt.grade,
                    }))}
                    mode="compact"
                    columns={group.cols}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      }
    >
      {/* Tab Navigation (Learned Skills vs Sparks/Factors vs Deck & G1 Wins) */}
      <div className="flex shrink-0 items-center justify-between overflow-x-auto border-b border-[var(--divider)] bg-[var(--bg-panel)] px-4 pt-2">
        <div className="flex gap-2">
          <AppButton
            variant="quiet"
            aria-pressed={activeTab === "skills"}
            onPress={() => setActiveTab("skills")}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-b-none rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold ${
              activeTab === "skills"
                ? "border-[var(--turf-fill)] text-[var(--turf-ink)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink-1)]"
            }`}
          >
            <span>Learned Skills</span>
            <Badge size="compact" tone="neutral" className="font-mono font-semibold tabular-nums">
              {totalSkillsCount}
            </Badge>
          </AppButton>

          <AppButton
            variant="quiet"
            aria-pressed={activeTab === "factors"}
            onPress={() => setActiveTab("factors")}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-b-none rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold ${
              activeTab === "factors"
                ? "border-[var(--turf-fill)] text-[var(--turf-ink)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink-1)]"
            }`}
          >
            <span>Sparks & Factors</span>
            <Badge size="compact" tone="neutral" className="font-mono font-semibold tabular-nums">
              {totalFactorsCount}
            </Badge>
            {targetFactorMatch.count > 0 && (
              <Badge size="compact" tone="turf" emphasis="solid" className="font-bold">
                +{targetFactorMatch.count} target
              </Badge>
            )}
          </AppButton>

          <AppButton
            variant="quiet"
            aria-pressed={activeTab === "details"}
            onPress={() => setActiveTab("details")}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-b-none rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold ${
              activeTab === "details"
                ? "border-[var(--turf-fill)] text-[var(--turf-ink)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink-1)]"
            }`}
          >
            <DeckIcon className="h-3.5 w-3.5" />
            <span>Deck & G1 Wins</span>
            <Badge size="compact" tone="neutral" className="font-mono font-semibold tabular-nums">
              {supportCount} / {winsCount}
            </Badge>
          </AppButton>
        </div>
      </div>

      {/* Scrollable Content Body */}
      <div className="flex-1 space-y-4 overflow-y-auto bg-[var(--bg-canvas)] p-4">
        {/* TAB 1: LEARNED SKILLS (Core Skill Row UI without #id) */}
        {activeTab === "skills" && (
          <div className="space-y-3 animate-in fade-in duration-200 ease-out-quart">
            <PickerSearchBar
              value={skillQuery}
              onChange={setSkillQuery}
              placeholder="Search acquired skills by English or Japanese name..."
              autoFocus
            />

            {learnedSkillsList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-panel)] p-8 text-center text-xs text-[var(--ink-3)]">
                {skillQuery ? "No learned skills match your search." : "No learned skills recorded for this run."}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--divider)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
                {learnedSkillsList.map((item) => {
                  const isUnique = item.rarity === 3 || item.level > 1;
                  const rStyle = getSkillRarityStyle(item.rarity);

                  return (
                    <li
                      key={item.skillId}
                      className={`border-l-4 px-3.5 py-2.5 transition-colors ${getSkillRarityStripeClass(
                        item.rarity,
                      )} ${rStyle.bgClass ?? "bg-[var(--bg-panel)]"} hover:brightness-[0.98] dark:hover:brightness-110`}
                    >
                      <SkillItem
                        skill={{
                          id: item.skillId,
                          iconId: item.iconId,
                          nameEn: item.nameEn,
                          nameJp: item.nameJp,
                          descEn: item.descEn,
                          rarity: item.rarity,
                        }}
                        size="md"
                        trailing={
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isTargetSkill(item.skillId) && (
                              <Badge
                                size="compact"
                                tone="turf"
                                icon={<TargetIcon className="h-3 w-3" />}
                                className="font-semibold"
                              >
                                Target
                              </Badge>
                            )}
                            {isUnique && (
                              <Badge size="standard" tone="gold" className="font-mono font-bold tabular-nums">
                                Lv {item.level}
                              </Badge>
                            )}
                          </div>
                        }
                      >
                        {item.descEn && (
                          <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-[var(--ink-2)]">
                            {item.descEn}
                          </p>
                        )}
                      </SkillItem>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* TAB 2: SPARKS & FACTORS */}
        {activeTab === "factors" && (
          <div className="space-y-4 animate-in fade-in duration-200 ease-out-quart">
            {/* Lineage Scope Switcher */}
            <SegmentedTabs
              ariaLabel="Lineage spark scope"
              options={lineageScopeOptions}
              value={lineageScope}
              onChange={setLineageScope}
              size="sm"
              className="max-w-full overflow-x-auto"
            />

            {/* TARGET FACTORS MATCHED FROM PARENT DECK */}
            {hasTargetSkills && (
              <div className="space-y-3 rounded-xl border border-[var(--turf-line)] bg-[var(--turf-soft)]/55 p-3.5 shadow-[var(--card-shadow)] sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TargetIcon className="h-4 w-4 shrink-0 text-[var(--turf-ink)]" />
                    <div>
                      <h4 className="text-xs font-semibold text-[var(--turf-ink)]">
                        Target factors from Parent Deck
                      </h4>
                      <p className="text-[11px] text-[var(--ink-2)]">
                        Sparks across this horse&apos;s 3-generation lineage matching your current Parent Deck skills
                      </p>
                    </div>
                  </div>
                  <Badge size="standard" tone="turf" className="font-semibold">
                    {targetFactorMatch.count} Matched
                  </Badge>
                </div>

                {targetFactorMatch.count === 0 ? (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-3 text-center text-xs text-[var(--ink-3)]">
                    No target factors matched in this horse&apos;s 3-generation bloodline.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    {targetFactorMatch.matchedSkills.map((m) => {
                      const sk = skillsById.get(m.skillId);
                      return (
                        <div
                          key={m.skillId}
                          className="flex items-start justify-between gap-2 rounded-xl border border-[var(--turf-line)] bg-[var(--bg-panel)] p-2.5 shadow-[var(--card-shadow)]"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            {sk && (
                              <SkillIcon
                                iconId={sk.iconId}
                                name={sk.nameEn}
                                className="mt-0.5 h-6 w-6 flex-none object-contain drop-shadow-2xs"
                              />
                            )}
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-semibold leading-snug text-[var(--ink-1)]">
                                {m.skillNameEn}
                              </span>
                              <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">
                                {m.skillNameJa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {m.occurrences.map((occ, idx) => (
                                  <span
                                    key={idx}
                                    className={`rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
                                      occ.origin === "self"
                                        ? "border-[#549EE0]/35 bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]"
                                        : occ.origin === "parent1"
                                          ? "border-[#6C44A8]/35 bg-[#F2ECFA] text-[#5B3B8C] dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7]"
                                          : "border-[var(--game-pink-line)] bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]"
                                    }`}
                                  >
                                    {occ.originLabel} ({occ.stars}★)
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <Badge size="standard" tone="gold" className="font-bold">
                            {"★".repeat(m.maxStars)}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4 Factor Categories */}
            <div className="space-y-4">
              {/* 1. BLUE STAT FACTORS */}
              {factorGroups.blue.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#3A84C8]" />
                    <h4 className="text-xs font-semibold text-[var(--ink-1)]">
                      Blue stat sparks
                    </h4>
                  </div>

                  <div className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
                    {factorGroups.blue.map((f, idx) => {
                      const statBonus = f.stars === 3 ? "+21" : f.stars === 2 ? "+12" : "+5";
                      return (
                        <div key={f.factorId || idx} className="flex items-center justify-between gap-3 p-3">
                          <div>
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold text-[var(--ink-1)]">
                                {f.nameEn || f.name}
                              </span>
                              {f.nameJa && (
                                <span lang="ja" className="text-[11px] text-[var(--ink-3)]">
                                  {f.nameJa}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--ink-2)]">
                              Increases starting stat by{" "}
                              <strong className="font-mono font-semibold text-[#245F94] dark:text-[#9FD0F8]">{statBonus}</strong> at Career start & Inspiration events
                            </p>
                          </div>

                          <Badge size="comfortable" tone="blue" className="font-bold">
                            {"★".repeat(f.stars)}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. PINK APTITUDE FACTORS */}
              {factorGroups.pink.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--game-pink)]" />
                    <h4 className="text-xs font-semibold text-[var(--ink-1)]">
                      Pink aptitude sparks
                    </h4>
                  </div>

                  <div className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
                    {factorGroups.pink.map((f, idx) => (
                      <div key={f.factorId || idx} className="flex items-center justify-between gap-3 p-3">
                        <div>
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-[var(--ink-1)]">
                              {f.nameEn || f.name}
                            </span>
                            {f.nameJa && (
                              <span lang="ja" className="text-[11px] text-[var(--ink-3)]">
                                {f.nameJa}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--ink-2)]">
                            Boosts aptitude grade before run and during Inspiration (up to S rank)
                          </p>
                        </div>

                        <Badge size="comfortable" tone="pink" className="font-bold">
                          {"★".repeat(f.stars)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. GREEN UNIQUE FACTORS */}
              {factorGroups.green.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--game-green)]" />
                    <h4 className="text-xs font-semibold text-[var(--ink-1)]">
                      Green unique sparks
                    </h4>
                  </div>

                  <div className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
                    {factorGroups.green.map((f, idx) => {
                      const grantedSkills = (f.skillIds || []).map((id) => skillsById.get(id)).filter(Boolean);
                      const isTarget = isTargetFactor(f);

                      return (
                        <div
                          key={f.factorId || idx}
                          className={`space-y-2 p-3 transition-colors ${
                            isTarget ? "bg-[var(--turf-soft)]/50" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[var(--ink-1)]">
                                  {f.nameEn || f.name}
                                </span>
                                {isTarget && (
                                  <Badge
                                    size="compact"
                                    tone="turf"
                                    icon={<TargetIcon className="h-3 w-3" />}
                                    className="font-semibold"
                                  >
                                    Target Skill
                                  </Badge>
                                )}
                              </div>
                              {f.nameJa && (
                                <p lang="ja" className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                                  {f.nameJa}
                                </p>
                              )}
                            </div>

                            <Badge size="comfortable" tone="emerald" className="font-bold">
                              {"★".repeat(f.stars)}
                            </Badge>
                          </div>

                          {grantedSkills.length > 0 && (
                            <div className="border-t border-[var(--divider)] pt-1.5">
                              <span className="mb-1 block text-[10px] font-semibold text-[var(--ink-3)]">
                                Provides inherited skill:
                              </span>
                              <div className="flex flex-wrap gap-2">
                                {grantedSkills.map((sk) => (
                                  <SkillHoverCard
                                    key={sk!.id}
                                    skillId={sk!.id}
                                    fallbackSkill={sk}
                                    className="group inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--turf-line)] bg-[var(--turf-soft)]/70 px-2.5 py-1 transition-colors hover:bg-[var(--turf-soft)]"
                                  >
                                    <SkillIcon
                                      iconId={sk!.iconId}
                                      name={sk!.nameEn}
                                      className="h-5 w-5 flex-none object-contain drop-shadow-2xs"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span className="truncate text-xs font-semibold leading-snug text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                                          {sk!.nameEn}
                                        </span>
                                        <span className="text-[10px] text-[var(--ink-3)] opacity-60 group-hover:text-[var(--turf-ink)]">
                                          ↗
                                        </span>
                                      </div>
                                      {sk!.nameJp && (
                                        <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">
                                          {sk!.nameJp}
                                        </p>
                                      )}
                                    </div>
                                  </SkillHoverCard>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. WHITE FACTORS (Skills, Races, Scenarios) */}
              {factorGroups.white.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--ink-3)]" />
                    <h4 className="text-xs font-semibold text-[var(--ink-1)]">
                      White sparks ({factorGroups.white.length})
                    </h4>
                  </div>

                  <div className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]">
                    {factorGroups.white.map((f, idx) => {
                      const grantedSkills = (f.skillIds || []).map((id) => skillsById.get(id)).filter(Boolean);
                      const isTarget = isTargetFactor(f);

                      return (
                        <div
                          key={f.factorId || idx}
                          className={`space-y-2 p-3 transition-colors ${
                            isTarget ? "bg-[var(--turf-soft)]/50" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-semibold text-[var(--ink-1)]">
                                  {f.nameEn || f.name}
                                </span>
                                {f.category && (
                                  <Badge size="compact" tone="neutral" className="capitalize font-semibold">
                                    {f.category}
                                  </Badge>
                                )}
                                {isTarget && (
                                  <Badge
                                    size="compact"
                                    tone="turf"
                                    icon={<TargetIcon className="h-3 w-3" />}
                                    className="font-semibold"
                                  >
                                    Target Skill
                                  </Badge>
                                )}
                              </div>
                              {f.nameJa && f.nameJa !== f.nameEn && (
                                <p lang="ja" className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">
                                  {f.nameJa}
                                </p>
                              )}
                            </div>

                            <Badge size="comfortable" tone={isTarget ? "turf" : "neutral"} className="font-bold">
                              {"★".repeat(f.stars)}
                            </Badge>
                          </div>

                          {grantedSkills.length > 0 && (
                            <div className="border-t border-[var(--divider)] pt-1.5">
                              <span className="mb-1 block text-[10px] font-semibold text-[var(--ink-3)]">
                                Provides hint for skill:
                              </span>
                              <div className="flex flex-wrap gap-2">
                                {grantedSkills.map((sk) => (
                                  <SkillHoverCard
                                    key={sk!.id}
                                    skillId={sk!.id}
                                    fallbackSkill={sk}
                                    className="group inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] px-2.5 py-1 transition-colors hover:border-[var(--turf-line)] hover:bg-[var(--turf-soft)]"
                                  >
                                    <SkillIcon
                                      iconId={sk!.iconId}
                                      name={sk!.nameEn}
                                      className="h-5 w-5 flex-none object-contain drop-shadow-2xs"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span className="truncate text-xs font-semibold leading-snug text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                                          {sk!.nameEn}
                                        </span>
                                        <span className="text-[10px] text-[var(--ink-3)] opacity-60 group-hover:text-[var(--turf-ink)]">
                                          ↗
                                        </span>
                                      </div>
                                      {sk!.nameJp && (
                                        <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">
                                          {sk!.nameJp}
                                        </p>
                                      )}
                                    </div>
                                  </SkillHoverCard>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SUPPORT DECK USED & G1 WINS (Merged PartnerCard model) */}
        {activeTab === "details" && (
          <div className="space-y-6 animate-in fade-in duration-200 ease-out-quart">
            {/* 6 Support Cards Used */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-1)]">
                  <DeckIcon className="h-3.5 w-3.5 text-[var(--turf-ink)]" />
                  Support Cards Used
                </h4>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">{supportCount} / 6</span>
              </div>

              {partnerModel.supportCards.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-panel)] p-6 text-center text-xs text-[var(--ink-3)]">
                  No support cards recorded for this run.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {partnerModel.supportCards.map((card) => (
                    <AriaLink
                      key={card.id}
                      href={`/supports/${card.id}`}
                      onPress={onClose}
                      className="group min-w-0 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-1.5 shadow-[var(--card-shadow)] transition-colors hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative">
                        <img
                          src={card.imageUrl}
                          alt={card.nameEn}
                          loading="lazy"
                          className="aspect-square w-full rounded-lg bg-[var(--bg-subtle)] object-cover"
                        />
                        <span
                          className={`absolute left-1 top-1 rounded-md px-1 text-[9px] ${
                            RARITY_META[card.rarity]?.chip ?? RARITY_META[3].chip
                          }`}
                        >
                          {RARITY_META[card.rarity]?.label ?? "SSR"}
                        </span>
                        <span className="absolute bottom-1 right-1 inline-flex w-11 items-center justify-center rounded-md bg-[#171319]/85 px-1 font-mono text-[10px] font-semibold tabular-nums text-white">
                          {card.lbLabel}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-semibold leading-snug text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                        {card.nameEn}
                      </p>
                      {card.nameJp && (
                        <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">
                          {card.nameJp}
                        </p>
                      )}
                    </AriaLink>
                  ))}
                </div>
              )}
            </section>

            {/* G1 Wins */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-1)]">
                  <TrophyIcon className="h-3.5 w-3.5 text-[var(--gold-dark)] dark:text-[var(--gold)]" />
                  G1 Wins
                </h4>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">{winsCount}</span>
              </div>

              {partnerModel.wins.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-panel)] p-6 text-center text-xs text-[var(--ink-3)]">
                  No G1 wins recorded for this run.
                </p>
              ) : (
                <ul className="grid grid-cols-1 gap-x-4 divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] px-3 py-1 shadow-[var(--card-shadow)] sm:grid-cols-2 md:grid-cols-3">
                  {partnerModel.wins.map((win) => (
                    <li key={win.id} className="min-w-0 py-2">
                      <p className="truncate text-xs font-semibold text-[var(--ink-1)]">
                        {win.name}
                      </p>
                      {win.nameJp && (
                        <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">
                          {win.nameJp}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>

      <PartnerShareSheet vm={shareVm} umaName={nameEn} />
    </AppDialog>
  );
}
