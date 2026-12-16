import type { Course } from "@/lib/skill-engine/types";
import { getRawCumulativeElevation } from "@/lib/track-geometry/elevation-profile";

export const DIAGRAM_VIEW_WIDTH = 1000;
export const DIAGRAM_ELEVATION_HEIGHT = 76;

export interface DiagramPhase {
  id: 0 | 1 | 2 | 3;
  start: number;
  end: number;
  startPct: number;
  widthPct: number;
  midPct: number;
  label: string;
  shortLabel: string;
  polygonPoints: string;
  /** Y coordinate of the elevation silhouette at the phase midpoint (in SVG viewBox units). */
  midContourY: number;
}

export interface DiagramPhaseDivider {
  meter: number;
  pct: number;
  x: number;
}

export interface DiagramSlope {
  index: number;
  start: number;
  end: number;
  startPct: number;
  widthPct: number;
  midPct: number;
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
  /** Closed SVG polygon matching the slope's exact elevation contour down to the baseline. */
  polygonPoints: string;
  direction: "up" | "down";
  gradePercent: number;
  shortGrade: string;
  label: string;
}

export type DiagramSegmentKind = "straight" | "corner" | "gap";

export interface DiagramSegment {
  id: string;
  kind: DiagramSegmentKind;
  start: number;
  end: number;
  startPct: number;
  widthPct: number;
  midPct: number;
  label: string;
  mediumLabel: string;
  compactLabel: string;
  isFinal: boolean;
}

export interface DiagramBoundaryMarker {
  meter: number;
  pct: number;
  placement: "top" | "bottom";
}

export interface CourseDiagramModel {
  courseId: number;
  length: number;
  hasSlopes: boolean;
  phases: DiagramPhase[];
  phaseDividers: DiagramPhaseDivider[];
  slopes: DiagramSlope[];
  segments: DiagramSegment[];
  boundaries: DiagramBoundaryMarker[];
}

export interface CoursePositionInfo {
  segmentLabel: string | null;
  segmentKind: DiagramSegmentKind | null;
  slopeDirection: "up" | "down" | null;
  slopeGradePercent: number | null;
  slopeLabel: string | null;
}

