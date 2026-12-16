import fs from "node:fs";
import path from "node:path";
import {
  CollectionShardSchema,
  CoreShardSchema,
  DataManifestSchema,
  ParentingShardSchema,
  VisualizerShardSchema,
  type CollectionShard,
  type CoreShard,
  type ParentingShard,
  type VisualizerShard,
} from "../schemas.ts";
import type { DataManifest, PipelineContext, ShardName, StageResult } from "../types.ts";
import { readJsonFile, readJsonIfExists, sha256Short, writeJsonFile } from "../utils.ts";

const FALLBACK_SUCCESSION_EVO = [
  { parentCardId: 110902, baseSkillId: 911091, skillId: 92111091 },
  { parentCardId: 113501, baseSkillId: 901351, skillId: 91101351 },
  { parentCardId: 114101, baseSkillId: 901411, skillId: 91101411 },
];

export interface ForeignKeyIssue {
  dataset: string;
  key: string;
  message: string;
}

export interface BuildShardsResult {
  shards: {
    core: CoreShard;
    parenting: ParentingShard;
    visualizer: VisualizerShard;
    collection: CollectionShard;
  };
  fkErrors: ForeignKeyIssue[];
  fkWarnings: ForeignKeyIssue[];
  dedupStats: {
    skillMetaBytesSaved: number;
    racetracksBytesSaved: number;
    evolutionsBytesSaved: number;
  };
}

export function stripDuplicateCourseData(racetracks: Record<string, unknown>[]): {
  deduped: CoreShard["racetracks"];
  bytesSaved: number;
} {
  const beforeBytes = Buffer.byteLength(JSON.stringify(racetracks));
  const deduped = racetracks.map((track) => {
    const courses = Array.isArray(track.courses) ? track.courses : [];
    return {
      ...track,
      courses: courses.map((course: Record<string, unknown>) => {
        const rawData = (course.data && typeof course.data === "object" ? course.data : {}) as Record<string, unknown>;
        const {
          corners: _c,
          straights: _st,
          slopes: _sl,
          phases: _p,
          spurtStart: _sp,
          positionKeepEnd: _pk,
          ...restData
        } = rawData;
        return {
          ...course,
          data: restData,
        };
      }),
    };
  }) as CoreShard["racetracks"];
  const afterBytes = Buffer.byteLength(JSON.stringify(deduped));
  return { deduped, bytesSaved: Math.max(0, beforeBytes - afterBytes) };
}

export function stripDuplicateSkillMeta(skillMeta: Record<string, Record<string, unknown>>): {
  deduped: CoreShard["skillMeta"];
  bytesSaved: number;
} {
  const beforeBytes = Buffer.byteLength(JSON.stringify(skillMeta));
  const deduped: CoreShard["skillMeta"] = {};
  for (const [id, entry] of Object.entries(skillMeta)) {
    deduped[id] = {
      styles: Array.isArray(entry.styles) ? (entry.styles as number[]) : [],
      distances: Array.isArray(entry.distances) ? (entry.distances as number[]) : [],
      surfaces: Array.isArray(entry.surfaces) ? (entry.surfaces as number[]) : [],
      isGeneric: Boolean(entry.isGeneric),
    };
  }
  const afterBytes = Buffer.byteLength(JSON.stringify(deduped));
  return { deduped, bytesSaved: Math.max(0, beforeBytes - afterBytes) };
}

export function stripDuplicateEvolutions(
  evolutions: Record<string, Record<string, unknown>[]>,
  skillsById: Map<number, Record<string, unknown>>,
): {
  deduped: CollectionShard["characterEvolutions"];
  bytesSaved: number;
} {
  const beforeBytes = Buffer.byteLength(JSON.stringify(evolutions));
  const deduped: CollectionShard["characterEvolutions"] = {};
  for (const [cardId, list] of Object.entries(evolutions)) {
    deduped[cardId] = list.map((e) => {
      const skillId = Number(e.skillId);
      const skill = skillsById.get(skillId);
      const out: CollectionShard["characterEvolutions"][string][number] = {
        rank: Number(e.rank),
        baseSkillId: Number(e.baseSkillId),
        skillId,
      };
      if (typeof e.branchTag === "string" && e.branchTag) out.branchTag = e.branchTag;
      if (typeof e.condition1 === "string" && e.condition1) out.condition1 = e.condition1;
      // Only keep text/icon overrides when they differ from skills.json
      if (typeof e.nameEn === "string" && e.nameEn && e.nameEn !== skill?.nameEn) out.nameEn = e.nameEn;
      if (typeof e.nameJp === "string" && e.nameJp && e.nameJp !== skill?.nameJp) out.nameJp = e.nameJp;
      if (typeof e.descEn === "string" && e.descEn && e.descEn !== (skill?.descEn ?? "")) out.descEn = e.descEn;
      if (typeof e.descJp === "string" && e.descJp && e.descJp !== (skill?.descJp ?? "")) out.descJp = e.descJp;
      if (e.iconId !== undefined && e.iconId !== (skill?.iconId ?? null)) {
        out.iconId = e.iconId as number | null;
      }
      return out;
    });
  }
  const afterBytes = Buffer.byteLength(JSON.stringify(deduped));
  return { deduped, bytesSaved: Math.max(0, beforeBytes - afterBytes) };
}

