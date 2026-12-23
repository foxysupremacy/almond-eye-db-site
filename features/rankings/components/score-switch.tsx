"use client";

import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import type { RankingMetric } from "@/lib/rankings";

export const SCORE_OPTIONS: { id: RankingMetric; label: string }[] = [
  { id: "average", label: "Average" },
  { id: "best", label: "Best case" },
];

/** Average / Best case segmented control (single selection → radiogroup semantics), same pattern as StyleTabs. */
export function ScoreSwitch({ value, onChange }: { value: RankingMetric; onChange(metric: RankingMetric): void }) {
  return (
    <ToggleButtonGroup
      aria-label="Score"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={new Set([value])}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next === "average" || next === "best") onChange(next);
      }}
      className="inline-flex min-w-max items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1"
    >
      {SCORE_OPTIONS.map((option) => (
        <ToggleButton
          key={option.id}
          id={option.id}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-xs font-medium text-[var(--ink-2)] outline-none transition-colors duration-150 hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] data-[selected]:bg-[var(--bg-panel)] data-[selected]:font-semibold data-[selected]:text-[var(--ink-1)] data-[selected]:shadow-[var(--card-shadow)] md:min-h-8"
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
