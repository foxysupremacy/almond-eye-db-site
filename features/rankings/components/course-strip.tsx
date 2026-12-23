"use client";

import { CourseDiagram2D } from "@/features/visualizer/components/course-diagram-2d";
import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";

export interface CourseStripProps {
  course: Course;
  zones?: SkillZoneResult[];
  /** Compact spacing on phone screens. */
  compact?: boolean;
  /** Relabel straights/corners as `Straight 1…` / `Corner 1…` in course order. */
  numberedSegments?: boolean;
}

/** Thin wrapper over the unified in-game 2D course diagram for Rankings. */
export function CourseStrip({
  course,
  zones,
  compact = false,
  numberedSegments = false,
}: CourseStripProps) {
  return (
    <CourseDiagram2D
      course={course}
      zones={zones ?? null}
      compact={compact}
      numberedSegments={numberedSegments}
      ariaLabel={`Course layout, ${course.length.toLocaleString("en-US")}m`}
    />
  );
}
