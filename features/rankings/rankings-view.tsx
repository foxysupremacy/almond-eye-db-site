"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useOwnedUmas } from "@/app/common/hooks/use-owned-umas";
import { useRaceImpactProfile } from "@/app/common/hooks/use-race-impact-profile";
import { useTier } from "@/app/common/hooks/use-tier";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { CheckIcon, XIcon } from "@/app/common/ui/primitives/icons";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { useSpatialSkillInspector } from "@/app/common/ui/skills/details/skill-hover-card";
import {
  ModelAssumptions,
  type RailOption,
  RaceImpactProfilePanel,
  SkillEffectDetailsModal,
  type SkillEffectRail,
} from "@/app/common/ui/skills/effect-details";
import { useDeckTrack } from "@/features/deck/state";
import { useParentingSetup } from "@/features/parenting/hooks";
import { terrainLabel, turnLabel } from "@/lib/api";
import { characterEvolutionsLoaded, loadCharacterEvolutions, skillsById } from "@/lib/data/registry";
import type { RunningStyle } from "@/lib/deck/types";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";
import { computePvpSkillZones } from "@/lib/pvp/skill-zones";
import type { SkillScore } from "@/lib/race-impact";
import {
  allTabRows,
  isAtLeastA,
  type RankingCandidate,
  type RankingMetric,
  type RankingRow,
  rowTotal,
  rowsForMetric,
  type SlotScore,
  styleTabRows,
} from "@/lib/rankings";
import { horseForStrategy, type SkillZoneResult } from "@/lib/skill-engine/zones";
import { CharacterCard, type CharacterCardModel, type PillBadge, type PillModel } from "./components/character-card";
import { CharacterCardSkeleton } from "./components/character-card-skeleton";
import { CourseStrip } from "./components/course-strip";
import { ScoreSwitch } from "./components/score-switch";
import { STYLE_TABS, StyleTabs } from "./components/style-tabs";
import { type RankingsRunner, useRankings } from "./hooks/use-rankings";
import { getRankingCandidates } from "./model/build-request";
import { readStoredScore, readStoredStyleTab, saveRankingsPrefs, type StyleTab } from "./model/rankings-prefs";

const PAGE = 20;
const SCORE_CAPTION = "Average = mean over every possible activation point on this map; Best case = the best point.";
// Every tab pages by 20 up to the same cap of 50 (R15).
const LIST_CAP = 50;

const styleLabel = (style: number) => STYLE_TABS.find((t) => t.id === style)?.label ?? "";
const skillName = (id: number) => {
  const s = skillsById.get(id);
  return s?.nameEn || s?.nameJp || `Skill ${id}`;
};

function pillBadge(score: SkillScore): PillBadge | undefined {
  if (score.banned) return "Banned";
  if (score.physicsStatus === "partial") return "Partially modeled";
  if (score.physicsStatus === "not-modeled") return "Not modeled";
  return undefined;
}

/** A skill's value in the chosen metric: expected (average) Bashin, or its best activation point. */
const metricBashin = (score: SkillScore, metric: RankingMetric) => (metric === "best" ? score.maxBashin : score.expectedBashin);
/** The slot's chosen option in the chosen metric. */
const chosenFor = (slot: SlotScore, metric: RankingMetric) => (metric === "best" ? slot.chosenMax : slot.chosen);

function pill(slot: PillModel["slot"], score: SkillScore | null, metric: RankingMetric): PillModel {
  if (!score) return { slot, skillId: null, name: "", iconId: null, bashin: 0 };
  const s = skillsById.get(score.skillId);
  return {
    slot,
    skillId: score.skillId,
    name: skillName(score.skillId),
    nameJp: s?.nameJp ?? "",
    iconId: s?.iconId ?? null,
    bashin: metricBashin(score, metric),
    badge: pillBadge(score),
  };
}

