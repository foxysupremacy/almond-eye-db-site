import React from "react";
import { Button } from "react-aria-components/Button";
import { type CharacterIndexEntry, getCharacterImageUrl } from "@/lib/api";
import type { LineageStatBonuses } from "@/lib/lineage/factor-decoder";
import { getStatRankBadge } from "@/lib/parenting/constants";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AptitudeGradeGrid } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { Badge } from "@/app/common/ui/primitives/badge";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { StatIcon, StatusRankIcon, type StatName } from "@/app/common/ui/primitives/status-icons";
import { AppDisclosure } from "@/app/common/ui/controls/app-disclosure";
import { StarIcon } from "@/app/common/ui/primitives/icons";

export interface TraineeSpotlightProps {
  targetChara: CharacterIndexEntry | null;
  statBonuses: LineageStatBonuses;
  onSelectTrainee: () => void;
  /** Phone/tablet: one-row strip with the stats and aptitudes collapsed behind a disclosure. */
  compact?: boolean;
  className?: string;
}

export function TraineeSpotlight({
  targetChara,
  statBonuses,
  onSelectTrainee,
  compact = false,
  className = "",
}: TraineeSpotlightProps) {
  if (compact) {
    return (
      <div className={className}>
        {targetChara ? (
          <SurfaceCard variant="default" padding="sm" className="flex items-center gap-3">
            <img
              src={getCharacterImageUrl(targetChara.charId, targetChara.id, "01")}
              alt=""
              className="h-14 w-14 flex-none rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover object-top"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--ink-1)]">{targetChara.nameEn}</p>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">Target trainee</p>
            </div>
            <AppButton
              variant="secondary"
              size="sm"
              aria-label="Select target trainee"
              onPress={onSelectTrainee}
              className="min-h-11 md:min-h-11"
            >
              Change
            </AppButton>
          </SurfaceCard>
        ) : (
          <Button
            onPress={onSelectTrainee}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[var(--turf-line)] bg-[var(--turf-soft)] px-3 text-sm font-semibold text-[var(--turf-ink)] outline-none transition-colors hover:border-[var(--turf)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]"
          >
            Select trainee
          </Button>
        )}
        <AppDisclosure
          className="mt-1"
          title={<span className="text-xs font-semibold text-[var(--ink-2)]">Trainee stats &amp; aptitudes</span>}
        >
          <TraineeStatsPanel targetChara={targetChara} statBonuses={statBonuses} />
        </AppDisclosure>
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Target Trainee Spotlight Stage */}
      <div className="relative w-full h-[250px] sm:h-[290px] flex items-end justify-center my-2 select-none">
        {/* Subtle Warm Turf Pedestal Grounding */}
        <div className="absolute bottom-2 w-52 sm:w-68 h-9 bg-radial from-[var(--turf)]/18 via-[var(--turf)]/6 to-transparent rounded-xl blur-md pointer-events-none" />

        <Button
          aria-label="Select target trainee"
          onPress={onSelectTrainee}
          className="relative z-20 w-48 sm:w-64 h-full flex flex-col items-center justify-end rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] cursor-pointer group"
        >
          {targetChara ? (
            <div className="relative w-full h-full flex items-end justify-center">
              <img
                src={getCharacterImageUrl(targetChara.charId, targetChara.id, "01")}
                alt={targetChara.nameEn}
                className="h-full w-full object-contain filter drop-shadow-[0_10px_18px_rgba(58,46,57,0.22)] group-hover:scale-105 transition-transform duration-200 ease-out-quart"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.opacity = "0.8";
                }}
              />
              <Badge size="standard" tone="turf" emphasis="solid" className="absolute bottom-0 shadow-[var(--card-shadow)]">
                <span>{targetChara.nameEn}</span>
                <span className="text-[10px] text-white/85 font-normal">Target Trainee</span>
              </Badge>
            </div>
          ) : (
            <div className="w-32 h-44 sm:w-40 sm:h-52 rounded-xl border-2 border-dashed border-[var(--turf-line)] bg-[var(--turf-soft)] hover:border-[var(--turf)] flex flex-col items-center justify-center text-center p-3 transition-colors active:scale-[0.98]">
              <StarIcon filled className="mb-1.5 h-8 w-8 text-[var(--turf)]" />
              <span className="text-xs font-semibold text-[var(--turf-ink)]">
                + Select Trainee
              </span>
              <span className="text-[10px] text-[var(--ink-2)] mt-0.5">
                Pick target character
              </span>
            </div>
          )}
        </Button>
      </div>

      <TraineeStatsPanel targetChara={targetChara} statBonuses={statBonuses} />
    </div>
  );
}

