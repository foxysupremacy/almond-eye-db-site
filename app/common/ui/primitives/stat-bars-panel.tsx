import React from "react";

export interface StatBarsPanelProps {
  /** 5-element stat array: [Speed, Stamina, Power, Guts, Wit]. */
  stats: readonly number[];
  /** Optional 5-element growth rate percentage array (e.g. [10, 20, 0, 0, 0]). */
  growthRates?: readonly number[];
  /** Reference ceiling for bar width calculation (defaults to 140 for base stats, auto-expands if stats exceed). */
  maxStat?: number;
  /** Use short 3-letter codes (`Spd`, `Sta`, `Pwr`, `Gut`, `Wit`) for dense cards. */
  compact?: boolean;
  className?: string;
}

const STAT_META = [
  { key: "spd", short: "Spd", full: "Speed", colorVar: "var(--st-spd)" },
  { key: "sta", short: "Sta", full: "Stamina", colorVar: "var(--st-sta)" },
  { key: "pwr", short: "Pwr", full: "Power", colorVar: "var(--st-pwr)" },
  { key: "gut", short: "Gut", full: "Guts", colorVar: "var(--st-gut)" },
  { key: "wit", short: "Wit", full: "Wit", colorVar: "var(--st-wit)" },
] as const;

/**
 * Shared Pakadb-harmonized 5-stat horizontal progress bar panel with right-aligned tabular numbers
 * and green growth bonus tags (`+10%`, `+20%`).
 */
export function StatBarsPanel({
  stats,
  growthRates,
  maxStat = 140,
  compact = false,
  className = "",
}: StatBarsPanelProps) {
  if (!stats || stats.length === 0) return null;

  const ceiling = Math.max(maxStat, ...stats.slice(0, 5).map((v) => (Number.isFinite(v) ? v : 0)), 1);
  const hasGrowthColumn = Boolean(growthRates && growthRates.some((g) => g > 0));

  return (
    <div className={`space-y-1.5 ${className}`} aria-label="Base stats">
      {STAT_META.map((meta, idx) => {
        const value = Number.isFinite(stats[idx]) ? stats[idx] : 0;
        const pct = Math.max(0, Math.min(100, (value / ceiling) * 100));
        const growth = growthRates?.[idx] ?? 0;

        return (
          <div
            key={meta.key}
            className={`grid items-center gap-2 text-xs ${
              hasGrowthColumn
                ? compact
                  ? "grid-cols-[2.25rem_2.25rem_minmax(0,1fr)_2.5rem]"
                  : "grid-cols-[3.5rem_2.5rem_minmax(0,1fr)_2.75rem]"
                : compact
                  ? "grid-cols-[2.25rem_2.25rem_minmax(0,1fr)]"
                  : "grid-cols-[3.5rem_2.5rem_minmax(0,1fr)]"
            }`}
          >
            <span className="truncate font-medium text-[var(--ink-2)]">
              {compact ? meta.short : meta.full}
            </span>
            <span className="text-right font-mono font-semibold tabular-nums text-[var(--ink-1)]">
              {value}
            </span>
            <div className="h-[7px] w-full overflow-hidden rounded-md bg-[var(--bg-subtle)]">
              <div
                style={{ width: `${pct.toFixed(1)}%`, backgroundColor: meta.colorVar }}
                className="h-full rounded-md"
              />
            </div>
            {hasGrowthColumn && (
              <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-[var(--turf-ink)]">
                {growth > 0 ? `+${growth}%` : ""}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
