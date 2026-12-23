"use client";

import { useState, type ReactNode } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { BanIcon, ChevronDownIcon, ChevronUpIcon, PinIcon } from "@/app/common/ui/primitives/icons";
import { GlobalRaceControls } from "@/app/components/global-track-bar";
import { useDeckPresets, useDeckTrack } from "@/features/deck/state";
import { terrainLabel, turnLabel } from "@/lib/api";
import { RUNNING_STYLE_OPTIONS } from "@/lib/deck/constants";
import { normalizeRaceConditions, RACE_CONDITION_OPTIONS } from "@/lib/deck/race-conditions";

export interface GlobalControlsBarProps {
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  enableSpatialInspector?: boolean;
  inspectorOpen?: boolean;
  pinnedSkillLabel?: string | null;
  onToggleInspector?: () => void;
  /** Optional race summary overrides for isolated unit tests. */
  summaryOverride?: {
    venueLabel: string;
    styleLabel: string;
    racerCount: number;
    eventLabel?: string | null;
    noDebuffs?: boolean;
    courseLength?: number | null;
    conditionSummary?: string | null;
  };
}

/**
 * Responsive collapsible Race Context Ribbon across all viewports.
 * - Desktop (`lg+`): structured 2-band controls (Course setup + Runners/Conditions) with zero text clipping,
 *   or 1-line summary when collapsed.
 * - Tablet/Mobile (`<lg`): compact summary strip showing full race context at a glance with inline Edit toggle.
 * - Search, Preset, Theme, and Sync controls live exclusively in `AppTopBar` (zero duplicate chrome).
 */
export default function GlobalControlsBar({
  isCollapsed,
  onToggleCollapse,
  enableSpatialInspector = false,
  inspectorOpen = false,
  pinnedSkillLabel,
  onToggleInspector,
  summaryOverride,
}: GlobalControlsBarProps) {
  return summaryOverride ? (
    <RaceContextRibbonFrame
      isCollapsed={isCollapsed}
      onToggleCollapse={onToggleCollapse}
      enableSpatialInspector={enableSpatialInspector}
      inspectorOpen={inspectorOpen}
      pinnedSkillLabel={pinnedSkillLabel}
      onToggleInspector={onToggleInspector}
      summary={summaryOverride}
      renderDesktopExpanded={null}
      mobileExpandedContent={null}
    />
  ) : (
    <ConnectedRaceContextRibbon
      isCollapsed={isCollapsed}
      onToggleCollapse={onToggleCollapse}
      enableSpatialInspector={enableSpatialInspector}
      inspectorOpen={inspectorOpen}
      pinnedSkillLabel={pinnedSkillLabel}
      onToggleInspector={onToggleInspector}
    />
  );
}

function ConnectedRaceContextRibbon(props: Omit<GlobalControlsBarProps, "summaryOverride">) {
  const { activePreset } = useDeckPresets();
  const { trackDetail, activeCourseRow, runningStyle, racerCount, activePvpEvent, activeMasterChallengeRace } =
    useDeckTrack();

  const terrain = activeCourseRow ? terrainLabel(activeCourseRow.terrain as 1 | 2) : "Turf";
  const turn = activeCourseRow?.turn != null ? turnLabel(activeCourseRow.turn) : null;
  const venueLabel =
    trackDetail && activeCourseRow
      ? `${trackDetail.nameEn} · ${terrain} ${activeCourseRow.length}m${turn ? ` (${turn})` : ""}`
      : "Select course";
  const styleLabel =
    RUNNING_STYLE_OPTIONS.find((opt) => opt.value === runningStyle)?.label ?? "Any style";
  const eventLabel = activePvpEvent
    ? activePvpEvent.shortName
    : activeMasterChallengeRace
      ? "Master Challenge"
      : null;

  let conditionParts: string[] = [];
  if (activePvpEvent) {
    conditionParts = [
      activePvpEvent.season,
      activePvpEvent.weather || "Random weather",
      activePvpEvent.ground,
      activePvpEvent.time,
    ].filter((part): part is string => Boolean(part));
  } else {
    const cond = activeMasterChallengeRace
      ? normalizeRaceConditions({
          season: activeMasterChallengeRace.season,
          weather: activeMasterChallengeRace.weather,
          groundCondition: activeMasterChallengeRace.ground,
          time: activeMasterChallengeRace.timezone,
        })
      : normalizeRaceConditions(activePreset.trackInfo.customRaceConditions);
    const season = cond.season ? RACE_CONDITION_OPTIONS.season[cond.season - 1] : null;
    const weather = cond.weather ? RACE_CONDITION_OPTIONS.weather[cond.weather - 1] : null;
    const ground = cond.groundCondition ? RACE_CONDITION_OPTIONS.groundCondition[cond.groundCondition - 1] : null;
    const time = cond.time ? RACE_CONDITION_OPTIONS.time[cond.time - 1] : null;
    const rawParts: Array<string | null> = [season, weather, ground, time];
    conditionParts = rawParts.filter((part): part is string => Boolean(part));
  }
  const conditionSummary = conditionParts.length > 0 ? conditionParts.join(" · ") : null;

  return (
    <RaceContextRibbonFrame
      {...props}
      summary={{
        venueLabel,
        styleLabel,
        racerCount,
        eventLabel,
        noDebuffs: Boolean(activePvpEvent?.noDebuffs),
        courseLength: activeCourseRow?.length ?? null,
        conditionSummary,
      }}
      renderDesktopExpanded={(actions) => <GlobalRaceControls layout="ribbon" ribbonActions={actions} />}
      mobileExpandedContent={<GlobalRaceControls layout="stacked" />}
    />
  );
}

