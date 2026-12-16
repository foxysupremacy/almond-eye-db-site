import { Fragment } from "react";
import type { SkillDetail } from "@/lib/data/types";
import { resolveRaceSkillEffects } from "@/lib/race-impact/scaling-details";
import type { RaceImpactProfile } from "@/lib/race-impact";
import type { Course } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";
import { SpecialValueDetails } from "../details/special-value-details";
import { OrDivider } from "./condition-blocks";

const CHIP = "rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-2)]";

interface EffectMeta {
  name: string;
  unit: string;
  scale: number;
  decimals: number;
  provisional?: boolean;
}
const EFFECTS: Record<number, EffectMeta> = {
  27: { name: "Target speed", unit: "m/s", scale: 10000, decimals: 3 },
  21: { name: "Current speed", unit: "m/s", scale: 10000, decimals: 3 },
  22: { name: "Current speed", unit: "m/s", scale: 10000, decimals: 3 },
  31: { name: "Acceleration", unit: "m/s²", scale: 10000, decimals: 3 },
  9: { name: "Recovery", unit: "% HP", scale: 100, decimals: 2 },
  48: { name: "Spurt acceleration", unit: "m/s²", scale: 10000, decimals: 3, provisional: true },
};

const trim = (n: number) => String(Number(n.toFixed(1)));

export function EffectBlocks({
  groups,
  activeIndex,
  courseLength,
  level,
  isUnique,
  course,
  profile,
  style,
  groundCondition,
  selectedUma,
}: {
  groups: SkillDetail["conditionGroups"];
  activeIndex: number | null;
  courseLength: number;
  level: number;
  isUnique: boolean;
  course?: Course | null;
  profile?: RaceImpactProfile;
  style?: RunningStyle;
  groundCondition?: number | null;
  selectedUma?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group, index) => {
        const active = index === activeIndex;
        const scaling = resolveRaceSkillEffects(group.effects, { course, profile, style, groundCondition, isUnique, level });
        const baseSeconds = group.base_time && group.base_time > 0 ? group.base_time / 10000 : 0;
        const cooldown = (group as { cooldown_time?: number | null }).cooldown_time;
        return (
          <Fragment key={index}>
            {index > 0 ? <OrDivider /> : null}
            <section
              role="group"
              aria-label={`Effect group ${index + 1}`}
              className={`border-l-2 pl-3 ${active ? "border-[var(--turf)]" : "border-[var(--line)] opacity-70"}`}
            >
              <dl className="flex flex-col gap-1.5 text-xs">
                {scaling.effects.map((eff, i) => {
                  const type = eff.type ?? 0;
                  const meta = EFFECTS[type];
                  const raw = eff.value ?? 0;
                  let value: string;
                  if (meta) {
                    const v = raw / meta.scale;
                    // Keep decimal half-steps stable after floating-point scaling (e.g. 0.5085).
                    const magnitude = Math.abs(v);
                    const rounded = (magnitude + Number.EPSILON * Math.max(1, magnitude)).toFixed(meta.decimals);
                    value = `${v >= 0 ? "+" : "−"}${rounded} ${meta.unit}`;
                  } else {
                    value = String(raw);
                  }
                  return (
                    <div key={i} className="flex flex-wrap items-baseline gap-2">
                      <dt className={CHIP}>{meta ? meta.name : `Effect type ${type}`}</dt>
                      <dd className="min-w-0 font-mono tabular-nums text-[var(--ink-1)]">
                        {value}
                        {meta?.provisional ? (
                          <span className="ml-2 rounded-md bg-[var(--gold-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--gold-dark)] dark:text-amber-200">
                            Provisional
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  );
                })}
                {baseSeconds > 0 ? (
                  <div className="flex flex-wrap items-baseline gap-2">
                    <dt className={CHIP}>Duration</dt>
                    <dd className="font-mono tabular-nums text-[var(--ink-1)]">
                      {`${trim(baseSeconds)} s × ${trim(courseLength / 1000)}`}
                      <span className="ml-2 text-[var(--ink-2)]">{`= ${trim(baseSeconds * (courseLength / 1000))} s`}</span>
                    </dd>
                  </div>
                ) : null}
                {cooldown && cooldown > 0 ? (
                  <div className="flex flex-wrap items-baseline gap-2">
                    <dt className={CHIP}>Cooldown</dt>
                    <dd className="font-mono tabular-nums text-[var(--ink-1)]">{`${trim(cooldown / 10000)} s`}</dd>
                  </div>
                ) : null}
              </dl>
              <SpecialValueDetails resolutions={scaling.resolutions} selectedUma={selectedUma} />
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}
