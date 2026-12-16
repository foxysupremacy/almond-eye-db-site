"use client";

import { useEffect, useMemo, useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { ChartIcon, PinIcon, XIcon } from "@/app/common/ui/primitives/icons";
import { SkillDetailPanel } from "@/app/common/ui/skills/details/skill-detail-panel";
import { useSpatialSkillInspector } from "@/app/common/ui/skills/details/skill-hover-card";
import { getCardImageUrl } from "@/lib/api";
import { isSkillBanned } from "@/lib/pvp/events";
import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";
import { interpolateCoursePoint, transformCourseSpline } from "@/lib/track-geometry/course-transform";
import { loadCourseShapes } from "@/lib/track-geometry/shape-loader";
import type { CompactShapeEntry } from "@/lib/track-geometry/types";
import { ZONE_COLORS } from "@/lib/visualizer/colors";

const PHASE_COLORS = ["#eab308", "#8b5cf6", "#06b6d4", "#ef4444"] as const;
const PHASE_NAMES = ["Early Leg", "Mid Leg", "Late Leg", "Final Straight"] as const;

function buildSplineSegmentPath(
  points: { x: number; y: number }[],
  totalDistance: number,
  startDist: number,
  endDist: number,
  steps = 28,
): string {
  if (points.length < 2 || totalDistance <= 0) return "";
  const clampedStart = Math.max(0, Math.min(totalDistance, startDist));
  const clampedEnd = Math.max(clampedStart, Math.min(totalDistance, endDist));
  const coords: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = clampedStart + (i / steps) * (clampedEnd - clampedStart);
    const pt = interpolateCoursePoint(
      points.map((p, idx) => ({
        ...p,
        distance: (idx / Math.max(1, points.length - 1)) * totalDistance,
        tangentX: 1,
        tangentY: 0,
        normalX: 0,
        normalY: 1,
      })),
      totalDistance,
      d,
    );
    coords.push(`${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }
  return coords.join(" ");
}

function phaseIndexForMeter(meter: number, length: number): number {
  if (length <= 0) return 0;
  const r = meter / length;
  if (r < 1 / 6) return 0;
  if (r < 2 / 3) return 1;
  if (r < 5 / 6) return 2;
  return 3;
}

interface CourseOvalSvgProps {
  course: Course;
  zones: SkillZoneResult[] | null;
  scrubMeter: number;
  activeZoneIndex: number | null;
  onSelectPin: (meter: number, zoneIndex: number) => void;
}

function CourseOvalSvg({ course, zones, scrubMeter, activeZoneIndex, onSelectPin }: CourseOvalSvgProps) {
  const [shape, setShape] = useState<CompactShapeEntry | null>(null);

  useEffect(() => {
    let active = true;
    loadCourseShapes()
      .then((shapes) => {
        if (!active) return;
        setShape(shapes[String(course.id)] ?? null);
      })
      .catch(() => {
        if (active) setShape(null);
      });
    return () => {
      active = false;
    };
  }, [course.id]);

  const width = 320;
  const height = 168;

  const transform = useMemo(() => {
    if (!shape) return null;
    return transformCourseSpline(shape, course, width, height, {
      top: 20,
      bottom: 22,
      left: 22,
      right: 22,
    });
  }, [shape, course]);

  if (!transform) {
    return (
      <div className="flex h-[168px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] text-[11px] text-zinc-500">
        Loading course geometry…
      </div>
    );
  }

  const totalDistance = transform.totalDistance || course.length;
  const fullPath = buildSplineSegmentPath(transform.points, totalDistance, 0, totalDistance, 84);
  const phaseBounds = [
    [0, totalDistance / 6],
    [totalDistance / 6, (totalDistance * 2) / 3],
    [(totalDistance * 2) / 3, (totalDistance * 5) / 6],
    [(totalDistance * 5) / 6, totalDistance],
  ] as const;

  const startPt = transform.points[0];
  const finishPt = transform.points[transform.points.length - 1];
  const scrubPt = interpolateCoursePoint(transform.points, totalDistance, scrubMeter);

  const pins = (zones ?? []).flatMap((zone, gi) =>
    zone.regions.map((region, ri) => {
      const pinMeter = Math.round((region.start + region.end) / 2);
      const pt = interpolateCoursePoint(transform.points, totalDistance, pinMeter);
      return {
        key: `${gi}-${ri}`,
        zoneIndex: gi,
        meter: pinMeter,
        start: Math.round(region.start),
        end: Math.round(region.end),
        color: ZONE_COLORS[gi % ZONE_COLORS.length],
        isRandom: zone.isRandom,
        pt,
      };
    }),
  );

  return (
    <div className="relative overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--graphite-elevated)]">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-[168px] w-full select-none"
        role="img"
        aria-label={`Course geometry for ${course.length}m track`}
      >
        {/* Base graphite track bed */}
        <path
          d={fullPath}
          fill="none"
          stroke="currentColor"
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-zinc-200 dark:text-[#232325]"
        />

        {/* Phase-colored track spine */}
        {phaseBounds.map(([start, end], idx) => (
          <path
            key={PHASE_NAMES[idx]}
            d={buildSplineSegmentPath(transform.points, totalDistance, start, end, 22)}
            fill="none"
            stroke={PHASE_COLORS[idx]}
            strokeOpacity={0.35}
            strokeWidth={4}
            strokeLinecap="butt"
          />
        ))}

        {/* Skill trigger zone arcs */}
        {(zones ?? []).map((zone, gi) =>
          zone.regions.map((region) => {
            const color = ZONE_COLORS[gi % ZONE_COLORS.length];
            const isFocused = activeZoneIndex === null || activeZoneIndex === gi;
            return (
              <path
                key={`zone-${gi}-${region.start}-${region.end}`}
                d={buildSplineSegmentPath(transform.points, totalDistance, region.start, region.end, 24)}
                fill="none"
                stroke={color}
                strokeWidth={isFocused ? 7 : 5}
                strokeOpacity={isFocused ? 0.92 : 0.45}
                strokeLinecap="round"
                strokeDasharray={zone.isRandom ? "5 4" : undefined}
              />
            );
          }),
        )}

        {/* Start & Finish markers */}
        <circle
          cx={startPt.x}
          cy={startPt.y}
          r={3.5}
          className="fill-emerald-500 stroke-white dark:stroke-[#141415]"
          strokeWidth={1.2}
        />
        <line
          x1={finishPt.x - finishPt.normalX * 7}
          y1={finishPt.y - finishPt.normalY * 7}
          x2={finishPt.x + finishPt.normalX * 7}
          y2={finishPt.y + finishPt.normalY * 7}
          className="stroke-rose-500"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Clickable Skill Pins */}
        {pins.map((pin, idx) => {
          const isActivePin = activeZoneIndex === pin.zoneIndex;
          return (
            <g
              key={pin.key}
              role="button"
              tabIndex={0}
              aria-label={`Jump to Trigger ${pin.zoneIndex + 1} at ${pin.start}-${pin.end}m`}
              onClick={() => onSelectPin(pin.meter, pin.zoneIndex)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPin(pin.meter, pin.zoneIndex);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <circle
                cx={pin.pt.x}
                cy={pin.pt.y}
                r={isActivePin ? 8 : 6.5}
                fill={pin.color}
                className="stroke-white dark:stroke-[#141415]"
                strokeWidth={1.5}
              />
              <text
                x={pin.pt.x}
                y={pin.pt.y + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={7.5}
                fontWeight={700}
                fill="#ffffff"
              >
                {idx + 1}
              </text>
            </g>
          );
        })}

        {/* Dual-synced scrubber bead */}
        <circle cx={scrubPt.x} cy={scrubPt.y} r={5.5} fill="#10b981" fillOpacity={0.28} />
        <circle
          cx={scrubPt.x}
          cy={scrubPt.y}
          r={3.2}
          fill="#10b981"
          className="stroke-white dark:stroke-[#0f0f10]"
          strokeWidth={1.5}
        />
      </svg>

      {/* Course turn badge overlay */}
      <div className="pointer-events-none absolute left-2 top-1.5 flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
        <span className="rounded bg-black/5 px-1.5 py-0.5 dark:bg-white/10">
          {course.turn === 2 ? "Left" : course.turn === 4 ? "Straight" : "Right"} · {course.length}m
        </span>
      </div>
    </div>
  );
}

export interface SpatialSkillInspectorProps {
  /** Render flat inside a mobile sheet or docked right column without outer card framing. */
  embedded?: boolean;
  onClose?: () => void;
  className?: string;
}

/**
 * Docked Right Spatial Skill Inspector (Section 0):
 * - Real course spline oval from course-shapes with clickable skill pins
 * - Dual-synced meter scrubber + phase/section telemetry
 * - Full provenance & duplicate card breakdown
 * - `↗` / chart trigger into `SkillEffectDetailsModal`
 * - Embedded `SkillDetailPanel` for complete evaluation & mechanics
 */
export function SpatialSkillInspector({
  embedded = false,
  onClose,
  className = "",
}: SpatialSkillInspectorProps) {
  const spatial = useSpatialSkillInspector();
  const [scrubMeter, setScrubMeter] = useState(0);
  const [activeZoneIndex, setActiveZoneIndex] = useState<number | null>(null);

  const courseLength = spatial?.course?.length ?? 2000;
  const pinnedTarget = spatial?.pinnedTarget ?? null;
  const zones = spatial?.zones ?? null;

  useEffect(() => {
    const firstRegion = zones?.find((z) => z.regions.length > 0)?.regions[0];
    if (firstRegion) {
      setScrubMeter(Math.round(firstRegion.start));
      setActiveZoneIndex(0);
    } else {
      setScrubMeter(0);
      setActiveZoneIndex(null);
    }
  }, [zones]);

  if (!spatial) return null;

  const {
    detail,
    loading,
    evaluation,
    course,
    racerCount,
    runningStyle,
    activePvpEvent,
    raceParams,
    raceImpactProfile,
    venueLabel,
    clearPinned,
    openEffectDetails,
  } = spatial;

  const clampedMeter = Math.max(0, Math.min(courseLength, scrubMeter));
  const phaseIdx = phaseIndexForMeter(clampedMeter, courseLength);
  const sectionNum = Math.min(
    24,
    Math.max(1, Math.floor((clampedMeter / Math.max(1, courseLength)) * 24) + 1),
  );
  const activeAtMeter = Boolean(
    zones?.some((z) => z.regions.some((r) => clampedMeter >= r.start && clampedMeter <= r.end)),
  );
  const duplicateCards = pinnedTarget?.duplicateCards ?? [];

  return (
    <section
      aria-label="Spatial skill inspector"
      className={`flex min-w-0 flex-col bg-[var(--graphite-surface)] text-left ${
        embedded ? "" : "h-full border-l border-[var(--border-hairline)]"
      } ${className}`}
    >
      {/* Inspector Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <PinIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="min-w-0">
            <h2 className="truncate text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
              Spatial Inspector
            </h2>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{venueLabel}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {pinnedTarget && course && (
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onPress={() => openEffectDetails(pinnedTarget.skillId)}
              aria-label="Open physics trace and effect details"
              title="Physics Trace & Profile"
              className="h-7 px-2 text-[11px]"
            >
              <ChartIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Trace ↗</span>
            </AppButton>
          )}
          {(pinnedTarget || onClose) && (
            <AppButton
              type="button"
              variant="quiet"
              size="sm"
              iconOnly
              onPress={() => {
                if (onClose) onClose();
                else clearPinned();
              }}
              aria-label={onClose ? "Close inspector" : "Unpin skill"}
              title={onClose ? "Close" : "Unpin skill"}
              className="h-7 w-7"
            >
              <XIcon className="h-3.5 w-3.5" />
            </AppButton>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* Course Oval + Dual-Synced Scrubber */}
        {course && (
          <div className="space-y-2.5 border-b border-[var(--border-hairline)] p-4">
            <CourseOvalSvg
              course={course}
              zones={zones}
              scrubMeter={clampedMeter}
              activeZoneIndex={activeZoneIndex}
              onSelectPin={(meter, zi) => {
                setScrubMeter(meter);
                setActiveZoneIndex(zi);
              }}
            />

            {/* 1D Scrubber Strip synced with Course Oval */}
            <div className="space-y-1.5">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-[#232325]">
                {/* Phase strips */}
                <div className="absolute inset-0 flex">
                  <span
                    style={{ width: "16.667%", backgroundColor: PHASE_COLORS[0] }}
                    className="opacity-30"
                  />
                  <span style={{ width: "50%", backgroundColor: PHASE_COLORS[1] }} className="opacity-30" />
                  <span
                    style={{ width: "16.667%", backgroundColor: PHASE_COLORS[2] }}
                    className="opacity-30"
                  />
                  <span
                    style={{ width: "16.667%", backgroundColor: PHASE_COLORS[3] }}
                    className="opacity-30"
                  />
                </div>
                {/* Trigger zone bars */}
                {(zones ?? []).map((zone, gi) =>
                  zone.regions.map((region, ri) => {
                    const leftPct = (region.start / Math.max(1, courseLength)) * 100;
                    const widthPct = Math.max(
                      1.5,
                      ((region.end - region.start) / Math.max(1, courseLength)) * 100,
                    );
                    return (
                      <span
                        key={`${gi}-${ri}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: ZONE_COLORS[gi % ZONE_COLORS.length],
                        }}
                        className="absolute inset-y-0 rounded-full opacity-90"
                      />
                    );
                  }),
                )}
                {/* Hairline scrubber needle */}
                <span
                  aria-hidden="true"
                  style={{ left: `${(clampedMeter / Math.max(1, courseLength)) * 100}%` }}
                  className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.9)]"
                />
              </div>

              <input
                type="range"
                min={0}
                max={courseLength}
                step={1}
                value={clampedMeter}
                aria-label="Course meter scrubber"
                onChange={(e) => setScrubMeter(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-emerald-500"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="font-mono font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                  {clampedMeter}m / {courseLength}m
                </span>
                <span>
                  {PHASE_NAMES[phaseIdx]} · Sec {sectionNum}/24
                </span>
                {pinnedTarget && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      activeAtMeter
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-zinc-200/70 text-zinc-500 dark:bg-[#232325] dark:text-zinc-400"
                    }`}
                  >
                    {activeAtMeter ? "In Trigger Zone" : "Inactive"}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Provenance & Duplicate Card Breakdown */}
        {pinnedTarget && duplicateCards.length > 1 && (
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Deck Duplicates ({duplicateCards.length} cards)
            </p>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {duplicateCards.map((card) => (
                <li key={`${card.cardId}-${card.source}`} className="flex items-center gap-2 py-1.5 text-xs">
                  <img
                    src={card.portraitUrl || card.imgUrl || getCardImageUrl(card.cardId, "portrait")}
                    alt=""
                    loading="lazy"
                    className="h-6 w-6 shrink-0 rounded-none border border-[var(--border-hairline)] object-contain"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-800 dark:text-zinc-200">
                    {card.cardName}
                  </span>
                  {card.source && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {card.source}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Skill Detail Panel or Empty Prompt */}
        {!pinnedTarget ? (
          <div className="px-4 py-10 text-center">
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Click any skill row to pin it here
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Hovering previews a skill passively; clicking locks its activation zones onto the course oval
              and meter scrubber.
            </p>
          </div>
        ) : (
          <SkillDetailPanel
            skillDetail={detail}
            skillLoading={loading}
            selectedSkill={pinnedTarget.origins ? { origins: pinnedTarget.origins } : null}
            selectedSkillId={pinnedTarget.skillId}
            zones={zones}
            course={course}
            racerCount={racerCount}
            evaluation={evaluation}
            raceImpactProfile={raceImpactProfile}
            runningStyle={runningStyle}
            groundCondition={raceParams.groundCondition}
            cardName={pinnedTarget.cardName}
            cardId={pinnedTarget.cardId}
            isBanned={isSkillBanned(pinnedTarget.skillId, activePvpEvent)}
            compact
            embedded
          />
        )}
      </div>
    </section>
  );
}
