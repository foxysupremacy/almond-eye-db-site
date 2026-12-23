"use client";

import type { ReactNode } from "react";
import { useDeckTrack } from "@/features/deck/state";
import { SkillInspectorProvider } from "@/app/common/ui/skills/details/skill-hover-card";

/**
 * Connects application deck & target-race state to the shared SkillInspectorProvider.
 * When `docked` is true, desktop xl+ clicks populate `spatial.pinnedTarget` so the
 * On-Demand Right Spatial Inspector Drawer slides open cleanly, while `< xl` routes
 * pinned skills to the mobile bottom sheet.
 */
export function ApplicationSkillInspectorProvider({
  children,
  docked = false,
}: {
  children: ReactNode;
  docked?: boolean;
}) {
  const { course, trackDetail, racerCount, runningStyle, activePvpEvent, activeRaceParameters } =
    useDeckTrack();
  const venueLabel = trackDetail && course ? `${trackDetail.nameEn} ${course.length}m` : undefined;

  return (
    <SkillInspectorProvider
      course={course}
      racerCount={racerCount}
      runningStyle={runningStyle}
      activePvpEvent={activePvpEvent}
      raceParams={activeRaceParameters}
      docked={docked}
      venueLabel={venueLabel}
    >
      {children}
    </SkillInspectorProvider>
  );
}
