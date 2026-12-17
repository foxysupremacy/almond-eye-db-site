"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import type { CharacterIndexEntry } from "@/lib/api";
import { getCharacterImageUrl } from "@/lib/api";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import {
  calculateAffinity,
  countSharedG1Wins,
  getCharaIdFromCardId,
} from "@/lib/lineage/affinity-engine";
import { calculateLineageBlueStars } from "@/lib/lineage/factor-decoder";
import type { LegacyUniqueEval } from "@/lib/parenting/types";
import { getParentUnique } from "@/lib/parenting/unique-effect-filter";
import { getCareerG1Saddles } from "@/lib/parenting/career-engine";
import { useOwnedUmas } from "@/app/common/hooks/use-owned-umas";
import { useDeckTrack } from "@/features/deck/state";
import {
  effectiveSort,
  isSortAvailable,
  type VeteranPickerSort,
  type WhiteUniqueInfo,
} from "@/features/veterans/model/picker-utils";

const SORT_OPTIONS: readonly VeteranPickerSort[] = ["minmax", "affinity", "rank_score", "blue_stars", "skill_effect", "unique_tier"];
import {
  projectCharacterTemplates,
  projectOwnedUmaEntries,
  projectVeteranGroups,
  type OwnedUmaEntry,
} from "@/features/veterans/model/picker-projections";
import { usePickerController } from "@/app/common/hooks/use-picker-controller";
import {
  veteranPickerAdapter,
  type VeteranPickerTab,
  type VeteranPickerInput,
} from "@/features/veterans/model/picker-state";
import { queryVeteranEvaluation } from "../workers/veteran-evaluation-client";
import type { Course } from "@/lib/skill-engine/types";
import type { RunningStyle } from "@/lib/deck/types";

export interface ActiveTabProjection {
  uniqueEvalByCardId: Map<number, LegacyUniqueEval>;
  ownedUmaEntries: OwnedUmaEntry[];
  unifiedVeterans: ReturnType<typeof projectVeteranGroups>;
  processedTemplates: CharacterIndexEntry[];
}

export const EMPTY_ACTIVE_TAB_PROJECTION: ActiveTabProjection = {
  uniqueEvalByCardId: new Map(),
  ownedUmaEntries: [],
  unifiedVeterans: [],
  processedTemplates: [],
};

const SORT_STORAGE_KEY = "almond_parent_picker_sort";
const TAB_STORAGE_KEY = "almond_parent_picker_tab";

function loadSort(minmaxEnabled = false): VeteranPickerSort {
  try {
    const v = localStorage.getItem(SORT_STORAGE_KEY);
    if (v === "minmax" && minmaxEnabled) return v;
    if (
      v === "affinity" ||
      v === "rank_score" ||
      v === "blue_stars" ||
      v === "skill_effect" ||
      v === "unique_tier"
    ) {
      return v;
    }
  } catch {}
  // No saved choice: lead with unique value (evolved uniques first); Minmax stays one pick away.
  return minmaxEnabled ? "skill_effect" : "affinity";
}

function loadTab(): VeteranPickerTab {
  try {
    const v = localStorage.getItem(TAB_STORAGE_KEY);
    if (v === "recommended" || v === "owned" || v === "veterans" || v === "templates") {
      return v;
    }
  } catch {}
  return "veterans";
}