export function buildAndValidateShards(generatedDir: string): BuildShardsResult {
  const load = <T>(file: string): T => readJsonFile<T>(path.join(generatedDir, file));

  const rawCards = load<CoreShard["cards"]>("cards.json");
  const rawCharacters = load<CoreShard["characters"]>("characters.json");
  const rawSkills = load<Record<string, unknown>[]>("skills.json");
  const rawSkillsInherit = load<CoreShard["skillsInherit"]>("skills-inherit.json");
  const rawSkillMeta = load<Record<string, Record<string, unknown>>>("skill-meta.json");
  const rawRacetracks = load<Record<string, unknown>[]>("racetracks.json");
  const rawUniqueInheritMap = load<CoreShard["uniqueInheritMap"]>("unique-inherit-map.json");
  const rawGoldToWhite = load<CoreShard["goldToWhiteMap"]>("gold-to-white.json");
  const rawSkillRatingBenchmarks = load<CoreShard["skillRatingBenchmarks"]>("skill-rating-benchmarks.json");
  const rawScenarioLinks = load<CoreShard["scenarioLinks"]>("scenario-links.json");
  const rawG1Races = load<CoreShard["g1Races"]>("g1-races.json");
  const rawSuccessionEvo =
    readJsonIfExists<CoreShard["successionEvo"]>(path.join(generatedDir, "succession-evo.json")) ??
    FALLBACK_SUCCESSION_EVO;

  const rawAffinity = load<ParentingShard["affinityData"]>("affinity.json");
  const rawCareers = load<ParentingShard["careersByCharId"]>("careers.json");
  const rawG1Calendar = load<ParentingShard["g1Calendar"]>("g1-calendar.json");
  const rawCompactFactors = load<ParentingShard["compactFactors"]>("factors-compact.json");
  const rawSuccessionFactors = load<ParentingShard["successionFactors"]>("succession-factors.json");

  const rawCourseShapes = load<VisualizerShard["courseShapes"]>("course-shapes.json");

  const rawCharacterEvolutions = load<Record<string, Record<string, unknown>[]>>("character-evolutions.json");
  const rawCardEffects = load<CollectionShard["cardEffects"]>("card-effects.json");
  const rawPvpRecommendations = load<CollectionShard["pvpRecommendations"]>("pvp-recommendations.json");

  const skillsById = new Map<number, Record<string, unknown>>(
    rawSkills.map((s) => [Number(s.id), s]),
  );

  const { deduped: skillMeta, bytesSaved: skillMetaBytesSaved } = stripDuplicateSkillMeta(rawSkillMeta);
  const { deduped: racetracks, bytesSaved: racetracksBytesSaved } = stripDuplicateCourseData(rawRacetracks);
  const { deduped: characterEvolutions, bytesSaved: evolutionsBytesSaved } = stripDuplicateEvolutions(
    rawCharacterEvolutions,
    skillsById,
  );

  // Validate all 4 shards with Zod
  const core = CoreShardSchema.parse({
    cards: rawCards,
    characters: rawCharacters,
    skills: rawSkills,
    skillsInherit: rawSkillsInherit,
    skillMeta,
    racetracks,
    uniqueInheritMap: rawUniqueInheritMap,
    goldToWhiteMap: rawGoldToWhite,
    skillRatingBenchmarks: rawSkillRatingBenchmarks,
    scenarioLinks: rawScenarioLinks,
    g1Races: rawG1Races,
    successionEvo: rawSuccessionEvo,
  });

  const parenting = ParentingShardSchema.parse({
    affinityData: rawAffinity,
    careersByCharId: rawCareers,
    g1Calendar: rawG1Calendar,
    compactFactors: rawCompactFactors,
    successionFactors: rawSuccessionFactors,
  });

  const visualizer = VisualizerShardSchema.parse({
    courseShapes: rawCourseShapes,
  });

  const collection = CollectionShardSchema.parse({
    characterEvolutions,
    cardEffects: rawCardEffects,
    pvpRecommendations: rawPvpRecommendations,
  });

  // FK integrity checks
  const fkErrors: ForeignKeyIssue[] = [];
  const fkWarnings: ForeignKeyIssue[] = [];

  const cardIds = new Set<number>();
  for (const card of core.cards) {
    if (cardIds.has(card.id)) {
      fkErrors.push({ dataset: "cards", key: String(card.id), message: "Duplicate card id" });
    }
    cardIds.add(card.id);
  }

  const charCardIds = new Set<number>();
  for (const ch of core.characters) {
    if (charCardIds.has(ch.id)) {
      fkErrors.push({ dataset: "characters", key: String(ch.id), message: "Duplicate character card id" });
    }
    charCardIds.add(ch.id);
  }

  const allSkillIds = new Set<number>([
    ...core.skills.map((s) => s.id),
    ...core.skillsInherit.map((s) => s.id),
  ]);

  const inheritSkillIds = new Set(core.skillsInherit.map((s) => s.id));
  const baseSkillIds = new Set(core.skills.map((s) => s.id));
  for (const id of inheritSkillIds) {
    if (baseSkillIds.has(id)) {
      fkErrors.push({
        dataset: "skillsInherit",
        key: String(id),
        message: "Skill id collides between skills and skillsInherit",
      });
    }
  }

  for (const ch of core.characters) {
    if (ch.uniqueSkillId != null && !allSkillIds.has(ch.uniqueSkillId)) {
      fkErrors.push({
        dataset: "characters",
        key: String(ch.id),
        message: `Missing uniqueSkillId ${ch.uniqueSkillId} in skills`,
      });
    }
  }

  for (const [goldId, mapped] of Object.entries(core.goldToWhiteMap)) {
    if (!baseSkillIds.has(mapped.whiteId)) {
      fkErrors.push({
        dataset: "goldToWhiteMap",
        key: goldId,
        message: `Missing whiteId ${mapped.whiteId} in skills`,
      });
    }
  }

  for (const [origId, inheritId] of Object.entries(core.uniqueInheritMap)) {
    if (!inheritSkillIds.has(inheritId)) {
      fkErrors.push({
        dataset: "uniqueInheritMap",
        key: origId,
        message: `Missing inheritId ${inheritId} in skillsInherit`,
      });
    }
  }

  for (const [cardId, evos] of Object.entries(collection.characterEvolutions)) {
    for (const evo of evos) {
      if (!baseSkillIds.has(evo.skillId)) {
        fkErrors.push({
          dataset: "characterEvolutions",
          key: `${cardId}:${evo.skillId}`,
          message: `Missing evolved skillId ${evo.skillId} in skills`,
        });
      }
    }
  }

  const courseIds = new Set(core.racetracks.flatMap((t) => t.courses.map((c) => c.id)));
  for (const race of core.g1Races) {
    if (!courseIds.has(race.courseId)) {
      fkErrors.push({
        dataset: "g1Races",
        key: String(race.id),
        message: `Missing courseId ${race.courseId} in racetracks`,
      });
    }
  }

  for (const evo of core.successionEvo) {
    if (!charCardIds.has(evo.parentCardId)) {
      fkWarnings.push({
        dataset: "successionEvo",
        key: String(evo.parentCardId),
        message: `Parent card ${evo.parentCardId} not in characters`,
      });
    }
    if (!allSkillIds.has(evo.skillId)) {
      fkErrors.push({
        dataset: "successionEvo",
        key: String(evo.skillId),
        message: `Succession evo skill ${evo.skillId} missing from skills`,
      });
    }
  }

  for (const link of core.scenarioLinks) {
    for (const pid of link.palCardIds) {
      if (!cardIds.has(pid)) {
        fkWarnings.push({
          dataset: "scenarioLinks",
          key: `${link.scenarioId}:${pid}`,
          message: `Pal card ${pid} missing from cards`,
        });
      }
    }
  }

  return {
    shards: { core, parenting, visualizer, collection },
    fkErrors,
    fkWarnings,
    dedupStats: {
      skillMetaBytesSaved,
      racetracksBytesSaved,
      evolutionsBytesSaved,
    },
  };
}

