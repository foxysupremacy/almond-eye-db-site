"use client";

import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";
import type { RaceImpactResult } from "@/lib/race-impact/types";
import { getPhaseAtMeter, meterToBaselineTime } from "@/lib/race-impact/trace";
import { getCoursePositionInfo } from "@/features/visualizer/rendering/course-diagram-model";

interface TrackUnifiedTooltipProps {
  course: Course | null;
  zones: SkillZoneResult[] | null;
  impact?: RaceImpactResult | null;
  conditional?: boolean;
  hoverMeter: number | null;
  coords: { x: number; y: number } | null;
}

const PHASE_NAMES = ["Opening Leg", "Middle Leg", "Late Leg", "Last Spurt"];

export function TrackUnifiedTooltip({
  course,
  zones,
  impact,
  conditional = false,
  hoverMeter,
  coords,
}: TrackUnifiedTooltipProps) {
  if (hoverMeter == null || !course || !coords) return null;

  const courseLength = course.length;
  const spurt = course.spurtStart?.meters ?? Math.round((courseLength * 2) / 3);
  const phaseIndex = getPhaseAtMeter(hoverMeter, courseLength, spurt);
  const phaseName = PHASE_NAMES[phaseIndex] ?? "Race";
  const section = Math.min(24, Math.max(1, Math.floor((hoverMeter / courseLength) * 24) + 1));
  const posInfo = getCoursePositionInfo(course, hoverMeter);

  // Trace lookup
  const trace = impact?.trace;
  const baselineTime = trace ? meterToBaselineTime(hoverMeter, trace) : null;

  // Find nearest trace point for speed
  let baseSpeed: number | null = null;
  let skillSpeed: number | null = null;
  let deltaSpeed: number | null = null;

  if (trace && trace.points.length > 0) {
    const pt = trace.points.find((p) => Math.abs(p.baselineMeter - hoverMeter) <= 30);
    if (pt) {
      baseSpeed = pt.baselineSpeed;
      skillSpeed = pt.skillSpeed;
      deltaSpeed = Number((pt.skillSpeed - pt.baselineSpeed).toFixed(2));
    }
  }

  // Distribution lookup for gain & probability
  const dist = impact?.distribution;
  const sample = dist?.samples.find((s) => Math.abs(s.meter - hoverMeter) <= 15);
  const gainMeters = sample?.gainMeters ?? (hoverMeter === trace?.activationMeter ? trace?.distanceGainMeters ?? 0 : 0);
  const bashin = sample?.bashin ?? (hoverMeter === trace?.activationMeter ? trace?.bashinGain ?? 0 : 0);
  const isEligible = sample?.eligible ?? false;
  const actRate = sample?.activationRate ?? (isEligible ? (impact?.activation.activationRate ?? 0) : 0);

  // Check active zone
  let activeZoneText: string | null = null;
  if (zones && zones.length > 0) {
    for (let zi = 0; zi < zones.length; zi++) {
      const match = zones[zi].regions.find((r) => hoverMeter >= r.start && hoverMeter <= r.end);
      if (match) {
        activeZoneText = `Trigger Zone T${zi + 1} (${Math.round(match.start)}m – ${Math.round(match.end)}m)`;
        break;
      }
    }
  }

  // Calculate viewport clamped position
  const winW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const winH = typeof window !== "undefined" ? window.innerHeight : 800;

  const cardW = 290;
  const cardH = 210;
  let left = coords.x + 16;
  let top = coords.y + 16;

  if (left + cardW > winW - 12) {
    left = Math.max(12, coords.x - cardW - 16);
  }
  if (top + cardH > winH - 12) {
    top = Math.max(12, coords.y - cardH - 16);
  }

  return (
    <div
      role="tooltip"
      aria-label="Course position details"
      style={{ left: `${left}px`, top: `${top}px` }}
      className="fixed z-[300] w-[280px] select-none rounded-xl border border-[var(--line)] bg-[var(--bg-panel)]/95 p-3.5 text-[var(--ink-1)] shadow-[var(--float-shadow)] backdrop-blur-md transition-[opacity,transform] duration-75 sm:w-[295px]"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--divider)] pb-2">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-base font-bold tabular-nums text-[var(--ink-1)]">
              {Math.round(hoverMeter).toLocaleString()}m
            </span>
            <span className="text-[11px] font-semibold text-[var(--turf-ink)]">
              {phaseName}
            </span>
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[var(--ink-2)]">
            Section {section}/24 {baselineTime != null && `· t = ${baselineTime.toFixed(1)}s`}
          </div>
          {(posInfo.segmentLabel || posInfo.slopeLabel) && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
              {posInfo.segmentLabel && (
                <span className="rounded-md bg-[var(--turf-soft)] px-1.5 py-0.5 text-[var(--turf-ink)]">
                  {posInfo.segmentLabel}
                </span>
              )}
              {posInfo.slopeLabel && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-white"
                  style={{
                    backgroundColor:
                      posInfo.slopeDirection === "up"
                        ? "var(--course-uphill)"
                        : "var(--course-downhill)",
                  }}
                >
                  {posInfo.slopeDirection === "up" ? "↗ " : "↘ "}
                  {posInfo.slopeLabel}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
        {/* Speed Metric */}
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
          <span className="block text-[10px] font-medium text-[var(--ink-3)]">
            Trajectory speed
          </span>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--ink-1)]">
            {baseSpeed != null ? `${baseSpeed.toFixed(2)} m/s` : "—"}
          </div>
          {deltaSpeed != null && deltaSpeed > 0 && (
            <div className="font-mono text-[10px] font-bold tabular-nums text-[var(--turf-ink)]">
              +{deltaSpeed.toFixed(2)} m/s (Skill)
            </div>
          )}
        </div>

        {/* Distance Gain Metric */}
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
          <span className="block text-[10px] font-medium text-[var(--ink-3)]">
            {conditional ? "Conditional distance gain" : "Distance gain"}
          </span>
          <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--turf-ink)]">
            {`+${gainMeters.toFixed(2)} m`}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[var(--ink-3)]">
            {`${bashin.toFixed(2)} bashin`}
          </div>
        </div>
      </div>

      {/* Activation Eligibility Status */}
      <div className="mt-2.5 flex items-center justify-between border-t border-[var(--divider)] pt-2 text-[11px]">
        <span className="text-[var(--ink-2)]">{conditional ? "Course eligibility" : "Activation probability"}</span>
        <span
          className={`font-semibold ${
            isEligible
              ? "font-mono tabular-nums text-[var(--turf-ink)]"
              : "text-[var(--ink-3)]"
          }`}
        >
          {conditional ? activeZoneText ? "Possible if conditions met" : "Outside zone" : isEligible ? `${(actRate * 100).toFixed(1)}%` : "0% (Outside Zone)"}
        </span>
      </div>

      {/* Zone Indicator */}
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--ink-2)]">
        <span
          className={`h-1.5 w-1.5 rounded-sm ${
            activeZoneText ? "bg-[var(--turf)]" : "bg-[var(--line-strong)]"
          }`}
        />
        <span className="truncate">{activeZoneText ?? "No skill trigger at this distance"}</span>
      </div>
    </div>
  );
}
