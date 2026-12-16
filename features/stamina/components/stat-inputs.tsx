"use client";

import { useEffect, useState } from "react";
import { STAT_CAP, type StatBlock } from "@/lib/race-impact/adjusted-stats";
import { StatIcon, type StatName } from "@/app/common/ui/primitives/status-icons";
import { statRank } from "../model/stamina-icons";
import { STAT_KEYS } from "../model/stamina-prefs";

const STAT_LABELS: Record<keyof StatBlock, StatName> = { speed: "Speed", stamina: "Stamina", power: "Power", guts: "Guts", wisdom: "Wit" };

const clampStat = (n: number) => Math.min(STAT_CAP, Math.max(1, Math.round(n)));

/** Raw on-screen stat; commits while the typed value is in range and clamps on blur. */
function StatInput({ stat, value, onChange }: { stat: keyof StatBlock; value: number; onChange(next: number): void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const id = `stamina-stat-${stat}`;
  const rank = statRank(value);
  const rankText = `${STAT_LABELS[stat]} rank ${rank.label}`;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-2)]">
        <StatIcon stat={STAT_LABELS[stat]} className="h-4 w-4 flex-none" />
        {STAT_LABELS[stat]}
      </label>
      <div className="relative">
        <img src={rank.src} alt={rankText} title={rankText} className="pointer-events-none absolute left-2 top-1/2 h-6 w-6 -translate-y-1/2 object-contain" />
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={STAT_CAP}
          step={1}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== "" && Number.isInteger(n) && n >= 1 && n <= STAT_CAP) onChange(n);
          }}
          onBlur={() => {
            const n = Number(draft);
            const next = draft === "" || !Number.isFinite(n) ? value : clampStat(n);
            setDraft(String(next));
            if (next !== value) onChange(next);
          }}
          className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-raised)] pl-10 pr-1.5 font-mono text-sm font-semibold tabular-nums text-[var(--ink-1)] outline-none transition-colors hover:border-[var(--ink-2)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-9"
        />
      </div>
    </div>
  );
}

export function StatInputs({ stats, onChange }: { stats: StatBlock; onChange(next: StatBlock): void }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {STAT_KEYS.map((k) => (
        <StatInput key={k} stat={k} value={stats[k]} onChange={(n) => onChange({ ...stats, [k]: n })} />
      ))}
    </div>
  );
}
