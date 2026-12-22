"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";
import type { RaceEffectTrace } from "@/lib/race-impact/types";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { ZONE_COLORS } from "@/lib/visualizer/colors";
import {
  buildCourseDiagramModel,
  DIAGRAM_ELEVATION_HEIGHT,
  DIAGRAM_VIEW_WIDTH,
  type DiagramSegment,
} from "@/features/visualizer/rendering/course-diagram-model";

export interface CourseDiagramSkillBadge {
  nameEn: string;
  nameJp?: string;
  iconId?: number | null;
  rarity?: number;
}

export interface CourseDiagram2DProps {
  course: Course;
  zones?: SkillZoneResult[] | null;
  skill?: CourseDiagramSkillBadge | null;
  trace?: RaceEffectTrace | null;
  /** Draw how far each trigger's boost carries (needs `trace`), as a lighter strip under its window. */
  showBoostLength?: boolean;
  /** Compact vertical rhythm for Rankings strip & Landing demo. */
  compact?: boolean;
  /** Label straights/corners as `Straight 1…` / `Corner 1…` in course order. */
  numberedSegments?: boolean;
  /** Render a calm empty-state lane when a skill has 0 activation regions on this course. */
  showEmptyZoneNotice?: boolean;
  /** Accessible label for the course diagram figure. */
  ariaLabel?: string;
  /** Optional aria-describedby id (used by Landing demo live summary). */
  ariaDescribedBy?: string;
  /** Interactive hover/scrub callback (drives Race Lab tooltip). */
  onHover?: (meter: number | null, clientPos?: { clientX: number; clientY: number }) => void;
  className?: string;
}

const PHASE_FILL_VARS: Record<0 | 1 | 2 | 3, string> = {
  0: "var(--course-phase-0)",
  1: "var(--course-phase-1)",
  2: "var(--course-phase-2)",
  3: "var(--course-phase-3)",
};

function formatRangeSummary(regions: { start: number; end: number }[], length: number): string {
  if (regions.length === 0) return "None";
  if (regions.length === 1) {
    const r = regions[0];
    const s = Math.round(r.start);
    const e = Math.round(r.end);
    const sp = Math.round((r.start / length) * 100);
    const ep = Math.round((r.end / length) * 100);
    return `${s.toLocaleString("en-US")}–${e.toLocaleString("en-US")}m (${sp}%–${ep}%)`;
  }
  return regions
    .map((r) => `${Math.round(r.start).toLocaleString("en-US")}–${Math.round(r.end).toLocaleString("en-US")}m`)
    .join(", ");
}

function pickSegmentLabel(seg: DiagramSegment): string {
  if (seg.kind === "gap") return seg.widthPct >= 2.2 ? "—" : "";
  const fullMinPct = seg.label.length >= 13 ? 10.0 : seg.label.length >= 11 ? 8.8 : seg.label.length >= 8 ? 7.2 : 5.8;
  if (seg.widthPct >= fullMinPct) return seg.label;
  if (seg.widthPct >= 4.8) return seg.mediumLabel;
  if (seg.widthPct >= 2.6) return seg.compactLabel;
  return "";
}

function SlopeArrowIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="h-2.5 w-2.5 text-white"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "up" ? (
        <>
          <path d="M2.5 9.5 9.5 2.5" />
          <path d="M4.5 2.5h5v5" />
        </>
      ) : (
        <>
          <path d="M2.5 2.5 9.5 9.5" />
          <path d="M9.5 4.5v5h-5" />
        </>
      )}
    </svg>
  );
}

/**
 * Uma Musume in-game style 2D linear course diagram with:
 * - 4-phase color-coded elevation silhouette & meter dividers
 * - Dedicated uphill (↗) / downhill (↘) indicator strip
 * - Alternating straight/corner strip with full English labels & staggered meter pills
 * - 1:1 horizontally aligned skill activation trigger lanes below
 * - Unified vertical crosshair synced with hover/touch scrubbing
 */
