// Runtime Data Registry — the single gateway to the versioned data shards.
//
// Zero static JSON imports: datasets are loaded at runtime from
// `NEXT_PUBLIC_DATA_CDN_URL` (default `/data/manifest.json`, prod
// `https://cdn.almond-eye.tech/data/manifest.json`) with Cache API and
// in-memory memoization.
//
// In Bun test / Node test environments, `core` and `parenting` shards are
// hydrated synchronously from `public/data/` at module load so synchronous
// exports (`cards`, `characters`, `skillsById`, etc.) remain immediately usable
// by all pure engines and unit tests.

import type {
  AffinityDataPayload,
  CardEffectEntry,
  CareerG1Race,
  CardMeta,
  CharacterEvolutionDetail,
  CompactFactorEntry,
  MappedGoldSkill,
  PvpRecommendationsPayload,
  RacetrackDetail,
  SkillMeta,
  SuccessionEvoEntry,
  SupportCardEffectsBlob,
} from "./types";
import {
  affinityData,
  cardMetaMap,
  cards,
  cardsById,
  careersByCharId,
  characters,
  charactersByCharId,
  charactersById,
  characterVariantsByCharId,
  compactFactors,
  evolvedSkillsByCharacterCardId,
  g1Calendar,
  g1Races,
  getCardImageUrl,
  getCharacterEvolutions,
  getCharacterImageUrl,
  getEvolutionSlots,
  getHydratedCardEffects,
  getHydratedCharacterEvolutionsMap,
  getHydratedCourseShapes,
  getHydratedPvpRecommendations,
  getHydratedRacetracks,
  goldToWhiteMap,
  hydrateCollectionShard,
  hydrateCoreShard,
  hydrateParentingShard,
  hydrateVisualizerShard,
  isSyncTestHydrated,
  latestScenarioLinks,
  resetStoreState,
  resetSyncTestHydrationFlag,
  scenarioLinks,
  skillIconById,
  skillMetaMap,
  skillRatingBenchmarks,
  skills,
  skillsBase,
  skillsById,
  skillsInherit,
  successionEvolvedSkillByParentCardId,
  successionFactors,
  tryHydrateStoreSyncForTests,
  uniqueInheritMap,
  type CollectionShardPayload,
  type CoreShardPayload,
  type ParentingShardPayload,
  type VisualizerShardPayload,
} from "./store-state";
import { loadShard, resetShardLoaderCache } from "./shard-loader";

export type {
  AffinityDataPayload,
  CardEffectEntry,
  CareerG1Race,
  CardMeta,
  CharacterEvolutionDetail,
  MappedGoldSkill,
  SkillMeta,
  SupportCardEffectsBlob,
  PvpRecommendationsPayload,
  CompactFactorEntry,
  SuccessionEvoEntry,
};

export {
  affinityData,
  cardMetaMap,
  cards,
  cardsById,
  careersByCharId,
  characters,
  charactersByCharId,
  charactersById,
  characterVariantsByCharId,
  compactFactors,
  evolvedSkillsByCharacterCardId,
  g1Calendar,
  g1Races,
  getCardImageUrl,
  getCharacterEvolutions,
  getCharacterImageUrl,
  getEvolutionSlots,
  goldToWhiteMap,
  latestScenarioLinks,
  scenarioLinks,
  skillIconById,
  skillMetaMap,
  skillRatingBenchmarks,
  skills,
  skillsBase,
  skillsById,
  skillsInherit,
  successionEvolvedSkillByParentCardId,
  successionFactors,
  uniqueInheritMap,
};

// ---------------------------------------------------------------------------
// Synchronous test hydration (Bun test / test:ui)
// ---------------------------------------------------------------------------

let coreHydrated = isSyncTestHydrated();
let parentingHydrated = isSyncTestHydrated();
let collectionHydrated = false;
let visualizerHydrated = false;

// ---------------------------------------------------------------------------
// Deferred / async shard loaders (memoized, retryable on failure)
// ---------------------------------------------------------------------------

export interface DeferredDataset<T> {
  /** Starts (or joins) the load; resolves with the dataset. */
  load(): Promise<T>;
  /** The dataset if it has finished loading, otherwise undefined. */
  peek(): T | undefined;
}

export function createDeferredDataset<T>(importer: () => Promise<unknown>): DeferredDataset<T> {
  let value: T | undefined;
  let pending: Promise<T> | null = null;
  return {
    load() {
      if (value !== undefined) return Promise.resolve(value);
      if (pending) return pending;
      const attempt = importer().then((module) => {
        const resolved = ((module as { default?: unknown }).default ?? module) as T;
        value = resolved;
        return resolved;
      });
      pending = attempt;
      attempt.catch(() => {
        if (pending === attempt) pending = null;
      });
      return attempt;
    },
    peek: () => value,
  };
}