function activeTabEvaluationKey({
  activeTab,
  targetCharaId,
  excludedCharId,
  contextParent,
  courseId,
  runningStyle,
  veterans,
  characters,
  ownedUmas,
}: {
  activeTab: VeteranPickerTab;
  targetCharaId: number | null;
  excludedCharId?: number | null;
  contextParent?: KyumaruVeteranItem | null;
  courseId?: number;
  runningStyle: unknown;
  veterans: KyumaruVeteranItem[];
  characters: CharacterIndexEntry[];
  ownedUmas: Record<string, unknown>;
}): string {
  const contextId = contextParent?.card_id ?? "none";
  const excluded = excludedCharId ?? "none";
  const target = targetCharaId ?? "none";
  const course = courseId ?? "none";
  const style = runningStyle ?? "none";

  if (activeTab === "veterans") {
    return `tab=veterans|target=${target}|ex=${excluded}|ctx=${contextId}|course=${course}|style=${style}|len=${veterans.length}`;
  }
  if (activeTab === "owned") {
    const ownedKeys = Object.keys(ownedUmas).sort().join(",");
    return `tab=owned|target=${target}|ex=${excluded}|ctx=${contextId}|course=${course}|style=${style}|owned=${ownedKeys}`;
  }
  if (activeTab === "templates") {
    return `tab=templates|target=${target}|ex=${excluded}|ctx=${contextId}|course=${course}|style=${style}|chars=${characters.length}`;
  }
  return `tab=recommended|target=${target}|ex=${excluded}|ctx=${contextId}|course=${course}|style=${style}`;
}

const MAX_PROJECTION_CACHE_ENTRIES = 12;

function cacheProjection<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_PROJECTION_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
}

function resolveWhiteUnique(cardId: number, characterMap: Map<number, CharacterIndexEntry>, directParent: boolean): WhiteUniqueInfo | null {
  const character = characterMap.get(cardId);
  const skill = character ? getParentUnique(character.id, { directParent }) : undefined;
  if (!skill) return null;
  return {
    skillId: skill.id,
    nameEn: skill.nameEn || skill.nameJp,
    nameJp: skill.nameJp,
    rarity: skill.rarity,
    iconId: skill.iconId ?? null,
  };
}

export interface UseVeteranPickerViewModelOptions {
  isOpen: boolean;
  targetCharaId: number | null;
  excludedCharId?: number | null;
  contextParent?: KyumaruVeteranItem | null;
  veterans: KyumaruVeteranItem[];
  characters: CharacterIndexEntry[];
  minmaxEnabled?: boolean;
  initialTab?: VeteranPickerTab;
  /** Picking Parent 1 or 2: evolvable outfits are evaluated with their evolved succession unique. */
  directParent?: boolean;
}

export interface VeteranPickerViewModelState {
  readonly activeTab: VeteranPickerTab;
  /** The sort actually applied on this tab (the saved choice, or a fallback when it has no metric here). */
  readonly sortBy: VeteranPickerSort;
  readonly sortAvailable: Readonly<Record<VeteranPickerSort, boolean>>;
  readonly search: string;
  readonly normalizedSearch: string;
  readonly activeTabProjection: ActiveTabProjection;
  readonly isProjectionReady: boolean;
  readonly evaluationError: string | null;
  readonly charaMap: Map<number, CharacterIndexEntry>;
  readonly course: Course | null;
  readonly runningStyle: RunningStyle | null;
  readonly expandedCharId: number | null;
}

export interface VeteranPickerViewModelCommands {
  readonly setActiveTab: (tab: VeteranPickerTab) => void;
  readonly setSortBy: (sort: VeteranPickerSort) => void;
  readonly setSearch: (search: string) => void;
  readonly setExpandedCharId: (id: number | null | ((prev: number | null) => number | null)) => void;
}

export interface VeteranPickerViewModel {
  readonly state: VeteranPickerViewModelState;
  readonly commands: VeteranPickerViewModelCommands;
}

