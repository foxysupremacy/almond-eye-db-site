import { z } from "zod";

// ---------------------------------------------------------------------------
// Core entity & auxiliary dataset schemas (Zod v4 compatible)
// ---------------------------------------------------------------------------

export const CardEventChoiceSchema = z.object({
  index: z.number().int(),
  textEn: z.string(),
  textJp: z.string(),
  skillIds: z.array(z.number().int()),
  statSummary: z.string().optional(),
});

export const CardEventDetailSchema = z.object({
  eventId: z.number().int(),
  nameEn: z.string(),
  nameJp: z.string(),
  eventType: z.enum(["chain", "random"]).optional(),
  chainStep: z.number().int().optional(),
  choices: z.array(CardEventChoiceSchema),
});

export const CardTypeSchema = z.enum([
  "speed",
  "stamina",
  "power",
  "guts",
  "intelligence",
  "wit",
  "friend",
  "group",
]);

export const CardIndexEntrySchema = z.object({
  id: z.number().int().positive(),
  nameJp: z.string(),
  nameEn: z.string(),
  charName: z.string().optional(),
  titleEn: z.string().optional(),
  titleJa: z.string().optional(),
  rarity: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  type: CardTypeSchema.nullable(),
  release: z.string().nullable().optional(),
  urlName: z.string().nullable().optional(),
  eventSkills: z.array(z.number().int()).default([]),
  hintSkills: z.array(z.number().int()).default([]),
  eventDetails: z.array(CardEventDetailSchema).optional(),
});

export const CharacterIndexEntrySchema = z.object({
  id: z.number().int().positive(),
  charId: z.number().int().positive(),
  variant: z.string().min(1).optional(),
  nameEn: z.string(),
  nameJp: z.string(),
  titleEn: z.string(),
  titleJp: z.string(),
  rarity: z.number().int().min(1).max(5),
  release: z.string().nullable().optional(),
  aptitude: z.array(z.string()).default([]),
  baseStats: z.array(z.number()).default([]),
  uniqueSkillId: z.number().int().nullable().optional(),
  innateSkills: z.array(z.number().int()).optional(),
  awakeningSkills: z.array(z.number().int()).optional(),
  eventSkills: z.array(z.number().int()).optional(),
  growthRates: z.array(z.number()).optional(),
});

export const RawSkillEffectSchema = z.object({
  type: z.number().optional(),
  value: z.number().optional(),
  target: z.number().optional(),
  target_details: z.number().optional(),
  value_scale: z.number().optional(),
  additional_activation: z.number().optional(),
});

export const SkillConditionGroupSchema = z.object({
  condition: z.string().nullable(),
  precondition: z.string().nullable().optional(),
  base_time: z.number().nullable().optional(),
  cd: z.number().nullable().optional(),
  time_scale: z.number().nullable().optional(),
  effects: z.array(RawSkillEffectSchema),
});

export const SkillRecordSchema = z.object({
  id: z.number().int().positive(),
  nameEn: z.string(),
  nameJp: z.string(),
  descEn: z.string().optional().default(""),
  descJp: z.string().optional(),
  rarity: z.number().int().optional(),
  activation: z.number().nullable().optional(),
  iconId: z.number().int().nullable().optional(),
  tags: z.array(z.string()).optional(),
  conditionGroups: z.array(SkillConditionGroupSchema).default([]),
});

export const DedupSkillMetaSchema = z.object({
  styles: z.array(z.number().int()),
  distances: z.array(z.number().int()),
  surfaces: z.array(z.number().int()),
  isGeneric: z.boolean(),
});

export const SkillMetaRecordSchema = DedupSkillMetaSchema.extend({
  nameEn: z.string().optional(),
  nameJp: z.string().optional(),
  descEn: z.string().optional(),
  rarity: z.number().int().optional(),
  conditions: z.array(z.unknown()).optional(),
});

export const CourseRangeSchema = z.object({
  start: z.number(),
  end: z.number(),
});

