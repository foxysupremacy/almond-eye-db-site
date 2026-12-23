import React, { useState } from "react";
import type { SkillEvaluationResult } from "@/lib/evaluator";
import { EFFECT_LABELS } from "@/lib/skill-engine/describe";
import type { SkillEffectScalingResolution } from "@/lib/skill-scaling";
import type { TriggerBoostWindow } from "@/lib/race-impact/types";
import { TimerIcon, FlagIcon, ChevronDownIcon, ChevronUpIcon } from "@/app/common/ui/primitives/icons";

/**
 * Parses a string and wraps numbers, units, percentages, and mathematical formulas
 * in high-contrast styled badges with semantic colors (emerald for optimal/positive,
 * rose for dead/penalty, amber for warning/delayed, zinc for measurements).
 */
export function HighlightText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  if (!text) return null;

  // Tokenize text into words / numbers with units
  // Regex matches:
  // - Quantities with units: +0.40 m/s², -0.35 m/s, 1,466.7m, 1467m, +0m, +333m, 3.96s, ~79.2m, 100%, 5.5%, 2.2×
  // - Ranks: 1st, 2nd, 4th–7th, 1st–2nd
  // - Mathematical expressions: 2200m × 2/3 = 1466.7m
  // A unit must end there: "2/3 spurt" is not "3 s".
  const pattern =
    /([+−-]?\d+(?:,\d+)*(?:\.\d+)?\s*(?:m\/s²|m\/s|s|m|%|pts|km\/h)(?![a-z])|\b[+−-]\d+(?:,\d+)*(?:\.\d+)?m\b|\b\d+(?:,\d+)*(?:\.\d+)?\s*(?:m\/s²|m\/s|s|m|%|pts)\b|\b\d+(?:st|nd|rd|th)(?:–\d+(?:st|nd|rd|th))?\b|\b\d+(?:\.\d+)?×)/gi;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const matchStart = match.index;
    const matchEnd = pattern.lastIndex;
    const matchedStr = match[0];

    // Push preceding text
    if (matchStart > lastIndex) {
      parts.push(text.slice(lastIndex, matchStart));
    }

    // Determine semantic color
    const lower = matchedStr.toLowerCase();
    let badgeClass = "bg-[var(--bg-subtle)] text-[var(--ink-1)]";

    // Optimal / Positive
    if (
      lower.includes("+0m") ||
      lower.includes("+0.0m") ||
      lower.includes("+0.") ||
      lower.includes("100%") ||
      lower.includes("1st") ||
      (lower.includes("m/s") && !lower.startsWith("-") && !lower.startsWith("−"))
    ) {
      badgeClass = "bg-[var(--turf-soft)] text-[var(--turf-ink)] font-semibold";
    }
    // Severe / Dead / Zero
    else if (
      lower.includes("+333") ||
      lower.includes("+330") ||
      lower.includes("0%") ||
      lower.includes("0.0 m/s") ||
      lower.includes("0.0m/s") ||
      lower.includes("0m/s")
    ) {
      badgeClass =
        "bg-rose-100/80 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 font-semibold";
    }
    // Warning / Delayed
    else if (
      lower.includes("+63") ||
      lower.includes("+80") ||
      lower.includes("+83") ||
      lower.includes("40%") ||
      lower.includes("80%") ||
      lower.includes("late")
    ) {
      badgeClass = "bg-[var(--gold-soft)] text-[var(--gold-dark)] dark:text-amber-200 font-semibold";
    }

    parts.push(
      <span
        key={matchStart}
        className={`inline-block font-mono tabular-nums text-[11px] px-1 py-0.5 mx-0.5 rounded-md ${badgeClass}`}
      >
        {matchedStr}
      </span>
    );

    lastIndex = matchEnd;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <span className={className}>{parts}</span>;
}

/**
 * Formatted Effect Badge component that explicitly separates magnitude,
 * effect category, duration, and track travel distance into highlighted badges.
 */