function TraineeStatsPanel({ targetChara, statBonuses }: Pick<TraineeSpotlightProps, "targetChara" | "statBonuses">) {
  const bonusItems = [
    { key: "speed", val: statBonuses.speed, activeTone: "bg-[var(--st-spd)] text-white" },
    { key: "stamina", val: statBonuses.stamina, activeTone: "bg-[var(--st-sta)] text-white" },
    { key: "power", val: statBonuses.power, activeTone: "bg-[var(--st-pwr)] text-[#2E1F08]" },
    { key: "guts", val: statBonuses.guts, activeTone: "bg-[var(--st-gut)] text-white" },
    { key: "wiz", val: statBonuses.wiz, activeTone: "bg-[var(--st-wit)] text-white" },
  ] as const;

  return (
    <>
      {/* Stat Bonus Pills (Directly above the 5 stat columns) */}
      <div className="grid grid-cols-5 gap-1 sm:gap-2 max-w-xl mx-auto mb-1.5 px-1 text-center">
        {bonusItems.map((item) => (
          <div key={item.key}>
            <Badge
              size="standard"
              className={`font-mono font-semibold tabular-nums border-[var(--line)] ${
                item.val > 0
                  ? `${item.activeTone} border-black/15`
                  : "bg-[var(--bg-subtle)] text-[var(--ink-3)] text-[10px]"
              }`}
            >
              +{item.val}
            </Badge>
          </div>
        ))}
      </div>

      {/* Trainee 5-Stat Bar */}
      <SurfaceCard variant="default" className="max-w-xl mx-auto overflow-hidden mb-2.5">
        {/* 5-Column Header */}
        <div className="grid grid-cols-5 text-center divide-x divide-[var(--divider)] border-b border-[var(--divider)] bg-[var(--bg-subtle)] py-1.5 text-[10px] sm:text-[11px] font-semibold text-[var(--ink-2)]">
          {(["Speed", "Stamina", "Power", "Guts", "Wit"] as StatName[]).map((stat) => (
            <div key={stat} className="flex items-center justify-center" title={stat}>
              <StatIcon stat={stat} className="h-4 w-4" />
            </div>
          ))}
        </div>

        {/* 5-Column Stat Values + Rank Box */}
        <div className="grid grid-cols-5 text-center divide-x divide-[var(--divider)] py-2 px-0.5 text-xs bg-[var(--bg-panel)]">
          {[
            { name: "Speed", val: targetChara?.baseStats?.[0] ?? 100 },
            { name: "Stamina", val: targetChara?.baseStats?.[1] ?? 100 },
            { name: "Power", val: targetChara?.baseStats?.[2] ?? 100 },
            { name: "Guts", val: targetChara?.baseStats?.[3] ?? 100 },
            { name: "Wit", val: targetChara?.baseStats?.[4] ?? 100 },
          ].map((stat, i) => {
            const badge = getStatRankBadge(stat.val);
            return (
              <div key={i} className="flex items-center justify-center gap-1">
                <StatusRankIcon grade={badge.rank} className="h-5 w-5" />
                <span className="font-mono font-semibold tabular-nums text-[var(--ink-1)] text-[11px] sm:text-xs">
                  {stat.val}
                </span>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Trainee Aptitude Grid (Pakadb S-G Color Ramp) */}
      <SurfaceCard variant="default" padding="sm" className="max-w-xl mx-auto">
        <AptitudeGradeGrid aptitude={targetChara?.aptitude} mode="expanded" />
      </SurfaceCard>
    </>
  );
}
