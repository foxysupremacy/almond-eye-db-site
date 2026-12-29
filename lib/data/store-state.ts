// Pure in-memory data state for AlmondEye DB.
//
// Zero JSON imports, zero `fetch`, zero `node:fs` — safe to import in Web Workers
// without pulling in the shard fetcher or any static JSON payload.
// Main thread hydrates these mutable containers via `registry.ts`;
// Web Workers hydrate only the minimal slice sent over `postMessage`.

import type { RatingBenchmarks } from "../skill-rating/types";
import type {
  AffinityDataPayload,
  CardEffectEntry,
  CardIndexEntry,
  CardMeta,
  CareerG1Race,
  CharacterEvolutionDetail,
  CharacterIndexEntry,
  CompactFactorEntry,
  G1CalendarData,
  G1RaceEntry,
  MappedGoldSkill,
  PvpRecommendationsPayload,
  RacetrackDetail,
  ScenarioLinkEntry,
  SkillDetail,
  SkillMeta,
  SuccessionEvoEntry,
  SuccessionFactorsPayload,
  SupportCardEffectsBlob,
} from "./types";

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

export interface RawCardRecord {
  id: number;
  nameEn: string;
  nameJp: string;
  charName?: string;
  titleEn?: string;
  titleJa?: string;
  rarity: 1 | 2 | 3;
  type: CardIndexEntry["type"];
  release?: string | null;
  urlName?: string | null;
  eventSkills?: number[];
  hintSkills?: number[];
  eventDetails?: CardIndexEntry["eventDetails"];
}

export interface RawCharacterRecord {
  id: number;
  charId: number;
  variant?: string;
  nameEn: string;
  nameJp: string;
  titleEn: string;
  titleJp: string;
  rarity: number;
  release?: string | null;
  aptitude?: string[];
  baseStats?: number[];
  uniqueSkillId?: number | null;
  innateSkills?: number[];
  awakeningSkills?: number[];
  eventSkills?: number[];
  growthRates?: number[];
}

export interface RawSkillRecord {
  id: number;
  nameEn: string;
  nameJp: string;
  descEn?: string;
  descJp?: string;
  rarity?: number;
  activation?: number | null;
  iconId?: number | null;
  tags?: string[];
  conditionGroups?: SkillDetail["conditionGroups"];
}

export interface DedupSkillMetaRecord {
  styles: number[];
  distances: number[];
  surfaces: number[];
  isGeneric: boolean;
  // Legacy optional fields (if unstripped fixture)
  nameEn?: string;
  nameJp?: string;
  descEn?: string;
  rarity?: number;
  conditions?: SkillMeta["conditions"];
}

export interface DedupCharacterEvolutionRecord {
  rank: number;
  baseSkillId: number;
  skillId: number;
  branchTag?: string;
  condition1?: string;
  nameEn?: string;
  nameJp?: string;
  descEn?: string;
  descJp?: string;
  iconId?: number | null;
}

export interface CoreShardPayload {
  cards: RawCardRecord[];
  characters: RawCharacterRecord[];
  skills: RawSkillRecord[];
  skillsInherit: RawSkillRecord[];
  skillMeta: Record<string, DedupSkillMetaRecord>;
  racetracks: RacetrackDetail[];
  uniqueInheritMap: Record<string, number>;
  goldToWhiteMap: Record<string, MappedGoldSkill>;
  skillRatingBenchmarks: RatingBenchmarks;
  scenarioLinks: ScenarioLinkEntry[];
  g1Races: G1RaceEntry[];
  successionEvo: SuccessionEvoEntry[];
}

export interface ParentingShardPayload {
  affinityData: AffinityDataPayload;
  careersByCharId: Record<string, CareerG1Race[]>;
  g1Calendar: G1CalendarData;
  compactFactors: Record<string, CompactFactorEntry>;
  successionFactors: SuccessionFactorsPayload;
}

export interface VisualizerShardPayload {
  courseShapes: Record<string, unknown>;
}

export interface CollectionShardPayload {
  characterEvolutions: Record<string, DedupCharacterEvolutionRecord[]>;
  cardEffects: Record<string, SupportCardEffectsBlob>;
  pvpRecommendations: PvpRecommendationsPayload;
}

const CDN_BASE: string =
  (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_CDN_URL) ||
  "https://cdn.almond-eye.tech";

