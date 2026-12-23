"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRaceImpactProfile } from "@/app/common/hooks/use-race-impact-profile";
import { useDeckSlots, useDeckTrack } from "@/features/deck/state";
import { terrainLabel } from "@/lib/api";
import { charactersById, skillsById } from "@/lib/data/registry";
import { getAllVeterans } from "@/lib/IndexDB/veterans-db";
import type { Course, RaceParameters } from "@/lib/skill-engine/types";
import type { StaminaInput, StaminaResult } from "@/lib/stamina-sim";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { autofillStaminaFromDeck, autofillStaminaFromVeteran } from "../model/stamina-autofill";
import { defaultStaminaInput, GROUNDS, loadStaminaPrefs, saveStaminaPrefs } from "../model/stamina-prefs";
import { useStaminaSim, type StaminaRunner, type StaminaStatus } from "./use-stamina-sim";

type Ground = StaminaInput["groundCondition"];
const isGround = (v: unknown): v is Ground => GROUNDS.includes(v as Ground);

/** The race context the calculator runs against (normally read from the global race bar). */
export interface StaminaTrack {
  course: Course | null;
  loading: boolean;
  /** Ground condition set by the active race (1..4), or null when the race leaves it open. */
  raceGround: number | null;
  caption?: string;
}

export interface StaminaAutofillControls {
  readonly veteranOptions: readonly { value: string; label: string }[];
  readonly selectedVeteranKey: string;
  readonly onSelectVeteranKey: (key: string) => void;
  readonly onFillFromDeck: () => void;
  readonly onFillFromVeteran: () => void;
  readonly statusMessage: string | null;
  readonly mainSkillCount: number;
}

export interface StaminaViewModel {
  readonly state: {
    readonly course: Course | null;
    readonly loading: boolean;
    readonly caption: string | undefined;
    readonly input: StaminaInput;
    readonly status: StaminaStatus;
    readonly result: StaminaResult | null;
    readonly error: string | null;
    /** The shown result was computed from different inputs or another course. */
    readonly stale: boolean;
    readonly autofill?: StaminaAutofillControls;
  };
  readonly commands: {
    /** Merge a partial change into the inputs and persist them. */
    readonly update: (patch: Partial<StaminaInput>) => void;
    /** Set one recovery / HP-loss bucket count. */
    readonly setCount: (field: "recovery" | "hpLoss", index: number, n: number) => void;
    /** Back to defaults; the race-provided ground, when set, is kept. */
    readonly resetInputs: () => void;
    readonly calculate: () => void;
  };
}

/** Stamina calculator state for an explicit race context (the seam DOM tests and the page share). */
export function useStaminaCalculator(track: StaminaTrack, runner?: StaminaRunner): StaminaViewModel {
  const { course, loading, raceGround, caption } = track;
  const [input, setInput] = useState<StaminaInput>(defaultStaminaInput);
  const sim = useStaminaSim(runner);
  // The input + course behind the shown result; any difference marks it stale.
  const [computed, setComputed] = useState<{ key: string; courseId: number } | null>(null);

  // Stored inputs load after mount (no storage during SSR); the race's ground, when set, then wins.
  useEffect(() => { setInput(loadStaminaPrefs()); }, []);
  useEffect(() => {
    if (isGround(raceGround)) setInput((prev) => ({ ...prev, groundCondition: raceGround }));
  }, [raceGround]);

  // A result belongs to the course it was run on.
  const courseId = course?.id ?? null;
  const { reset, run } = sim;
  useEffect(() => { reset(); }, [courseId, reset]);

  const update = useCallback((patch: Partial<StaminaInput>) => {
    const next = { ...input, ...patch };
    setInput(next);
    saveStaminaPrefs(next);
  }, [input]);

  const setCount = useCallback(
    (field: "recovery" | "hpLoss", i: number, n: number) => update({ [field]: input[field].map((v, j) => (j === i ? n : v)) }),
    [input, update],
  );
  const resetInputs = useCallback(
    () => update({ ...defaultStaminaInput(), ...(isGround(raceGround) ? { groundCondition: raceGround } : {}) }),
    [raceGround, update],
  );
  const calculate = useCallback(() => {
    if (!course) return;
    setComputed({ key: JSON.stringify(input), courseId: course.id });
    run(input, course);
  }, [course, input, run]);

  const stale = sim.status === "ready" && computed != null && (computed.courseId !== courseId || computed.key !== JSON.stringify(input));

  return {
    state: { course, loading, caption, input, status: sim.status, result: sim.result, error: sim.error, stale },
    commands: { update, setCount, resetInputs, calculate },
  };
}

