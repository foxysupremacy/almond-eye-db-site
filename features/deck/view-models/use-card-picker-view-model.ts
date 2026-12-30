import { useState, useEffect, useMemo, useCallback } from "react";
import {
  api,
  type CardIndexEntry,
  type SkillDetail,
  cardsById,
  charactersById,
  charactersByCharId,
} from "@/lib/api";
import { useDeck } from "@/features/deck/state";
import { useOwnedCards } from "@/app/common/hooks/use-owned-cards";
import { useRaceImpactProfile } from "@/app/common/hooks/use-race-impact-profile";
import { useParentingSetup } from "@/features/parenting/hooks";
import { cardCharacterKey } from "@/lib/deck/card-constraints";
import { resolveTargetCharacter } from "@/lib/parenting/pedigree-resolvers";
import type { CardRecommendation } from "@/lib/recommendation/engine";
import { classifySkillEffects, type SkillEffectCategory } from "@/lib/skills/effects";
import { GOLD_TO_WHITE_MAP, isNonInheritableSkill } from "@/lib/skills/rarity";
import { RENTAL_LIMIT_BREAK } from "@/lib/deck/rental";
import { queryCardPickerScoring } from "../workers/card-picker-scoring-client";
import {
  dropTraineeRecommendations,
  filterAndSortCards,
  type CardPickerSort,
  type CardPickerType,
  type EvaluatedTargetSkill,
} from "../pickers/model/card-filter";
import { cardPickerAdapter, type CardPickerState } from "../pickers/model/card-picker-state";
import { usePickerController } from "@/app/common/hooks/use-picker-controller";

export interface UseCardPickerViewModelOptions {
  mode?: "main" | "parent";
  slotIndex?: number | null;
  onPick: (card: CardIndexEntry, options?: { readonly asRental?: boolean }) => void;
  onClose: () => void;
  /** Opens with "Use as rental" on (the slot being filled is the deck's rental slot). */
  initialAsRental?: boolean;
}

export interface CardPickerViewModelState {
  readonly mode: "main" | "parent";
  readonly cards: readonly CardIndexEntry[] | null;
  readonly skills: readonly SkillDetail[] | null;
  readonly pickerState: CardPickerState;
  readonly filteredCards: readonly CardIndexEntry[];
  readonly inspectCard: CardIndexEntry | null;
  readonly recommendationsMap: ReadonlyMap<number, CardRecommendation> | null;
  readonly parentCardTargetSkillsMap: ReadonlyMap<number, EvaluatedTargetSkill[]>;
  readonly cardMatchedSelectedSkillsMap: ReadonlyMap<number, { matchedSkills: SkillDetail[]; count: number }>;
  readonly searchedSkills: readonly SkillDetail[];
  readonly mainCardIdSet: ReadonlySet<number>;
  readonly parentCardIdSet: ReadonlySet<number>;
  readonly occupiedCharMap: ReadonlyMap<string, Set<number>>;
  readonly targetChara: ReturnType<typeof resolveTargetCharacter>;
  readonly isOwned: (cardId: number | string) => boolean;
  readonly getLimitBreak: (cardId: number | string) => number | undefined;
  readonly totalOwned: number;
  /** Picking as the rental: any card is allowed and every card counts as MLB. */
  readonly asRental: boolean;
  /** Owned-only filter as applied (always off while picking a rental). */
  readonly onlyOwnedApplied: boolean;
}

export interface CardPickerViewModelCommands {
  readonly pickCard: (card: CardIndexEntry) => void;
  readonly openInspect: (card: CardIndexEntry) => void;
  readonly closeInspect: () => void;
  readonly setQuery: (query: string) => void;
  readonly setSort: (sort: CardPickerSort) => void;
  readonly setType: (type: CardPickerType) => void;
  readonly toggleOwnership: () => void;
  readonly toggleRental: () => void;
  readonly clearEffects: () => void;
  readonly toggleEffect: (category: SkillEffectCategory) => void;
  readonly setSkillMatchMode: (mode: "OR" | "AND") => void;
  readonly clearSkills: () => void;
  readonly toggleSkillPanel: () => void;
  readonly setSkillQuery: (query: string) => void;
  readonly addSkill: (skill: SkillDetail) => void;
  readonly removeSkill: (skillId: number) => void;
  readonly close: () => void;
}

