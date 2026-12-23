"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { RaceConditionChips, TurnBadge } from "@/app/common/ui/controls/race-condition-chips";
import { BanIcon } from "@/app/common/ui/primitives/icons";
import { useDeckPresets, useDeckTrack } from "@/features/deck/state";
import { terrainLabel } from "@/lib/api";
import { RUNNING_STYLE_OPTIONS } from "@/lib/deck/constants";
import { G1_RACES, matchingG1Races } from "@/lib/deck/g1-races";
import { normalizeRaceConditions } from "@/lib/deck/race-conditions";
import type { RunningStyle } from "@/lib/deck/types";
import { getActivePvpEvents, getUpcomingPvpPreviews } from "@/lib/pvp/events";

export interface GlobalRaceControlsProps {
  /** `ribbon` renders a structured responsive desktop bar; `stacked` is for mobile/tablet sheets. */
  layout?: "ribbon" | "stacked";
  /** Optional right-aligned actions rendered at the trailing edge of the primary row in `ribbon` layout. */
  ribbonActions?: ReactNode;
}

/** Race selectors shared by the desktop Race Context Ribbon and the mobile Build sheet. */
export function GlobalRaceControls({ layout = "stacked", ribbonActions }: GlobalRaceControlsProps = {}) {
  const { activePreset } = useDeckPresets();
  const {
    tracks,
    trackId,
    setTrackId,
    trackDetail,
    setCourseId,
    activeCourseRow,
    runningStyle,
    setRunningStyle,
    racerCount,
    setRacerCount,
    activePvpEventId,
    activePvpEvent,
    masterChallengeEvents,
    activeMasterChallengeRace,
    selectMasterChallengeRace,
    selectCustomTrack,
    selectG1Race,
    setCustomRaceConditions,
    racetrackDetails,
    applyPvpPreset,
  } = useDeckTrack();

  const [pickedG1, setPickedG1] = useState<number | null>(null);
  const [racerDraft, setRacerDraft] = useState(String(racerCount));

  useEffect(() => {
    setRacerDraft(String(racerCount));
  }, [racerCount]);

  function commitRacerCount(raw: string) {
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isFinite(parsed)) {
      setRacerDraft(String(racerCount));
      return;
    }
    const clamped = Math.min(18, Math.max(9, Math.round(parsed)));
    setRacerCount(clamped);
    setRacerDraft(String(clamped));
  }

  const masterChallengeSelection = activePreset.trackInfo.masterChallengeSelection ?? null;
  function courseLabel(courseId: number): string {
    const track = racetrackDetails.find((entry) => entry.courses.some((course) => course.id === courseId));
    const course = track?.courses.find((entry) => entry.id === courseId);
    if (!track || !course) return `Course ${courseId}`;
    return `${track.nameEn} ${course.length}m`;
  }

  const courseTurn = activeCourseRow?.turn ?? null;
  const coursesFor = (id: number) => racetrackDetails.find((entry) => entry.id === id)?.courses ?? [];
  const turnOptions = [1, 2, 4].filter((turn) =>
    racetrackDetails.some((track) => track.courses.some((course) => course.turn === turn)),
  );
  function selectTurn(nextTurn: number) {
    if (courseTurn === nextTurn) return;
    const sameVenue = coursesFor(trackId).filter((course) => course.turn === nextTurn);
    const nextTrackId = sameVenue.length
      ? trackId
      : (tracks ?? []).find((t) => coursesFor(t.id).some((course) => course.turn === nextTurn))?.id;
    if (nextTrackId == null) return;
    const candidates = sameVenue.length
      ? sameVenue
      : coursesFor(nextTrackId).filter((course) => course.turn === nextTurn);
    const nextCourse =
      candidates.find(
        (course) => course.terrain === activeCourseRow?.terrain && course.length === activeCourseRow?.length,
      ) ??
      candidates.find((course) => course.terrain === activeCourseRow?.terrain) ??
      candidates[0];
    if (nextTrackId !== trackId) setTrackId(nextTrackId);
    setCourseId(nextCourse.id);
  }

  const availableGrounds = new Set((trackDetail?.courses ?? []).map((course) => course.terrain));
  const selectedGround = activeCourseRow?.terrain ?? 1;
  const groundLabel = (ground: number) => terrainLabel(ground as 1 | 2);
  const matchingGroundCourses = (trackDetail?.courses ?? []).filter((course) => course.terrain === selectedGround);
  const distanceOptions = Array.from(new Map(matchingGroundCourses.map((course) => [course.length, course])).values());

  const customConditions = normalizeRaceConditions(activePreset.trackInfo.customRaceConditions);
  const isCustomTrack = !activePvpEvent && !activeMasterChallengeRace;
  const raceMode = activeMasterChallengeRace
    ? "master"
    : activePvpEvent
      ? activePvpEvent.recommendationEventType === 2
        ? "loh"
        : "cm"
      : "custom";

  const g1Matches = matchingG1Races(activePreset.trackInfo);
  const g1Value = String(
    (g1Matches.find((race) => race.id === pickedG1) ?? (g1Matches.length === 1 ? g1Matches[0] : null))?.id ?? "",
  );
  const pvpEvents = getActivePvpEvents();
  if (activePvpEvent && !pvpEvents.some((event) => event.id === activePvpEvent.id)) pvpEvents.push(activePvpEvent);
  const modeEvents = pvpEvents.filter((event) => (event.recommendationEventType === 2 ? "loh" : "cm") === raceMode);

  const modes = [
    { id: "cm", label: "CM", available: pvpEvents.some((event) => event.recommendationEventType !== 2) },
    { id: "loh", label: "LoH", available: pvpEvents.some((event) => event.recommendationEventType === 2) },
    { id: "master", label: "Master Challenge", available: masterChallengeEvents.some((event) => event.races.length > 0) },
    { id: "custom", label: "Custom", available: true },
  ] as const;

  function selectRaceMode(mode: (typeof modes)[number]["id"]) {
    if (mode === raceMode) return;
    if (mode === "custom") {
      selectCustomTrack();
      return;
    }
    if (mode === "master") {
      const event = masterChallengeEvents.find((entry) => entry.races.length > 0);
      if (event) selectMasterChallengeRace(event.eventId, event.races[0].eventSubId);
      return;
    }
    const event = pvpEvents.find((entry) => (entry.recommendationEventType === 2 ? "loh" : "cm") === mode);
    if (event) applyPvpPreset(event);
  }

  const modeSwitcher = (
    <div
      role="group"
      aria-label="Race mode"
      className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-0.5"
    >
      {modes.map((mode) => {
        const active = raceMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={active}
            disabled={!mode.available}
            title={!mode.available ? `No active ${mode.label} event` : undefined}
            onClick={() => selectRaceMode(mode.id)}
            className={`min-h-10 cursor-pointer whitespace-nowrap rounded-lg px-2.5 text-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 md:min-h-7 ${
              active
                ? "bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                : "font-medium text-[var(--ink-2)] hover:text-[var(--ink-1)]"
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );

  const eventOrPresetSelector = (
    <>
      {(raceMode === "cm" || raceMode === "loh") && (
        <AppSelect
          value={activePvpEventId ?? ""}
          onValueChange={(value) => {
            const selected = modeEvents.find((entry) => entry.id === value);
            if (selected) applyPvpPreset(selected);
          }}
          className={layout === "ribbon" ? "w-auto max-w-[260px]" : "w-full md:w-auto md:max-w-[18rem]"}
          triggerLabel="Event"
          label="Event"
          options={[
            ...modeEvents.map((event) => ({ value: event.id, label: event.shortName })),
            ...getUpcomingPvpPreviews()
              .filter((preview) => preview.mode === raceMode)
              .map((preview) => ({ value: preview.id, label: preview.label, disabled: true, group: "Venue not announced" })),
          ]}
        />
      )}
      {raceMode === "master" && (
        <AppSelect
          value={masterChallengeSelection ? `${masterChallengeSelection.eventId}:${masterChallengeSelection.eventSubId}` : ""}
          onValueChange={(value) => {
            const [eventId, raceId] = value.split(":").map(Number);
            selectMasterChallengeRace(eventId, raceId);
          }}
          className={layout === "ribbon" ? "w-auto max-w-[280px]" : "w-full md:w-auto md:max-w-[20rem]"}
          label="Master Challenge race"
          options={masterChallengeEvents.flatMap((event) =>
            event.races.map((race) => ({
              value: `${event.eventId}:${race.eventSubId}`,
              label: courseLabel(race.raceCourseSetId),
              group: `Master Challenge #${event.eventId} · ${event.schedule}`,
            })),
          )}
        />
      )}
      {isCustomTrack && (
        <AppSelect
          value={g1Value}
          onValueChange={(value) => {
            const race = G1_RACES.find((entry) => entry.id === Number(value));
            if (!race) return;
            setPickedG1(race.id);
            selectG1Race(race);
          }}
          className={layout === "ribbon" ? "w-auto max-w-[260px]" : "w-full md:w-auto md:max-w-[22rem]"}
          triggerLabel="G1"
          label="G1 race"
          placeholder="Quick pick…"
          searchPlaceholder="Search race, venue, ground, distance…"
          popoverClassName="md:min-w-[34rem]"
          columnTemplate="minmax(0,1fr) 7.5rem 3rem 3.5rem"
          options={[...G1_RACES]
            .sort((a, b) => a.terrain - b.terrain || a.id - b.id)
            .map((race) => {
              const venue = (tracks ?? []).find((track) => track.id === race.trackId)?.nameEn ?? `Track ${race.trackId}`;
              const ground = groundLabel(race.terrain);
              return {
                value: String(race.id),
                label: `${race.nameEn} · ${venue} ${ground} ${race.distance}m`,
                columns: [race.nameEn, venue, ground, `${race.distance}m`],
                group: `${ground} G1`,
              };
            })}
        />
      )}
    </>
  );

  const venueGroundDistanceSelectors = (
    <>
      <AppSelect
        value={String(trackId)}
        onValueChange={(value) => setTrackId(Number(value))}
        className={layout === "ribbon" ? "w-auto max-w-[240px]" : "w-full md:w-auto md:max-w-[16rem]"}
        triggerLabel="Venue"
        label="Venue"
        options={(tracks ?? []).map((t) => ({ value: String(t.id), label: `${t.nameEn} (${t.nameJa})` }))}
      />

      <AppSelect
        value={String(selectedGround)}
        onValueChange={(value) => {
          const targetGround = Number(value);
          const currentCourse = activeCourseRow;
          const nextCourse =
            (trackDetail?.courses ?? []).find(
              (course) =>
                course.terrain === targetGround &&
                currentCourse &&
                course.distance === currentCourse.distance &&
                course.length === currentCourse.length,
            ) ?? (trackDetail?.courses ?? []).find((course) => course.terrain === targetGround);
          if (nextCourse) setCourseId(nextCourse.id);
        }}
        className={layout === "ribbon" ? "w-auto shrink-0" : "w-full md:w-auto"}
        triggerLabel="Ground"
        label="Ground"
        options={[1, 2].map((ground) => ({
          value: String(ground),
          label: groundLabel(ground),
          disabled: !availableGrounds.has(ground as 1 | 2),
        }))}
      />

      <AppSelect
        value={String(activeCourseRow?.length ?? "")}
        onValueChange={(value) => {
          const length = Number(value);
          const nextCourse = matchingGroundCourses.find((course) => course.length === length);
          if (nextCourse) setCourseId(nextCourse.id);
        }}
        className={layout === "ribbon" ? "w-auto shrink-0" : "w-full md:w-auto"}
        triggerLabel="Dist"
        label="Distance"
        options={distanceOptions.map((course) => ({ value: String(course.length), label: `${course.length}m` }))}
      />
    </>
  );

  const runnerSelectors = (
    <>
      <AppSelect
        value={String(runningStyle ?? "")}
        onValueChange={(value) => setRunningStyle(value === "" ? null : (Number(value) as RunningStyle))}
        className={layout === "ribbon" ? "w-auto shrink-0" : "w-full md:w-auto"}
        triggerLabel="Style"
        label="Running style"
        options={RUNNING_STYLE_OPTIONS.map((o) => ({ value: String(o.value ?? ""), label: o.label }))}
      />

      <label className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--ink-1)] transition-colors hover:border-[var(--ink-2)] md:min-h-8">
        <span className="text-[11px] font-medium text-[var(--ink-3)]">Racers:</span>
        <input
          type="number"
          min={9}
          max={18}
          value={racerDraft}
          aria-label="Racer count"
          onChange={(e) => {
            const next = e.target.value;
            setRacerDraft(next);
            if (next.trim() === "") return;
            const parsed = Number(next);
            if (Number.isFinite(parsed) && parsed >= 9 && parsed <= 18) {
              setRacerCount(Math.round(parsed));
            }
          }}
          onBlur={(e) => commitRacerCount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commitRacerCount((e.target as HTMLInputElement).value);
            }
          }}
          className="w-9 bg-transparent font-mono text-xs font-semibold tabular-nums text-[var(--ink-1)] outline-none"
        />
      </label>
    </>
  );

  const courseSelectors = (
    <>
      {venueGroundDistanceSelectors}
      {runnerSelectors}
    </>
  );

  const conditionBadges = (
    <>
      {(isCustomTrack || activeMasterChallengeRace) && (
        <RaceConditionChips
          conditions={
            activeMasterChallengeRace
              ? normalizeRaceConditions({
                  season: activeMasterChallengeRace.season,
                  weather: activeMasterChallengeRace.weather,
                  groundCondition: activeMasterChallengeRace.ground,
                  time: activeMasterChallengeRace.timezone,
                })
              : customConditions
          }
          onChange={isCustomTrack ? setCustomRaceConditions : undefined}
          turn={{ value: courseTurn, ...(isCustomTrack ? { options: turnOptions, onChange: selectTurn } : {}) }}
        />
      )}

      {activePvpEvent && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-2 py-0.5 font-medium text-[var(--gold-dark)]">
            <img src={activePvpEvent.seasonIcon} alt={activePvpEvent.season} className="h-3.5 w-3.5 object-contain" />
            <span>{activePvpEvent.season}</span>
          </span>

          {activePvpEvent.weather && activePvpEvent.weatherIcon ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--ink-2)]">
              <img src={activePvpEvent.weatherIcon} alt={activePvpEvent.weather} className="h-3.5 w-3.5 object-contain" />
              <span>{activePvpEvent.weather}</span>
            </span>
          ) : null}

          {activePvpEvent.ground ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-2 py-0.5 font-medium text-[var(--turf-ink)]">
              <span>{activePvpEvent.ground}</span>
            </span>
          ) : null}

          {!activePvpEvent.weather && !activePvpEvent.ground && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--ink-2)]">
              <span>Random weather</span>
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--ink-2)]">
            <img src={activePvpEvent.timeIcon} alt={activePvpEvent.time} className="h-3.5 w-3.5 object-contain" />
            <span>{activePvpEvent.time}</span>
          </span>

          {courseTurn != null && <TurnBadge turn={courseTurn} />}

          {activePvpEvent.noDebuffs && (
            <span
              className="inline-flex items-center gap-1 rounded-md border border-[var(--sakura-line)] bg-[var(--sakura-soft)] px-2 py-0.5 font-semibold text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)]"
              title="Special Rule: Debuff skills cannot be used and will not activate (debuff=false)"
            >
              <BanIcon className="h-3.5 w-3.5 shrink-0" />
              <span>No Debuff</span>
            </span>
          )}
        </div>
      )}
    </>
  );

  if (layout === "ribbon") {
    return (
      <div id="race-context-controls" className="race-controls flex w-full min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {modeSwitcher}
            {eventOrPresetSelector}
            {venueGroundDistanceSelectors}
          </div>
          {ribbonActions ? <div className="flex shrink-0 items-center gap-1.5">{ribbonActions}</div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--divider)] pt-2">
          {runnerSelectors}
          <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--divider)] sm:inline-block" />
          {conditionBadges}
        </div>
      </div>
    );
  }

  return (
    <div id="race-context-controls" className="race-controls flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-2 border-b border-[var(--divider)] pb-2.5">
        {modeSwitcher}
        {eventOrPresetSelector}
        {conditionBadges}
      </div>
      <div className="grid grid-cols-1 items-center gap-2.5 text-xs sm:grid-cols-2 md:flex md:flex-wrap">
        {courseSelectors}
      </div>
    </div>
  );
}

export default function GlobalTrackBar() {
  return (
    <div className="p-3">
      <GlobalRaceControls layout="stacked" />
    </div>
  );
}
