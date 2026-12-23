import type { RaceGrade } from "@/lib/race-impact/grade";
import { StarRating } from "@/app/common/ui/primitives/icons";
import { StatusRankIcon } from "@/app/common/ui/primitives/status-icons";

const STYLE_NAMES: Record<number, string> = { 1: "Runner", 2: "Leader", 3: "Betweener", 4: "Chaser", 5: "Great Escape" };
const number = (value: number, digits: number) => value.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Grade of a speed or acceleration skill: the Rankings Bashin, compared with other skills of its class. */
export function RaceGradeSummary({ grade, compact = false }: { grade: RaceGrade; compact?: boolean }) {
  return (
    <div className={compact ? "text-[11px]" : "text-xs"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--turf-ink)]">Race gain grade</span>
        <span className="font-mono font-semibold tabular-nums text-[var(--ink-1)]">{grade.bashin.toFixed(2)} Bashin</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <StarRating stars={grade.stars} starClassName="h-3.5 w-3.5" />
        <StatusRankIcon grade={grade.tier} className="h-6 w-6" />
        <span className="font-mono tabular-nums text-[var(--ink-3)]">{number(grade.score, 0)} pts</span>
      </div>
      <p className="mt-1.5 leading-relaxed text-[var(--ink-2)]">
        {grade.scale === "inherited"
          ? "Same value as Rankings on this course, graded against other inherited and normal skills."
          : "Same value as Rankings on this course, graded against other gold, unique and evolved skills."}
        {" "}Position and other situational conditions count as met.
      </p>
      {grade.bestOfStyles && (
        <p className="mt-1.5 font-medium text-[var(--ink-1)]">Style unspecified: best case, {STYLE_NAMES[grade.style] ?? `Style ${grade.style}`}.</p>
      )}
      {!grade.fires && <p className="mt-1.5 text-[var(--ink-2)]">Does not activate on this course with this style.</p>}
      {grade.recoveryHpPercent != null && (
        <p className="mt-1.5 text-[var(--ink-2)]">
          Also {grade.recoveryHpPercent > 0 ? "restores" : "costs"} {number(Math.abs(grade.recoveryHpPercent), 2)}% HP
          {grade.recoveryPoints
            ? `, which adds ${number(grade.recoveryPoints, 1)} pts to this grade.`
            : grade.recoveryHpPercent > 0
              ? ", which earns no points here (healing counts only above 2,000 m)."
              : ", which is not part of this grade."}
        </p>
      )}
      {grade.provisional && (
        <p className="mt-1.5 text-[var(--gold-dark)] dark:text-amber-300">Includes Zenkai Spurt, which has not been checked against recorded races.</p>
      )}
    </div>
  );
}