export function CourseDiagram2D({
  course,
  zones = null,
  skill = null,
  trace = null,
  showBoostLength = false,
  compact = false,
  numberedSegments = false,
  showEmptyZoneNotice = false,
  ariaLabel,
  ariaDescribedBy,
  onHover,
  className = "",
}: CourseDiagram2DProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [hoverMeter, setHoverMeter] = useState<number | null>(null);

  const model = useMemo(
    () => buildCourseDiagramModel(course, { numberedSegments }),
    [course, numberedSegments],
  );

  const activeZoneGroups = useMemo(() => {
    if (!zones) return [];
    return zones
      .map((zone, groupIndex) => ({ zone, groupIndex }))
      .filter((entry) => entry.zone.regions.length > 0);
  }, [zones]);

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      const plot = plotRef.current;
      if (!plot) return;
      const rect = plot.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const meter = Math.round(ratio * model.length);
      setHoverMeter(meter);
      onHover?.(meter, { clientX, clientY });
    },
    [model.length, onHover],
  );

  const clearPointer = useCallback(() => {
    setHoverMeter(null);
    onHover?.(null);
  }, [onHover]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      updatePointer(e.clientX, e.clientY);
    },
    [updatePointer],
  );

  const hoverPct = hoverMeter != null ? (hoverMeter / model.length) * 100 : null;
  const hasHover = hoverMeter != null;

  const activePhaseId = useMemo(() => {
    if (hoverMeter == null) return null;
    const hit = model.phases.find((p, idx) =>
      idx === model.phases.length - 1
        ? hoverMeter >= p.start && hoverMeter <= p.end
        : hoverMeter >= p.start && hoverMeter < p.end,
    );
    return hit?.id ?? null;
  }, [hoverMeter, model.phases]);

  const activeSlope = useMemo(() => {
    if (hoverMeter == null) return null;
    return model.slopes.find((s) => hoverMeter >= s.start && hoverMeter <= s.end) ?? null;
  }, [hoverMeter, model.slopes]);

  const activeSegment = useMemo(() => {
    if (hoverMeter == null) return null;
    return (
      model.segments.find((seg, idx) =>
        idx === model.segments.length - 1
          ? hoverMeter >= seg.start && hoverMeter <= seg.end
          : hoverMeter >= seg.start && hoverMeter < seg.end,
      ) ?? null
    );
  }, [hoverMeter, model.segments]);

  const resolvedAriaLabel =
    ariaLabel || `Course layout, ${model.length.toLocaleString("en-US")}m`;

  const elevHeightClass = compact ? "h-[60px]" : "h-[76px]";
  const segHeightClass = compact ? "h-7" : "h-8";
  const minWidthClass = compact ? "min-w-[540px]" : "min-w-[600px]";

  const sweetSpotMeter =
    trace?.activationMeter != null &&
    trace.activationMeter >= 0 &&
    trace.activationMeter <= model.length
      ? trace.activationMeter
      : null;

  return (
    <div
      role="img"
      aria-label={resolvedAriaLabel}
      aria-describedby={ariaDescribedBy}
      data-courseid={String(course.id)}
      className={`w-full overflow-x-auto pb-0.5 ${className}`}
    >
      <div
        className={`relative w-full select-none ${minWidthClass}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={clearPointer}
      >
        {/* Top START / Slope Legend / GOAL bar */}
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center rounded-md bg-[var(--course-phase-0)] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
              START
            </span>
            <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--ink-3)]">
              0m
            </span>
          </div>

          {model.hasSlopes && !compact && (
            <div className="flex items-center gap-3 text-[10px] font-medium text-[var(--ink-2)]">
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--course-uphill)]">
                  <SlopeArrowIcon direction="up" />
                </span>
                <span>Uphill</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--course-downhill)]">
                  <SlopeArrowIcon direction="down" />
                </span>
                <span>Downhill</span>
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--ink-3)]">
              {model.length.toLocaleString("en-US")}m
            </span>
            <span className="inline-flex items-center rounded-md bg-[var(--course-phase-3)] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
              GOAL
            </span>
          </div>
        </div>

        {/* Main 2D Course Block (flat, borderless interior) */}
        <div ref={plotRef} className="relative w-full">
          {/* Band A: 4-Phase Elevation Silhouette */}
          <div
            className={`relative w-full overflow-hidden rounded-lg bg-[var(--course-sky)] ${elevHeightClass}`}
          >
            <svg
              viewBox={`0 0 ${DIAGRAM_VIEW_WIDTH} ${DIAGRAM_ELEVATION_HEIGHT}`}
              preserveAspectRatio="none"
              className="block h-full w-full"
              aria-hidden="true"
            >
              {model.phases.map((phase) => {
                const isPhaseActive = activePhaseId === phase.id;
                return (
                  <polygon
                    key={`phase-poly-${phase.id}`}
                    points={phase.polygonPoints}
                    fill={PHASE_FILL_VARS[phase.id]}
                    opacity={!hasHover || isPhaseActive ? 1 : 0.72}
                    className="transition-opacity duration-150 ease-[var(--ease-hig)]"
                  />
                );
              })}

              {/* Hovered slope terrain highlight & ridge accent */}
              {activeSlope && (
                <g
                  data-slope-highlight={activeSlope.direction}
                >
                  <polygon
                    points={activeSlope.polygonPoints}
                    fill={
                      activeSlope.direction === "up"
                        ? "var(--course-uphill)"
                        : "var(--course-downhill)"
                    }
                    fillOpacity={0.24}
                  />
                  <line
                    x1={activeSlope.xStart}
                    y1={activeSlope.yStart}
                    x2={activeSlope.xEnd}
                    y2={activeSlope.yEnd}
                    stroke={
                      activeSlope.direction === "up"
                        ? "var(--course-uphill)"
                        : "var(--course-downhill)"
                    }
                    strokeWidth={2.5}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )}

              {model.phaseDividers.map((divider) => (
                <line
                  key={`phase-line-${divider.meter}`}
                  x1={divider.x}
                  y1={0}
                  x2={divider.x}
                  y2={DIAGRAM_ELEVATION_HEIGHT}
                  stroke="var(--course-divider)"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>

            {/* Unstretched HTML overlay for crisp phase divider meter pills */}
            {model.phaseDividers.map((divider) => (
              <span
                key={`phase-meter-${divider.meter}`}
                style={{ left: `${divider.pct}%` }}
                className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-md bg-[var(--course-meter-bg)]/95 px-1.5 py-[1px] font-mono text-[10px] font-bold leading-tight tabular-nums text-[var(--ink-1)]"
              >
                {divider.meter}
              </span>
            ))}

            {/* Floating slope grade pill when hovering an uphill / downhill section */}
            {activeSlope && (
              <span
                data-active-slope-pill="true"
                style={{
                  left: `${activeSlope.midPct}%`,
                  backgroundColor:
                    activeSlope.direction === "up"
                      ? "var(--course-uphill)"
                      : "var(--course-downhill)",
                }}
                className={`pointer-events-none absolute top-[22px] z-10 inline-flex items-center gap-0.5 rounded-md px-1.5 py-[1px] font-mono text-[10px] font-bold leading-tight tabular-nums text-white shadow-sm transition-[transform,opacity] duration-150 ease-[var(--ease-hig)] ${
                  activeSlope.midPct < 8
                    ? "translate-x-0"
                    : activeSlope.midPct > 92
                      ? "-translate-x-full"
                      : "-translate-x-1/2"
                }`}
              >
                <span>{activeSlope.direction === "up" ? "↗" : "↘"}</span>
                <span>{activeSlope.shortGrade}</span>
              </span>
            )}

            {/* Unstretched HTML overlay for full English phase labels */}
            {model.phases.map((phase) => {
              const isPhaseActive = activePhaseId === phase.id;
              return (
                <div
                  key={`phase-label-${phase.id}`}
                  style={{ left: `${phase.startPct}%`, width: `${phase.widthPct}%` }}
                  className="pointer-events-none absolute bottom-1 flex items-center justify-center px-1"
                >
                  <span
                    className={`truncate text-[10px] font-bold tracking-tight text-white [text-shadow:0_1px_2px_rgba(24,18,26,0.55)] transition-[transform,opacity] duration-150 ease-[var(--ease-hig)] sm:text-[11px] ${
                      isPhaseActive ? "scale-[1.04] opacity-100" : hasHover ? "opacity-75" : "opacity-100"
                    }`}
                  >
                    {phase.widthPct < 13 ? phase.shortLabel : phase.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Band B: Uphill / Downhill Slope Indicator Rail (tight against elevation baseline) */}
          {model.hasSlopes ? (
            <div
              aria-label="Course slopes"
              className="relative z-10 -mt-[3px] flex h-[12px] w-full items-center"
            >
              {model.slopes.map((slope) => {
                const isSlopeActive = activeSlope?.index === slope.index;
                const isSlopeDimmed = hasHover && activeSlope != null && !isSlopeActive;
                const color =
                  slope.direction === "up" ? "var(--course-uphill)" : "var(--course-downhill)";
                return (
                  <div
                    key={`slope-${slope.index}`}
                    title={slope.label}
                    data-slope-direction={slope.direction}
                    data-hovered={isSlopeActive ? "true" : "false"}
                    style={{
                      left: `${slope.startPct}%`,
                      width: `${Math.max(1.2, slope.widthPct)}%`,
                    }}
                    className={`absolute inset-y-0 flex items-center transition-opacity duration-150 ease-[var(--ease-hig)] ${
                      isSlopeActive
                        ? "z-10 opacity-100"
                        : isSlopeDimmed
                          ? "opacity-50"
                          : "opacity-100"
                    }`}
                  >
                    <div
                      className={`relative flex w-full items-center transition-transform duration-150 ease-[var(--ease-hig)] ${
                        isSlopeActive ? "-translate-y-[2px] scale-[1.02]" : ""
                      }`}
                    >
                      <span
                        style={{ backgroundColor: color }}
                        className={`w-full rounded-sm transition-[height,box-shadow,opacity] duration-150 ease-[var(--ease-hig)] ${
                          isSlopeActive
                            ? "h-1.5 opacity-100 shadow-[0_4px_10px_-2px_rgba(30,22,32,0.3)]"
                            : "h-1 opacity-95"
                        }`}
                      />
                      <span
                        style={{ backgroundColor: color }}
                        className={`absolute left-1/2 top-1/2 flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[1.5px] border-[var(--bg-panel)] transition-[transform,box-shadow] duration-150 ease-[var(--ease-hig)] ${
                          isSlopeActive
                            ? "scale-115 shadow-md ring-2 ring-white/85"
                            : "scale-100"
                        }`}
                      >
                        <SlopeArrowIcon direction={slope.direction} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Band C: Straight / Corner Geometry Strip + Staggered Meter Boundaries */}
          <div className={`relative ${model.hasSlopes ? "mt-[1px]" : "mt-0.5"}`}>
            {/* Top staggered boundary meters (nestled tightly against the bar edge) */}
            <div className="relative z-10 -mb-[2px] h-3.5 w-full">
              {model.boundaries
                .filter((b) => b.placement === "top")
                .map((b) => {
                  const isEdgeOfActive =
                    activeSegment != null &&
                    (Math.abs(b.meter - Math.round(activeSegment.start)) <= 1 ||
                      Math.abs(b.meter - Math.round(activeSegment.end)) <= 1);
                  const edgeAlign =
                    b.pct < 3.5
                      ? "translate-x-0"
                      : b.pct > 96.5
                        ? "-translate-x-full"
                        : "-translate-x-1/2";
                  return (
                    <span
                      key={`b-top-${b.meter}`}
                      style={{ left: `${b.pct}%` }}
                      className={`pointer-events-none absolute bottom-0 ${edgeAlign} rounded bg-[var(--course-meter-bg)] px-1 font-mono text-[10px] font-bold leading-none tabular-nums transition-[transform,color] duration-150 ease-[var(--ease-hig)] ${
                        isEdgeOfActive
                          ? "z-10 scale-105 text-[var(--ink-1)]"
                          : "text-[var(--ink-2)]"
                      }`}
                    >
                      {b.meter}
                    </span>
                  );
                })}
            </div>

            {/* Alternating green Straight / Corner bar (overflow visible so hovered segment lifts cleanly) */}
            <div className={`relative flex w-full ${segHeightClass}`}>
              {model.segments.map((seg, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === model.segments.length - 1;
                const isSegActive = activeSegment?.id === seg.id;
                const bg =
                  seg.kind === "straight"
                    ? "var(--course-straight)"
                    : seg.kind === "corner"
                      ? "var(--course-corner)"
                      : "var(--course-gap)";
                const text = pickSegmentLabel(seg);
                const radiusClass = isSegActive
                  ? "rounded-md"
                  : `${isFirst ? "rounded-l-lg" : ""} ${isLast ? "rounded-r-lg" : ""}`;
                return (
                  <div
                    key={seg.id}
                    data-segment-kind={seg.kind}
                    data-hovered={isSegActive ? "true" : "false"}
                    title={`${seg.label} (${Math.round(seg.start)}m–${Math.round(seg.end)}m)`}
                    style={{
                      width: `${seg.widthPct}%`,
                      backgroundColor: bg,
                      borderRight:
                        !isLast && !isSegActive
                          ? "2px solid var(--course-divider)"
                          : undefined,
                    }}
                    className={`relative flex h-full min-w-0 items-center justify-center px-1 transition-[transform,opacity,box-shadow,filter] duration-150 ease-[var(--ease-hig)] ${radiusClass} ${
                      isSegActive
                        ? "z-10 -translate-y-[2px] scale-[1.015] opacity-100 brightness-[1.06] ring-2 ring-white/90 shadow-[0_6px_14px_-2px_rgba(30,22,32,0.28)]"
                        : hasHover
                          ? "opacity-75"
                          : "opacity-100"
                    }`}
                  >
                    {text ? (
                      <span className="truncate text-[10px] font-bold tracking-tight text-white [text-shadow:0_1px_2px_rgba(20,30,15,0.45)] sm:text-[11px]">
                        {text}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Bottom staggered boundary meters */}
            <div className="relative z-10 -mt-[2px] h-3.5 w-full">
              {model.boundaries
                .filter((b) => b.placement === "bottom")
                .map((b) => {
                  const isEdgeOfActive =
                    activeSegment != null &&
                    (Math.abs(b.meter - Math.round(activeSegment.start)) <= 1 ||
                      Math.abs(b.meter - Math.round(activeSegment.end)) <= 1);
                  const edgeAlign =
                    b.pct < 3.5
                      ? "translate-x-0"
                      : b.pct > 96.5
                        ? "-translate-x-full"
                        : "-translate-x-1/2";
                  return (
                    <span
                      key={`b-bot-${b.meter}`}
                      style={{ left: `${b.pct}%` }}
                      className={`pointer-events-none absolute top-0 ${edgeAlign} rounded bg-[var(--course-meter-bg)] px-1 font-mono text-[10px] font-bold leading-none tabular-nums transition-[transform,color] duration-150 ease-[var(--ease-hig)] ${
                        isEdgeOfActive
                          ? "z-10 scale-105 text-[var(--ink-1)]"
                          : "text-[var(--ink-2)]"
                      }`}
                    >
                      {b.meter}
                    </span>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Aligned 1:1 Skill Activation Trigger Lanes (flat divider, same visual block) */}
        {activeZoneGroups.length > 0 && (
          <div
            className="mt-2.5 flex flex-col gap-2.5 border-t border-[var(--divider)] pt-2.5"
            data-skill-zones="true"
          >
            {skill != null && (
              <div className="flex min-w-0 items-center gap-2">
                <SkillIcon
                  iconId={skill.iconId ?? null}
                  name={skill.nameEn}
                  size={20}
                  className="h-5 w-5 shrink-0 object-contain"
                />
                <span className="truncate text-xs font-semibold text-[var(--ink-1)]">
                  {skill.nameEn || skill.nameJp}
                </span>
                {skill.nameEn && skill.nameJp && (
                  <span lang="ja" className="truncate text-[11px] text-[var(--ink-3)]">
                    {skill.nameJp}
                  </span>
                )}
              </div>
            )}

            {activeZoneGroups.map(({ zone, groupIndex }) => {
              const color = ZONE_COLORS[groupIndex % ZONE_COLORS.length];
              const rangeText = formatRangeSummary(zone.regions, model.length);
              const sweetSpotInGroup =
                sweetSpotMeter != null &&
                zone.regions.some(
                  (r) => sweetSpotMeter >= r.start - 2 && sweetSpotMeter <= r.end + 2,
                );
              const boost = showBoostLength
                ? trace?.boostWindows?.find((window) => window.triggerIndex === groupIndex) ?? null
                : null;
              const isGroupHovered =
                hoverMeter != null &&
                zone.regions.some((r) => hoverMeter >= r.start && hoverMeter <= r.end);

              return (
                <div
                  key={`trigger-lane-${groupIndex}`}
                  data-skill-zone-group={String(groupIndex + 1)}
                  className="flex flex-col gap-1.5"
                >
                  {/* Trigger Lane Header */}
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        style={{ backgroundColor: color }}
                        className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white transition-[transform,box-shadow] duration-150 ease-[var(--ease-hig)] ${
                          isGroupHovered ? "scale-[1.04] shadow-xs" : ""
                        }`}
                      >
                        Trigger {groupIndex + 1}
                      </span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-1)]">
                        {rangeText}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-[10px] font-medium text-[var(--ink-2)]">
                      {sweetSpotInGroup && sweetSpotMeter != null && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--turf-soft)] px-1.5 py-0.5 font-mono font-semibold tabular-nums text-[var(--turf-ink)]">
                          <span>Sweet spot {Math.round(sweetSpotMeter).toLocaleString("en-US")}m</span>
                        </span>
                      )}
                      {boost && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5">
                          <span
                            style={{ backgroundColor: `color-mix(in srgb, ${color} 45%, transparent)` }}
                            className="h-1.5 w-4 rounded-full"
                            aria-hidden="true"
                          />
                          <span className="font-mono tabular-nums">
                            {`Boost ~${Math.round(boost.endMeter - boost.startMeter)}m · ${boost.durationSeconds.toFixed(1)}s`}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5">
                        <span
                          style={{
                            borderColor: color,
                            backgroundColor: zone.isRandom
                              ? `color-mix(in srgb, ${color} 22%, transparent)`
                              : color,
                          }}
                          className={`h-2.5 w-4 rounded-[4px] border ${
                            zone.isRandom ? "border-dashed" : "border-solid"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{zone.isRandom ? "Random" : "Fixed"}</span>
                      </span>
                    </div>
                  </div>

                  {/* 1:1 Horizontally Aligned Timeline Rail (overflow visible so hovered bar lifts cleanly) */}
                  <div className="relative h-3.5 w-full rounded-md bg-[var(--bg-subtle)]">
                    {/* Clipped backdrop for phase guide hairlines */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
                    >
                      {model.phaseDividers.map((divider) => (
                        <span
                          key={`rail-div-${groupIndex}-${divider.meter}`}
                          style={{ left: `${divider.pct}%` }}
                          className="absolute inset-y-0 w-px bg-[var(--line-strong)]/60"
                        />
                      ))}
                    </div>

                    {/* Activation zone bars */}
                    {zone.regions.map((region, regionIdx) => {
                      const leftPct = (region.start / model.length) * 100;
                      const widthPct = ((region.end - region.start) / model.length) * 100;
                      const isRegionActive =
                        hoverMeter != null &&
                        hoverMeter >= region.start &&
                        hoverMeter <= region.end;
                      return (
                        <span
                          key={`zone-reg-${groupIndex}-${regionIdx}`}
                          data-zone-region="true"
                          data-trigger-index={String(groupIndex + 1)}
                          data-random={zone.isRandom ? "true" : "false"}
                          data-hovered={isRegionActive ? "true" : "false"}
                          data-start-pct={leftPct.toFixed(4)}
                          data-width-pct={widthPct.toFixed(4)}
                          title={`Trigger ${groupIndex + 1}: ${Math.round(region.start)}m–${Math.round(region.end)}m (${zone.isRandom ? "Random" : "Fixed"})`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${Math.max(0.8, widthPct)}%`,
                            borderColor: color,
                            backgroundColor: zone.isRandom
                              ? `color-mix(in srgb, ${color} ${isRegionActive ? "36%" : "24%"}, transparent)`
                              : color,
                          }}
                          className={`absolute inset-y-[2px] rounded-[4px] border-[1.5px] transition-[transform,opacity,box-shadow,filter] duration-150 ease-[var(--ease-hig)] ${
                            zone.isRandom ? "border-dashed" : "border-solid"
                          } ${
                            isRegionActive
                              ? "z-10 -translate-y-[2px] scale-y-[1.22] opacity-100 brightness-[1.06] shadow-[0_4px_10px_-2px_rgba(30,22,32,0.3)] ring-1 ring-white/85"
                              : hasHover
                                ? "opacity-65"
                                : "opacity-100"
                          }`}
                        />
                      );
                    })}

                    {/* Modeled sweet spot pin */}
                    {sweetSpotInGroup && sweetSpotMeter != null && (
                      <span
                        style={{ left: `${(sweetSpotMeter / model.length) * 100}%` }}
                        title={`Modeled sweet spot: ${Math.round(sweetSpotMeter)}m`}
                        className="pointer-events-none absolute inset-y-0 z-20 w-0.5 -translate-x-1/2 bg-[var(--ink-1)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  {/* Boost length: how far the effect carries once the trigger fires */}
                  {boost && (
                    <div className="relative -mt-0.5 h-1.5 w-full">
                      <span
                        data-boost-window={String(groupIndex + 1)}
                        title={`Trigger ${groupIndex + 1} boost: fires at ${Math.round(boost.startMeter)}m, lasts ${boost.durationSeconds.toFixed(1)}s, to about ${Math.round(boost.endMeter)}m`}
                        style={{
                          left: `${(boost.startMeter / model.length) * 100}%`,
                          width: `${((boost.endMeter - boost.startMeter) / model.length) * 100}%`,
                          backgroundColor: `color-mix(in srgb, ${color} 45%, transparent)`,
                        }}
                        className="absolute inset-y-0 rounded-full"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Calm empty-state notice when a skill has 0 activation zones on this course */}
        {showEmptyZoneNotice && zones != null && activeZoneGroups.length === 0 && (
          <div className="mt-2.5 border-t border-[var(--divider)] pt-2.5 text-xs text-[var(--ink-3)]">
            No activation zone on this course under the current race conditions.
          </div>
        )}

        {/* Synchronized Vertical Crosshair spanning Diagram + Trigger Lanes */}
        {hoverPct != null && hoverMeter != null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 top-6 z-20"
          >
            <div
              style={{ left: `${hoverPct}%` }}
              className="absolute inset-y-0 w-[1.5px] -translate-x-1/2 bg-[var(--track-hover-line)]"
            >
              <span
                className={`absolute -top-5 whitespace-nowrap rounded-md bg-[var(--track-hover-line)] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white shadow-xs ${
                  hoverPct > 90
                    ? "-translate-x-full"
                    : hoverPct < 10
                      ? "translate-x-0"
                      : "-translate-x-1/2"
                }`}
              >
                {hoverMeter.toLocaleString("en-US")}m
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