export async function runValidate(ctx: PipelineContext): Promise<{
  result: StageResult;
  validated: BuildShardsResult;
}> {
  const validated = buildAndValidateShards(ctx.generatedDir);
  if (validated.fkWarnings.length > 0) {
    console.warn(`[validate] ${validated.fkWarnings.length} FK warnings (first: ${validated.fkWarnings[0].dataset}:${validated.fkWarnings[0].key} — ${validated.fkWarnings[0].message})`);
  }
  if (validated.fkErrors.length > 0) {
    const sample = validated.fkErrors
      .slice(0, 10)
      .map((e) => `  - ${e.dataset}[${e.key}]: ${e.message}`)
      .join("\n");
    throw new Error(`Validation failed with ${validated.fkErrors.length} FK errors:\n${sample}`);
  }
  const savedKb = (
    (validated.dedupStats.skillMetaBytesSaved +
      validated.dedupStats.racetracksBytesSaved +
      validated.dedupStats.evolutionsBytesSaved) /
    1024
  ).toFixed(1);
  const summary =
    `Validated 4 shards (0 FK errors, ${validated.fkWarnings.length} warnings; deduplication saved ${savedKb} KB raw)`;
  console.log(summary);
  return {
    result: {
      stage: "validate",
      status: ctx.dryRun ? "dry-run" : "ok",
      summary,
      details: {
        fkErrors: validated.fkErrors.length,
        fkWarnings: validated.fkWarnings.length,
        dedupStats: validated.dedupStats,
      },
    },
    validated,
  };
}

