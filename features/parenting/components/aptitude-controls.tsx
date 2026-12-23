"use client";

import { useEffect, type ReactNode } from "react";
import { RadioGroup, Radio } from "react-aria-components/RadioGroup";
import { CheckboxGroup, Checkbox } from "react-aria-components/CheckboxGroup";
import { APTITUDE_KEYS, type AptitudeKey, type AptitudeProjection, type BranchAssessment, type TargetRank } from "@/lib/parenting/loop-planner";
import { getAptitudeGradeStyle } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { ParentingPopover } from "./parenting-popover";

const GROUPS = [APTITUDE_KEYS.slice(0, 2), APTITUDE_KEYS.slice(2, 6), APTITUDE_KEYS.slice(6)] as const;
const BASE_RANKS = ["G", "F", "E", "D", "C", "B", "A", "S"];
const TARGET_RANKS = ["E", "D", "C", "B", "A"] as const;

/** Lowest selectable target rank for a base: pink only ever raises aptitude,
 * so targets below the parent's own base are unreachable. "?" (no parent
 * picked) and G/F bases leave the whole ladder open. */
function targetFloorIndex(base: string): number {
  const baseIndex = BASE_RANKS.indexOf(base);
  if (baseIndex < 0 || baseIndex <= BASE_RANKS.indexOf("E")) return 0;
  return Math.min(TARGET_RANKS.length - 1, baseIndex - BASE_RANKS.indexOf("E"));
}
function baseLocksTarget(base: string): boolean {
  return BASE_RANKS.indexOf(base) >= BASE_RANKS.indexOf("A");
}
export const SHORT: Record<AptitudeKey, string> = { Turf: "Turf", Dirt: "Dirt", Sprint: "Spr", Mile: "Mile", Medium: "Med", Long: "Long", Runner: "Run", Leader: "Lead", Betweener: "Bet", Chaser: "Chase" };
export const APTITUDE_LABEL: Record<AptitudeKey, string> = {
  Turf: "Turf", Dirt: "Dirt", Sprint: "Sprint", Mile: "Mile", Medium: "Medium", Long: "Long",
  Runner: "Runner", Leader: "Leader", Betweener: "Betweener", Chaser: "Chaser",
};
export const COMPACT_STYLE_LABEL: Partial<Record<AptitudeKey, string>> = {
  Sprint: "SPR", Mile: "MILE", Medium: "MED", Long: "LONG",
  Runner: "RUN", Leader: "LEAD", Betweener: "BTWN", Chaser: "CHASE",
};
export function AptitudeName({ value }: { value: AptitudeKey }) {
  const compact = COMPACT_STYLE_LABEL[value];
  return <>
    <span className={`parenting-aptitude-label-full${compact ? " parenting-aptitude-label-has-compact" : ""}`}>{APTITUDE_LABEL[value]}</span>
    {compact && <span aria-hidden="true" className="parenting-aptitude-label-compact">{compact}</span>}
  </>;
}
export const BUTTON = "min-h-9 rounded-lg px-2 text-xs font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-1)] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]";
export const CHOICE = "flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] px-1 text-xs font-semibold text-[var(--ink-1)] outline-none transition-colors hover:border-[var(--line-strong)] data-[selected]:border-black/15 data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] data-[disabled]:opacity-40";
const GENETIC_CHOICE = `${CHOICE} group data-[disabled]:cursor-not-allowed`;
export function AptitudeGrid({ render }: { render: (aptitude: AptitudeKey) => ReactNode }) {
  return <div className="space-y-1">{GROUPS.map((group, index) => <div key={index} className={`grid gap-1 ${index === 0 ? "grid-cols-2" : "grid-cols-4"}`} data-aptitude-group={["Surface", "Distance", "Style"][index]}>{group.map(render)}</div>)}</div>;
}
export function nextPinkStars(stars?: number) { return stars && stars >= 1 && stars <= 3 ? stars : 3; }
export interface SparkSource { label: string; pink?: AptitudeKey | null; stars?: number | null }
export function isProjectionBoosted(projection: AptitudeProjection): boolean {
  return projection.availablePinkStars > 0 || (projection.base !== "?" && projection.projected !== "?" && projection.base !== projection.projected);
}

/** White genetic (inheritance) eligibility for an aptitude: ≥6 pink stars in
 * the 3-generation lineage unlock it (≈40% roll), 12 stars guarantee it. */