/** Cache-buster bumped when support card full-art WebP dimensions/encoding change on R2. */
const SUPPORT_ART_CACHE_VERSION = "2";

/** Generate CDN image URLs for card artwork and square portrait icons. */
export function getCardImageUrl(cardId: number, variant: "art" | "portrait" = "art"): string {
  if (variant === "portrait") {
    return `${CDN_BASE}/support/${cardId}/${cardId}/02.webp`;
  }
  return `${CDN_BASE}/support/${cardId}/${cardId}/01.webp?v=${SUPPORT_ART_CACHE_VERSION}`;
}

/** Generate CDN image URLs for playable character avatars and stands. */
export function getCharacterImageUrl(
  charId: number,
  cardId: number,
  variant: "01" | "02" = "01",
): string {
  const baseId = charId || Math.floor(cardId / 100);
  const paddedBaseId = String(baseId).padStart(6, "0");
  return `${CDN_BASE}/assets/chara_stand/${cardId}/${paddedBaseId}/${variant}.webp`;
}

// ---------------------------------------------------------------------------
// Mutable canonical containers (identity-stable across async shard hydration)
// ---------------------------------------------------------------------------

export const cards: CardIndexEntry[] = [];
export const characters: CharacterIndexEntry[] = [];
export const skillsBase: SkillDetail[] = [];
export const skillsInherit: SkillDetail[] = [];
export const skills: SkillDetail[] = [];

export const cardsById: Map<number, CardIndexEntry> = new Map();
export const charactersById: Map<number, CharacterIndexEntry> = new Map();
export const skillsById: Map<number, SkillDetail> = new Map();
export const skillIconById: Map<number, number | null> = new Map();
export const charactersByCharId: Map<number, CharacterIndexEntry> = new Map();
export const characterVariantsByCharId: Map<number, CharacterIndexEntry[]> = new Map();

export const affinityData: AffinityDataPayload = {
  relationPoints: {},
  charaRelationTypes: {},
  g1Saddles: [],
  winSaddleToRaceInstance: {},
  factorNames: {},
  saddleNames: {},
};

export const careersByCharId: Record<string, CareerG1Race[]> = {};
export const uniqueInheritMap: Record<string, number> = {};
export const goldToWhiteMap: Record<string, MappedGoldSkill> = {};
export const skillMetaMap: Record<string, SkillMeta> = {};
export const cardMetaMap: Record<string, CardMeta> = {};
export const skillRatingBenchmarks: RatingBenchmarks = {} as RatingBenchmarks;
export const compactFactors: Record<string, CompactFactorEntry> = {};
export const successionFactors: SuccessionFactorsPayload = {
  factors: [],
  aptitudeThresholds: [],
};
export const scenarioLinks: ScenarioLinkEntry[] = [];
export const g1Calendar: G1CalendarData = {
  races: [],
  objectivesByCharId: {},
};
export const g1Races: G1RaceEntry[] = [];

export const evolvedSkillsByCharacterCardId: Map<number, SkillDetail[]> = new Map();
export const successionEvolvedSkillByParentCardId: Map<number, SkillDetail> = new Map();

let hydrationGeneration = 0;
let hydratedRacetracks: RacetrackDetail[] | null = null;
let hydratedCharacterEvolutions: Record<string, CharacterEvolutionDetail[]> | undefined;
let hydratedCardEffects: Record<string, SupportCardEffectsBlob> | undefined;
let hydratedPvpRecommendations: PvpRecommendationsPayload | undefined;
let hydratedCourseShapes: Record<string, unknown> | undefined;

export function getHydrationGeneration(): number {
  return hydrationGeneration;
}

export function getHydratedRacetracks(): RacetrackDetail[] | null {
  return hydratedRacetracks;
}

export function getHydratedCourseShapes(): Record<string, unknown> | undefined {
  return hydratedCourseShapes;
}

export function getHydratedCardEffects(): Record<string, SupportCardEffectsBlob> | undefined {
  return hydratedCardEffects;
}

export function getHydratedPvpRecommendations(): PvpRecommendationsPayload | undefined {
  return hydratedPvpRecommendations;
}

export function getHydratedCharacterEvolutionsMap(): Record<string, CharacterEvolutionDetail[]> | undefined {
  return hydratedCharacterEvolutions;
}