function RaceSummaryChips({
  summary,
  compact = false,
}: {
  summary: NonNullable<GlobalControlsBarProps["summaryOverride"]>;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
      <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--turf-line)] bg-[var(--turf-soft)] px-2.5 font-semibold text-[var(--turf-ink)]">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--turf)]" />
        <span className="truncate">{summary.venueLabel}</span>
      </span>
      {summary.eventLabel && (
        <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--sakura-line)] bg-[var(--sakura-soft)] px-2.5 font-semibold text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)]">
          {summary.noDebuffs && <BanIcon className="h-3 w-3 shrink-0" />}
          <span>
            {summary.eventLabel}
            {summary.noDebuffs ? " · No Debuff" : ""}
          </span>
        </span>
      )}
      <span className="inline-flex h-7 items-center rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 font-medium text-[var(--ink-1)]">
        {summary.styleLabel}
      </span>
      <span className="inline-flex h-7 items-center rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 font-mono font-medium tabular-nums text-[var(--ink-1)]">
        {summary.racerCount} racers
      </span>
      {summary.conditionSummary && (
        <span
          className={`inline-flex h-7 items-center rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--ink-2)] ${
            compact ? "hidden sm:inline-flex" : "hidden xl:inline-flex"
          }`}
        >
          {summary.conditionSummary}
        </span>
      )}
    </div>
  );
}

function RaceContextRibbonFrame({
  isCollapsed,
  onToggleCollapse,
  enableSpatialInspector,
  inspectorOpen,
  pinnedSkillLabel,
  onToggleInspector,
  summary,
  renderDesktopExpanded,
  mobileExpandedContent,
}: {
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  enableSpatialInspector?: boolean;
  inspectorOpen?: boolean;
  pinnedSkillLabel?: string | null;
  onToggleInspector?: () => void;
  summary: NonNullable<GlobalControlsBarProps["summaryOverride"]>;
  renderDesktopExpanded: ((actions: ReactNode) => ReactNode) | null;
  mobileExpandedContent: ReactNode;
}) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const desktopActions = (
    <>
      {enableSpatialInspector && onToggleInspector && (
        <AppButton
          type="button"
          variant="secondary"
          size="sm"
          onPress={onToggleInspector}
          aria-expanded={inspectorOpen}
          aria-controls="spatial-inspector-drawer"
          className={`hidden lg:inline-flex ${
            inspectorOpen
              ? "border-[var(--turf-line)] bg-[var(--turf-soft)] text-[var(--turf-ink)]"
              : ""
          }`}
        >
          <PinIcon className="h-3.5 w-3.5 shrink-0 text-[var(--turf-ink)]" />
          <span className="max-w-[152px] truncate">
            {pinnedSkillLabel ? (
              pinnedSkillLabel
            ) : (
              <>
                <span className="hidden xl:inline">Spatial Inspector</span>
                <span className="xl:hidden">Inspector</span>
              </>
            )}
          </span>
          {summary.courseLength ? (
            <span className="rounded-md bg-[var(--turf-soft)] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--turf-ink)]">
              {summary.courseLength}m
            </span>
          ) : null}
        </AppButton>
      )}

      {onToggleCollapse && (
        <AppButton
          type="button"
          variant="quiet"
          size="sm"
          onPress={onToggleCollapse}
          aria-expanded={!isCollapsed}
          aria-controls="race-context-controls"
          title={isCollapsed ? "Expand race context controls" : "Collapse race context to summary"}
          className="px-2 text-xs text-[var(--ink-2)]"
        >
          {isCollapsed ? (
            <>
              <span>Edit</span>
              <ChevronDownIcon className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              <span>Hide</span>
              <ChevronUpIcon className="h-3.5 w-3.5" />
            </>
          )}
        </AppButton>
      )}
    </>
  );

  return (
    <section
      id="global-controls"
      aria-label="Race context"
      data-collapsed={isCollapsed ? "true" : "false"}
      className="border-b border-[var(--line)] bg-[var(--bg-panel)]"
    >
      {/* Desktop (`lg+`) */}
      <div className="mx-auto hidden max-w-[1440px] px-5 py-2 lg:block">
        {isCollapsed ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className="shrink-0 text-xs font-medium text-[var(--ink-3)]">Race context</span>
              <RaceSummaryChips summary={summary} />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">{desktopActions}</div>
          </div>
        ) : renderDesktopExpanded ? (
          renderDesktopExpanded(desktopActions)
        ) : (
          <div className="flex items-center justify-end gap-1.5">{desktopActions}</div>
        )}
      </div>

      {/* Tablet & Mobile (`<lg`): compact summary bar + inline expandable editor */}
      <div className="mx-auto max-w-[1440px] px-3 py-2 sm:px-5 lg:hidden">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <RaceSummaryChips summary={summary} compact />
          </div>
          {mobileExpandedContent && (
            <AppButton
              type="button"
              variant="quiet"
              size="sm"
              onPress={() => setMobileExpanded((prev) => !prev)}
              aria-expanded={mobileExpanded}
              className="min-h-8 shrink-0 px-2 text-xs text-[var(--ink-2)]"
            >
              {mobileExpanded ? (
                <>
                  <span>Hide</span>
                  <ChevronUpIcon className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <span>Edit</span>
                  <ChevronDownIcon className="h-3.5 w-3.5" />
                </>
              )}
            </AppButton>
          )}
        </div>
        {mobileExpanded && mobileExpandedContent && (
          <div className="mt-2.5 border-t border-[var(--divider)] pt-2.5">{mobileExpandedContent}</div>
        )}
      </div>
    </section>
  );
}