function railOption(score: SkillScore, best: boolean, metric: RankingMetric, weakerThanBase = false): RailOption {
  const s = skillsById.get(score.skillId);
  const badge: RailOption["badge"] = score.banned ? "Banned"
    : weakerThanBase ? "Weaker than base"
    : score.physicsStatus === "partial" ? "Partially modeled"
    : score.physicsStatus === "not-modeled" ? "Not modeled"
    : undefined;
  return { skillId: score.skillId, nameEn: s?.nameEn ?? `Skill ${score.skillId}`, nameJp: s?.nameJp ?? "", iconId: s?.iconId ?? null, bashin: metricBashin(score, metric), best, badge };
}

/** The modal rail in the chosen metric: option Bashin, the "Best" pick and the totals all follow it. */
function buildRail(row: RankingRow, candidate: RankingCandidate | undefined, metric: RankingMetric): SkillEffectRail {
  const slotOptions = (slot: SlotScore) =>
    slot.options.map((o) => railOption(o, o.skillId === chosenFor(slot, metric)?.skillId, metric, o.weakerThanBase));
  const slotValue = (slot: SlotScore) => { const c = chosenFor(slot, metric); return c ? metricBashin(c, metric) : 0; };
  const slot1 = slotValue(row.slot1);
  const slot2 = slotValue(row.slot2);
  const hasSlot3 = row.slot3.options.length > 0;
  return {
    portraitUrl: candidate?.imgUrl ?? "",
    characterName: candidate?.nameEn || candidate?.nameJp || `Character ${row.costumeId}`,
    slots: [
      { label: "Unique", options: [railOption(row.unique, true, metric)] },
      { label: "Evolution 1", options: slotOptions(row.slot1) },
      { label: "Evolution 2", options: slotOptions(row.slot2) },
      ...(hasSlot3 ? [{ label: "Evolution 3" as const, options: slotOptions(row.slot3) }] : []),
    ],
    totals: { unique: metricBashin(row.unique, metric), slot1, slot2, ...(hasSlot3 ? { slot3: slotValue(row.slot3) } : {}), total: rowTotal(row, metric) },
  };
}

function zonesForRow(row: RankingRow, course: NonNullable<ReturnType<typeof useDeckTrack>["course"]>, raceParams: object, metric: RankingMetric): SkillZoneResult[] {
  const horse = horseForStrategy(row.style);
  const out: SkillZoneResult[] = [];
  for (const score of [row.unique, chosenFor(row.slot1, metric), chosenFor(row.slot2, metric), chosenFor(row.slot3, metric)]) {
    if (!score) continue;
    const skill = skillsById.get(score.skillId);
    if (!skill) continue;
    try {
      const groups = (skill.conditionGroups ?? []).map((g) => ({ condition: g.condition ?? "", precondition: g.precondition ?? null }));
      const zones = computePvpSkillZones(course, groups, horse, { ...raceParams, skillId: String(score.skillId) });
      const chosen = (score.groupIndex != null ? zones[score.groupIndex] : undefined) ?? zones.find((z) => z.regions.length > 0);
      if (chosen) out.push(chosen);
    } catch {
      // Unparseable condition: skip this skill's band rather than break the strip.
    }
  }
  return out;
}

export interface RankingsFeatureProps {
  runner?: RankingsRunner;
  onNavigateToParenting?: () => void;
}