export function geneticFarmability(assessment: BranchAssessment, aptitude: AptitudeKey): { stars: number; status: "guaranteed" | "possible" } | null {
  const stars = assessment.whiteFactors.find((item) => item.name === aptitude)?.availablePinkStars ?? 0;
  if (stars < 6) return null;
  return { stars, status: stars >= 12 ? "guaranteed" : "possible" };
}

export function projectionDisplayGrade(projection: AptitudeProjection): string {
  const baseGrade = projection.base === "?" ? "-" : projection.base;
  const grade = isProjectionBoosted(projection) && projection.projected !== "?" && projection.projected !== "-" ? projection.projected : baseGrade;
  return grade === "-" ? "?" : grade;
}

export function AptitudeCell({
  aptitude,
  assessment,
  label,
  sources,
  onTargetChange,
  isPinkFactor,
  allowTargetSelection = false,
  compactCell = false,
  isGeneticTarget = false,
}: {
  aptitude: AptitudeKey;
  assessment: BranchAssessment;
  label: string;
  sources: SparkSource[];
  onTargetChange?: (aptitude: AptitudeKey, rank: TargetRank | null) => void;
  isPinkFactor?: boolean;
  allowTargetSelection?: boolean;
  compactCell?: boolean;
  /** This aptitude is one of the slot's selected white genetic targets. */
  isGeneticTarget?: boolean;
}) {
  const projection = assessment.projections.find((item) => item.aptitude === aptitude)!;
  const result = projection.confidence === "unknown" ? "?" : projection.projected;
  const isBoosted = isProjectionBoosted(projection);
  const grade = projectionDisplayGrade(projection);
  const displayGrade = grade === "?" ? "-" : grade;
  const gradeStyle = getAptitudeGradeStyle(displayGrade);
  const genetic = geneticFarmability(assessment, aptitude);
  const geneticShort = genetic ? `Genetic ${genetic.status === "guaranteed" ? "100%" : "40%"} ☆${genetic.stars}` : "";
  const geneticTitle = genetic ? ` · ${geneticShort}${isGeneticTarget ? " · target" : ""}` : "";

  return (
    // Wrapper is the grid item so the hover bubble can sit outside the cell's overflow clip.
    <div className={`group/apt relative min-w-0 ${compactCell ? "w-full max-w-[4rem] justify-self-center" : "w-full"}`}>
    {genetic && (
      <span
        data-genetic-bubble
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[calc(100%-6px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#5B3B8C] px-2 py-0.5 text-[9px] font-semibold leading-tight text-white opacity-0 shadow-[var(--float-shadow)] transition-opacity duration-150 group-hover/apt:opacity-100 group-focus-within/apt:opacity-100 motion-reduce:transition-none dark:bg-[#6C44A8]"
      >
        {geneticShort}{isGeneticTarget ? " · Target" : ""}
      </span>
    )}
    <ParentingPopover
      label={`${label} ${aptitude}: base ${projection.base}, projected ${result}`}
      className={`parenting-aptitude-cell relative group flex ${compactCell ? "min-h-8" : "min-h-9"} w-full min-w-0 flex-col overflow-hidden rounded-md border text-center transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] ${
        genetic
          ? "border-[#7C4DDB] ring-2 ring-[#7C4DDB] z-1"
          : isBoosted
          ? "border-[var(--game-pink)] ring-2 ring-[var(--game-pink)] z-1"
          : isPinkFactor
          ? "border-[var(--game-pink-fill)] ring-1 ring-[var(--game-pink-fill)]"
          : "border-[var(--line)] hover:border-[var(--line-strong)]"
      }`}
      trigger={
        <div
          className="relative flex flex-col w-full"
          title={`${aptitude}: Base ${projection.base}${isBoosted ? ` → Boosted ${projection.projected} (${projection.availablePinkStars}★)` : ""}${geneticTitle}`}
          {...(genetic ? { "data-genetic-farmable": genetic.status } : {})}
          {...(genetic && isGeneticTarget ? { "data-genetic-target": "true" } : {})}
        >
          <div {...(genetic ? { "data-genetic-header": "" } : {})} className={`w-full border-b py-0.5 text-center ${compactCell ? "text-[8px] sm:text-[9px]" : "text-[8.5px] sm:text-[9.5px]"} font-semibold ${
            genetic
              ? "border-[var(--gold)] bg-[var(--gold)] text-[#2E1F08]"
              : isBoosted
              ? "border-[var(--game-pink-line)] bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]"
              : "border-[var(--divider)] bg-[var(--bg-subtle)] text-[var(--ink-2)]"
          }`}>
            <span className={`parenting-aptitude-label-full${COMPACT_STYLE_LABEL[aptitude] ? " parenting-aptitude-label-has-compact" : ""}`}>{APTITUDE_LABEL[aptitude]}</span>
            {COMPACT_STYLE_LABEL[aptitude] && <span aria-hidden="true" className="parenting-aptitude-label-compact">{COMPACT_STYLE_LABEL[aptitude]}</span>}
            {projection.target && (
              <span
                title={`Target ${projection.target}${projection.targetStatus === "met" ? " · met" : ""}`}
                className={`ml-0.5 inline-flex items-center rounded-[3px] px-[3px] py-px text-[7px] font-bold leading-none transition-colors ${
                  projection.targetStatus === "met"
                    ? "bg-[var(--turf-soft)] text-[var(--turf-ink)]"
                    : "bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                }`}
              >
                {projection.target}
              </span>
            )}
          </div>
          <div
            style={{
              backgroundColor:
                displayGrade === "-" || displayGrade === "?"
                  ? isPinkFactor
                    ? "var(--game-pink-fill)"
                    : "var(--bg-panel)"
                  : isPinkFactor
                    ? "var(--game-pink-fill)"
                    : gradeStyle.bgVar,
            }}
            className={`flex ${compactCell ? "h-5.5 sm:h-6.5" : "h-6 sm:h-7"} w-full items-center justify-center py-0.5`}
          >
            {displayGrade === "-" || displayGrade === "?" ? (
              <span className={`text-[11px] font-bold ${isPinkFactor ? "text-white" : "text-[var(--ink-3)]"}`}>?</span>
            ) : (
              <span
                data-aptitude-grade={displayGrade}
                className={`font-bold leading-none tabular-nums ${compactCell ? "text-xs" : "text-[13px]"} ${isPinkFactor ? "text-white" : gradeStyle.textClass}`}
              >
                {displayGrade}
              </span>
            )}
            {genetic && isGeneticTarget && (
              <span
                data-genetic-tag
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 rounded-tl-[4px] bg-[#5B3B8C] px-[3px] py-px text-[7px] font-bold leading-none text-white dark:bg-[#6C44A8]"
              >
                {genetic.status === "guaranteed" ? "100%" : "40%"}
              </span>
            )}
          </div>
        </div>
      }
    >
      <p className="text-sm font-semibold text-[var(--ink-1)]">{aptitude} · Base {projection.base} {isBoosted ? `→ Boosted ${projection.projected}` : ""}</p>
      <p className="mt-1 text-xs text-[var(--ink-2)]">{projection.availablePinkStars} pink ★ from ancestors pushing this up</p>
      {genetic && <p className="mt-1 text-xs font-semibold text-[#5B3B8C] dark:text-[#D9C6F7]">{geneticShort}{isGeneticTarget ? " · Target" : ""}</p>}
      {projection.confidence === "unknown" && projection.availablePinkStars > 0 && (
        <p className="mt-1 text-xs text-[var(--ink-3)]">Some ancestors not yet set. Current projection: {projection.projected}.</p>
      )}
      {assessment.partialLineage && <p className="mt-1 text-xs text-[var(--ink-3)]">Only the two declared GGGP inputs are included.</p>}
      {allowTargetSelection && onTargetChange && baseLocksTarget(projection.base) && (
        <div className="mt-2 border-t border-[var(--divider)] pt-2">
          <p className="text-xs text-[var(--ink-3)]">Base {projection.base} — already at the top rank, no target needed.</p>
          {projection.target && (
            <button type="button" onClick={() => onTargetChange(aptitude, null)} className={`${BUTTON} mt-1 max-w-20 flex-1`}>
              Clear
            </button>
          )}
        </div>
      )}
      {allowTargetSelection && onTargetChange && !baseLocksTarget(projection.base) && (
        <div className="mt-2 border-t border-[var(--divider)] pt-2">
          <RadioGroup
            aria-label={`${label} ${aptitude} target aptitude`}
            value={projection.target ?? ""}
            onChange={(rank) => onTargetChange(aptitude, rank as TargetRank)}
            className="flex gap-1"
          >
            {TARGET_RANKS.map((rank) => {
              const belowBase = TARGET_RANKS.indexOf(rank) < targetFloorIndex(projection.base);
              return (
                <Radio key={rank} value={rank} isDisabled={belowBase} className={`${CHOICE} flex-1`}>
                  <span title={belowBase ? `Below the parent's base ${projection.base}` : undefined}>{rank}</span>
                </Radio>
              );
            })}
          </RadioGroup>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--ink-2)]">
              {projection.targetStatus === "met"
                ? "Target met"
                : projection.target
                ? projection.missingPinkStars == null ? "Unknown requirement" : `+${projection.missingPinkStars}★ needed from known inputs`
                : "No target set"}
            </p>
            {projection.target && (
              <button type="button" onClick={() => onTargetChange(aptitude, null)} className={`${BUTTON} flex-1 max-w-20`}>
                Clear
              </button>
            )}
          </div>
        </div>
      )}
      <ul className="mt-2 border-t border-[var(--divider)] pt-2 text-xs text-[var(--ink-2)]">
        {sources.map((source) => <li key={source.label} className="py-1">{source.label}: {source.pink === undefined ? "Not set" : source.pink === null ? "No factor" : `${source.pink} ${source.stars ?? "?"}★`}</li>)}
      </ul>
    </ParentingPopover>
    </div>
  );
}
export function AptitudeTable(props: { assessment: BranchAssessment; label: string; sources: SparkSource[]; onTargetChange?: (aptitude: AptitudeKey, rank: TargetRank | null) => void; pinkFactor?: AptitudeKey | null }) {
  return (
    <div className="mt-2">
      <AptitudeGrid
        render={(aptitude) => (
          <AptitudeCell
            key={aptitude}
            aptitude={aptitude}
            isPinkFactor={props.pinkFactor === aptitude}
            allowTargetSelection={Boolean(props.onTargetChange)}
            {...props}
          />
        )}
      />
    </div>
  );
}
export function WhiteGeneticPicker({ label, targets, assessment, onChange, maxTargets = 3, className = "w-full min-w-0", compact = false, chipOnly = false, footerMode = false }: { label: string; targets: AptitudeKey[]; assessment: BranchAssessment; onChange: (targets: AptitudeKey[]) => void; maxTargets?: number; className?: string; compact?: boolean; chipOnly?: boolean; footerMode?: boolean }) {
  useEffect(() => {
    const validTargets = targets.filter((key) => {
      const factor = assessment.whiteFactors.find((item) => item.name === key);
      return factor && factor.availablePinkStars >= 6;
    });
    if (validTargets.length !== targets.length) {
      onChange(validTargets);
    }
  }, [targets, assessment.whiteFactors, onChange]);

  const popoverContent = (
    <div className="space-y-2">
      <p className="mb-2 text-xs font-semibold text-[var(--ink-1)]">Target genetic <span className="font-mono font-normal tabular-nums text-[var(--ink-3)]">{targets.length}/{maxTargets}</span></p>
      <CheckboxGroup
        aria-label="White genetic targets"
        value={targets}
        onChange={(keys) => onChange((keys as AptitudeKey[]).slice(0, maxTargets))}
      >
        <AptitudeGrid
          render={(key) => {
            const factor = assessment.whiteFactors.find((item) => item.name === key);
            const stars = factor?.availablePinkStars ?? 0;
            const isEligible = stars >= 6;
            const isMaxReached = targets.length >= maxTargets && !targets.includes(key);
            const isDisabled = !isEligible || isMaxReached;

            return (
              <Checkbox
                key={key}
                value={key}
                aria-label={key}
                isDisabled={isDisabled}
                className={`${GENETIC_CHOICE} ${
                  !isEligible
                    ? "cursor-not-allowed text-[var(--ink-3)]"
                    : stars >= 12
                    ? "font-bold"
                    : "font-semibold"
                }`}
              >
                <div
                  className="flex flex-col items-center justify-center leading-none py-0.5 w-full"
                  title={
                    !isEligible
                      ? `Requires ≥ 6★ pink factor (currently ${stars}★)`
                      : stars >= 12
                      ? `${key}: 12★ (Guaranteed)`
                      : `${key}: ${stars}★ (Eligible)`
                  }
                >
                  <span>{SHORT[key]}</span>
                  <span className={`text-[8px] mt-0.5 tabular-nums ${
                    !isEligible
                      ? "text-[var(--ink-3)]"
                      : stars >= 12
                      ? "text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)] font-bold group-data-[selected]:text-white"
                      : "text-[var(--game-pink)] font-semibold group-data-[selected]:text-white"
                  }`}>
                    {stars}★{isEligible ? stars >= 12 ? " · 100%" : " · ≈40%" : ""}
                  </span>
                </div>
              </Checkbox>
            );
          }}
        />
      </CheckboxGroup>
      <p className="text-xs text-[var(--ink-2)]">
        {targets.length >= maxTargets
          ? `Max ${maxTargets} genetics selected. Uncheck one to change.`
          : "Requires ≥ 6★ pink factor in 3-generation lineage to unlock."}
      </p>
      <p className="text-[10px] text-[var(--ink-3)]">White genetic roll odds: 6–11★ ≈40% · 12★ = 100%.</p>
      <div className="mt-2 flex border-t border-[var(--divider)] pt-2">
        <button type="button" onClick={() => onChange([])} className={`${BUTTON} flex-1`}>
          Clear targets
        </button>
      </div>
    </div>
  );

  if (footerMode) {
    const triggerText = targets.length
      ? targets.map((key) => SHORT[key]).join(" · ")
      : "Target genetic";
    return (
      <div className={className}>
        <ParentingPopover
          label={`${label} Target genetic`}
          className="group/footer flex items-center justify-center gap-1 sm:gap-1.5 w-full border-t border-[var(--divider)] bg-[var(--bg-subtle)]/75 px-2 py-1.5 sm:py-2 text-center cursor-pointer transition-colors hover:bg-[var(--bg-subtle)] outline-none focus-visible:ring-2 focus-visible:ring-[#7C4DDB] rounded-b-xl"
          trigger={
            <div className="flex items-center justify-center gap-1 sm:gap-1.5 w-full min-w-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2"
                stroke="currentColor"
                className="h-3 w-3 sm:h-3.5 sm:w-3.5 flex-none text-[var(--gold)] transition-transform group-hover/footer:scale-110"
                aria-hidden="true"
              >
                <g transform="translate(0 -1.2)">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 2.5 11.2 8.2M15.5 2.5 12.8 8.2" />
                  <circle cx="12" cy="15" r="6.8" />
                  <path d="M12 11.2 12.94 13.71 15.61 13.83 13.52 15.49 14.23 18.07 12 16.6 9.77 18.07 10.48 15.49 8.39 13.83 11.06 13.71Z" fill="currentColor" stroke="none" />
                </g>
              </svg>
              <span className={`truncate text-[9px] sm:text-[11px] font-semibold ${targets.length ? "text-[#5B3B8C] dark:text-[#D9C6F7]" : "text-[var(--ink-2)]"} group-hover/footer:text-[var(--ink-1)] transition-colors`}>
                {triggerText}
              </span>
            </div>
          }
        >
          {popoverContent}
        </ParentingPopover>
      </div>
    );
  }

  if (chipOnly) {
    return (
      <div className={className}>
        <ParentingPopover
          label={`${label} Target genetic`}
          className="parenting-aptitude-cell flex h-full min-h-6 w-full min-w-0 items-center justify-center gap-0.5 rounded-md border border-[#6C44A8]/35 bg-[#F2ECFA] px-1 py-0.5 text-center font-semibold text-[8.5px] sm:text-[9px] text-[#5B3B8C] transition-colors hover:border-[#6C44A8]/60 cursor-pointer dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7] outline-none focus-visible:ring-2 focus-visible:ring-[#7C4DDB]"
          trigger={
            <div className="flex items-center justify-center gap-0.5 w-full truncate">
              <span className="text-[9px] text-[#6C44A8] dark:text-[#D9C6F7] flex-none leading-none">○</span>
              <span className="truncate">{targets.length ? targets.map((key) => SHORT[key]).join("·") : "Targets"}</span>
            </div>
          }
        >
          {popoverContent}
        </ParentingPopover>
      </div>
    );
  }

  return (
    <div className={className}>
      <ParentingPopover
        label={`${label} Target genetic`}
        className={`${BUTTON} ${compact ? "h-8 min-h-8 text-[11px]" : "h-10 min-h-10"} w-full text-center flex items-center justify-center gap-1.5 font-semibold text-[#5B3B8C] bg-[#F2ECFA] hover:border-[#6C44A8]/60 border border-[#6C44A8]/35 dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7] rounded-lg py-1.5`}
        trigger={targets.length
          ? <span className="min-w-0 truncate">Target: {targets.map((key) => SHORT[key]).join(" · ")}</span>
          : <>Target genetic</>}
      >
        {popoverContent}
      </ParentingPopover>
    </div>
  );
}
