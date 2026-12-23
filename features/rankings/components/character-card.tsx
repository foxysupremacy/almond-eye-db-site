"use client";

import { Link as AriaLink } from "react-aria-components/Link";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { getAptitudeGradeStyle } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { Badge } from "@/app/common/ui/primitives/badge";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import { ArrowUpRightIcon } from "@/app/common/ui/primitives/icons";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import type { Tier } from "@/app/common/hooks/use-tier";
import type { RunningStyle } from "@/lib/deck/types";
import type { RankingMetric } from "@/lib/rankings";
import type { RaceParameters } from "@/lib/skill-engine/types";

export type PillSlot = "Unique" | "Evolution 1" | "Evolution 2" | "Evolution 3";
export type PillBadge = "Banned" | "Partially modeled" | "Not modeled";
export interface PillModel {
  slot: PillSlot;
  skillId: number | null;
  name: string;
  nameJp?: string;
  iconId: number | null;
  bashin: number;
  badge?: PillBadge;
}
export interface CharacterCardModel {
  costumeId: number;
  rank: number;
  name: string;
  nameJp: string;
  portraitUrl: string;
  chips: string[];
  styleLabel: string;
  style?: RunningStyle;
  /** Sum of expected (average) Bashin. */
  total: number;
  /** Sum of best-point Bashin (Best case). */
  totalMax: number;
  /** The active score metric: its value is primary, the other is muted. */
  metric: RankingMetric;
  recoveryHpPercent: number | null;
  pills: PillModel[];
}

interface CharacterCardProps {
  model: CharacterCardModel;
  tier: Tier;
  selected: boolean;
  raceParams?: Partial<RaceParameters>;
  onSelect(costumeId: number): void;
  onOpen(costumeId: number, skillId: number): void;
  onSetAsTrainee?: (costumeId: number) => void;
}

const fmt = (n: number) => n.toFixed(2);

/** HP a build restores, or spends when negative (some skills cost HP). */
export function hpChange(percent: number): { label: string; costs: boolean } {
  return { label: `${percent < 0 ? "−" : "+"}${Math.abs(percent).toFixed(1)}% HP`, costs: percent < 0 };
}
const PRIMARY_TOTAL = "font-mono text-sm font-semibold tabular-nums text-[var(--ink-1)]";
const MUTED_TOTAL = "font-mono text-[11px] tabular-nums text-[var(--ink-3)]";

function Pill({
  pill,
  runningStyle,
  raceParams,
  onOpen,
}: {
  pill: PillModel;
  runningStyle?: RunningStyle;
  raceParams?: Partial<RaceParameters>;
  onOpen(skillId: number): void;
}) {
  if (pill.skillId == null) {
    return (
      <span
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-subtle)]/50 px-3 text-[11px] text-[var(--ink-3)] md:min-h-8"
      >
        <span className="text-[10px] text-[var(--ink-3)]">{pill.slot}</span>
        <span aria-hidden="true">—</span>
        <span>No eligible option</span>
      </span>
    );
  }
  const skillId = pill.skillId;
  return (
    <SkillHoverCard
      interactiveChild
      skillId={skillId}
      fallbackSkill={{
        nameEn: pill.name,
        nameJp: pill.nameJp,
        iconId: pill.iconId,
      }}
      runningStyle={runningStyle}
      raceParams={raceParams}
      className="inline-flex max-w-full"
    >
      <button
        type="button"
        aria-label={`${pill.slot}: ${pill.name}, ${fmt(pill.bashin)} Bashin`}
        onClick={(e) => {
          e.stopPropagation();
          onOpen(skillId);
        }}
        className="inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--ink-1)] outline-none transition-colors duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-8"
      >
        <SkillIcon iconId={pill.iconId} name={pill.name} className="h-5 w-5 flex-none shrink-0 object-contain" />
        <span className="min-w-0 truncate">{pill.name}</span>
        <span className="flex-none font-mono tabular-nums font-medium text-[var(--ink-2)]">{fmt(pill.bashin)}</span>
        {pill.badge ? (
          <Badge size="compact" tone={pill.badge === "Banned" ? "sakura" : "gold"}>
            {pill.badge}
          </Badge>
        ) : null}
      </button>
    </SkillHoverCard>
  );
}