export const CourseRowSchema = z.object({
  id: z.number().int().positive(),
  trackId: z.number().int().positive(),
  distance: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  inout: z.number(),
  length: z.number().positive(),
  terrain: z.union([z.literal(1), z.literal(2)]),
  turn: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  corners: z.array(CourseRangeSchema.extend({ number: z.number().optional() })).optional(),
  straights: z.array(CourseRangeSchema.extend({ frontType: z.number() })).optional(),
  slopes: z.array(CourseRangeSchema.extend({ slope: z.number() })).optional(),
  phases: z.array(CourseRangeSchema.extend({ id: z.number() })).optional(),
  spurtStart: z
    .object({
      meters: z.number().optional(),
      lap: z.number().optional(),
      location: z.array(z.string()).optional(),
    })
    .optional(),
  positionKeepEnd: z.number().optional(),
  tightTrack: z.union([z.literal(0), z.literal(1)]).optional(),
  runUp: z.number().optional(),
  data: z.record(z.string(), z.unknown()).optional().default({}),
});

export const RacetrackDetailSchema = z.object({
  id: z.number().int().positive(),
  nameJa: z.string(),
  nameEn: z.string(),
  courseCount: z.number().int().nonnegative(),
  courses: z.array(CourseRowSchema),
});

export const MappedGoldSkillSchema = z.object({
  whiteId: z.number().int().positive(),
  whiteNameEn: z.string(),
  whiteNameJp: z.string(),
  goldNameEn: z.string(),
  goldNameJp: z.string(),
});

export const ScenarioLinkEntrySchema = z.object({
  scenarioId: z.number().int(),
  nameJp: z.string(),
  linkedCharaIds: z.array(z.number().int()),
  palCardIds: z.array(z.number().int()),
  linkedCardIds: z.array(z.number().int()),
});

export const G1RaceEntrySchema = z.object({
  id: z.number().int().positive(),
  raceId: z.number().int().positive(),
  nameEn: z.string(),
  nameJa: z.string(),
  trackId: z.number().int().positive(),
  courseId: z.number().int().positive(),
  distance: z.number().positive(),
  terrain: z.number().int(),
  season: z.number().int(),
  time: z.number().int(),
});

export const SuccessionEvoEntrySchema = z.object({
  parentCardId: z.number().int().positive(),
  baseSkillId: z.number().int().positive(),
  skillId: z.number().int().positive(),
  startDate: z.number().int().optional(),
});

export const AffinityDataSchema = z.object({
  relationPoints: z.record(z.string(), z.number()),
  charaRelationTypes: z.record(z.string(), z.array(z.number().int())),
  g1Saddles: z.array(z.number().int()),
  winSaddleToRaceInstance: z.record(z.string(), z.number().int()),
  factorNames: z.record(z.string(), z.string()),
  saddleNames: z.record(z.string(), z.string()),
});

export const CareerG1RaceSchema = z.object({
  saddleId: z.number().int().optional(),
  raceId: z.number().int(),
  nameEn: z.string(),
  grade: z.number().int(),
  trackId: z.number().int(),
  distance: z.number(),
  terrain: z.number(),
  mustWin: z.boolean(),
});

export const G1CalendarSchema = z.object({
  races: z.array(z.record(z.string(), z.unknown())),
  objectivesByCharId: z.record(
    z.string(),
    z.array(z.object({ turn: z.number().int(), programIds: z.array(z.number().int()) })),
  ),
});

export const CompactFactorEntrySchema = z.object({
  nameEn: z.string(),
  nameJa: z.string(),
  color: z.enum(["blue", "pink", "green", "white"]),
  category: z.enum(["blue", "pink", "green", "race", "scenario", "skill", "other"]),
  skillIds: z.array(z.number().int()).optional(),
  statType: z.number().int().optional(),
});

export const SuccessionFactorsSchema = z.object({
  factors: z.array(
    z.object({
      factorId: z.number().int(),
      factorGroupId: z.number().int(),
      factorType: z.number().int(),
      rarity: z.number().int(),
      nameEn: z.string(),
      nameJa: z.string(),
      targetTypes: z.array(z.number().int()),
    }),
  ),
  aptitudeThresholds: z.array(
    z.object({
      factorType: z.number().int(),
      minStars: z.number().int(),
      maxStars: z.number().int(),
      addRank: z.number().int(),
    }),
  ),
});