export function FormattedEffectBadges({
  effects,
  baseTime,
  courseLength,
  effectScalings = [],
  boost = null,
  className = "",
}: {
  effects: Array<{ type: number; value: number; target?: number; target_details?: number }>;
  effectScalings?: SkillEffectScalingResolution[];
  baseTime: number | null | undefined;
  courseLength: number;
  /** This trigger's boost in the simulated race (the Race Lab chart's strip); without it, a flat 20 m/s estimate. */
  boost?: TriggerBoostWindow | null;
  className?: string;
}) {
  const hasDuration = baseTime != null && baseTime > 0 && Number.isFinite(baseTime);
  const durationS = boost ? boost.durationSeconds : hasDuration ? (baseTime! * courseLength) / 10_000_000 : 0;
  const distanceM = boost ? boost.endMeter - boost.startMeter : durationS * 20.0;

  const visible = effects.map((effect, effectIndex) => ({ effect, effectIndex })).filter(({ effect }) => {
    const meta = EFFECT_LABELS[effect.type];
    return !meta || meta.label !== "Internal";
  });

  if (visible.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {visible.map(({ effect: e, effectIndex }, idx) => {
        const meta = EFFECT_LABELS[e.type];
        if (!meta) return null;

        const scaling = effectScalings.find((item) => item.effectIndex === effectIndex);
        const precision = scaling && scaling.status !== "unchanged" ? 3 : 2;
        const scaled = e.value / meta.scale;
        const sign = scaled >= 0 ? "+" : "−";
        const magnitude = Math.abs(scaled);
        const abs = magnitude + Number.EPSILON * Math.max(1, magnitude);
        let numStr: string;
        let unitStr: string;

        if (meta.unit === "%") {
          numStr = Number(abs.toFixed(precision)).toString();
          unitStr = "%";
        } else if (meta.unit) {
          numStr = Number(abs.toFixed(precision)).toString();
          unitStr = ` ${meta.unit}`;
        } else {
          numStr = Math.round(abs).toString();
          unitStr = "";
        }

        const isAccel = e.type === 31;
        const isZenkaiAccel = e.type === 48;
        const isCurrentSpeed = e.type === 21 || e.type === 22;
        const isTargetSpeed = e.type === 27;
        const isHP = e.type === 9;

        const badgeTheme = isAccel
          ? "bg-[var(--game-green-soft)] text-[var(--game-green-ink)] border-[var(--game-green-line)]"
          : isZenkaiAccel
          ? "bg-teal-100 dark:bg-teal-950/80 text-teal-900 dark:text-teal-200 border-teal-300 dark:border-teal-700"
          : isCurrentSpeed
          ? "bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-pink-200 border-[var(--game-pink-line)]"
          : isTargetSpeed
          ? "bg-sky-100 dark:bg-sky-950/80 text-sky-900 dark:text-sky-200 border-sky-300 dark:border-sky-700"
          : isHP
          ? "bg-teal-100 dark:bg-teal-950/80 text-teal-900 dark:text-teal-200 border-teal-300 dark:border-teal-700"
          : "bg-[var(--bg-subtle)] text-[var(--ink-1)] border-[var(--line)]";

        return (
          <div
            key={idx}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs ${badgeTheme}`}
          >
            {/* Magnitude */}
            <span className="font-mono tabular-nums font-bold text-xs">
              {sign}
              {numStr}
              {unitStr}
            </span>

            {/* Label */}
            <span className="font-medium text-[11px] opacity-90">
              {meta.label}
              {isCurrentSpeed ? " (Instant)" : ""}
            </span>

            {/* Target Details */}
            {e.target && e.target !== 1 && (
              <span className="rounded-md bg-black/10 dark:bg-white/10 px-1 text-[9px] font-semibold">
                opponents
              </span>
            )}
            {(() => {
              if (!scaling || scaling.status === "unchanged" || scaling.status === "resolved") return null;
              const label = scaling.status === "assumed" ? "ASSUMED" : "UNSUPPORTED";
              return <span title={scaling.reason} className="rounded-md bg-[var(--gold-soft)] px-1 text-[9px] font-bold text-[var(--gold-dark)] dark:text-amber-200">{label}</span>;
            })()}
          </div>
        );
      })}

      {/* Duration Badge */}
      {durationS > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--gold)]/45 bg-[var(--gold-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--gold-dark)] dark:text-amber-200">
          <TimerIcon className="h-3.5 w-3.5 flex-none" />
          <span className="font-mono tabular-nums font-bold">{durationS.toFixed(2)}s</span>
        </span>
      )}

      {/* Distance Badge */}
      {distanceM > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-300/80 dark:border-cyan-700/80 bg-cyan-50 dark:bg-cyan-950/70 px-2 py-0.5 text-xs font-semibold text-cyan-900 dark:text-cyan-200">
          <FlagIcon className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300 flex-none" />
          <span className="font-mono tabular-nums font-bold">~{Math.round(distanceM)}m</span>
        </span>
      )}
    </div>
  );
}

/**
 * Compact Tactical Timing Strip for Hover Cards.
 */
export function TacticalTimingStrip({
  evaluation,
  className = "",
}: {
  evaluation: SkillEvaluationResult;
  className?: string;
}) {
  const { timingAnalysis } = evaluation;
  const spurtM = timingAnalysis.spurtMeters;
  const delay = timingAnalysis.delayFromSpurt;
  const durationS = timingAnalysis.durationSeconds;
  const durationM = timingAnalysis.durationMeters;

  const delayColor =
    delay === null
      ? "text-[var(--ink-3)]"
      : delay > 180
      ? "text-rose-600 dark:text-rose-400"
      : delay > 25
      ? "text-[var(--gold-dark)] dark:text-amber-300"
      : delay < 0
      ? "text-cyan-600 dark:text-cyan-400"
      : "text-[var(--turf-ink)]";

  const delayLabel =
    delay === null
      ? "N/A"
      : delay === 0
      ? "+0m (Instant)"
      : delay > 0
      ? `+${Math.round(delay)}m (${delay > 180 ? "Dead" : "Delayed"})`
      : `${Math.round(delay)}m (${timingAnalysis.connectsToLateRace ? "Carry-Over" : "Early"})`;

  return (
    <div className={`grid grid-cols-3 divide-x divide-[var(--divider)] text-center py-1 mt-1.5 ${className}`}>
      {/* 2/3 Spurt Line */}
      <div className="px-1.5">
        <span className="block text-[10px] font-medium text-[var(--ink-3)]">
          2/3 spurt line
        </span>
        <span className="font-mono tabular-nums font-semibold text-xs text-[var(--ink-1)]">
          {spurtM}m
        </span>
      </div>

      {/* Spurt Delay */}
      <div className="px-1.5">
        <span className="block text-[10px] font-medium text-[var(--ink-3)]">
          Spurt offset (ΔS)
        </span>
        <span className={`font-mono tabular-nums font-bold text-xs ${delayColor}`}>
          {delayLabel}
        </span>
      </div>

      {/* Duration on Course */}
      <div className="px-1.5">
        <span className="block text-[10px] font-medium text-[var(--ink-3)]">
          Course duration
        </span>
        <span className="font-mono tabular-nums font-semibold text-xs text-[var(--ink-1)]">
          {durationS > 0 ? `${durationS.toFixed(2)}s (~${Math.round(durationM)}m)` : "Instant"}
        </span>
      </div>
    </div>
  );
}

/**
 * Full Interactive Calculation Breakdown Panel for Track View.
 */
export function CalculationBreakdownPanel({
  evaluation,
  compact = false,
}: {
  evaluation: SkillEvaluationResult;
  compact?: boolean;
}) {
  const [showMathSteps, setShowMathSteps] = useState(false);
  const { calculationBreakdown, timingAnalysis } = evaluation;
  // Same distance as the first trigger badge and the Race Lab chart when the race was simulated.
  const firstBoost = evaluation.raceImpact?.trace?.boostWindows?.[0] ?? null;

  const delayTextClass =
    calculationBreakdown.delayStatus === "optimal"
      ? "text-[var(--turf-ink)]"
      : calculationBreakdown.delayStatus === "early_overlap"
      ? "text-cyan-600 dark:text-cyan-400"
      : calculationBreakdown.delayStatus === "delayed"
      ? "text-[var(--gold-dark)] dark:text-amber-300"
      : calculationBreakdown.delayStatus === "dead"
      ? "text-rose-600 dark:text-rose-400"
      : "text-[var(--ink-1)]";

  return (
    <div className="mt-3 flex flex-col gap-3">
      {/* 4 Clean Metric Cells (De-cluttered and airy) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 sm:divide-x divide-[var(--divider)] py-1">
        {/* Metric 1: 2/3 Spurt Line */}
        <div className="py-2.5 sm:py-0 sm:pr-4 flex flex-col justify-between">
          <span className={`${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-3)]`}>
            Spurt line
          </span>
          <div className={`mt-1 font-mono tabular-nums font-bold ${compact ? "text-sm sm:text-base" : "text-lg sm:text-xl"} text-[var(--ink-1)]`}>
            {calculationBreakdown.spurtLineMeters.toLocaleString()} m
          </div>
          <div className={`mt-1 ${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-2)]`}>
            Phase 2 start
          </div>
        </div>

        {/* Metric 2: Activation Trigger Point */}
        <div className="py-2.5 sm:py-0 sm:px-4 flex flex-col justify-between">
          <span className={`${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-3)]`}>
            Activation point
          </span>
          <div className={`mt-1 font-mono tabular-nums font-bold ${compact ? "text-sm sm:text-base" : "text-lg sm:text-xl"} text-[var(--ink-1)]`}>
            {calculationBreakdown.triggerStartMeters !== null
              ? `${calculationBreakdown.triggerStartMeters.toLocaleString()} m`
              : "No Trigger"}
          </div>
          <div className={`mt-1 ${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--turf-ink)] font-mono`}>
            {timingAnalysis.isRandom ? "Random Zone" : "Deterministic"}
          </div>
        </div>

        {/* Metric 3: Spurt Delay (ΔS) */}
        <div className="py-2.5 sm:py-0 sm:px-4 flex flex-col justify-between">
          <span className={`${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-3)]`}>
            Spurt offset (ΔS)
          </span>
          <div className={`mt-1 font-mono tabular-nums font-bold ${compact ? "text-sm sm:text-base" : "text-lg sm:text-xl"} ${delayTextClass}`}>
            {calculationBreakdown.delayFromSpurtMeters !== null
              ? calculationBreakdown.delayFromSpurtMeters === 0
                ? "+0.0 m"
                : calculationBreakdown.delayFromSpurtMeters > 0
                ? `+${calculationBreakdown.delayFromSpurtMeters} m`
                : `${calculationBreakdown.delayFromSpurtMeters} m`
              : "N/A"}
          </div>
          <div className={`mt-1 ${compact ? "text-[10px]" : "text-[11px]"} font-medium ${delayTextClass}`}>
            {calculationBreakdown.delayStatus === "optimal"
              ? "Instant Accel"
              : calculationBreakdown.delayStatus === "early_overlap"
              ? "Carry-Over"
              : calculationBreakdown.delayStatus === "delayed"
              ? "Delayed Trigger"
              : calculationBreakdown.delayStatus === "dead"
              ? "Zero Acceleration"
              : calculationBreakdown.delayStatus === "mid_race"
              ? "Mid-Race Positioning"
              : "Invalid"}
          </div>
        </div>

        {/* Metric 4: Course Scaled Duration */}
        <div className="py-2.5 sm:py-0 sm:pl-4 flex flex-col justify-between">
          <span className={`${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-3)]`}>
            Duration & travel
          </span>
          <div className={`mt-1 font-mono tabular-nums font-bold ${compact ? "text-sm sm:text-base" : "text-lg sm:text-xl"} text-[var(--ink-1)]`}>
            {calculationBreakdown.scaledDurationSeconds > 0
              ? `${calculationBreakdown.scaledDurationSeconds} s`
              : "Instant"}
          </div>
          <div className={`mt-1 ${compact ? "text-[10px]" : "text-[11px]"} font-medium text-[var(--ink-2)]`}>
            {firstBoost
              ? `~${Math.round(firstBoost.endMeter - firstBoost.startMeter)}m covered`
              : calculationBreakdown.estimatedDistanceMeters > 0
              ? `~${calculationBreakdown.estimatedDistanceMeters}m covered`
              : "Instant Velocity Jump"}
          </div>
        </div>
      </div>

      {/* Accordion Toggle: Show Step-by-Step Mathematical Breakdown (Unboxed) */}
      <div className="border-t border-[var(--divider)] pt-3">
        <button
          type="button"
          onClick={() => setShowMathSteps((prev) => !prev)}
          className="w-full flex items-center justify-between py-1 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink-1)] cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center h-4 w-4 rounded-md bg-[var(--turf-soft)] text-[var(--turf-ink)] font-mono text-[10px] font-bold">
              ∑
            </span>
            <span>Mathematical & Tactical Calculation Breakdown</span>
            <span className="text-[11px] font-normal text-[var(--ink-3)]">
              (Formula derivations & mechanics)
            </span>
          </div>
          <span className="text-[var(--ink-3)] text-xs font-mono inline-flex items-center gap-1">
            {showMathSteps ? (
              <>
                <ChevronUpIcon className="h-3.5 w-3.5" /> Collapse
              </>
            ) : (
              <>
                <ChevronDownIcon className="h-3.5 w-3.5" /> Expand
              </>
            )}
          </span>
        </button>

        {showMathSteps && (
          <div className="divide-y divide-[var(--divider)] border-t border-[var(--divider)] mt-2.5">
            {calculationBreakdown.steps.map((step, sIdx) => {
              const borderLeftColor =
                step.badgeType === "optimal"
                  ? "border-l-[var(--turf)]"
                  : step.badgeType === "warning"
                  ? "border-l-[var(--gold)]"
                  : step.badgeType === "error"
                  ? "border-l-rose-500"
                  : "border-l-[var(--line-strong)]";

              return (
                <div key={sIdx} className={`border-l-2 ${borderLeftColor} py-2.5 px-3 text-xs`}>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <span className="font-semibold text-[var(--ink-1)]">{step.title}</span>
                    <span className="font-mono tabular-nums font-semibold text-xs px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--ink-1)]">
                      {step.result}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ink-2)] mb-1">
                    Formula: <span className="font-semibold text-[var(--ink-1)]">{step.formula}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--ink-2)]">
                    <HighlightText text={step.explanation} />
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