export function RankingsFeature({ runner, onNavigateToParenting }: RankingsFeatureProps = {}) {
  const { course, trackDetail, runningStyle, racerCount, activePvpEvent, activeRaceParameters, loading } = useDeckTrack();
  const tier = useTier();
  const spatial = useSpatialSkillInspector();
  const { isOwned } = useOwnedUmas();
  const { setTargetChara } = useParentingSetup();

  const [profile, setProfile] = useRaceImpactProfile();
  const [evolutionsReady, setEvolutionsReady] = useState(() => characterEvolutionsLoaded());

  useEffect(() => {
    if (evolutionsReady) return;
    let active = true;
    loadCharacterEvolutions()
      .then(() => {
        if (active) setEvolutionsReady(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [evolutionsReady]);

  const ctx = useMemo(
    () => (course && (evolutionsReady || runner) ? { course, raceParams: activeRaceParameters, racerCount, profile } : null),
    [course, evolutionsReady, runner, activeRaceParameters, racerCount, profile],
  );
  const rankings = useRankings(ctx, runner);

  // Initial tab: stored pref, else the header style once, else "all".
  const [styleTab, setStyleTab] = useState<StyleTab>("all");
  const decidedRef = useRef(false);
  useEffect(() => {
    const stored = readStoredStyleTab();
    if (stored != null) { decidedRef.current = true; setStyleTab(stored); }
  }, []);
  useEffect(() => {
    if (decidedRef.current) return;
    if (runningStyle != null && runningStyle >= 1 && runningStyle <= 4) {
      decidedRef.current = true;
      setStyleTab(runningStyle as 1 | 2 | 3 | 4);
    }
  }, [runningStyle]);

  // Score metric: stored pref, else Average.
  const [metric, setMetric] = useState<RankingMetric>("average");
  useEffect(() => {
    const stored = readStoredScore();
    if (stored != null) setMetric(stored);
  }, []);

  const [includeLower, setIncludeLower] = useState(false);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(PAGE);
  const onTabChange = useCallback((tab: StyleTab) => {
    decidedRef.current = true;
    setStyleTab(tab);
    setVisible(PAGE);
    saveRankingsPrefs({ styleTab: tab });
  }, []);
  const onMetricChange = useCallback((next: RankingMetric) => {
    setMetric(next);
    setVisible(PAGE);
    saveRankingsPrefs({ score: next });
  }, []);

  const candidatesById = useMemo(
    () => new Map(getRankingCandidates().map((c) => [c.costumeId, c])),
    [evolutionsReady],
  );

  const { listRows, rankByCostumeId } = useMemo(() => {
    // Sorted by the active metric first, so paging, the All tab's best style per Uma and the style tabs all use it.
    const rows = rowsForMetric(rankings.result?.rows ?? [], metric);
    const eligible = includeLower ? rows : rows.filter((r) => isAtLeastA(r.groundGrade) && isAtLeastA(r.distanceGrade));
    const styled = styleTab === "all" ? allTabRows(eligible) : styleTabRows(eligible, styleTab);
    const ranks = new Map<number, number>();
    styled.forEach((r, idx) => {
      if (!ranks.has(r.costumeId)) ranks.set(r.costumeId, idx + 1);
    });
    const q = search.trim().toLowerCase();
    const filtered = styled.filter((r) => {
      if (ownedOnly && !isOwned(r.costumeId)) return false;
      if (q) {
        const c = candidatesById.get(r.costumeId);
        const haystack = `${c?.nameEn ?? ""} ${c?.nameJp ?? ""} ${c?.titleEn ?? ""} ${c?.titleJp ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return {
      listRows: filtered.slice(0, LIST_CAP),
      rankByCostumeId: ranks,
    };
  }, [rankings.result, includeLower, styleTab, metric, ownedOnly, isOwned, search, candidatesById]);
  const shownRows = useMemo(() => listRows.slice(0, visible), [listRows, visible]);

  const groundName = course ? terrainLabel(course.terrain) : "";
  const cardModels = useMemo<CharacterCardModel[]>(() => shownRows.map((row, i) => {
    const c = candidatesById.get(row.costumeId);
    return {
      costumeId: row.costumeId,
      rank: rankByCostumeId.get(row.costumeId) ?? i + 1,
      name: c?.nameEn || c?.nameJp || `Character ${row.costumeId}`,
      nameJp: c?.nameJp ?? "",
      portraitUrl: c?.imgUrl ?? "",
      chips: [`Distance ${row.distanceGrade}`, `${groundName} ${row.groundGrade}`],
      styleLabel: styleLabel(row.style),
      style: row.style as RunningStyle,
      total: row.total,
      totalMax: row.totalMax,
      metric,
      recoveryHpPercent: row.recoveryHpPercent,
      pills: [
        pill("Unique", row.unique, metric), pill("Evolution 1", chosenFor(row.slot1, metric), metric), pill("Evolution 2", chosenFor(row.slot2, metric), metric),
        // Only the few costumes with an Evolution 3 slot get a fourth pill.
        ...(row.slot3.options.length ? [pill("Evolution 3", chosenFor(row.slot3, metric), metric)] : []),
      ],
    };
  }), [shownRows, candidatesById, rankByCostumeId, groundName, metric]);

  // Tablet/desktop selection draws her chosen skills (three, or four with Evolution 3) on the strip.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // A new result (course, race, racers or profile changed) starts from page 1 with nothing selected.
  // Adjusted during render so the stale page/selection never paints against the new rows.
  const resultKey = rankings.result?.key ?? null;
  const [seenResultKey, setSeenResultKey] = useState(resultKey);
  if (seenResultKey !== resultKey) {
    setSeenResultKey(resultKey);
    setVisible(PAGE);
    setSelectedId(null);
  }
  const selectedRow = tier === "phone" ? null : listRows.find((r) => r.costumeId === selectedId) ?? null;
  const stripZones = useMemo(
    () => (selectedRow && course ? zonesForRow(selectedRow, course, activeRaceParameters, metric) : undefined),
    [selectedRow, course, activeRaceParameters, metric],
  );

  const pinToDockedInspector = useCallback((skillId: number, row: RankingRow) => {
    if (!spatial || typeof window === "undefined" || window.innerWidth < 1280) return;
    const s = skillsById.get(skillId);
    const candidate = candidatesById.get(row.costumeId);
    spatial.pinSkill({
      key: `rankings-${row.costumeId}-${skillId}`,
      skillId,
      anchor: document.body,
      fallbackSkill: {
        nameEn: s?.nameEn || `Skill ${skillId}`,
        nameJp: s?.nameJp,
        rarity: s?.rarity,
        iconId: s?.iconId,
      },
      cardName: candidate?.nameEn || candidate?.nameJp,
      runningStyle: row.style as RunningStyle,
      raceParams: activeRaceParameters,
    });
  }, [spatial, candidatesById, activeRaceParameters]);

  const handleSelectCharacter = useCallback((costumeId: number) => {
    setSelectedId((prev) => {
      const next = prev === costumeId ? null : costumeId;
      if (next != null) {
        const row = listRows.find((r) => r.costumeId === next);
        if (row) pinToDockedInspector(row.unique.skillId, row);
      }
      return next;
    });
  }, [listRows, pinToDockedInspector]);

  // One modal instance, toggled by `open`.
  const [modal, setModal] = useState<{ open: boolean; row: RankingRow | null; skillId: number }>({ open: false, row: null, skillId: 0 });
  const openModal = useCallback((costumeId: number, skillId: number) => {
    const row = listRows.find((r) => r.costumeId === costumeId) ?? null;
    if (row) {
      setModal({ open: true, row, skillId });
      pinToDockedInspector(skillId, row);
    }
  }, [listRows, pinToDockedInspector]);
  const closeModal = useCallback(() => setModal((m) => ({ ...m, open: false })), []);
  const rail = useMemo(() => (modal.row ? buildRail(modal.row, candidatesById.get(modal.row.costumeId), metric) : undefined), [modal.row, candidatesById, metric]);

  const handleSetAsTrainee = useCallback((costumeId: number) => {
    const candidate = candidatesById.get(costumeId);
    const charId = candidate?.charId ?? getCharaIdFromCardId(costumeId);
    setTargetChara({ charId, cardId: costumeId });
    if (onNavigateToParenting) {
      onNavigateToParenting();
    } else if (typeof window !== "undefined") {
      window.location.assign("/parenting");
    }
  }, [candidatesById, setTargetChara, onNavigateToParenting]);

  const [assumptionsOpen, setAssumptionsOpen] = useState(false);

  const trackName = trackDetail?.nameEn ?? "";
  const venueCaption = course
    ? [`${trackName} ${course.length.toLocaleString("en-US")}m`.trim(), terrainLabel(course.terrain), turnLabel(course.turn), activePvpEvent?.shortName]
      .filter(Boolean).join(" · ")
    : "";
  const characterCount = useMemo(() => allTabRows(rankings.result?.rows ?? []).length, [rankings.result]);

  if (!course) {
    return (
      <section aria-label="Rankings" className="relative flex flex-col gap-3">
        {!loading && (
          <SurfaceCard variant="subtle" padding="lg" className="text-center">
            <p className="text-sm text-[var(--ink-2)]">Pick a race in the header to see rankings.</p>
          </SurfaceCard>
        )}
        <LoadingAnimation
          active={loading}
          label="Loading deck track..."
          fallback={
            <SurfaceCard variant="default" className="overflow-hidden">
              <ul aria-busy="true" className="divide-y divide-[var(--divider)]">
                {Array.from({ length: 4 }, (_, i) => <CharacterCardSkeleton key={i} />)}
              </ul>
            </SurfaceCard>
          }
        />
      </section>
    );
  }

  const progress = rankings.progress;
  let body: ReactNode;
  if (rankings.status === "error") {
    body = (
      <SurfaceCard variant="default" padding="lg" role="alert" className="flex flex-col items-start gap-2">
        <p className="text-sm font-semibold text-[var(--ink-1)]">Rankings could not be calculated.</p>
        {rankings.error ? <p className="text-xs text-[var(--ink-3)]">{rankings.error}</p> : null}
        <AppButton variant="secondary" onPress={rankings.retry}>Retry</AppButton>
      </SurfaceCard>
    );
  } else if (rankings.status !== "ready") {
    // No progress yet (or an empty total) is indeterminate: omit aria-valuenow, keep max > min.
    const determinate = progress != null && progress.total > 0;
    const pct = determinate ? Math.round((progress.done / progress.total) * 100) : 0;
    body = (
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-1.5 pt-1">
          <p className="font-mono text-xs tabular-nums text-[var(--ink-2)]">
            {determinate ? `Ranking ${progress.done} / ${progress.total}…` : "Ranking…"}
          </p>
          <div
            role="progressbar"
            aria-label="Ranking progress"
            aria-valuemin={0}
            aria-valuemax={determinate ? progress.total : 100}
            aria-valuenow={determinate ? progress.done : undefined}
            className="h-1 w-full overflow-hidden rounded-md bg-[var(--bg-subtle)]"
          >
            <div className="h-full bg-[var(--turf-fill)] transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
            Lv1 uniques · reference horse v2 · {characterCount} characters
          </p>
          <AppButton variant="secondary" size="sm" onPress={() => setAssumptionsOpen(true)}>Assumptions</AppButton>
        </div>
        {cardModels.length === 0 ? (
          <SurfaceCard variant="subtle" padding="lg" className="text-center">
            <p className="text-sm text-[var(--ink-2)]">No characters match these filters.</p>
          </SurfaceCard>
        ) : (
          <SurfaceCard variant="default" className="overflow-hidden">
            <ul aria-label="Ranked characters" className="divide-y divide-[var(--divider)]">
              {cardModels.map((model) => (
                <CharacterCard
                  key={model.costumeId}
                  model={model}
                  tier={tier}
                  selected={tier !== "phone" && selectedId === model.costumeId}
                  raceParams={activeRaceParameters}
                  onSelect={handleSelectCharacter}
                  onOpen={openModal}
                  onSetAsTrainee={handleSetAsTrainee}
                />
              ))}
            </ul>
          </SurfaceCard>
        )}
        {visible < listRows.length ? (
          <div className="flex justify-center pt-1">
            <AppButton variant="secondary" onPress={() => setVisible((v) => v + PAGE)}>Show 20 more</AppButton>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section aria-label="Rankings" className="relative flex flex-col gap-3">
      <SurfaceCard variant="default" padding="sm" className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-[var(--ink-1)]">{venueCaption}</p>
        <CourseStrip course={course} zones={stripZones} compact={tier === "phone"} numberedSegments={selectedRow != null} />
      </SurfaceCard>
      <StyleTabs value={styleTab} onChange={onTabChange} sticky={tier !== "desktop"} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <ScoreSwitch value={metric} onChange={onMetricChange} />
          <label
            className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs leading-none whitespace-nowrap transition-colors duration-150 focus-within:ring-2 focus-within:ring-[var(--turf-fill)] focus-within:ring-offset-1 md:min-h-8 ${
              includeLower
                ? "border-black/15 bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)]"
                : "border-[var(--line)] bg-[var(--bg-panel)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
            }`}
          >
            <input
              type="checkbox"
              checked={includeLower}
              onChange={(e) => { setIncludeLower(e.target.checked); setVisible(PAGE); }}
              className="sr-only"
            />
            {includeLower && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
            <span>Include lower aptitude</span>
          </label>
          <label
            className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs leading-none whitespace-nowrap transition-colors duration-150 focus-within:ring-2 focus-within:ring-[var(--turf-fill)] focus-within:ring-offset-1 md:min-h-8 ${
              ownedOnly
                ? "border-black/15 bg-[var(--sakura-fill)] font-semibold text-white shadow-[var(--btn-sheen)] hover:bg-[var(--sakura-dark)]"
                : "border-[var(--line)] bg-[var(--bg-panel)] font-medium text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
            }`}
          >
            <input
              type="checkbox"
              checked={ownedOnly}
              onChange={(e) => { setOwnedOnly(e.target.checked); setVisible(PAGE); }}
              className="sr-only"
            />
            {ownedOnly && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
            <span>Owned only</span>
          </label>
        </div>
        <div className="w-full sm:w-56">
          <PickerSearchBar
            label="Search characters"
            value={search}
            onChange={(next) => { setSearch(next); setVisible(PAGE); }}
            placeholder="Search characters…"
            inputClassName="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3 py-1.5 pr-10 text-xs text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none transition-colors focus:border-[var(--turf-fill)] md:min-h-8"
          />
        </div>
      </div>
      <p className="text-[11px] text-[var(--ink-3)]">{SCORE_CAPTION}</p>
      {body}
      <LoadingAnimation
        active={rankings.status !== "ready" && rankings.status !== "error"}
        label="Ranking characters..."
        fallback={
          <SurfaceCard variant="default" className="overflow-hidden">
            <ul aria-busy="true" className="divide-y divide-[var(--divider)]">
              {Array.from({ length: 6 }, (_, i) => <CharacterCardSkeleton key={i} />)}
            </ul>
          </SurfaceCard>
        }
      />

      <SkillEffectDetailsModal
        open={modal.open}
        onClose={closeModal}
        course={course}
        raceParams={activeRaceParameters}
        racerCount={racerCount}
        style={modal.row?.style ?? 1}
        venueLabel={trackName || "this course"}
        focusSkillId={modal.skillId}
        rail={rail}
      />
      <AppDialog
        isOpen={assumptionsOpen}
        onOpenChange={setAssumptionsOpen}
        title="Assumptions"
        size="md"
        overlayLayer="inspection"
        headerAction={(
          <AppButton variant="quiet" iconOnly aria-label="Close assumptions" onPress={() => setAssumptionsOpen(false)}>
            <XIcon className="h-5 w-5" />
          </AppButton>
        )}
      >
        <div className="flex flex-col gap-4 px-5 py-4">
          <RaceImpactProfilePanel
            embedded
            profile={profile}
            dynamicKeys={[]}
            onChange={setProfile}
          />
          <div className="border-t border-[var(--divider)] pt-3">
            <ModelAssumptions profile={profile} racerCount={racerCount} />
          </div>
        </div>
      </AppDialog>
    </section>
  );
}