export interface CardPickerViewModel {
  readonly state: CardPickerViewModelState;
  readonly commands: CardPickerViewModelCommands;
}

export function useCardPickerViewModel({
  mode = "main",
  slotIndex,
  onPick,
  onClose,
  initialAsRental = false,
}: UseCardPickerViewModelOptions): CardPickerViewModel {
  const {
    mainSkillIdSet,
    mainSlots,
    parentSlots,
    course,
    runningStyle,
    distance,
    surface,
    activeRaceParameters,
    activePreset,
    racerCount,
  } = useDeck();
  const [profile] = useRaceImpactProfile();

  const { state: pickerState, view, dispatch } = usePickerController(cardPickerAdapter, mode);

  const [cards, setCards] = useState<CardIndexEntry[] | null>(null);
  const [skills, setSkills] = useState<SkillDetail[] | null>(null);
  const [inspectCard, setInspectCard] = useState<CardIndexEntry | null>(null);

  const { getLimitBreak: getOwnedLimitBreak, isOwned, totalOwned } = useOwnedCards();
  const [asRental, setAsRental] = useState(initialAsRental);
  const onlyOwnedApplied = pickerState.onlyOwned && !asRental;
  // A borrowed card is always MLB, so the rental view shows every card at MLB.
  const getLimitBreak = useCallback(
    (cardId: number | string) => (asRental ? RENTAL_LIMIT_BREAK : getOwnedLimitBreak(cardId)),
    [asRental, getOwnedLimitBreak],
  );

  // Async load card and skill catalogs without artificial delay
  useEffect(() => {
    let cancelled = false;
    api.listCardIndex()
      .then((result) => { if (!cancelled) setCards(result); })
      .catch(() => { if (!cancelled) setCards([]); });
    api.listSkills()
      .then((result) => { if (!cancelled) setSkills(result); })
      .catch(() => { if (!cancelled) setSkills([]); });
    return () => {
      cancelled = true;
    };
  }, []);

  const mainCardIdSetMemo = useMemo(() => {
    return new Set(mainSlots.filter(Boolean).map((c) => c!.id));
  }, [mainSlots]);

  const parentCardIdSet = useMemo(() => {
    return new Set(parentSlots.filter(Boolean).map((c) => c!.id));
  }, [parentSlots]);

  const occupiedCharMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    const slots = mode === "parent" ? parentSlots : mainSlots;
    slots.forEach((c, i) => {
      if (!c) return;
      if (i === slotIndex) return;
      const key = cardCharacterKey(c);
      const ids = map.get(key);
      if (ids) ids.add(c.id);
      else map.set(key, new Set([c.id]));
    });
    return map;
  }, [mainSlots, parentSlots, mode, slotIndex]);

  const { setup } = useParentingSetup();
  const targetChara = useMemo(() => {
    return resolveTargetCharacter(setup, charactersById, charactersByCharId);
  }, [setup]);

  const raceParams = activeRaceParameters;

  // Off-thread scoring for recommendations + parent target skills via card-picker-scoring.worker.ts
  const [recommendationsMap, setRecommendationsMap] = useState<Map<number, CardRecommendation> | null>(null);
  const [parentCardTargetSkillsMap, setParentCardTargetSkillsMap] = useState<Map<number, EvaluatedTargetSkill[]>>(
    () => new Map(),
  );

  useEffect(() => {
    if (!cards || !skills) return;
    const isParent = mode === "parent";
    const computeRecommendations = pickerState.sort === "recommended";
    const computeTargetSkills = isParent && course !== null;
    if (!computeRecommendations && !computeTargetSkills) {
      if (!isParent || !course) setParentCardTargetSkillsMap(new Map());
      return;
    }

    const cancel = queryCardPickerScoring(
      {
        mode,
        computeRecommendations,
        computeTargetSkills,
        mainDeckSkillIds: Array.from(mainSkillIdSet),
        equippedCardIds: isParent
          ? parentSlots.map((c) => c?.id ?? null)
          : mainSlots.map((c) => c?.id ?? null),
        course,
        style: runningStyle,
        distance,
        surface,
        raceParams,
        racerCount,
        profile,
        chainChoicesMap: (isParent ? activePreset.parentChainChoices : activePreset.mainChainChoices) ?? {},
        parentChainChoices: activePreset.parentChainChoices ?? {},
      },
      {
        onResult: ({ recommendations, targetSkills }) => {
          if (recommendations) {
            // The trainee's own cards are banned from her career, so they never rank for the Main Deck.
            const allowed = dropTraineeRecommendations(recommendations, mode, cardsById, targetChara);
            setRecommendationsMap(new Map(allowed.map((r) => [r.cardId, r])));
          }
          if (computeTargetSkills) {
            setParentCardTargetSkillsMap(new Map(targetSkills));
          } else if (!isParent || !course) {
            setParentCardTargetSkillsMap(new Map());
          }
        },
        onError: () => {
          if (computeRecommendations) setRecommendationsMap(new Map());
          if (computeTargetSkills) setParentCardTargetSkillsMap(new Map());
        },
      },
    );

    return cancel;
  }, [
    cards,
    skills,
    pickerState.sort,
    mode,
    mainSkillIdSet,
    parentSlots,
    mainSlots,
    course,
    runningStyle,
    distance,
    surface,
    raceParams,
    racerCount,
    profile,
    activePreset.parentChainChoices,
    activePreset.mainChainChoices,
    targetChara,
  ]);

  const { cardEffectMap, cardSkillNamesMap } = useMemo(() => {
    const effectMap = new Map<number, Set<SkillEffectCategory>>();
    const nameMap = new Map<number, string>();

    if (cards && skills) {
      const skillsByIdMap = new Map<number, SkillDetail>(skills.map((s) => [s.id, s]));
      const skillCatLookup = new Map<number, SkillEffectCategory[]>(
        skills.map((s) => [s.id, classifySkillEffects(s)])
      );

      for (const c of cards) {
        const cats = new Set<SkillEffectCategory>();
        const skillNames: string[] = [];

        const allSids = [...(c.eventSkills || []), ...(c.hintSkills || [])];
        for (const sid of allSids) {
          const sCats = skillCatLookup.get(sid);
          if (sCats) {
            for (const cat of sCats) cats.add(cat);
          }
          const s = skillsByIdMap.get(sid);
          if (s) {
            if (s.nameEn) skillNames.push(s.nameEn.toLowerCase());
            if (s.nameJp) skillNames.push(s.nameJp.toLowerCase());
          }
        }

        effectMap.set(c.id, cats);
        nameMap.set(c.id, skillNames.join(" "));
      }
    }

    return { cardEffectMap: effectMap, cardSkillNamesMap: nameMap };
  }, [cards, skills]);

  const whiteToGoldsMap = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const [goldIdStr, mapped] of Object.entries(GOLD_TO_WHITE_MAP)) {
      const gId = Number(goldIdStr);
      const existing = map.get(mapped.whiteId);
      if (existing) existing.push(gId);
      else map.set(mapped.whiteId, [gId]);
    }
    return map;
  }, []);

  const selectedSkillEquivMap = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const s of pickerState.selectedSkills) {
      const equiv = new Set<number>([s.id]);
      const goldMapped = GOLD_TO_WHITE_MAP[String(s.id)];
      if (goldMapped) equiv.add(goldMapped.whiteId);
      const reverseGolds = whiteToGoldsMap.get(s.id);
      if (reverseGolds) {
        for (const gId of reverseGolds) equiv.add(gId);
      }
      map.set(s.id, equiv);
    }
    return map;
  }, [pickerState.selectedSkills, whiteToGoldsMap]);

  const cardGrantedSkillsMap = useMemo(() => {
    const map = new Map<number, Set<number>>();
    if (!cards) return map;
    for (const c of cards) {
      const sids = new Set<number>();
      if (c.hintSkills) {
        for (const sid of c.hintSkills) sids.add(sid);
      }
      if (c.eventSkills) {
        for (const sid of c.eventSkills) sids.add(sid);
      }
      map.set(c.id, sids);
    }
    return map;
  }, [cards]);

  const cardMatchedSelectedSkillsMap = useMemo(() => {
    const map = new Map<number, { matchedSkills: SkillDetail[]; count: number }>();
    if (!cards || mode !== "parent" || pickerState.selectedSkills.length === 0) return map;

    for (const c of cards) {
      const granted = cardGrantedSkillsMap.get(c.id);
      if (!granted || granted.size === 0) {
        map.set(c.id, { matchedSkills: [], count: 0 });
        continue;
      }

      const matched: SkillDetail[] = [];
      for (const s of pickerState.selectedSkills) {
        const equiv = selectedSkillEquivMap.get(s.id);
        if (!equiv) continue;
        let hasSkill = false;
        for (const sid of equiv) {
          if (granted.has(sid)) {
            hasSkill = true;
            break;
          }
        }
        if (hasSkill) matched.push(s);
      }
      map.set(c.id, { matchedSkills: matched, count: matched.length });
    }
    return map;
  }, [cards, mode, pickerState.selectedSkills, selectedSkillEquivMap, cardGrantedSkillsMap]);

  const allCardGrantedSkillIds = useMemo(() => {
    const set = new Set<number>();
    if (cards) {
      for (const c of cards) {
        if (c.hintSkills) for (const sid of c.hintSkills) set.add(sid);
        if (c.eventSkills) for (const sid of c.eventSkills) set.add(sid);
      }
    }
    return set;
  }, [cards]);

  const searchedSkills = useMemo(() => {
    if (!skills || !pickerState.skillQuery.trim()) return [];
    const q = view.normalizedSkillQuery;
    const selectedIds = view.selectedSkillIds;

    const results: SkillDetail[] = [];
    for (const s of skills) {
      if (selectedIds.has(s.id)) continue;
      if (mode === "parent" && isNonInheritableSkill(s)) continue;
      const equivGolds = whiteToGoldsMap.get(s.id);
      const goldMapped = GOLD_TO_WHITE_MAP[String(s.id)];
      const hasCardGrant =
        allCardGrantedSkillIds.has(s.id) ||
        Boolean(goldMapped && allCardGrantedSkillIds.has(goldMapped.whiteId)) ||
        Boolean(equivGolds && equivGolds.some((gid) => allCardGrantedSkillIds.has(gid)));

      if (!hasCardGrant) continue;

      const match =
        (s.nameEn && s.nameEn.toLowerCase().includes(q)) ||
        (s.nameJp && s.nameJp.toLowerCase().includes(q)) ||
        (s.descEn && s.descEn.toLowerCase().includes(q));

      if (match) {
        results.push(s);
        if (results.length >= 20) break;
      }
    }
    return results;
  }, [skills, mode, pickerState.skillQuery, view.normalizedSkillQuery, view.selectedSkillIds, whiteToGoldsMap, allCardGrantedSkillIds]);

  const filteredCards = useMemo(
    () =>
      filterAndSortCards({
        cards,
        query: pickerState.query,
        type: pickerState.type,
        selectedEffects: pickerState.selectedEffects,
        cardEffectMap,
        cardSkillNamesMap,
        parentCardTargetSkillsMap,
        sort: pickerState.sort,
        mode,
        recommendationsMap: recommendationsMap ?? new Map(),
        onlyOwned: onlyOwnedApplied,
        isOwned,
        selectedSkillCount: pickerState.selectedSkills.length,
        skillMatchMode: pickerState.skillMatchMode,
        cardMatchedSelectedSkillsMap,
      }),
    [
      cards,
      pickerState.query,
      pickerState.type,
      pickerState.selectedEffects,
      cardEffectMap,
      cardSkillNamesMap,
      parentCardTargetSkillsMap,
      pickerState.sort,
      mode,
      recommendationsMap,
      onlyOwnedApplied,
      isOwned,
      pickerState.selectedSkills.length,
      pickerState.skillMatchMode,
      cardMatchedSelectedSkillsMap,
    ],
  );

  const pickCard = useCallback((card: CardIndexEntry) => {
    onPick(card, { asRental });
  }, [onPick, asRental]);

  const toggleRental = useCallback(() => {
    setAsRental((value) => !value);
  }, []);

  const openInspect = useCallback((card: CardIndexEntry) => {
    setInspectCard(card);
  }, []);

  const closeInspect = useCallback(() => {
    setInspectCard(null);
  }, []);

  const setQuery = useCallback((query: string) => {
    dispatch({ type: "queryChanged", value: query });
  }, [dispatch]);

  const setSort = useCallback((sort: CardPickerSort) => {
    dispatch({ type: "sortChanged", value: sort });
  }, [dispatch]);

  const setType = useCallback((type: CardPickerType) => {
    dispatch({ type: "typeChanged", value: type });
  }, [dispatch]);

  const toggleOwnership = useCallback(() => {
    dispatch({ type: "ownershipToggled" });
  }, [dispatch]);

  const clearEffects = useCallback(() => {
    dispatch({ type: "effectsCleared" });
  }, [dispatch]);

  const toggleEffect = useCallback((category: SkillEffectCategory) => {
    dispatch({ type: "effectToggled", value: category });
  }, [dispatch]);

  const setSkillMatchMode = useCallback((mode: "OR" | "AND") => {
    dispatch({ type: "skillMatchModeChanged", value: mode });
  }, [dispatch]);

  const clearSkills = useCallback(() => {
    dispatch({ type: "skillsCleared" });
  }, [dispatch]);

  const toggleSkillPanel = useCallback(() => {
    dispatch({ type: "skillPanelToggled" });
  }, [dispatch]);

  const setSkillQuery = useCallback((query: string) => {
    dispatch({ type: "skillQueryChanged", value: query });
  }, [dispatch]);

  const addSkill = useCallback((skill: SkillDetail) => {
    dispatch({ type: "skillAdded", skill });
  }, [dispatch]);

  const removeSkill = useCallback((skillId: number) => {
    dispatch({ type: "skillRemoved", skillId });
  }, [dispatch]);

  return {
    state: {
      mode,
      cards,
      skills,
      pickerState,
      filteredCards,
      inspectCard,
      recommendationsMap,
      parentCardTargetSkillsMap,
      cardMatchedSelectedSkillsMap,
      searchedSkills,
      mainCardIdSet: mainCardIdSetMemo,
      parentCardIdSet,
      occupiedCharMap,
      targetChara,
      isOwned,
      getLimitBreak,
      totalOwned,
      asRental,
      onlyOwnedApplied,
    },
    commands: {
      pickCard,
      openInspect,
      closeInspect,
      setQuery,
      setSort,
      setType,
      toggleOwnership,
      toggleRental,
      clearEffects,
      toggleEffect,
      setSkillMatchMode,
      clearSkills,
      toggleSkillPanel,
      setSkillQuery,
      addSkill,
      removeSkill,
      close: onClose,
    },
  };
}