export function useVeteranPickerViewModel({
  isOpen,
  targetCharaId,
  excludedCharId,
  contextParent,
  veterans,
  characters,
  minmaxEnabled = false,
  initialTab,
  directParent = false,
}: UseVeteranPickerViewModelOptions): VeteranPickerViewModel {
  const initialPickerInput = useMemo<VeteranPickerInput>(() => ({
    initialTab: initialTab ?? (minmaxEnabled ? "recommended" : loadTab()),
    initialSort: loadSort(minmaxEnabled),
    recommendationsAvailable: true,
  }), [initialTab, minmaxEnabled]);

  const { state: pickerState, dispatch } = usePickerController(veteranPickerAdapter, initialPickerInput);
  const { activeTab, sortBy: savedSortBy, search } = pickerState;
  const normalizedSearch = useMemo(() => search.trim().toLowerCase(), [search]);

  useEffect(() => {
    if (!isOpen || !initialTab) return;
    dispatch({ type: "tabSelected", tab: initialTab });
  }, [isOpen, initialTab, dispatch]);

  useEffect(() => {
    try {
      localStorage.setItem(TAB_STORAGE_KEY, pickerState.activeTab);
    } catch {}
  }, [pickerState.activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, pickerState.sortBy);
    } catch {}
  }, [pickerState.sortBy]);

  const { course, runningStyle } = useDeckTrack();
  const sortContext = useMemo(
    () => ({ minmaxEnabled, hasTarget: Boolean(targetCharaId), hasCourse: Boolean(course) }),
    [minmaxEnabled, targetCharaId, course],
  );
  const sortBy = effectiveSort(savedSortBy, activeTab, sortContext);
  const sortAvailable = useMemo(
    () => Object.fromEntries(SORT_OPTIONS.map((sort) => [sort, isSortAvailable(sort, activeTab, sortContext)])) as Record<VeteranPickerSort, boolean>,
    [activeTab, sortContext],
  );
  const { ownedUmas } = useOwnedUmas();
  const [expandedCharId, setExpandedCharId] = useState<number | null>(null);

  const charaMap = useMemo(() => {
    return new Map<number, CharacterIndexEntry>(characters.map((c) => [c.id, c]));
  }, [characters]);

  const projectionDependencies = useMemo(() => ({
    getCharaIdFromCardId,
    getCareerG1Saddles,
    calculateAffinity: (veteran: { card_id: number; win_saddle_id_array?: number[] }, targetId: number) =>
      calculateAffinity(veteran, targetId),
    countSharedG1Wins,
    calculateBlueStars: (veteran: KyumaruVeteranItem) => calculateLineageBlueStars(veteran).total,
    getCharacterImageUrl,
    resolveWhiteUnique: (cardId: number) => resolveWhiteUnique(cardId, charaMap, directParent),
  }), [charaMap, directParent]);

  const evaluationCacheRef = useRef(new Map<string, Pick<ActiveTabProjection, "uniqueEvalByCardId">>());
  const projectionCacheRef = useRef(new Map<string, ActiveTabProjection>());

  const evaluationKey = useMemo(() => {
    if (!isOpen || activeTab === "recommended") return null;
    return `${activeTabEvaluationKey({
      activeTab,
      targetCharaId,
      excludedCharId,
      contextParent,
      courseId: course?.id,
      runningStyle,
      veterans,
      characters,
      ownedUmas,
    })}|dp=${directParent ? 1 : 0}`;
  }, [isOpen, activeTab, targetCharaId, excludedCharId, contextParent, course?.id, runningStyle, veterans, characters, ownedUmas, directParent]);

  const projectionKey = evaluationKey === null ? null : `${evaluationKey}|${sortBy}|${normalizedSearch}`;
  const activeCardIds = useMemo(() => activeTab === "veterans" ? veterans.map((vet) => vet.card_id)
    : activeTab === "owned" ? Object.keys(ownedUmas).map(Number)
    : activeTab === "templates" ? characters.map((character) => character.id)
    : [], [activeTab, veterans, ownedUmas, characters]);

  const [readyEvaluationKey, setReadyEvaluationKey] = useState<string | null>(null);
  const [evaluationError, setEvaluationError] = useState<{ key: string; message: string } | null>(null);
  const isProjectionReady = evaluationKey !== null && readyEvaluationKey === evaluationKey;

  // Uses persistent Worker singleton instead of spawning new Worker()
  useEffect(() => {
    if (!evaluationKey) {
      setReadyEvaluationKey(null);
      setEvaluationError(null);
      return;
    }
    setEvaluationError(null);
    const cached = evaluationCacheRef.current.get(evaluationKey);
    if (cached) {
      const frame = window.requestAnimationFrame(() => setReadyEvaluationKey(evaluationKey));
      return () => window.cancelAnimationFrame(frame);
    }

    const cancel = queryVeteranEvaluation(
      {
        cardIds: activeCardIds,
        course: course ?? null,
        runningStyle,
        directParent,
      },
      {
        onResult: ({ uniqueEvals }) => {
          cacheProjection(evaluationCacheRef.current, evaluationKey, {
            uniqueEvalByCardId: new Map(uniqueEvals),
          });
          setReadyEvaluationKey(evaluationKey);
        },
        onError: (err) => {
          setEvaluationError({ key: evaluationKey, message: err });
        },
      },
    );

    return () => {
      cancel();
    };
  }, [evaluationKey, activeCardIds, course, runningStyle]);

  const activeTabProjection = useMemo(() => {
    if (!projectionKey || !isProjectionReady) return EMPTY_ACTIVE_TAB_PROJECTION;
    const cached = projectionCacheRef.current.get(projectionKey);
    if (cached) return cached;

    const evaluation = evaluationCacheRef.current.get(evaluationKey!);
    if (!evaluation) return EMPTY_ACTIVE_TAB_PROJECTION;

    const base: ActiveTabProjection = {
      ...evaluation,
      ownedUmaEntries: [],
      unifiedVeterans: [],
      processedTemplates: [],
    };
    if (activeTab === "owned") {
      base.ownedUmaEntries = projectOwnedUmaEntries({
        ownedUmas,
        charactersByCardId: charaMap,
        veterans,
        targetCharaId,
        excludedCharId,
        contextParent,
        search: normalizedSearch,
        sortBy,
        uniqueEvalByCardId: base.uniqueEvalByCardId,
        dependencies: projectionDependencies,
      });
    } else if (activeTab === "veterans") {
      base.unifiedVeterans = projectVeteranGroups({
        veterans,
        charactersByCardId: charaMap,
        targetCharaId,
        excludedCharId,
        search: normalizedSearch,
        sortBy,
        uniqueEvalByCardId: base.uniqueEvalByCardId,
        dependencies: projectionDependencies,
      });
    } else if (activeTab === "templates") {
      base.processedTemplates = projectCharacterTemplates({
        characters,
        targetCharaId,
        excludedCharId,
        search: normalizedSearch,
        sortBy,
        uniqueEvalByCardId: base.uniqueEvalByCardId,
        calculateAffinity: (cardId, targetId) => calculateAffinity({ card_id: cardId }, targetId).total,
      });
    }

    cacheProjection(projectionCacheRef.current, projectionKey, base);
    return base;
  }, [
    projectionKey,
    isProjectionReady,
    evaluationKey,
    activeTab,
    ownedUmas,
    charaMap,
    veterans,
    targetCharaId,
    excludedCharId,
    contextParent,
    normalizedSearch,
    sortBy,
    characters,
    projectionDependencies,
  ]);

  const setActiveTab = useCallback((tab: VeteranPickerTab) => {
    dispatch({ type: "tabSelected", tab });
  }, [dispatch]);

  const setSortBy = useCallback((sort: VeteranPickerSort) => {
    dispatch({ type: "sortChanged", value: sort });
  }, [dispatch]);

  const setSearch = useCallback((query: string) => {
    dispatch({ type: "searchChanged", value: query });
  }, [dispatch]);

  return {
    state: {
      activeTab,
      sortBy,
      sortAvailable,
      search,
      normalizedSearch,
      activeTabProjection,
      isProjectionReady,
      evaluationError: evaluationError?.message ?? null,
      charaMap,
      course,
      runningStyle,
      expandedCharId,
    },
    commands: {
      setActiveTab,
      setSortBy,
      setSearch,
      setExpandedCharId,
    },
  };
}