export async function runShard(
  ctx: PipelineContext,
  preValidated?: BuildShardsResult,
): Promise<StageResult> {
  const validated = preValidated ?? (await runValidate(ctx)).validated;
  const { shards } = validated;

  const shardSpecs: Array<{ name: ShardName; payload: unknown; datasets: string[] }> = [
    {
      name: "core",
      payload: shards.core,
      datasets: [
        "cards",
        "characters",
        "skills",
        "skillsInherit",
        "skillMeta",
        "racetracks",
        "uniqueInheritMap",
        "goldToWhiteMap",
        "skillRatingBenchmarks",
        "scenarioLinks",
        "g1Races",
        "successionEvo",
      ],
    },
    {
      name: "parenting",
      payload: shards.parenting,
      datasets: ["affinityData", "careersByCharId", "g1Calendar", "compactFactors", "successionFactors"],
    },
    {
      name: "visualizer",
      payload: shards.visualizer,
      datasets: ["courseShapes"],
    },
    {
      name: "collection",
      payload: shards.collection,
      datasets: ["characterEvolutions", "cardEffects", "pvpRecommendations"],
    },
  ];

  const manifestShards = {} as DataManifest["shards"];
  const emittedFiles = new Set<string>();

  for (const spec of shardSpecs) {
    const serialized = JSON.stringify(spec.payload);
    const hash = sha256Short(serialized, 10);
    const file = `${spec.name}.${hash}.json`;
    const bytes = Buffer.byteLength(serialized, "utf8");
    emittedFiles.add(file);

    if (!ctx.dryRun) {
      fs.mkdirSync(ctx.publicDataDir, { recursive: true });
      fs.writeFileSync(path.join(ctx.publicDataDir, file), serialized, "utf8");
    }

    manifestShards[spec.name] = { file, hash, bytes, datasets: spec.datasets };
  }

  // Deterministic timestamp when hashes match existing manifest so re-running shard is diff-free
  const manifestPath = path.join(ctx.publicDataDir, "manifest.json");
  const prevManifest = readJsonIfExists<DataManifest>(manifestPath);
  const hashesUnchanged =
    prevManifest &&
    (["core", "parenting", "visualizer", "collection"] as const).every(
      (name) => prevManifest.shards?.[name]?.hash === manifestShards[name].hash,
    );

  const manifest: DataManifest = DataManifestSchema.parse({
    version: 2,
    generatedAt: hashesUnchanged ? prevManifest!.generatedAt : new Date().toISOString(),
    shards: manifestShards,
  });

  if (!ctx.dryRun) {
    // Clean up obsolete hashed shard files in public/data/
    for (const existing of fs.readdirSync(ctx.publicDataDir)) {
      if (
        /^(core|parenting|visualizer|collection)\.[a-f0-9]+\.json$/.test(existing) &&
        !emittedFiles.has(existing)
      ) {
        fs.unlinkSync(path.join(ctx.publicDataDir, existing));
      }
    }
    writeJsonFile(manifestPath, manifest, { pretty: true });
  }

  const sizeSummary = (["core", "parenting", "visualizer", "collection"] as const)
    .map((n) => `${n}=${(manifest.shards[n].bytes / 1024).toFixed(1)}KB (${manifest.shards[n].file})`)
    .join(", ");
  const summary = `Shards ${ctx.dryRun ? "(dry-run) " : ""}emitted → ${manifestPath}: ${sizeSummary}`;
  console.log(summary);

  return {
    stage: "shard",
    status: ctx.dryRun ? "dry-run" : "ok",
    summary,
    details: { manifest },
  };
}