/** One flat ranked row: identity/total button on top, skill pills and actions below. */
export function CharacterCard({
  model,
  tier,
  selected,
  raceParams,
  onSelect,
  onOpen,
  onSetAsTrainee,
}: CharacterCardProps) {
  const phone = tier === "phone";
  const unique = model.pills.find((p) => p.slot === "Unique")?.skillId ?? null;
  const mainLabel = phone ? `Open details for ${model.name}, rank ${model.rank}` : `Select ${model.name}, rank ${model.rank}`;
  return (
    <li
      aria-label={`Rank ${model.rank}: ${model.name}`}
      className={`px-2 py-2.5 transition-colors duration-150 ${selected ? "bg-[var(--turf-soft)]/55" : "hover:bg-[var(--bg-raised)]"}`}
    >
      <button
        type="button"
        aria-label={mainLabel}
        aria-pressed={phone ? undefined : selected}
        onClick={() => {
          if (!phone) onSelect(model.costumeId);
          else if (unique != null) onOpen(model.costumeId, unique);
        }}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]"
      >
        <span
          className={`w-7 flex-none text-right font-mono text-sm font-semibold tabular-nums ${
            model.rank <= 3 ? "text-[var(--gold-dark)]" : "text-[var(--ink-3)]"
          }`}
        >
          {model.rank}
        </span>
        <CharacterPortrait src={model.portraitUrl} className="h-10 w-10" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-[var(--ink-1)]">{model.name}</span>
          {model.nameJp && model.nameJp !== model.name ? (
            <span lang="ja" className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">{model.nameJp}</span>
          ) : null}
          <span className="mt-1 flex flex-wrap items-center gap-1">
            {model.chips.map((chip) => {
              const parts = chip.split(" ");
              const grade = parts[parts.length - 1] ?? "";
              const prefix = parts.slice(0, -1).join(" ");
              const gradeStyle = getAptitudeGradeStyle(grade);
              return (
                <span
                  key={chip}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-2)]"
                >
                  <span>{prefix}</span>
                  <span
                    style={{ backgroundColor: gradeStyle.bgVar }}
                    className={`inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-[4px] px-0.5 text-[9px] font-bold leading-none ${gradeStyle.textClass}`}
                  >
                    {grade}
                  </span>
                </span>
              );
            })}
            <Badge size="compact" tone="neutral">{model.styleLabel}</Badge>
          </span>
        </span>
        <span className="flex flex-none flex-col items-end">
          {/* Both totals in a fixed order (avg · max); only the active metric is emphasised. */}
          <span className="flex flex-wrap items-baseline justify-end gap-x-1 tabular-nums">
            <span className={model.metric === "average" ? PRIMARY_TOTAL : MUTED_TOTAL}>{fmt(model.total)} avg</span>
            <span aria-hidden="true" className="text-[11px] text-[var(--ink-3)]">·</span>
            <span className={model.metric === "best" ? PRIMARY_TOTAL : MUTED_TOTAL}>{fmt(model.totalMax)} max</span>
          </span>
          {model.recoveryHpPercent != null ? (
            <span className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${hpChange(model.recoveryHpPercent).costs ? "text-[var(--gold-dark)]" : "text-[var(--turf-ink)]"}`}>{hpChange(model.recoveryHpPercent).label}</span>
          ) : null}
        </span>
      </button>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 pl-11 pr-2 sm:pl-[5.5rem]">
        <div className="flex flex-wrap gap-1.5">
          {model.pills.map((pill) => (
            <Pill
              key={pill.slot}
              pill={pill}
              runningStyle={model.style}
              raceParams={raceParams}
              onOpen={(skillId) => onOpen(model.costumeId, skillId)}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <AriaLink
            href={`/characters/${model.costumeId}`}
            aria-label={`View ${model.name} profile`}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-xs font-semibold text-[var(--ink-1)] outline-none transition-colors hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-8"
          >
            <span>Profile</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </AriaLink>
          {onSetAsTrainee && (
            <AppButton
              variant="primary"
              size="sm"
              onPress={() => onSetAsTrainee(model.costumeId)}
              aria-label={`Set ${model.name} as Trainee`}
            >
              <span>Set as Trainee →</span>
            </AppButton>
          )}
        </div>
      </div>
    </li>
  );
}