export const CourseShapeSchema = z.object({
  distance: z.number(),
  baseRatio: z.number(),
  points: z.array(z.tuple([z.number(), z.number()])),
});

export const DedupCharacterEvolutionSchema = z.object({
  rank: z.number().int(),
  baseSkillId: z.number().int(),
  skillId: z.number().int().positive(),
  branchTag: z.string().optional(),
  condition1: z.string().optional(),
  // Optional overrides only emitted when different from skills.json
  nameEn: z.string().optional(),
  nameJp: z.string().optional(),
  descEn: z.string().optional(),
  descJp: z.string().optional(),
  iconId: z.number().int().nullable().optional(),
});

export const SupportCardEffectsBlobSchema = z.object({
  cardId: z.number().int().positive(),
  rarity: z.number().int(),
  effects: z.array(
    z.object({
      type: z.number().int(),
      nameEn: z.string(),
      nameJp: z.string(),
      values: z.array(z.number()),
    }),
  ),
  uniqueEffect: z
    .object({
      lv: z.number().int(),
      textEn: z.string(),
      textJp: z.string(),
      effects: z.array(
        z.object({
          type: z.number().int(),
          nameEn: z.string(),
          nameJp: z.string(),
          value: z.number(),
        }),
      ),
    })
    .optional(),
});

export const PvpRecommendationsSchema = z.object({
  version: z.literal(1),
  raceFitAssistance: z.array(z.record(z.string(), z.unknown())),
  recommendedScenarioSupportCards: z.array(z.record(z.string(), z.unknown())),
});

export const RatingBenchmarksSchema = z.record(z.string(), z.unknown());

// ---------------------------------------------------------------------------
// Shard payloads & manifest schemas
// ---------------------------------------------------------------------------

export const CoreShardSchema = z.object({
  cards: z.array(CardIndexEntrySchema),
  characters: z.array(CharacterIndexEntrySchema),
  skills: z.array(SkillRecordSchema),
  skillsInherit: z.array(SkillRecordSchema),
  skillMeta: z.record(z.string(), DedupSkillMetaSchema),
  racetracks: z.array(RacetrackDetailSchema),
  uniqueInheritMap: z.record(z.string(), z.number().int()),
  goldToWhiteMap: z.record(z.string(), MappedGoldSkillSchema),
  skillRatingBenchmarks: RatingBenchmarksSchema,
  scenarioLinks: z.array(ScenarioLinkEntrySchema),
  g1Races: z.array(G1RaceEntrySchema),
  successionEvo: z.array(SuccessionEvoEntrySchema),
});

export const ParentingShardSchema = z.object({
  affinityData: AffinityDataSchema,
  careersByCharId: z.record(z.string(), z.array(CareerG1RaceSchema)),
  g1Calendar: G1CalendarSchema,
  compactFactors: z.record(z.string(), CompactFactorEntrySchema),
  successionFactors: SuccessionFactorsSchema,
});

export const VisualizerShardSchema = z.object({
  courseShapes: z.record(z.string(), CourseShapeSchema),
});

export const CollectionShardSchema = z.object({
  characterEvolutions: z.record(z.string(), z.array(DedupCharacterEvolutionSchema)),
  cardEffects: z.record(z.string(), SupportCardEffectsBlobSchema),
  pvpRecommendations: PvpRecommendationsSchema,
});

export const ShardManifestEntrySchema = z.object({
  file: z.string().min(1),
  hash: z.string().min(6),
  bytes: z.number().int().positive(),
  datasets: z.array(z.string()),
});

export const DataManifestSchema = z.object({
  version: z.literal(2),
  generatedAt: z.string(),
  shards: z.object({
    core: ShardManifestEntrySchema,
    parenting: ShardManifestEntrySchema,
    visualizer: ShardManifestEntrySchema,
    collection: ShardManifestEntrySchema,
  }),
});

export type CoreShard = z.infer<typeof CoreShardSchema>;
export type ParentingShard = z.infer<typeof ParentingShardSchema>;
export type VisualizerShard = z.infer<typeof VisualizerShardSchema>;
export type CollectionShard = z.infer<typeof CollectionShardSchema>;