export function latestScenarioLinks(count = 3): ScenarioLinkEntry[] {
  return scenarioLinks
    .filter((s) => s.palCardIds.length > 0)
    .sort((a, b) => b.scenarioId - a.scenarioId)
    .slice(0, count);
}

export function getCharacterEvolutions(cardId: number): CharacterEvolutionDetail[] {
  return hydratedCharacterEvolutions?.[String(cardId)] || [];
}

export function getEvolutionSlots(cardId: number): { slot1: number[]; slot2: number[]; slot3: number[] } {
  const evos = getCharacterEvolutions(cardId);
  const ids = (rank: number) => evos.filter((e) => e.rank === rank).map((e) => e.skillId);
  return { slot1: ids(3), slot2: ids(5), slot3: ids(7) };
}

function replaceRecord<T>(target: Record<string, T>, source: Record<string, T>): void {
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

function hydrateCardRecord(c: RawCardRecord): CardIndexEntry {
  return {
    id: c.id,
    nameEn: c.nameEn,
    nameJp: c.nameJp,
    charName: c.charName,
    titleEn: c.titleEn,
    titleJa: c.titleJa,
    rarity: c.rarity,
    type: c.type,
    release: c.release,
    urlName: c.urlName ?? null,
    imgUrl: getCardImageUrl(c.id, "art"),
    portraitUrl: getCardImageUrl(c.id, "portrait"),
    eventSkills: c.eventSkills || [],
    hintSkills: c.hintSkills || [],
    eventDetails: c.eventDetails || [],
  };
}

function hydrateCharacterRecord(c: RawCharacterRecord): CharacterIndexEntry {
  return {
    id: c.id,
    charId: c.charId,
    variant: c.variant || String(c.id).slice(-2),
    nameEn: c.nameEn,
    nameJp: c.nameJp,
    titleEn: c.titleEn,
    titleJp: c.titleJp,
    rarity: c.rarity,
    release: c.release,
    aptitude: c.aptitude || [],
    baseStats: c.baseStats || [],
    uniqueSkillId: c.uniqueSkillId,
    innateSkills: c.innateSkills || [],
    awakeningSkills: c.awakeningSkills || [],
    eventSkills: c.eventSkills || [],
    growthRates: c.growthRates || [0, 0, 0, 0, 0],
    imgUrl: getCharacterImageUrl(c.charId, c.id),
  };
}

function hydrateSkillRecord(s: RawSkillRecord): SkillDetail {
  return {
    id: s.id,
    nameEn: s.nameEn,
    nameJp: s.nameJp,
    descEn: s.descEn || "",
    descJp: s.descJp,
    rarity: s.rarity || 1,
    activation: s.activation ?? undefined,
    iconId: s.iconId,
    tags: s.tags || [],
    conditionGroups: s.conditionGroups || [],
  };
}

function rebuildCharacterIndexes(): void {
  charactersById.clear();
  charactersByCharId.clear();
  characterVariantsByCharId.clear();
  for (const c of characters) {
    charactersById.set(c.id, c);
    // Match `new Map(characters.map((c) => [c.charId, c]))` semantics (or preserve first/latest consistently)
    charactersByCharId.set(c.charId, c);
    const list = characterVariantsByCharId.get(c.charId) ?? [];
    list.push(c);
    characterVariantsByCharId.set(c.charId, list);
  }
}

function rebuildSkillIndexes(successionEvo: SuccessionEvoEntry[]): void {
  skills.length = 0;
  skills.push(...skillsBase, ...skillsInherit);
  skillsById.clear();
  skillIconById.clear();
  for (const s of skills) {
    skillsById.set(s.id, s);
    skillIconById.set(s.id, s.iconId ?? null);
  }

  evolvedSkillsByCharacterCardId.clear();
  for (const skill of skillsBase) {
    if (skill.rarity !== 6) continue;
    const cardId = Math.trunc(skill.id / 1000);
    if (!charactersById.has(cardId)) continue;
    const list = evolvedSkillsByCharacterCardId.get(cardId) ?? [];
    list.push(skill);
    evolvedSkillsByCharacterCardId.set(cardId, list);
  }
  for (const list of evolvedSkillsByCharacterCardId.values()) {
    list.sort((a, b) => a.id - b.id);
  }

  successionEvolvedSkillByParentCardId.clear();
  for (const entry of successionEvo) {
    const skill = skillsById.get(entry.skillId);
    if (skill) {
      successionEvolvedSkillByParentCardId.set(entry.parentCardId, skill);
    }
  }
}

/** Hydrate all core datasets from a validated `core` shard. */
export function hydrateCoreShard(raw: CoreShardPayload): void {
  cards.length = 0;
  cards.push(...raw.cards.map(hydrateCardRecord));
  cardsById.clear();
  for (const c of cards) cardsById.set(c.id, c);

  replaceRecord(
    cardMetaMap,
    Object.fromEntries(
      cards.map((c) => [
        String(c.id),
        {
          hints: c.hintSkills,
          events: c.eventSkills,
          eventDetails: c.eventDetails,
          nameEn: c.nameEn,
          nameJp: c.nameJp,
          rarity: c.rarity,
          type: c.type,
          urlName: c.urlName ?? "",
        } satisfies CardMeta,
      ]),
    ),
  );

  characters.length = 0;
  characters.push(...raw.characters.map(hydrateCharacterRecord));
  rebuildCharacterIndexes();

  skillsBase.length = 0;
  skillsBase.push(...raw.skills.map(hydrateSkillRecord));
  skillsInherit.length = 0;
  skillsInherit.push(...raw.skillsInherit.map(hydrateSkillRecord));
  rebuildSkillIndexes(raw.successionEvo);

  // Reconstruct full SkillMeta entries from deduped skillMeta + skillsById
  const rebuiltSkillMeta: Record<string, SkillMeta> = {};
  for (const [idStr, m] of Object.entries(raw.skillMeta)) {
    const s = skillsById.get(Number(idStr));
    rebuiltSkillMeta[idStr] = {
      nameEn: m.nameEn ?? s?.nameEn ?? "",
      nameJp: m.nameJp ?? s?.nameJp ?? "",
      descEn: m.descEn ?? s?.descEn ?? "",
      rarity: m.rarity ?? s?.rarity ?? 1,
      styles: m.styles,
      distances: m.distances,
      surfaces: m.surfaces,
      isGeneric: m.isGeneric,
      conditions:
        m.conditions ??
        s?.conditionGroups?.map((g) => ({
          condition: g.condition ?? "",
          precondition: g.precondition ?? null,
          base_time: g.base_time ?? null,
          cd: g.cd ?? null,
          time_scale: g.time_scale ?? null,
          effects: g.effects,
        })),
    };
  }
  replaceRecord(skillMetaMap, rebuiltSkillMeta);

  replaceRecord(uniqueInheritMap, raw.uniqueInheritMap);
  replaceRecord(goldToWhiteMap, raw.goldToWhiteMap);
  replaceRecord(
    skillRatingBenchmarks as unknown as Record<string, unknown>,
    raw.skillRatingBenchmarks as unknown as Record<string, unknown>,
  );

  scenarioLinks.length = 0;
  scenarioLinks.push(...raw.scenarioLinks);

  g1Races.length = 0;
  g1Races.push(...raw.g1Races);

  // Reconstruct course.data duplicate fields so existing CourseRow consumers stay 100% compatible
  hydratedRacetracks = raw.racetracks.map((track) => ({
    ...track,
    courses: track.courses.map((course) => ({
      ...course,
      data: {
        ...course.data,
        corners: course.data?.corners ?? course.corners,
        straights: course.data?.straights ?? course.straights,
        slopes: course.data?.slopes ?? course.slopes,
        phases: course.data?.phases ?? course.phases,
        spurtStart: course.data?.spurtStart ?? course.spurtStart,
        positionKeepEnd: course.data?.positionKeepEnd ?? course.positionKeepEnd,
      },
    })),
  }));

  hydrationGeneration++;
}

export function hydrateParentingShard(raw: ParentingShardPayload): void {
  replaceRecord(affinityData.relationPoints as unknown as Record<string, number>, raw.affinityData.relationPoints);
  replaceRecord(affinityData.charaRelationTypes as unknown as Record<string, number[]>, raw.affinityData.charaRelationTypes);
  affinityData.g1Saddles.length = 0;
  affinityData.g1Saddles.push(...raw.affinityData.g1Saddles);
  replaceRecord(affinityData.winSaddleToRaceInstance as unknown as Record<string, number>, raw.affinityData.winSaddleToRaceInstance);
  replaceRecord(affinityData.factorNames as unknown as Record<string, string>, raw.affinityData.factorNames);
  replaceRecord(affinityData.saddleNames as unknown as Record<string, string>, raw.affinityData.saddleNames);

  replaceRecord(careersByCharId, raw.careersByCharId);

  g1Calendar.races.length = 0;
  g1Calendar.races.push(...raw.g1Calendar.races);
  replaceRecord(g1Calendar.objectivesByCharId, raw.g1Calendar.objectivesByCharId);

  replaceRecord(compactFactors, raw.compactFactors);

  successionFactors.factors.length = 0;
  successionFactors.factors.push(...raw.successionFactors.factors);
  successionFactors.aptitudeThresholds.length = 0;
  successionFactors.aptitudeThresholds.push(...raw.successionFactors.aptitudeThresholds);

  hydrationGeneration++;
}

export function hydrateVisualizerShard(raw: VisualizerShardPayload): void {
  hydratedCourseShapes = raw.courseShapes;
}

export function hydrateCollectionShard(raw: CollectionShardPayload): void {
  const rebuilt: Record<string, CharacterEvolutionDetail[]> = {};
  for (const [cardId, list] of Object.entries(raw.characterEvolutions)) {
    rebuilt[cardId] = list.map((e) => {
      const skill = skillsById.get(e.skillId);
      return {
        rank: e.rank,
        baseSkillId: e.baseSkillId,
        skillId: e.skillId,
        nameEn: e.nameEn ?? skill?.nameEn ?? `Skill ${e.skillId}`,
        nameJp: e.nameJp ?? skill?.nameJp ?? "",
        descEn: e.descEn ?? skill?.descEn ?? "",
        descJp: e.descJp ?? skill?.descJp ?? "",
        iconId: e.iconId !== undefined ? e.iconId : (skill?.iconId ?? null),
        ...(e.branchTag ? { branchTag: e.branchTag } : {}),
        ...(e.condition1 ? { condition1: e.condition1 } : {}),
      };
    });
  }
  hydratedCharacterEvolutions = rebuilt;
  hydratedCardEffects = raw.cardEffects;
  hydratedPvpRecommendations = raw.pvpRecommendations;
}

/**
 * Minimal slice passed over `postMessage` into `slot-recommendations.worker.ts`
 * so the worker never imports `registry.ts`, `fetch`, or static JSON.
 */
export interface ParentingWorkerDataSlice {
  characters: CharacterIndexEntry[];
  affinityData: AffinityDataPayload;
  careersByCharId: Record<string, CareerG1Race[]>;
  uniqueInheritMap: Record<string, number>;
  skills: SkillDetail[];
  successionFactors: SuccessionFactorsPayload;
  compactFactors: Record<string, CompactFactorEntry>;
  g1Calendar: G1CalendarData;
  cards: CardIndexEntry[];
  /** Evolved succession uniques by direct-parent card (their skills are in `skills`). */
  successionEvo: Array<{ parentCardId: number; skillId: number }>;
  /** Canonical skill-rating benchmarks, so the worker grades exactly like the main thread. */
  skillRatingBenchmarks: RatingBenchmarks;
}

export function hydrateWorkerDataSlice(slice: ParentingWorkerDataSlice): void {
  cards.length = 0;
  cards.push(...slice.cards);
  cardsById.clear();
  for (const c of cards) cardsById.set(c.id, c);

  characters.length = 0;
  characters.push(...slice.characters);
  rebuildCharacterIndexes();

  skillsBase.length = 0;
  skillsInherit.length = 0;
  skills.length = 0;
  skills.push(...slice.skills);
  skillsById.clear();
  skillIconById.clear();
  for (const s of skills) {
    skillsById.set(s.id, s);
    skillIconById.set(s.id, s.iconId ?? null);
  }

  replaceRecord(uniqueInheritMap, slice.uniqueInheritMap);
  successionEvolvedSkillByParentCardId.clear();
  for (const entry of slice.successionEvo) {
    const skill = skillsById.get(entry.skillId);
    if (skill) successionEvolvedSkillByParentCardId.set(entry.parentCardId, skill);
  }
  replaceRecord(
    skillRatingBenchmarks as unknown as Record<string, unknown>,
    slice.skillRatingBenchmarks as unknown as Record<string, unknown>,
  );
  replaceRecord(affinityData.relationPoints as unknown as Record<string, number>, slice.affinityData.relationPoints);
  replaceRecord(affinityData.charaRelationTypes as unknown as Record<string, number[]>, slice.affinityData.charaRelationTypes);
  affinityData.g1Saddles.length = 0;
  affinityData.g1Saddles.push(...slice.affinityData.g1Saddles);
  replaceRecord(affinityData.winSaddleToRaceInstance as unknown as Record<string, number>, slice.affinityData.winSaddleToRaceInstance);
  replaceRecord(affinityData.factorNames as unknown as Record<string, string>, slice.affinityData.factorNames);
  replaceRecord(affinityData.saddleNames as unknown as Record<string, string>, slice.affinityData.saddleNames);

  replaceRecord(careersByCharId, slice.careersByCharId);
  g1Calendar.races.length = 0;
  g1Calendar.races.push(...slice.g1Calendar.races);
  replaceRecord(g1Calendar.objectivesByCharId, slice.g1Calendar.objectivesByCharId);
  replaceRecord(compactFactors, slice.compactFactors);
  successionFactors.factors.length = 0;
  successionFactors.factors.push(...slice.successionFactors.factors);
  successionFactors.aptitudeThresholds.length = 0;
  successionFactors.aptitudeThresholds.push(...slice.successionFactors.aptitudeThresholds);

  hydrationGeneration++;
}

export function resetStoreState(): void {
  cards.length = 0;
  characters.length = 0;
  skillsBase.length = 0;
  skillsInherit.length = 0;
  skills.length = 0;
  cardsById.clear();
  charactersById.clear();
  skillsById.clear();
  skillIconById.clear();
  charactersByCharId.clear();
  characterVariantsByCharId.clear();
  evolvedSkillsByCharacterCardId.clear();
  successionEvolvedSkillByParentCardId.clear();
  hydratedRacetracks = null;
  hydratedCharacterEvolutions = undefined;
  hydratedCardEffects = undefined;
  hydratedPvpRecommendations = undefined;
  hydratedCourseShapes = undefined;
  hydrationGeneration++;
}

let syncTestHydrated = false;

export function isSyncTestHydrated(): boolean {
  return syncTestHydrated;
}

export function resetSyncTestHydrationFlag(): void {
  syncTestHydrated = false;
}

/**
 * Synchronous test hydration when running under `bun test` / Node test runners
 * (never executes in browser, SSR Workers, or Web Workers because `process.versions.bun`
 * and `process.getBuiltinModule("node:fs")` are absent there).
 */
export function tryHydrateStoreSyncForTests(): boolean {
  const isTestRuntime =
    typeof process !== "undefined" &&
    (Boolean(process.versions?.bun) || process.env?.NODE_ENV === "test");
  if (!isTestRuntime || typeof process.getBuiltinModule !== "function") return false;

  const fs = process.getBuiltinModule("node:fs") as
    | { existsSync(p: string): boolean; readFileSync(p: string, enc: "utf8"): string }
    | undefined;
  const path = process.getBuiltinModule("node:path") as
    | { join(...p: string[]): string; dirname(p: string): string }
    | undefined;
  if (!fs || !path) return false;

  let dir = typeof process.cwd === "function" ? process.cwd() : ".";
  let dataDir: string | null = null;
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, "public", "data");
    if (fs.existsSync(path.join(candidate, "manifest.json"))) {
      dataDir = candidate;
      break;
    }
    const nested = path.join(dir, "almond-eye-db-site", "public", "data");
    if (fs.existsSync(path.join(nested, "manifest.json"))) {
      dataDir = nested;
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  if (!dataDir) return false;

  const manifest = JSON.parse(fs.readFileSync(path.join(dataDir, "manifest.json"), "utf8")) as {
    shards?: Record<string, { file: string }>;
  };
  const coreFile = manifest.shards?.core?.file;
  const parentingFile = manifest.shards?.parenting?.file;
  if (coreFile && fs.existsSync(path.join(dataDir, coreFile))) {
    hydrateCoreShard(JSON.parse(fs.readFileSync(path.join(dataDir, coreFile), "utf8")) as CoreShardPayload);
  }
  if (parentingFile && fs.existsSync(path.join(dataDir, parentingFile))) {
    hydrateParentingShard(
      JSON.parse(fs.readFileSync(path.join(dataDir, parentingFile), "utf8")) as ParentingShardPayload,
    );
  }
  syncTestHydrated = Boolean(coreFile && parentingFile);
  return syncTestHydrated;
}

tryHydrateStoreSyncForTests();
