import { MAX_UNIQUE_LEVEL } from "@/lib/race-impact/unique-level";

const BTN =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] text-base font-semibold text-[var(--ink-1)] transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer";

export function LevelStepper({ level, onChange, deltaBashin }: { level: number; onChange(level: number): void; deltaBashin: number | null }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex items-center gap-1">
        <button type="button" aria-label="Decrease unique level" className={BTN} disabled={level <= 1} onClick={() => onChange(Math.max(1, level - 1))}>
          −
        </button>
        <span className="min-w-10 text-center font-mono text-sm font-semibold tabular-nums text-[var(--ink-1)]">{`Lv${level}`}</span>
        <button
          type="button"
          aria-label="Increase unique level"
          className={BTN}
          disabled={level >= MAX_UNIQUE_LEVEL}
          onClick={() => onChange(Math.min(MAX_UNIQUE_LEVEL, level + 1))}
        >
          +
        </button>
      </div>
      <span role="status" aria-label="Level delta" className="font-mono text-xs tabular-nums text-[var(--ink-2)]">
        {deltaBashin === null ? "" : `${deltaBashin >= 0 ? "+" : "−"}${Math.abs(deltaBashin).toFixed(2)} Bashin vs Lv1`}
      </span>
    </div>
  );
}
