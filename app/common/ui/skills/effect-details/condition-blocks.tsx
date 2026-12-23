import { Fragment } from "react";
import type { SkillDetail } from "@/lib/data/types";
import { describeCondition, normalizeRacerCount } from "@/lib/skill-engine/describe";
import { orderRateRange, PositionDots, positionLabel } from "./position-dots";

const CHIP = "rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-2)]";

export function OrDivider() {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--ink-3)]">
      <span className="h-px flex-1 bg-[var(--divider)]" />
      <span>OR</span>
      <span className="h-px flex-1 bg-[var(--divider)]" />
    </div>
  );
}

export function ConditionBlocks({
  groups,
  activeIndex,
  venueLabel,
  racerCount,
  inactiveReasons,
}: {
  groups: SkillDetail["conditionGroups"];
  activeIndex: number | null;
  venueLabel: string;
  racerCount: number;
  inactiveReasons?: Record<number, string>;
}) {
  const count = normalizeRacerCount(racerCount);
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group, index) => {
        const active = index === activeIndex;
        const { when, needs } = describeCondition(group.condition ?? "", group.precondition, count);
        const range = orderRateRange(group.condition ?? "", count);
        const reason = !active ? inactiveReasons?.[index] : undefined;
        return (
          <Fragment key={index}>
            {index > 0 ? <OrDivider /> : null}
            <section
              role="group"
              aria-label={`Condition group ${index + 1}`}
              className={`border-l-2 pl-3 ${active ? "border-[var(--turf)]" : "border-[var(--line)] opacity-70"}`}
            >
              {active ? (
                <p className="mb-1 text-[11px] font-semibold text-[var(--turf-ink)]">Applies on {venueLabel}</p>
              ) : null}
              {reason ? <p className="mb-1 text-[11px] text-[var(--ink-2)]">{reason}</p> : null}
              <dl className="flex flex-col gap-1.5 text-xs">
                <div className="flex flex-wrap items-baseline gap-2">
                  <dt className={CHIP}>When</dt>
                  <dd className="min-w-0 text-[var(--ink-1)]">{when || "Always"}</dd>
                </div>
                {needs ? (
                  <div className="flex flex-wrap items-baseline gap-2">
                    <dt className={CHIP}>Needs</dt>
                    <dd className="min-w-0 text-[var(--ink-1)]">{needs}</dd>
                  </div>
                ) : null}
                {range ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <dt className={CHIP}>Places</dt>
                    <dd>
                      <PositionDots racerCount={count} range={range} label={positionLabel(count, range)} />
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}
