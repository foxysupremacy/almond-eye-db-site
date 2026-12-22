"use client";

import React, { useCallback, useState } from "react";
import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";
import type { SkillEvaluationResult } from "@/lib/evaluator/types";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import {
  CourseDiagram2D,
  type CourseDiagramSkillBadge,
} from "./course-diagram-2d";
import { TrackUnifiedTooltip } from "./track-unified-tooltip";

interface TrackCanvasProps {
  course: Course | null;
  zones: SkillZoneResult[] | null;
  selectedSkill?: CourseDiagramSkillBadge | null;
  evaluation?: SkillEvaluationResult | null;
  venueCaption?: string;
}

export function TrackCanvas({
  course,
  zones,
  selectedSkill = null,
  evaluation,
  venueCaption,
}: TrackCanvasProps) {
  const [hoverMeter, setHoverMeter] = useState<number | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);

  const impact = evaluation?.raceImpact;

  const handleHover = useCallback(
    (m: number | null, clientPos?: { clientX: number; clientY: number }) => {
      setHoverMeter(m);
      if (clientPos) setHoverCoords({ x: clientPos.clientX, y: clientPos.clientY });
      else if (m == null) setHoverCoords(null);
    },
    [],
  );

  const defaultCaption = course ? `${course.length.toLocaleString("en-US")}m Course` : "Course";

  return (
    <SurfaceCard className="flex flex-col gap-3 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--ink-1)]">
          {venueCaption || defaultCaption}
        </p>
      </div>

      {course ? (
        <div className="flex flex-col gap-2">
          <CourseDiagram2D
            course={course}
            zones={zones}
            skill={selectedSkill}
            trace={impact?.trace ?? null}
            showBoostLength
            showEmptyZoneNotice={selectedSkill != null}
            onHover={handleHover}
          />

          <TrackUnifiedTooltip
            course={course}
            zones={zones}
            impact={impact}
            hoverMeter={hoverMeter}
            coords={hoverCoords}
          />
        </div>
      ) : (
        <p className="text-sm text-[var(--ink-3)]">Select a course.</p>
      )}
    </SurfaceCard>
  );
}