function veteranKey(vet: KyumaruVeteranItem, idx: number): string {
  return String(vet.trained_chara_id ?? `${vet.card_id}-${idx}`);
}

function veteranLabel(vet: KyumaruVeteranItem): string {
  const chara = charactersById.get(vet.card_id);
  const name = chara?.nameEn || vet.name || `Uma #${vet.card_id}`;
  return `${name} (${vet.rank_score.toLocaleString("en-US")})`;
}

/** Stamina page: course and ground come from the global race bar, plus Deck / Veteran autofill. */
export function useStaminaViewModel(runner?: StaminaRunner): StaminaViewModel {
  const { course, trackDetail, activeRaceParameters, runningStyle, loading } = useDeckTrack();
  const { mainSkills } = useDeckSlots();
  const [raceImpactProfile] = useRaceImpactProfile();

  const caption = course
    ? [`${trackDetail?.nameEn ?? ""} ${course.length.toLocaleString("en-US")}m`.trim(), terrainLabel(course.terrain)].join(" · ")
    : undefined;

  const vm = useStaminaCalculator(
    { course, loading, raceGround: activeRaceParameters.groundCondition ?? null, caption },
    runner,
  );

  const [veterans, setVeterans] = useState<KyumaruVeteranItem[]>([]);
  const [selectedVeteranKey, setSelectedVeteranKey] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      getAllVeterans()
        .then((items) => {
          if (!active) return;
          const sorted = [...items].sort((a, b) => (b.rank_score ?? 0) - (a.rank_score ?? 0));
          setVeterans(sorted);
          if (sorted.length > 0) {
            setSelectedVeteranKey((prev) => prev || veteranKey(sorted[0], 0));
          }
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("almondeye_veterans_updated", load);
    return () => {
      active = false;
      window.removeEventListener("almondeye_veterans_updated", load);
    };
  }, []);

  const veteranOptions = useMemo(
    () => veterans.map((vet, idx) => ({ value: veteranKey(vet, idx), label: veteranLabel(vet) })),
    [veterans],
  );

  const onFillFromDeck = useCallback(() => {
    const res = autofillStaminaFromDeck({
      mainSkillIds: mainSkills.map((s) => s.id),
      skillsById,
      course,
      raceParams: activeRaceParameters as Partial<RaceParameters>,
      runningStyle,
      raceImpactProfile,
      currentInput: vm.state.input,
    });
    vm.commands.update(res.input);
    setStatusMessage(res.summary);
  }, [mainSkills, course, activeRaceParameters, runningStyle, raceImpactProfile, vm.state.input, vm.commands]);

  const onFillFromVeteran = useCallback(() => {
    const idx = veterans.findIndex((v, i) => veteranKey(v, i) === selectedVeteranKey);
    const vet = idx >= 0 ? veterans[idx] : veterans[0];
    if (!vet) return;
    const chara = charactersById.get(vet.card_id);
    const res = autofillStaminaFromVeteran({
      veteran: vet,
      skillsById,
      course,
      raceParams: activeRaceParameters as Partial<RaceParameters>,
      currentInput: vm.state.input,
      fallbackName: chara?.nameEn,
    });
    vm.commands.update(res.input);
    setStatusMessage(res.summary);
  }, [veterans, selectedVeteranKey, course, activeRaceParameters, vm.state.input, vm.commands]);

  return {
    state: {
      ...vm.state,
      autofill: {
        veteranOptions,
        selectedVeteranKey,
        onSelectVeteranKey: setSelectedVeteranKey,
        onFillFromDeck,
        onFillFromVeteran,
        statusMessage,
        mainSkillCount: mainSkills.length,
      },
    },
    commands: vm.commands,
  };
}