const PHASE_META: Record<0 | 1 | 2 | 3, { label: string; shortLabel: string }> = {
  0: { label: "Opening Leg", shortLabel: "Opening" },
  1: { label: "Middle Leg", shortLabel: "Middle" },
  2: { label: "Late Leg", shortLabel: "Late" },
  3: { label: "Last Spurt", shortLabel: "Final" },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toPhaseId(rawId: number): 0 | 1 | 2 | 3 {
  if (rawId === 1 || rawId === 2 || rawId === 3) return rawId;
  return 0;
}

function resolveRawPhases(course: Course, length: number): { id: 0 | 1 | 2 | 3; start: number; end: number }[] {
  if (course.phases && course.phases.length > 0) {
    return course.phases
      .slice()
      .sort((a, b) => a.start - b.start || a.id - b.id)
      .map((phase) => ({
        id: toPhaseId(phase.id),
        start: clamp(phase.start, 0, length),
        end: clamp(phase.end, 0, length),
      }))
      .filter((phase) => phase.end > phase.start);
  }
  return [
    { id: 0, start: 0, end: length / 6 },
    { id: 1, start: length / 6, end: (length * 2) / 3 },
    { id: 2, start: (length * 2) / 3, end: (length * 5) / 6 },
    { id: 3, start: (length * 5) / 6, end: length },
  ];
}

export interface BuildCourseDiagramOptions {
  /** Relabel straights/corners sequentially as `Straight 1…` / `Corner 1…` (used in Rankings). */
  numberedSegments?: boolean;
}

/**
 * Pure geometry model for the Uma Musume in-game style 2D linear course diagram.
 * Computes seamless phase-colored elevation polygons, uphill/downhill indicators,
 * contiguous straight/corner segments, and non-overlapping staggered meter markers.
 */
export function buildCourseDiagramModel(
  course: Course,
  opts: BuildCourseDiagramOptions = {},
): CourseDiagramModel {
  const length = Math.max(1, course.length);
  const rawPhases = resolveRawPhases(course, length);
  const rawSlopes = (course.slopes ?? [])
    .filter((s) => s.end > s.start && s.slope !== 0)
    .slice()
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Collect every elevation breakpoint to compute exact global min/max elevation
  const elevBreakpoints = new Set<number>([0, length]);
  for (const p of rawPhases) {
    elevBreakpoints.add(p.start);
    elevBreakpoints.add(p.end);
  }
  for (const s of rawSlopes) {
    elevBreakpoints.add(clamp(s.start, 0, length));
    elevBreakpoints.add(clamp(s.end, 0, length));
  }

  let minElev = Infinity;
  let maxElev = -Infinity;
  for (const m of elevBreakpoints) {
    const elev = getRawCumulativeElevation(course, m);
    if (elev < minElev) minElev = elev;
    if (elev > maxElev) maxElev = elev;
  }
  if (!Number.isFinite(minElev) || !Number.isFinite(maxElev)) {
    minElev = 0;
    maxElev = 0;
  }
  const elevSpan = maxElev - minElev;
  const hasSlopes = rawSlopes.length > 0 && elevSpan > 1e-4;

  // Map elevation height into SVG Y coordinates (smaller Y = higher peak).
  // Leaves 16u top headroom for divider meter pills and keeps >=24u solid colored body at valleys.
  const PEAK_Y = 16;
  const VALLEY_Y = 50;
  const FLAT_Y = 38;

  const yAtMeter = (meter: number): number => {
    if (!hasSlopes) return FLAT_Y;
    const norm = (getRawCumulativeElevation(course, meter) - minElev) / elevSpan;
    return VALLEY_Y - norm * (VALLEY_Y - PEAK_Y);
  };

  const xAtMeter = (meter: number): number => (clamp(meter, 0, length) / length) * DIAGRAM_VIEW_WIDTH;

  const sortedSlopePoints = [...elevBreakpoints].sort((a, b) => a - b);

  const phases: DiagramPhase[] = rawPhases.map((phase) => {
    const pts: number[] = [phase.start];
    for (const m of sortedSlopePoints) {
      if (m > phase.start + 1e-4 && m < phase.end - 1e-4) {
        pts.push(m);
      }
    }
    pts.push(phase.end);

    const topCoords = pts.map((m) => `${xAtMeter(m).toFixed(1)},${yAtMeter(m).toFixed(1)}`);
    const xEnd = xAtMeter(phase.end).toFixed(1);
    const xStart = xAtMeter(phase.start).toFixed(1);
    const polygonPoints = `${topCoords.join(" ")} ${xEnd},${DIAGRAM_ELEVATION_HEIGHT} ${xStart},${DIAGRAM_ELEVATION_HEIGHT}`;

    const midMeter = (phase.start + phase.end) / 2;
    const meta = PHASE_META[phase.id];

    return {
      id: phase.id,
      start: phase.start,
      end: phase.end,
      startPct: (phase.start / length) * 100,
      widthPct: ((phase.end - phase.start) / length) * 100,
      midPct: (midMeter / length) * 100,
      label: meta.label,
      shortLabel: meta.shortLabel,
      polygonPoints,
      midContourY: yAtMeter(midMeter),
    };
  });

  const phaseDividers: DiagramPhaseDivider[] = phases
    .filter((p) => p.start > 0.5 && p.start < length - 0.5)
    .map((p) => ({
      meter: Math.round(p.start),
      pct: p.startPct,
      x: xAtMeter(p.start),
    }));

  const slopes: DiagramSlope[] = rawSlopes.map((s, index) => {
    const start = clamp(s.start, 0, length);
    const end = clamp(s.end, 0, length);
    const direction: "up" | "down" = s.slope > 0 ? "up" : "down";
    const gradePercent = Math.round(Math.abs(s.slope / 10_000) * 10) / 10;
    const sign = direction === "up" ? "+" : "-";
    const kindName = direction === "up" ? "Uphill" : "Downhill";
    const shortGrade = `${sign}${gradePercent.toFixed(1)}%`;
    const xStart = xAtMeter(start);
    const xEnd = xAtMeter(end);
    const yStart = yAtMeter(start);
    const yEnd = yAtMeter(end);
    const polygonPoints = `${xStart.toFixed(1)},${yStart.toFixed(1)} ${xEnd.toFixed(1)},${yEnd.toFixed(1)} ${xEnd.toFixed(1)},${DIAGRAM_ELEVATION_HEIGHT} ${xStart.toFixed(1)},${DIAGRAM_ELEVATION_HEIGHT}`;
    return {
      index,
      start,
      end,
      startPct: (start / length) * 100,
      widthPct: ((end - start) / length) * 100,
      midPct: (((start + end) / 2) / length) * 100,
      xStart,
      xEnd,
      yStart,
      yEnd,
      polygonPoints,
      direction,
      gradePercent,
      shortGrade,
      label: `${kindName} ${shortGrade} · ${Math.round(start)}m–${Math.round(end)}m`,
    };
  });

  // Build contiguous Straight / Corner / Gap geometry segments
  const sortedCorners = (course.corners ?? [])
    .filter((c) => c.end > c.start)
    .slice()
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const sortedStraights = (course.straights ?? [])
    .filter((s) => s.end > s.start)
    .slice()
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const finalCornerIndex = sortedCorners.length - 1;
  const lastStraight = sortedStraights[sortedStraights.length - 1];
  const finalStraightIndex =
    lastStraight && lastStraight.end >= length - 25 ? sortedStraights.length - 1 : -1;

  type RawGeom = {
    kind: "straight" | "corner";
    start: number;
    end: number;
    label: string;
    mediumLabel: string;
    compactLabel: string;
    isFinal: boolean;
  };

  const rawGeoms: RawGeom[] = [];

  sortedCorners.forEach((corner, idx) => {
    const rank = idx + 1;
    const cornerNum = corner.number ?? rank;
    const isFinal = !opts.numberedSegments && idx === finalCornerIndex;
    const label = opts.numberedSegments
      ? `Corner ${rank}`
      : isFinal
        ? "Final Corner"
        : `Corner ${cornerNum}`;
    const mediumLabel = opts.numberedSegments
      ? `C${rank}`
      : isFinal
        ? "Final C"
        : `C${cornerNum}`;
    const compactLabel = opts.numberedSegments
      ? `C${rank}`
      : isFinal
        ? "FC"
        : `C${cornerNum}`;

    rawGeoms.push({
      kind: "corner",
      start: clamp(corner.start, 0, length),
      end: clamp(corner.end, 0, length),
      label,
      mediumLabel,
      compactLabel,
      isFinal,
    });
  });

  sortedStraights.forEach((straight, idx) => {
    const rank = idx + 1;
    const isFinal = !opts.numberedSegments && idx === finalStraightIndex;
    const label = opts.numberedSegments
      ? `Straight ${rank}`
      : isFinal
        ? "Final Straight"
        : "Straight";
    const mediumLabel = opts.numberedSegments
      ? `Str ${rank}`
      : isFinal
        ? "Final Str"
        : "Str";
    const compactLabel = opts.numberedSegments
      ? `S${rank}`
      : isFinal
        ? "FS"
        : "Str";

    rawGeoms.push({
      kind: "straight",
      start: clamp(straight.start, 0, length),
      end: clamp(straight.end, 0, length),
      label,
      mediumLabel,
      compactLabel,
      isFinal,
    });
  });

  rawGeoms.sort((a, b) => a.start - b.start || a.end - b.end);

  const segments: DiagramSegment[] = [];
  let cursor = 0;

  for (const seg of rawGeoms) {
    if (seg.start > cursor + 0.5) {
      const gapStart = cursor;
      const gapEnd = seg.start;
      segments.push({
        id: `gap-${Math.round(gapStart)}-${Math.round(gapEnd)}`,
        kind: "gap",
        start: gapStart,
        end: gapEnd,
        startPct: (gapStart / length) * 100,
        widthPct: ((gapEnd - gapStart) / length) * 100,
        midPct: (((gapStart + gapEnd) / 2) / length) * 100,
        label: "—",
        mediumLabel: "—",
        compactLabel: "—",
        isFinal: false,
      });
    }

    const segStart = Math.max(cursor, seg.start);
    const segEnd = seg.end;
    if (segEnd > segStart + 0.5) {
      segments.push({
        id: `${seg.kind}-${Math.round(segStart)}-${Math.round(segEnd)}`,
        kind: seg.kind,
        start: segStart,
        end: segEnd,
        startPct: (segStart / length) * 100,
        widthPct: ((segEnd - segStart) / length) * 100,
        midPct: (((segStart + segEnd) / 2) / length) * 100,
        label: seg.label,
        mediumLabel: seg.mediumLabel,
        compactLabel: seg.compactLabel,
        isFinal: seg.isFinal,
      });
      cursor = segEnd;
    }
  }

  if (cursor < length - 0.5) {
    segments.push({
      id: `gap-${Math.round(cursor)}-${Math.round(length)}`,
      kind: "gap",
      start: cursor,
      end: length,
      startPct: (cursor / length) * 100,
      widthPct: ((length - cursor) / length) * 100,
      midPct: (((cursor + length) / 2) / length) * 100,
      label: "—",
      mediumLabel: "—",
      compactLabel: "—",
      isFinal: false,
    });
  }

  // Extract deduplicated internal segment boundaries, staggered top/bottom to avoid label overlap
  const rawBoundaries: number[] = [];
  for (let i = 1; i < segments.length; i++) {
    const m = Math.round(segments[i].start);
    if (m <= 0 || m >= length) continue;
    if (rawBoundaries.length === 0 || Math.abs(m - rawBoundaries[rawBoundaries.length - 1]) > 1) {
      rawBoundaries.push(m);
    }
  }

  const boundaries: DiagramBoundaryMarker[] = rawBoundaries.map((meter, idx) => ({
    meter,
    pct: (meter / length) * 100,
    placement: idx % 2 === 0 ? "top" : "bottom",
  }));

  return {
    courseId: course.id,
    length,
    hasSlopes,
    phases,
    phaseDividers,
    slopes,
    segments,
    boundaries,
  };
}

/** Look up the active geometry segment and slope at a given meter for hover tooltips. */
export function getCoursePositionInfo(course: Course, meter: number): CoursePositionInfo {
  const model = buildCourseDiagramModel(course);
  const clamped = clamp(meter, 0, model.length);

  const segment =
    model.segments.find((seg, idx) =>
      idx === model.segments.length - 1
        ? clamped >= seg.start && clamped <= seg.end
        : clamped >= seg.start && clamped < seg.end,
    ) ?? null;

  const slope =
    model.slopes.find((s) => clamped >= s.start && clamped <= s.end) ?? null;

  return {
    segmentLabel: segment && segment.kind !== "gap" ? segment.label : null,
    segmentKind: segment?.kind ?? null,
    slopeDirection: slope?.direction ?? null,
    slopeGradePercent: slope?.gradePercent ?? null,
    slopeLabel: slope
      ? `${slope.direction === "up" ? "Uphill +" : "Downhill -"}${slope.gradePercent.toFixed(1)}%`
      : null,
  };
}