let coreLoadPromise: Promise<void> | null = null;
let collectionLoadPromise: Promise<void> | null = null;
let visualizerLoadPromise: Promise<void> | null = null;

/** Load and hydrate the `core` and `parenting` shards (memoized, retryable). */
export async function loadCoreData(): Promise<void> {
  if (coreHydrated && parentingHydrated) return;
  if (coreLoadPromise) return coreLoadPromise;

  const attempt = (async () => {
    const [core, parenting] = await Promise.all([
      coreHydrated ? Promise.resolve(null) : loadShard<CoreShardPayload>("core"),
      parentingHydrated ? Promise.resolve(null) : loadShard<ParentingShardPayload>("parenting"),
    ]);
    if (core) {
      hydrateCoreShard(core);
      coreHydrated = true;
    }
    if (parenting) {
      hydrateParentingShard(parenting);
      parentingHydrated = true;
    }
  })();

  coreLoadPromise = attempt;
  attempt.catch(() => {
    if (coreLoadPromise === attempt) coreLoadPromise = null;
  });
  return attempt;
}

async function ensureCollectionShardLoaded(): Promise<void> {
  if (collectionHydrated) return;
  if (collectionLoadPromise) return collectionLoadPromise;

  const attempt = (async () => {
    // Core skills must be hydrated before reconstructing collection evolution text/icons.
    await loadCoreData();
    const collection = await loadShard<CollectionShardPayload>("collection");
    hydrateCollectionShard(collection);
    collectionHydrated = true;
  })();

  collectionLoadPromise = attempt;
  attempt.catch(() => {
    if (collectionLoadPromise === attempt) collectionLoadPromise = null;
  });
  return attempt;
}

async function ensureVisualizerShardLoaded(): Promise<void> {
  if (visualizerHydrated) return;
  if (visualizerLoadPromise) return visualizerLoadPromise;

  const attempt = (async () => {
    const visualizer = await loadShard<VisualizerShardPayload>("visualizer");
    hydrateVisualizerShard(visualizer);
    visualizerHydrated = true;
  })();

  visualizerLoadPromise = attempt;
  attempt.catch(() => {
    if (visualizerLoadPromise === attempt) visualizerLoadPromise = null;
  });
  return attempt;
}

/** Racetrack data is loaded from the `core` shard. */
export async function loadRacetracks(): Promise<RacetrackDetail[]> {
  await loadCoreData();
  const tracks = getHydratedRacetracks();
  if (!tracks) throw new Error("Racetracks failed to hydrate from core shard");
  return tracks;
}

/** Course shapes are large and loaded lazily from the `visualizer` shard. */
export async function loadCourseShapesDataset(): Promise<unknown> {
  await ensureVisualizerShardLoaded();
  return getHydratedCourseShapes() ?? {};
}

/** Character evolutions keyed by card id string. `initDataStore` awaits this. */
export async function loadCharacterEvolutions(): Promise<Record<string, CharacterEvolutionDetail[]>> {
  await ensureCollectionShardLoaded();
  return getHydratedCharacterEvolutionsMap() ?? {};
}

/** True once `loadCharacterEvolutions()` has resolved. */
export function characterEvolutionsLoaded(): boolean {
  return getHydratedCharacterEvolutionsMap() !== undefined;
}

/** Support card effects keyed by card id string — only the card detail sheet needs them. */
export async function loadCardEffects(): Promise<Record<string, SupportCardEffectsBlob>> {
  await ensureCollectionShardLoaded();
  return getHydratedCardEffects() ?? {};
}

/** Game-provided race fit recommendations — loaded after the deck has painted. */
export async function loadPvpRecommendations(): Promise<PvpRecommendationsPayload> {
  await ensureCollectionShardLoaded();
  const payload = getHydratedPvpRecommendations();
  if (!payload) throw new Error("PvP recommendations failed to hydrate from collection shard");
  return payload;
}

/** Synchronous view of the PvP recommendations, or undefined until loaded. */
export function peekPvpRecommendations(): PvpRecommendationsPayload | undefined {
  return getHydratedPvpRecommendations();
}

export async function getCardSupportEffects(cardId: number): Promise<SupportCardEffectsBlob | undefined> {
  return (await loadCardEffects())[String(cardId)];
}

/** Test-only helper to reset registry hydration & shard caches. */
export function resetRegistryForTests(options?: { rehydrateSync?: boolean }): void {
  coreHydrated = false;
  parentingHydrated = false;
  collectionHydrated = false;
  visualizerHydrated = false;
  coreLoadPromise = null;
  collectionLoadPromise = null;
  visualizerLoadPromise = null;
  resetSyncTestHydrationFlag();
  resetStoreState();
  resetShardLoaderCache();
  if (options?.rehydrateSync && tryHydrateStoreSyncForTests()) {
    coreHydrated = true;
    parentingHydrated = true;
  }
}
