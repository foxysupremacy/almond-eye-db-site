"use client";

import type { ReactNode } from "react";
import { useDeckTrack } from "@/features/deck/state";
import { SkillInspectorProvider } from "@/app/common/ui/skills/details/skill-hover-card";

/** Connects application deck state to the shared, domain-agnostic inspector UI. */
export function ApplicationSkillInspectorProvider({ children, docked = false }: { children: ReactNode; docked?: boolean }) {
  const { course, trackDetail, racerCount, runningStyle, activePvpEvent, activeRaceParameters } = useDeckTrack();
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
