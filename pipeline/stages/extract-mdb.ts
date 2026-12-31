import fs from "node:fs";
import path from "node:path";
import { Database } from "bun:sqlite";
import { mdbActivation, mdbConditionGroups, readInheritRows, type MdbLike, type MdbRow } from "../../scripts/inherit-skill-triggers.ts";
import type { PipelineContext, StageResult } from "../types.ts";
import { hasHangulChars, hasJapaneseChars, readJsonFile, readJsonIfExists, writeJsonFile } from "../utils.ts";
import { loadHachimiTextData } from "./fetch-translations.ts";

type Row = Record<string, unknown>;

const GRADES = "XGFEDCBA";
const N_ABILITIES = 3;
const MAX_LEVEL = 6;

const BC_NAMES_EN: Record<string, string> = {
  "BCターフスプリント": "BC Turf Sprint",
  "BCマイル": "BC Mile",
  "BCフィリー＆メアターフ": "BC Filly & Mare Turf",
  "BCターフ": "BC Turf",
  "BCスプリント": "BC Sprint",
  "BCフィリー&メアスプリント": "BC Filly & Mare Sprint",
  "BCダートマイル": "BC Dirt Mile",
  "BCディスタフ": "BC Distaff",
  "BCクラシック": "BC Classic",
};

const CARD_TYPE_BY_COMMAND: Record<number, string> = {
  101: "speed",
  105: "stamina",
  102: "power",
  103: "guts",
  106: "intelligence",
};

const SKILL_TAG_BY_MDB_TAG: Record<string, string> = {
  "101": "run",
  "102": "ldr",
  "103": "btw",
  "104": "cha",
  "201": "sho",
  "202": "mil",
  "203": "med",
  "204": "lng",
  "501": "tur",
  "502": "dir",
};

function supportCardType(row: Row): string | null {
  if (Number(row.support_card_type) === 2) return "friend";
  if (Number(row.support_card_type) === 3) return "group";
  return CARD_TYPE_BY_COMMAND[Number(row.command_id)] ?? null;
}

const stripTitleBrackets = (s: string) => s.replace(/^\s*\[|\]\s*$/g, "").trim();

/** English names already on the site, by character, so a new card or outfit of a known character has one. */
function knownCharacterNames(characters: Row[]): Map<number, string> {
  const names = new Map<number, string>();
  for (const c of characters) {
    const name = String(c.nameEn ?? "").trim();
    if (name && !hasJapaneseChars(name) && !names.has(Number(c.charId))) names.set(Number(c.charId), name);
  }
  return names;
}

function openMdbReadOnly(mdbPath: string): Database {
  if (!mdbPath) {
    throw new Error(
      "UMAMUSUME_MDB_PATH is not set.\n" +
        "Set UMAMUSUME_MDB_PATH in .env or the environment to extract from master.mdb,\n" +
        "or run `bun run pipeline --stage=validate,shard` to validate and shard existing lib/data/generated/*.json.",
    );
  }
  if (!fs.existsSync(mdbPath)) {
    throw new Error(
      `master.mdb not found at ${mdbPath} (from UMAMUSUME_MDB_PATH).\n` +
        "Verify the path in .env or run `bun run pipeline --stage=validate,shard` without master.mdb.",
    );
  }
  return new Database(mdbPath, { readonly: true });
}

function textByCategory(db: Database, category: number): Map<number, string> {
  const map = new Map<number, string>();
  const rows = db.query('SELECT "index", text FROM text_data WHERE category = ?').all(category) as {
    index: number;
    text: string | null;
  }[];
  for (const r of rows) {
    if (r.text) map.set(Number(r.index), String(r.text));
  }
  return map;
}

function textSingle(db: Database, category: number, index: number): string {
  const row = db.query('SELECT text FROM text_data WHERE category = ? AND "index" = ?').get(category, index) as
    | { text?: string | null }
    | null;
  return String(row?.text ?? "").trim();
}

function jstDate(startDate: number): string | null {
  if (!startDate || startDate <= 0) return null;
  return new Date((startDate + 9 * 3600) * 1000).toISOString().slice(0, 10);
}

function sameSet(a: unknown, b: number[]): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false;
  return [...a].map(Number).sort((x, y) => x - y).join(",") === [...b].sort((x, y) => x - y).join(",");
}

function sameArray(a: unknown, b: unknown[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);
}

function detectEvolBranchTag(condStr: string): string | undefined {
  if (condStr.includes("distance_type==1")) return "Short";
  if (condStr.includes("distance_type==2")) return "Mile";
  if (condStr.includes("distance_type==3")) return "Medium";
  if (condStr.includes("distance_type==4")) return "Long";
  if (condStr.includes("ground_type==1")) return "Turf";
  if (condStr.includes("ground_type==2")) return "Dirt";
  if (condStr.includes("running_style==1")) return "Runner";
  if (condStr.includes("running_style==2")) return "Leader";
  if (condStr.includes("running_style==3")) return "Betweener";
  if (condStr.includes("running_style==4")) return "Chaser";
  return undefined;
}

function iconFromAbility(abilityType: number | null, rarity: number, value: number, target: number): number {
  const suffix = rarity === 1 ? 1 : rarity === 2 ? 2 : rarity === 6 ? 6 : 3;
  const debuff = value < 0 || [2, 3, 4, 5, 6, 7, 8, 9, 10].includes(target);
  if (debuff) {
    if ([21, 22, 27].includes(abilityType ?? -1)) return 30010 + suffix;
    if (abilityType === 9) return 30050 + suffix;
    if (abilityType === 31) return 30040 + suffix;
    return 30010 + suffix;
  }
  if ([21, 22, 27].includes(abilityType ?? -1)) return 20010 + suffix;
  if (abilityType === 9) return 20020 + suffix;
  if (abilityType === 31) return 20040 + suffix;
  if (abilityType === 28) return 20050 + suffix;
  if (abilityType === 1) return 10010 + (suffix === 1 ? 4 : suffix);
  if (abilityType === 2) return 10020 + suffix;
  if (abilityType === 3) return 10030 + suffix;
  if (abilityType === 4) return 10040 + suffix;
  if (abilityType === 5) return 10050 + suffix;
  return 20010 + suffix;
}

function resolveSkillIconId(row: Row, parentIconId?: number | null): number {
  if (row.icon_id && Number(row.icon_id) !== 0) return Number(row.icon_id);
  if (parentIconId && Number(parentIconId) !== 0) return Number(parentIconId);
  return iconFromAbility(
    row.ability_type_1_1 == null ? null : Number(row.ability_type_1_1),
    Number(row.rarity || 1),
    Number(row.float_ability_value_1_1 ?? 0),
    Number(row.target_type_1_1 ?? 1),
  );
}

function buildConditionGroups(row: Row) {
  const groups: Row[] = [];
  for (const d of [1, 2]) {
    const cond = row[`condition_${d}`];
    const baseTime = row[`float_ability_time_${d}`];
    if (!cond || baseTime == null) continue;
    const effects: Row[] = [];
    for (let a = 1; a <= N_ABILITIES; a++) {
      const type = Number(row[`ability_type_${d}_${a}`] ?? 0);
      if (!type) continue;
      const effect: Row = { type, value: Number(row[`float_ability_value_${d}_${a}`] ?? 0) };
      const target = Number(row[`target_type_${d}_${a}`] ?? 1);
      if (target !== 0 && target !== 1) effect.target = target;
      effects.push(effect);
    }
    if (!effects.length) continue;
    groups.push({
      condition: String(cond),
      precondition: row[`precondition_${d}`] ? String(row[`precondition_${d}`]) : null,
      base_time: Number(baseTime),
      effects,
    });
  }
  return groups;
}

function extractScenarioLinks(db: Database, ctx: PipelineContext): number {
  const rows = db
    .query(
      `SELECT s.id AS scenarioId,
              (SELECT text FROM text_data WHERE category = 119 AND "index" = s.id) AS nameJp,
              sc.chara_id AS charaId
       FROM single_mode_scenario s
       JOIN single_mode_special_chara sc ON sc.scenario_id = s.id
       ORDER BY s.id, sc.id`,
    )
    .all() as { scenarioId: number; nameJp: string | null; charaId: number }[];
  const cardRows = db
    .query("SELECT id, chara_id, support_card_type FROM support_card_data ORDER BY id")
    .all() as { id: number; chara_id: number; support_card_type: number }[];

  const cardsByChara = new Map<number, { id: number; type: number }[]>();
  for (const c of cardRows) {
    const list = cardsByChara.get(Number(c.chara_id)) ?? [];
    list.push({ id: Number(c.id), type: Number(c.support_card_type) });
    cardsByChara.set(Number(c.chara_id), list);
  }

  const byScenario = new Map<
    number,
    {
      scenarioId: number;
      nameJp: string;
      linkedCharaIds: number[];
      palCardIds: number[];
      linkedCardIds: number[];
    }
  >();

  for (const r of rows) {
    const scenarioId = Number(r.scenarioId);
    let entry = byScenario.get(scenarioId);
    if (!entry) {
      entry = {
        scenarioId,
        nameJp: (r.nameJp ?? "").replace(/\\n/g, " "),
        linkedCharaIds: [],
        palCardIds: [],
        linkedCardIds: [],
      };
      byScenario.set(scenarioId, entry);
    }
    const charaId = Number(r.charaId);
    if (entry.linkedCharaIds.includes(charaId)) continue;
    entry.linkedCharaIds.push(charaId);
    for (const card of cardsByChara.get(charaId) ?? []) {
      (card.type === 2 || card.type === 3 ? entry.palCardIds : entry.linkedCardIds).push(card.id);
    }
  }

  const entries = [...byScenario.values()].sort((a, b) => a.scenarioId - b.scenarioId);
  for (const e of entries) {
    e.palCardIds.sort((a, b) => a - b);
    e.linkedCardIds.sort((a, b) => a - b);
  }
  writeJsonFile(path.join(ctx.generatedDir, "scenario-links.json"), entries, { dryRun: ctx.dryRun });
  return entries.length;
}

function extractAffinityAndCareers(db: Database, ctx: PipelineContext) {
  const factorRows = db
    .query(
      "SELECT factor_id, factor_group_id, rarity, factor_type FROM succession_factor WHERE factor_type IN (2, 8, 10, 11) ORDER BY factor_type, factor_id",
    )
    .all() as Record<string, number>[];

  const effectTargets = new Map<number, number[]>();
  for (const row of db
    .query("SELECT factor_group_id, target_type FROM succession_factor_effect ORDER BY factor_group_id, target_type")
    .all() as Record<string, number>[]) {
    const list = effectTargets.get(Number(row.factor_group_id)) ?? [];
    const target = Number(row.target_type);
    if (!list.includes(target)) list.push(target);
    effectTargets.set(Number(row.factor_group_id), list);
  }

  const geneNames: Record<number, { en: string; ja: string }> = {
    50001: { en: "Turf", ja: "芝" },
    50002: { en: "Dirt", ja: "ダート" },
    50003: { en: "Sprint", ja: "短距離" },
    50004: { en: "Mile", ja: "マイル" },
    50005: { en: "Medium", ja: "中距離" },
    50006: { en: "Long", ja: "長距離" },
    50007: { en: "Front Runner", ja: "逃げ" },
    50008: { en: "Pace Chaser", ja: "先行" },
    50009: { en: "Late Surger", ja: "差し" },
    50010: { en: "End Closer", ja: "追込" },
  };
  const aptitudeNames: Record<number, { en: string; ja: string }> = {
    11: { en: "Turf Aptitude", ja: "芝適性" },
    12: { en: "Dirt Aptitude", ja: "ダート適性" },
    21: { en: "Sprint Aptitude", ja: "短距離適性" },
    22: { en: "Mile Aptitude", ja: "マイル適性" },
    23: { en: "Medium Aptitude", ja: "中距離適性" },
    24: { en: "Long Aptitude", ja: "長距離適性" },
    31: { en: "Front Runner Aptitude", ja: "逃げ適性" },
    32: { en: "Pace Chaser Aptitude", ja: "先行適性" },
    33: { en: "Late Surger Aptitude", ja: "差し適性" },
    34: { en: "End Closer Aptitude", ja: "追込適性" },
  };

  const successionFactors = factorRows.map((row) => {
    const factorGroupId = Number(row.factor_group_id);
    const factorType = Number(row.factor_type);
    const name = factorType === 2 ? aptitudeNames[factorGroupId] : geneNames[factorGroupId];
    return {
      factorId: Number(row.factor_id),
      factorGroupId,
      factorType,
      rarity: Number(row.rarity),
      nameEn: name?.en ?? `Factor ${factorGroupId}`,
      nameJa: name?.ja ?? `因子 ${factorGroupId}`,
      targetTypes: effectTargets.get(factorGroupId) ?? [],
    };
  });

  const aptitudeThresholds = (
    db
      .query("SELECT factor_type, value_1, value_2, add_point FROM succession_initial_factor WHERE factor_type = 2 ORDER BY value_1")
      .all() as Record<string, number>[]
  ).map((row) => ({
    factorType: Number(row.factor_type),
    minStars: Number(row.value_1),
    maxStars: Number(row.value_2),
    addRank: Number(row.add_point),
  }));

  writeJsonFile(
    path.join(ctx.generatedDir, "succession-factors.json"),
    { factors: successionFactors, aptitudeThresholds },
    { dryRun: ctx.dryRun },
  );

  const relationPoints: Record<number, number> = {};
  for (const r of db.query("SELECT relation_type, relation_point FROM succession_relation").all() as Row[]) {
    relationPoints[Number(r.relation_type)] = Number(r.relation_point);
  }

  const charaRelationTypes: Record<number, number[]> = {};
  for (const m of db.query("SELECT chara_id, relation_type FROM succession_relation_member").all() as Row[]) {
    const charaId = Number(m.chara_id);
    const relationType = Number(m.relation_type);
    const list = charaRelationTypes[charaId] ?? (charaRelationTypes[charaId] = []);
    if (!list.includes(relationType)) list.push(relationType);
  }

  const g1Saddles: number[] = [];
  const winSaddleToRaceInstance: Record<number, number> = {};
  const saddleCols = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `race_instance_id_${n}`).join(", ");
  for (const s of db.query(`SELECT id, ${saddleCols} FROM single_mode_wins_saddle`).all() as Record<string, number>[]) {
    const saddleId = Number(s.id);
    const instanceIds = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((n) => Number(s[`race_instance_id_${n}`]))
      .filter((v) => v > 0);
    if (instanceIds.length === 1 && instanceIds[0] >= 100000 && instanceIds[0] < 200000) {
      g1Saddles.push(saddleId);
    }
    for (const instanceId of instanceIds) {
      if (winSaddleToRaceInstance[saddleId] == null) {
        winSaddleToRaceInstance[saddleId] = instanceId;
      }
    }
  }

  const factorNames: Record<number, string> = Object.fromEntries(textByCategory(db, 147));
  const saddleNames: Record<number, string> = Object.fromEntries(textByCategory(db, 111));
  const raceNameByInstanceId = textByCategory(db, 28);

  const gtFactorsPath = path.join(ctx.sourceDir, "gametora", "factors.json");
  const gtFactors = readJsonIfExists<{ blue?: { id: string; name_en?: string; name_ja?: string }[]; other?: { id: string; name_en?: string; name_ja?: string }[] }>(gtFactorsPath);
  if (gtFactors) {
    for (const factor of [...(gtFactors.blue ?? []), ...(gtFactors.other ?? [])]) {
      const id = Number(factor.id);
      if (!Number.isFinite(id) || factorNames[id]) continue;
      const name = factor.name_en || factor.name_ja;
      if (name) factorNames[id] = name;
    }
  }

  const courses = new Map<number, { race_track_id: number; distance: number; ground: number }>();
  for (const c of db.query("SELECT id, race_track_id, distance, ground FROM race_course_set").all() as Row[]) {
    courses.set(Number(c.id), {
      race_track_id: Number(c.race_track_id),
      distance: Number(c.distance),
      ground: Number(c.ground),
    });
  }

  interface ProgramRace {
    raceInstanceId: number;
    reserveProgramId: number;
    raceId: number | null;
    grade: number | null;
    courseSet: number | null;
  }
  const programRace = new Map<number, ProgramRace>();
  for (const p of db
    .query(
      `SELECT p.id, p.race_instance_id, p.reserve_program_id, ri.race_id, r.grade, r.course_set
       FROM single_mode_program p
       LEFT JOIN race_instance ri ON ri.id = p.race_instance_id
       LEFT JOIN race r ON r.id = ri.race_id`,
    )
    .all() as Row[]) {
    programRace.set(Number(p.id), {
      raceInstanceId: Number(p.race_instance_id),
      reserveProgramId: Number(p.reserve_program_id),
      raceId: p.race_id == null ? null : Number(p.race_id),
      grade: p.grade == null ? null : Number(p.grade),
      courseSet: p.course_set == null ? null : Number(p.course_set),
    });
  }

  const raceGroupMembers = new Map<number, number[]>();
  for (const g of db
    .query(
      `SELECT race_group_id, race_program_id FROM single_mode_race_group
       WHERE race_group_id IN (
         SELECT race_group_id FROM single_mode_race_group GROUP BY race_group_id HAVING COUNT(*) <= 8
       )`,
    )
    .all() as Row[]) {
    const groupId = Number(g.race_group_id);
    const list = raceGroupMembers.get(groupId) ?? [];
    list.push(Number(g.race_program_id));
    raceGroupMembers.set(groupId, list);
  }

  const saddleByRaceId = new Map<number, number>();
  for (const [saddleStr, instance] of Object.entries(winSaddleToRaceInstance)) {
    const raceId = Math.floor(instance / 100);
    const saddleId = Number(saddleStr);
    const prev = saddleByRaceId.get(raceId);
    if (prev === undefined || saddleId < prev) saddleByRaceId.set(raceId, saddleId);
  }

  const careers: Record<string, Record<string, unknown>[]> = {};
  const emitG1 = (charaId: number, placeReq: number, program: ProgramRace, raceName: string | null) => {
    if (program.grade !== 100 || program.raceId == null) return;
    const raceId = program.raceId;
    const races = careers[String(charaId)] ?? (careers[String(charaId)] = []);
    const existing = races.find((r) => r.raceId === raceId);
    if (existing) {
      if (placeReq === 1) existing.mustWin = true;
      return;
    }
    const course = program.courseSet != null ? courses.get(program.courseSet) : undefined;
    races.push({
      saddleId: saddleByRaceId.get(raceId),
      raceId,
      nameEn: raceName || `Race ${raceId}`,
      grade: 100,
      trackId: course?.race_track_id ?? 0,
      distance: course?.distance ?? 0,
      terrain: course?.ground ?? 0,
      mustWin: placeReq === 1,
    });
  };

  for (const obj of db
    .query(
      `SELECT rt.chara_id, rr.condition_value_1, rr.condition_id
       FROM single_mode_route rt
       JOIN single_mode_route_race rr ON rr.race_set_id = rt.race_set_id
       WHERE rt.chara_id > 0`,
    )
    .all() as { chara_id: number; condition_value_1: number; condition_id: number }[]) {
    const conditionId = Number(obj.condition_id);
    const programIds = programRace.has(conditionId)
      ? [conditionId]
      : (raceGroupMembers.get(conditionId) ?? []);
    for (const programId of programIds) {
      const program = programRace.get(programId);
      if (!program) continue;
      const raceName = raceNameByInstanceId.get(program.raceInstanceId) ?? null;
      emitG1(Number(obj.chara_id), Number(obj.condition_value_1), program, raceName);
      if (program.reserveProgramId > 0) {
        const reserve = programRace.get(program.reserveProgramId);
        if (reserve) emitG1(Number(obj.chara_id), Number(obj.condition_value_1), reserve, null);
      }
    }
  }

  writeJsonFile(path.join(ctx.generatedDir, "careers.json"), careers, { dryRun: ctx.dryRun });
  writeJsonFile(
    path.join(ctx.generatedDir, "affinity.json"),
    {
      relationPoints,
      charaRelationTypes,
      g1Saddles,
      winSaddleToRaceInstance,
      factorNames,
      saddleNames,
    },
    { dryRun: ctx.dryRun },
  );

  return { careers };
}

export function extractCardsIndex(db: Database, ctx: PipelineContext, hachimiCards: Record<string, string>) {
  const cardFullJp = textByCategory(db, 75);
  const cardVariant = textByCategory(db, 76);
  const cardCharJp = textByCategory(db, 77);
  const stripVariant = (s: string) => s.replace(/^\s*\[[^\]]*\]\s*/, "").trim();

  const cardsPath = path.join(ctx.generatedDir, "cards.json");
  const existingCards = readJsonIfExists<Row[]>(cardsPath) ?? [];
  const existingById = new Map<number, Row>(existingCards.map((c) => [Number(c.id), c]));

  const characterNames = knownCharacterNames(
    readJsonIfExists<Row[]>(path.join(ctx.generatedDir, "characters.json")) ?? [],
  );
  const hintsByCard = new Map<number, number[]>();
  for (const h of db
    .query(
      "SELECT support_card_id, hint_value_1 FROM single_mode_hint_gain WHERE hint_gain_type = 0 ORDER BY support_card_id, hint_group, id",
    )
    .all() as Row[]) {
    const list = hintsByCard.get(Number(h.support_card_id)) ?? [];
    const skillId = Number(h.hint_value_1);
    if (!list.includes(skillId)) list.push(skillId);
    hintsByCard.set(Number(h.support_card_id), list);
  }

  const rows = db
    .query("SELECT id, chara_id, rarity, start_date, support_card_type, command_id FROM support_card_data")
    .all() as Row[];
  for (const row of rows) {
    const id = Number(row.id);
    if (existingById.has(id)) continue;
    const fullJp = cardFullJp.get(id) ?? "";
    const variant = cardVariant.get(id) ?? "";
    const charJp = cardCharJp.get(id) ?? "";
    const hachimiName = hachimiCards[String(id)]?.trim();
    const knownName = characterNames.get(Number(row.chara_id));
    existingById.set(id, {
      id,
      nameEn: stripVariant(hachimiName || "") || knownName || charJp || fullJp,
      nameJp: variant && charJp ? `${variant} ${charJp}` : fullJp,
      charName: knownName || charJp,
      titleEn: variant,
      titleJa: variant,
      rarity: Number(row.rarity),
      type: supportCardType(row),
      release: jstDate(Number(row.start_date)),
      urlName: null,
      eventSkills: [],
      hintSkills: hintsByCard.get(id) ?? [],
      eventDetails: [],
    });
  }

  const mergedCards = [...existingById.values()].sort((a, b) => {
    if (Number(b.rarity ?? 0) !== Number(a.rarity ?? 0)) return Number(b.rarity ?? 0) - Number(a.rarity ?? 0);
    const relA = String(a.release || "");
    const relB = String(b.release || "");
    if (relB !== relA) return relB.localeCompare(relA);
    return Number(b.id) - Number(a.id);
  });
  writeJsonFile(cardsPath, mergedCards, { dryRun: ctx.dryRun });
  return { total: mergedCards.length, added: mergedCards.length - existingCards.length };
}

export function extractCharactersAndGrowthRates(db: Database, ctx: PipelineContext) {
  const charactersPath = path.join(ctx.generatedDir, "characters.json");
  const characters = readJsonIfExists<Row[]>(charactersPath) ?? [];
  const byId = new Map(characters.map((c) => [Number(c.id), c]));

  // Include ALL playable costumes (01, 02, 03, ...) instead of only `chara_id * 100 + 1`.
  const playable = db
    .query(
      `SELECT cd.id, cd.chara_id, cd.default_rarity, ch.start_date,
              cd.talent_speed, cd.talent_stamina, cd.talent_pow, cd.talent_guts, cd.talent_wiz
       FROM card_data cd JOIN chara_data ch ON ch.id = cd.chara_id
       WHERE cd.id < 9000000
       ORDER BY cd.id`,
    )
    .all() as Row[];

  // chara_data.start_date is the character's debut; an outfit's own date is its first gacha.
  const outfitRelease = new Map<number, number>();
  for (const r of db
    .query(
      `SELECT ga.card_id, MIN(gd.start_date) AS start_date
       FROM gacha_available ga JOIN gacha_data gd ON gd.id = ga.gacha_id
       GROUP BY ga.card_id`,
    )
    .all() as Row[]) {
    outfitRelease.set(Number(r.card_id), Number(r.start_date));
  }
  const characterNames = knownCharacterNames(characters);

  let added = 0;
  for (const r of playable) {
    const id = Number(r.id);
    if (byId.has(id)) continue;
    const charId = Number(r.chara_id);
    const nameJp = textSingle(db, 6, charId);
    const cardTitle = stripTitleBrackets(textSingle(db, 5, id));
    const entry: Row = {
      id,
      charId,
      variant: String(id).slice(-2),
      nameEn: characterNames.get(charId) ?? nameJp,
      nameJp,
      titleEn: cardTitle,
      titleJp: cardTitle,
      rarity: Number(r.default_rarity),
      release: jstDate(outfitRelease.get(id) ?? Number(r.start_date)),
      aptitude: [],
      baseStats: [],
      uniqueSkillId: null,
      innateSkills: [],
      awakeningSkills: [],
      eventSkills: [],
      growthRates: [
        Number(r.talent_speed || 0),
        Number(r.talent_stamina || 0),
        Number(r.talent_pow || 0),
        Number(r.talent_guts || 0),
        Number(r.talent_wiz || 0),
      ],
    };
    characters.push(entry);
    byId.set(id, entry);
    added++;
  }

  const talentByCardId = new Map<number, number[]>();
  for (const r of playable) {
    talentByCardId.set(Number(r.id), [
      Number(r.talent_speed || 0),
      Number(r.talent_stamina || 0),
      Number(r.talent_pow || 0),
      Number(r.talent_guts || 0),
      Number(r.talent_wiz || 0),
    ]);
  }

  for (const c of characters) {
    const cardId = Number(c.id);
    const rarity = Number(c.rarity);
    c.variant = c.variant || String(cardId).slice(-2);

    const innate: number[] = [];
    const awakening: number[] = [];
    for (const s of db
      .query("SELECT skill_id, need_rank FROM available_skill_set WHERE available_skill_set_id = ? ORDER BY need_rank, skill_id")
      .all(cardId) as Row[]) {
      if (Number(s.need_rank) === 0) innate.push(Number(s.skill_id));
      else if (Number(s.need_rank) >= 2) awakening.push(Number(s.skill_id));
    }

    const rar = db
      .query(
        `SELECT speed, stamina, pow, guts, wiz,
                proper_distance_short, proper_distance_mile, proper_distance_middle, proper_distance_long,
                proper_running_style_nige, proper_running_style_senko, proper_running_style_sashi, proper_running_style_oikomi,
                proper_ground_turf, proper_ground_dirt
         FROM card_rarity_data WHERE card_id = ? AND rarity = ?`,
      )
      .get(cardId, rarity) as Row | null;
    const aptitude = rar
      ? [
          rar.proper_ground_turf,
          rar.proper_ground_dirt,
          rar.proper_distance_short,
          rar.proper_distance_mile,
          rar.proper_distance_middle,
          rar.proper_distance_long,
          rar.proper_running_style_nige,
          rar.proper_running_style_senko,
          rar.proper_running_style_sashi,
          rar.proper_running_style_oikomi,
        ].map((v) => GRADES[Number(v)] ?? "G")
      : null;
    const baseStats = rar ? [rar.speed, rar.stamina, rar.pow, rar.guts, rar.wiz].map(Number) : null;
    const uniq = db
      .query(
        `SELECT ss.skill_id1 AS skillId FROM card_rarity_data r
         JOIN skill_set ss ON ss.id = r.skill_set
         WHERE r.card_id = ? AND r.rarity = 3`,
      )
      .get(cardId) as Row | null;

    if (uniq?.skillId && c.uniqueSkillId !== Number(uniq.skillId)) c.uniqueSkillId = Number(uniq.skillId);
    if (innate.length && !sameSet(c.innateSkills, innate)) c.innateSkills = innate;
    if (awakening.length && !sameArray(c.awakeningSkills, awakening)) c.awakeningSkills = awakening;
    if (aptitude && !sameArray(c.aptitude, aptitude)) c.aptitude = aptitude;
    if (baseStats && !sameArray(c.baseStats, baseStats)) c.baseStats = baseStats;

    const growthRates = talentByCardId.get(cardId);
    if (growthRates) c.growthRates = growthRates;
  }

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  characters.sort(
    (a, b) =>
      Number(b.rarity || 0) - Number(a.rarity || 0) ||
      cmp(String(a.nameEn || ""), String(b.nameEn || "")) ||
      Number(a.id) - Number(b.id),
  );
  writeJsonFile(charactersPath, characters, { dryRun: ctx.dryRun });
  return { total: characters.length, added };
}

export function extractCardEffects(
  db: Database,
  ctx: PipelineContext,
  hachimiEffectTypes: Record<string, string>,
  hachimiUniqueEffects: Record<string, string>,
) {
  const jpEffectTypes = textByCategory(db, 151);
  const jpUniqueEffects = textByCategory(db, 155);

  const supportCardRows = db
    .query("SELECT id, rarity, effect_table_id, unique_effect_id FROM support_card_data ORDER BY id ASC")
    .all() as { id: number; rarity: number; effect_table_id: number; unique_effect_id: number }[];

  const effectTableMap = new Map<number, Row[]>();
  for (const row of db.query("SELECT * FROM support_card_effect_table").all() as Row[]) {
    const id = Number(row.id);
    const list = effectTableMap.get(id) ?? [];
    list.push(row);
    effectTableMap.set(id, list);
  }

  const uniqueEffectMap = new Map<number, Row>();
  for (const u of db.query("SELECT * FROM support_card_unique_effect").all() as Row[]) {
    uniqueEffectMap.set(Number(u.id), u);
  }

  // Without a Hachimi dump, keep the English text extracted earlier instead of falling back to Japanese.
  const effectsPath = path.join(ctx.generatedDir, "card-effects.json");
  type NamedEffect = { type: number; nameEn?: string };
  const previous =
    readJsonIfExists<
      Record<string, { effects?: NamedEffect[]; uniqueEffect?: { textEn?: string; effects?: NamedEffect[] } }>
    >(effectsPath) ?? {};
  const previousTypeNames = new Map<number, string>();
  for (const card of Object.values(previous)) {
    for (const e of [...(card.effects ?? []), ...(card.uniqueEffect?.effects ?? [])]) {
      if (e.nameEn && !hasJapaneseChars(e.nameEn)) previousTypeNames.set(Number(e.type), e.nameEn);
    }
  }
  const effectName = (type: number) =>
    hachimiEffectTypes[String(type)] || previousTypeNames.get(type) || jpEffectTypes.get(type) || `Effect ${type}`;

  const allCardEffects: Record<number, unknown> = {};
  for (const sc of supportCardRows) {
    const cardId = Number(sc.id);
    const rarity = Number(sc.rarity);
    const tableRows = effectTableMap.get(Number(sc.effect_table_id)) ?? [];

    const effects = tableRows.map((tr) => {
      const type = Number(tr.type);
      const rawValues =
        rarity === 3
          ? [tr.limit_lv30, tr.limit_lv35, tr.limit_lv40, tr.limit_lv45, tr.limit_lv50]
          : rarity === 2
            ? [tr.limit_lv25, tr.limit_lv30, tr.limit_lv35, tr.limit_lv40, tr.limit_lv45]
            : [tr.limit_lv20, tr.limit_lv25, tr.limit_lv30, tr.limit_lv35, tr.limit_lv40];
      let currentVal = 0;
      const values = rawValues.map((v) => {
        const n = Number(v);
        if (n !== -1) currentVal = n;
        return currentVal;
      });
      return {
        type,
        nameEn: effectName(type),
        nameJp: jpEffectTypes.get(type) || "",
        values,
      };
    });

    let uniqueEffect: Record<string, unknown> | undefined;
    if (sc.unique_effect_id && uniqueEffectMap.has(Number(sc.unique_effect_id))) {
      const u = uniqueEffectMap.get(Number(sc.unique_effect_id))!;
      const subEffects: { type: number; nameEn: string; nameJp: string; value: number }[] = [];
      for (const idx of [0, 1]) {
        const t = Number(u[`type_${idx}`] ?? 0);
        if (!t) continue;
        subEffects.push({
          type: t,
          nameEn: effectName(t),
          nameJp: jpEffectTypes.get(t) || "",
          value: Number(u[`value_${idx}`] ?? 0),
        });
      }
      uniqueEffect = {
        lv: Number(u.lv),
        textEn:
          hachimiUniqueEffects[String(sc.unique_effect_id)] ||
          previous[String(cardId)]?.uniqueEffect?.textEn ||
          jpUniqueEffects.get(Number(sc.unique_effect_id)) || "",
        textJp: jpUniqueEffects.get(Number(sc.unique_effect_id)) || "",
        effects: subEffects,
      };
    }

    allCardEffects[cardId] = { cardId, rarity, effects, ...(uniqueEffect ? { uniqueEffect } : {}) };
  }

  writeJsonFile(effectsPath, allCardEffects, { dryRun: ctx.dryRun });
  return Object.keys(allCardEffects).length;
}

function extractG1Calendar(db: Database, ctx: PipelineContext, careers: Record<string, Record<string, unknown>[]>) {
  const careerNames = new Map<number, string>();
  for (const races of Object.values(careers)) {
    for (const race of races) careerNames.set(Number(race.raceId), String(race.nameEn));
  }
  const defaults = new Set(
    (db.query("SELECT program_group FROM single_mode_chara_program WHERE chara_id=0").all() as { program_group: number }[]).map(
      (row) => Number(row.program_group),
    ),
  );
  const programs = db
    .query(
      `SELECT p.id AS programId, p.base_program_id AS baseProgramId,
              p.program_group AS programGroup, p.race_permission AS permission, p.month, p.half,
              p.need_fan_count AS needFans, p.filly_only_flag AS fillyOnly, ri.id AS instanceId,
              ri.race_id AS raceId, c.race_track_id AS trackId, c.distance, c.ground AS terrain,
              t.text AS nameJp
       FROM single_mode_program p
       JOIN race_instance ri ON ri.id=p.race_instance_id
       JOIN race r ON r.id=ri.race_id
       JOIN race_course_set c ON c.id=r.course_set
       LEFT JOIN text_data t ON t.category=28 AND t."index"=p.race_instance_id
       WHERE r.grade=100 AND p.race_permission BETWEEN 1 AND 4
         AND ri.race_id BETWEEN 1000 AND 8999
       ORDER BY p.id`,
    )
    .all() as Row[];

  const saddles = new Map<number, number>();
  for (const row of db.query("SELECT * FROM single_mode_wins_saddle").all() as Row[]) {
    for (let i = 1; i <= 8; i++) {
      const instance = Number(row[`race_instance_id_${i}`]);
      if (instance > 0 && !saddles.has(instance)) saddles.set(instance, Number(row.id));
    }
  }

  const races = programs.map(({ programGroup, instanceId, permission, fillyOnly, ...row }) => ({
    ...row,
    nameEn: careerNames.get(Number(row.raceId)) ?? row.nameJp,
    grade: 100,
    saddleId: saddles.get(Number(instanceId)),
    defaultProgram: Number(programGroup) === 0 || defaults.has(Number(programGroup)),
    years: Number(permission) === 1 ? [1] : Number(permission) === 2 ? [2] : Number(permission) === 3 ? [2, 3] : [3],
    fillyOnly: Boolean(fillyOnly),
  }));

  const raceGroups = new Map<number, number[]>();
  for (const row of db.query("SELECT race_group_id, race_program_id FROM single_mode_race_group").all() as Row[]) {
    const group = Number(row.race_group_id);
    const list = raceGroups.get(group) ?? [];
    list.push(Number(row.race_program_id));
    raceGroups.set(group, list);
  }

  const objectivesByCharId: Record<string, { turn: number; programIds: number[] }[]> = {};
  const programIds = new Set((db.query("SELECT id FROM single_mode_program").all() as Row[]).map((r) => Number(r.id)));
  for (const row of db
    .query(
      `SELECT rt.chara_id, rr.turn, rr.condition_id
       FROM single_mode_route rt
       JOIN single_mode_route_race rr ON rr.race_set_id=rt.race_set_id
       WHERE rt.scenario_id=0 AND rt.chara_id>0 AND rr.condition_type=1 AND rr.turn BETWEEN 1 AND 72
       ORDER BY rt.chara_id, rr.sort_id`,
    )
    .all() as Row[]) {
    const key = String(row.chara_id);
    const condId = Number(row.condition_id);
    const group = raceGroups.get(condId);
    const objectiveIds = programIds.has(condId) ? [condId] : group && group.length <= 8 ? group : [];
    if (objectiveIds.length) {
      (objectivesByCharId[key] ??= []).push({ turn: Number(row.turn), programIds: objectiveIds });
    }
  }

  writeJsonFile(path.join(ctx.generatedDir, "g1-calendar.json"), { races, objectivesByCharId }, { dryRun: ctx.dryRun });
  return races.length;
}

function extractG1Races(db: Database, ctx: PipelineContext) {
  const sourcePath = path.join(ctx.sourceDir, "gametora", "races.json");
  const tracksPath = path.join(ctx.generatedDir, "racetracks.json");
  const gtRaces = readJsonIfExists<Row[]>(sourcePath) ?? [];
  const tracks = readJsonIfExists<{ id: number; courses: { id: number }[] }[]>(tracksPath) ?? [];
  const courseIds = new Set(tracks.flatMap((t) => t.courses.map((c) => Number(c.id))));

  const mappedGt = gtRaces
    .filter(
      (r) =>
        Number(r.grade) === 100 &&
        Number(r.season) >= 1 &&
        Number(r.season) <= 5 &&
        Number(r.time) >= 1 &&
        Number(r.time) <= 4,
    )
    .map((r) => ({
      id: Number(r.id),
      raceId: Number(r.race_id),
      nameEn: String(r.name_en),
      nameJa: String(r.name_ja),
      trackId: Number(r.track),
      courseId: Number(r.course_id),
      distance: Number(r.distance),
      terrain: Number(r.terrain),
      season: Number(r.season),
      time: Number(r.time),
    }));

  const seasonOfMonth = (month: number) => (month >= 3 && month <= 5 ? 1 : month >= 6 && month <= 8 ? 2 : month >= 9 && month <= 11 ? 3 : 4);
  const bcRows = db
    .query(
      `SELECT ri.id AS id, r.id AS raceId, t.text AS nameJa, rcs.race_track_id AS trackId, rcs.id AS courseId,
              rcs.distance AS distance, rcs.ground AS terrain, ri.date AS date, ri.time AS time
       FROM race r
       JOIN text_data t ON t.category = 32 AND t."index" = r.id
       JOIN race_course_set rcs ON rcs.id = r.course_set
       JOIN race_instance ri ON ri.race_id = r.id
       WHERE r.grade = 100 AND t.text LIKE 'BC%'
       ORDER BY ri.id`,
    )
    .all() as (Record<string, number | string> & { date: number; nameJa: string })[];

  const mappedBc = bcRows
    .filter((r) => BC_NAMES_EN[r.nameJa])
    .map(({ date, ...row }) => ({
      id: Number(row.id),
      raceId: Number(row.raceId),
      nameEn: BC_NAMES_EN[row.nameJa],
      nameJa: row.nameJa,
      trackId: Number(row.trackId),
      courseId: Number(row.courseId),
      distance: Number(row.distance),
      terrain: Number(row.terrain),
      season: seasonOfMonth(Math.floor(Number(date) / 100)),
      time: Number(row.time),
    }));

  const dedupe = <T extends { nameJa: string; courseId: number; season: number }>(
    list: T[],
    cmp: (a: T, b: T) => number,
  ) => {
    const seen = new Set<string>();
    return [...list].sort(cmp).filter((r) => {
      const key = `${r.nameJa}|${r.courseId}|${r.season}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const out = [
    ...dedupe(mappedGt, (a, b) => a.id - b.id),
    ...dedupe(mappedBc, (a, b) => b.raceId - a.raceId).sort((a, b) => a.id - b.id),
  ].filter((r) => courseIds.has(r.courseId));

  writeJsonFile(path.join(ctx.generatedDir, "g1-races.json"), out, { dryRun: ctx.dryRun });
  return out.length;
}

function extractGoldToWhite(db: Database, ctx: PipelineContext) {
  const rows = db
    .query(
      `SELECT g.id AS gold_id, w.id AS white_id, tg.text AS gold_name_jp, tw.text AS white_name_jp
       FROM skill_data g
       JOIN skill_data w ON w.group_id = g.group_id AND w.rarity = 1
       JOIN text_data tg ON tg.category = 47 AND tg."index" = g.id
       LEFT JOIN text_data tw ON tw.category = 47 AND tw."index" = w.id
       WHERE g.rarity = 2
         AND EXISTS (
           SELECT 1 FROM succession_factor_effect e
           JOIN succession_factor f ON f.factor_group_id = e.factor_group_id AND f.factor_type = 4
           WHERE e.target_type = 41 AND e.value_1 = w.id
         )
       GROUP BY g.id, w.id
       ORDER BY g.id, w.id`,
    )
    .all() as { gold_id: number; white_id: number; gold_name_jp: string | null; white_name_jp: string | null }[];

  const skills = readJsonIfExists<{ id: number; nameEn?: string; nameJp?: string }[]>(
    path.join(ctx.generatedDir, "skills.json"),
  ) ?? [];
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const g2wPath = path.join(ctx.generatedDir, "gold-to-white.json");
  const previous = readJsonIfExists<Record<string, { whiteId: number; whiteNameEn: string; goldNameEn: string }>>(g2wPath) ?? {};

  const out: Record<string, unknown> = {};
  for (const row of rows) {
    const key = String(row.gold_id);
    if (out[key]) continue;
    const gold = skillById.get(row.gold_id);
    const white = skillById.get(row.white_id);
    const prev = previous[key];
    out[key] = {
      whiteId: row.white_id,
      whiteNameEn: white?.nameEn || (prev?.whiteId === row.white_id ? prev.whiteNameEn : ""),
      whiteNameJp: row.white_name_jp ?? white?.nameJp ?? "",
      goldNameEn: gold?.nameEn ?? prev?.goldNameEn ?? "",
      goldNameJp: row.gold_name_jp ?? gold?.nameJp ?? "",
    };
  }
  writeJsonFile(g2wPath, out, { pretty: true, dryRun: ctx.dryRun });
  return Object.keys(out).length;
}

function extractSkillTablesAndEvolutions(db: Database, ctx: PipelineContext) {
  const cols: string[] = [];
  for (const g of [1, 2]) for (const e of [1, 2, 3]) cols.push(`ability_type_${g}_${e}`);
  const usedTypes = new Set<number>();
  for (const row of db.query(`SELECT ${cols.join(", ")} FROM skill_data`).all() as Row[]) {
    for (const c of cols) {
      const t = Number(row[c]);
      if (t > 0) usedTypes.add(t);
    }
  }

  const table = new Map<number, number[]>();
  for (const row of db
    .query("SELECT ability_type, level, float_ability_value_coef FROM skill_level_value WHERE level <= ? ORDER BY ability_type, level")
    .all(MAX_LEVEL) as Row[]) {
    const type = Number(row.ability_type);
    if (!usedTypes.has(type)) continue;
    const list = table.get(type) ?? [];
    list[Number(row.level) - 1] = Number(row.float_ability_value_coef);
    table.set(type, list);
  }

  const lines = [...table.entries()]
    .filter(([, coef]) => coef.length === MAX_LEVEL && coef.every((v) => Number.isFinite(v)))
    .sort(([a], [b]) => a - b)
    .map(([type, coef]) => `  ${type}: [${coef.join(", ")}],`);

  const levelCoefPath = path.join(ctx.siteRoot, "lib", "race-impact", "generated", "skill-level-coef.ts");
  if (!ctx.dryRun) {
    fs.mkdirSync(path.dirname(levelCoefPath), { recursive: true });
    fs.writeFileSync(
      levelCoefPath,
      [
        "// GENERATED by pipeline/stages/extract-mdb.ts from master.mdb `skill_level_value` — do not edit.",
        "// float_ability_value_coef per ability type for unique skill levels 1..6, in ten-thousandths",
        "// (10000 = x1.0). Only ability types used by skill_data are included.",
        "export const SKILL_LEVEL_COEF: Readonly<Record<number, readonly number[]>> = {",
        ...lines,
        "};",
        "",
      ].join("\n"),
      "utf8",
    );
  }

  // Patch character-evolutions.json (keep existing names/descriptions, refresh condition1 & iconId, add missing)
  const evolutionsPath = path.join(ctx.generatedDir, "character-evolutions.json");
  const existing = readJsonIfExists<Record<string, Row[]>>(evolutionsPath) ?? {};
  const skills = readJsonIfExists<Row[]>(path.join(ctx.generatedDir, "skills.json")) ?? [];
  const skillById = new Map(skills.map((s) => [Number(s.id), s]));

  const skillData = new Map<number, Row>();
  for (const s of db.query("SELECT id, icon_id, condition_1, precondition_1 FROM skill_data").all() as Row[]) {
    skillData.set(Number(s.id), s);
  }

  const baseByCardRank = new Map<number, Map<number, number>>();
  for (const r of db
    .query(
      "SELECT c.id card_id, a.need_rank, a.skill_id FROM card_data c JOIN available_skill_set a ON a.available_skill_set_id = c.available_skill_set_id WHERE a.need_rank > 0",
    )
    .all() as Row[]) {
    const m = baseByCardRank.get(Number(r.card_id)) ?? new Map<number, number>();
    m.set(Number(r.need_rank), Number(r.skill_id));
    baseByCardRank.set(Number(r.card_id), m);
  }

  const byCard = new Map<number, { rank: number; skillId: number }[]>();
  for (const u of db.query("SELECT card_id, rank, skill_id FROM skill_upgrade_description ORDER BY card_id, rank, skill_id").all() as Row[]) {
    const list = byCard.get(Number(u.card_id)) ?? [];
    list.push({ rank: Number(u.rank), skillId: Number(u.skill_id) });
    byCard.set(Number(u.card_id), list);
  }

  for (const entries of Object.values(existing)) {
    for (const e of entries) {
      const sData = skillData.get(Number(e.skillId));
      if (!sData) continue;
      const condition1 = typeof sData.condition_1 === "string" ? sData.condition_1.trim() : "";
      if (condition1) e.condition1 = condition1;
      else delete e.condition1;
      const icon = Number(sData.icon_id) || 0;
      if (icon) e.iconId = icon;
    }
  }

  for (const [cardId, rows] of byCard) {
    const current = existing[String(cardId)] ?? [];
    if (rows.every((r) => current.some((e) => Number(e.skillId) === r.skillId))) continue;
    const merged: Row[] = [];
    for (const r of rows) {
      const kept = current.find((e) => Number(e.skillId) === r.skillId);
      if (kept) {
        merged.push(kept);
        continue;
      }
      const sData = skillData.get(r.skillId);
      const skill = skillById.get(r.skillId);
      const branchTag = detectEvolBranchTag(sData ? `${sData.condition_1 || ""} ${sData.precondition_1 || ""}` : "");
      const entry: Row = {
        rank: r.rank,
        baseSkillId: baseByCardRank.get(cardId)?.get(r.rank) ?? 0,
        skillId: r.skillId,
        nameEn: (skill?.nameEn as string) || (skill?.nameJp as string) || `Skill ${r.skillId}`,
        nameJp: (skill?.nameJp as string) || "",
        descEn: (skill?.descEn as string) || (skill?.descJp as string) || "",
        descJp: (skill?.descJp as string) || "",
        iconId: sData?.icon_id ? Number(sData.icon_id) : typeof skill?.iconId === "number" ? skill.iconId : null,
      };
      if (branchTag) entry.branchTag = branchTag;
      if (sData?.condition_1) entry.condition1 = sData.condition_1;
      merged.push(entry);
    }
    for (const e of current) if (!merged.includes(e)) merged.push(e);
    existing[String(cardId)] = merged;
  }

  writeJsonFile(evolutionsPath, existing, { pretty: true, dryRun: ctx.dryRun });
  return { abilityTypes: lines.length, evolutionCards: Object.keys(existing).length };
}

export function backfillMissingSkills(db: Database, ctx: PipelineContext): number {
  const characters = readJsonIfExists<Row[]>(path.join(ctx.generatedDir, "characters.json")) ?? [];
  const skillsPath = path.join(ctx.generatedDir, "skills.json");
  const skills = readJsonIfExists<Row[]>(skillsPath) ?? [];
  const known = new Set(skills.map((s) => Number(s.id)));
  const referenced = new Set<number>();

  for (const c of characters) {
    for (const k of ["uniqueSkillId", "innateSkills", "awakeningSkills", "eventSkills"] as const) {
      const v = c[k];
      for (const sid of Array.isArray(v) ? v : [v]) if (sid) referenced.add(Number(sid));
    }
  }
  const evolutions = readJsonIfExists<Record<string, { skillId: number }[]>>(
    path.join(ctx.generatedDir, "character-evolutions.json"),
  ) ?? {};
  for (const list of Object.values(evolutions)) {
    for (const e of list) if (e.skillId) referenced.add(Number(e.skillId));
  }

  for (const u of db.query("SELECT skill_id FROM skill_upgrade_description").all() as Row[]) {
    referenced.add(Number(u.skill_id));
  }

  // Support cards: hinted and event skills, plus the other ranks of each (gold, ◎, ×).
  const cards = readJsonIfExists<Row[]>(path.join(ctx.generatedDir, "cards.json")) ?? [];
  const cardSkills = new Set(
    cards.flatMap((c) => [...((c.hintSkills as number[]) ?? []), ...((c.eventSkills as number[]) ?? [])]).map(Number),
  );
  const skillsByGroup = new Map<number, number[]>();
  for (const r of db.query("SELECT id, group_id FROM skill_data").all() as Row[]) {
    const list = skillsByGroup.get(Number(r.group_id)) ?? [];
    list.push(Number(r.id));
    skillsByGroup.set(Number(r.group_id), list);
  }
  for (const list of skillsByGroup.values()) {
    if (list.some((id) => cardSkills.has(id))) for (const id of list) referenced.add(id);
  }

  const missing = [...referenced].filter((id) => !known.has(id)).sort((a, b) => a - b);
  let added = 0;
  for (const sid of missing) {
    const row = db.query("SELECT * FROM skill_data WHERE id = ?").get(sid) as Row | null;
    if (!row) continue;
    const nameJp = textSingle(db, 47, sid);
    skills.push({
      id: sid,
      nameEn: nameJp,
      nameJp,
      descEn: "",
      descJp: textSingle(db, 48, sid).replace(/\\n|\n/g, ""),
      rarity: Number(row.rarity),
      activation: Number(row.activate_lot ?? 1),
      iconId: resolveSkillIconId(row),
      tags: String(row.tag_id ?? "")
        .split("/")
        .flatMap((t) => SKILL_TAG_BY_MDB_TAG[t] ?? []),
      conditionGroups: buildConditionGroups(row),
    });
    added++;
  }
  if (added > 0) {
    writeJsonFile(skillsPath, skills, { dryRun: ctx.dryRun });
  }
  return added;
}

function extractCourseFlags(db: Database, ctx: PipelineContext): number {
  const tracksPath = path.join(ctx.generatedDir, "racetracks.json");
  const tracks = readJsonIfExists<{ courses: Row[] }[]>(tracksPath);
  if (!tracks) return 0;

  const flags = new Map<number, { tightTrack: number; runUp: number }>();
  for (const r of db.query("SELECT id, tight_track, run_up FROM race_course_set").all() as Row[]) {
    flags.set(Number(r.id), { tightTrack: Number(r.tight_track), runUp: Number(r.run_up) });
  }

  for (const track of tracks) {
    track.courses = track.courses.map((course) => {
      const f = flags.get(Number(course.id));
      const out: Row = {};
      for (const [key, value] of Object.entries(course)) {
        if (key === "tightTrack" || key === "runUp") continue;
        if (key === "data" && f) {
          out.tightTrack = f.tightTrack ? 1 : 0;
          if (f.runUp > 0) out.runUp = f.runUp;
        }
        out[key] = value;
      }
      return out;
    });
  }
  writeJsonFile(tracksPath, tracks, { dryRun: ctx.dryRun });
  return flags.size;
}

function extractSuccessionEvo(db: Database, ctx: PipelineContext): number {
  const rows = db
    .query("SELECT card_id, base_skill_id, skill_id, start_date FROM skill_upgrade_succession_skill ORDER BY card_id, id")
    .all() as { card_id: number; base_skill_id: number; skill_id: number; start_date: number }[];
  const out = rows.map((r) => ({
    parentCardId: Number(r.card_id),
    baseSkillId: Number(r.base_skill_id),
    skillId: Number(r.skill_id),
    startDate: Number(r.start_date),
  }));
  writeJsonFile(path.join(ctx.generatedDir, "succession-evo.json"), out, { pretty: true, dryRun: ctx.dryRun });
  return out.length;
}

function extractInheritSkills(db: Database, ctx: PipelineContext) {
  // Always read fresh lib/data/source/gametora/skills.json (never stale ../skills.json).
  const gtSkillsPath = path.join(ctx.sourceDir, "gametora", "skills.json");
  const gtSkills = readJsonIfExists<Row[]>(gtSkillsPath) ?? [];
  const gtById = new Map<number, Row>(gtSkills.map((s) => [Number(s.id), s]));

  const siteSkills = readJsonIfExists<Row[]>(path.join(ctx.generatedDir, "skills.json")) ?? [];
  const siteNameById = new Map(siteSkills.map((s) => [Number(s.id), String(s.nameEn || "")]));
  const siteIconById = new Map<number, number>();
  for (const s of siteSkills) {
    if (s.iconId) siteIconById.set(Number(s.id), Number(s.iconId));
  }

  const inheritPath = path.join(ctx.generatedDir, "skills-inherit.json");
  const prevEntries = readJsonIfExists<Row[]>(inheritPath) ?? [];
  const prevById = new Map(prevEntries.map((e) => [Number(e.id), e]));

  const mdbLike: MdbLike = {
    prepare(sql: string) {
      const stmt = db.query(sql);
      return { all: (...params: never[]) => stmt.all(...params) };
    },
  };
  const triggerRowsById = new Map(readInheritRows(mdbLike).map((r) => [Number(r.id), r]));

  const rows = db
    .query(
      `SELECT sd.*, tn.text AS name_text, td.text AS desc_text
       FROM skill_data sd
       LEFT JOIN text_data tn ON tn.category = 47 AND tn."index" = sd.id
       LEFT JOIN text_data td ON td.category = 48 AND td."index" = sd.id
       WHERE sd.unique_skill_id_1 != 0
       ORDER BY sd.id`,
    )
    .all() as Row[];

  const entries: Row[] = [];
  const inheritMap: Record<string, { id: number; rarity: number }> = {};

  for (const row of rows) {
    const inheritId = Number(row.id);
    const origId = Number(row.unique_skill_id_1);
    const baseId = Number(row.unique_skill_id_2);
    const prev = prevById.get(inheritId);
    const gene = (gtById.get(origId)?.gene_version as Row | undefined) ?? {};
    const parentNameEn = siteNameById.get(origId);
    const parentIconId = siteIconById.get(origId) ?? siteIconById.get(baseId);

    const candidates = [
      gene.name_en,
      gene.enname,
      parentNameEn,
      prev?.nameEn,
      gene.name_ko,
      gene.name_tw,
      row.name_text,
    ]
      .map((c) => (c == null ? "" : String(c).trim()))
      .filter(Boolean);
    const nameEn = candidates.find((n) => !hasHangulChars(n)) ?? candidates[0] ?? "";
    const descEn = String(gene.desc_en ?? prev?.descEn ?? "").trim();
    const nameJp = String(row.name_text ?? parentNameEn ?? nameEn).trim();
    const descJp = String(row.desc_text ?? "").trim();
    const iconId = resolveSkillIconId(row, parentIconId);
    const triggerRow = triggerRowsById.get(inheritId);

    entries.push({
      id: inheritId,
      nameEn,
      nameJp,
      descEn,
      descJp,
      rarity: Number(row.rarity),
      activation: triggerRow ? mdbActivation(triggerRow) : Number(row.activate_lot ?? 1),
      iconId,
      conditionGroups: triggerRow ? mdbConditionGroups(triggerRow) : buildConditionGroups(row),
    });

    for (const key of [origId, baseId]) {
      if (!key) continue;
      const existing = inheritMap[String(key)];
      if (!existing || (Number(row.rarity) === 1 && existing.rarity !== 1)) {
        inheritMap[String(key)] = { id: inheritId, rarity: Number(row.rarity) };
      }
    }
  }

  writeJsonFile(inheritPath, entries, { dryRun: ctx.dryRun });
  const sortedMap = Object.fromEntries(
    Object.entries(inheritMap)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([k, v]) => [k, v.id]),
  );
  writeJsonFile(path.join(ctx.generatedDir, "unique-inherit-map.json"), sortedMap, {
    pretty: true,
    dryRun: ctx.dryRun,
  });

  return { entries: entries.length, mappings: Object.keys(sortedMap).length };
}

function extractFactorsCompact(db: Database, ctx: PipelineContext): number {
  const compactPath = path.join(ctx.generatedDir, "factors-compact.json");
  const existing = readJsonIfExists<Record<string, Row>>(compactPath) ?? {};
  const gtFactorsPath = path.join(ctx.sourceDir, "gametora", "factors.json");
  const gtFactors = readJsonIfExists<Record<string, Row[]>>(gtFactorsPath);

  const out: Record<string, Row> = { ...existing };

  const parseEffects = (effects: Row[] | undefined) => {
    const skillIds: number[] = [];
    let statType: number | undefined;
    for (const eff of effects ?? []) {
      const t = Number(eff.type);
      const v1 = Array.isArray(eff.value_1) ? Number(eff.value_1[0]) : Number(eff.value_1 ?? 0);
      if (t === 41 && v1 > 0 && !skillIds.includes(v1)) {
        skillIds.push(v1);
      } else if (t >= 1 && t <= 5 && statType === undefined) {
        statType = t;
      }
    }
    return { skillIds, statType };
  };

  if (gtFactors) {
    const buckets: Array<[string, "blue" | "pink" | "green" | "white", "blue" | "pink" | "green" | "race" | "scenario" | "skill" | "other"]> = [
      ["blue", "blue", "blue"],
      ["pink", "pink", "pink"],
      ["race", "white", "race"],
      ["scenario", "white", "scenario"],
      ["skill", "white", "skill"],
    ];
    for (const [key, color, category] of buckets) {
      for (const f of gtFactors[key] ?? []) {
        const id = String(f.id);
        if (!f.name_en && !existing[id]) continue;
        const { skillIds, statType } = parseEffects(f.effects as Row[] | undefined);
        const entry: Row = {
          nameEn: String(f.name_en || f.name_ja || existing[id]?.nameEn || id),
          nameJa: String(f.name_ja || existing[id]?.nameJa || ""),
          color,
          category,
        };
        if (skillIds.length) entry.skillIds = skillIds;
        if (statType !== undefined) entry.statType = statType;
        out[id] = entry;
      }
    }
    for (const f of gtFactors.other ?? []) {
      const id = String(f.id);
      if (!f.name_en && !existing[id]) continue;
      const isGreen = Number(f.type) === 3 || Number(id) >= 100000;
      const { skillIds, statType } = parseEffects(f.effects as Row[] | undefined);
      const entry: Row = {
        nameEn: String(f.name_en || f.name_ja || existing[id]?.nameEn || id),
        nameJa: String(f.name_ja || existing[id]?.nameJa || ""),
        color: isGreen ? "green" : "white",
        category: isGreen ? "green" : "other",
      };
      if (skillIds.length) entry.skillIds = skillIds;
      if (statType !== undefined) entry.statType = statType;
      out[id] = entry;
    }
  }

  writeJsonFile(compactPath, out, { dryRun: ctx.dryRun });
  return Object.keys(out).length;
}

export async function runExtractMdb(ctx: PipelineContext): Promise<StageResult> {
  if (!ctx.mdbPath || !fs.existsSync(ctx.mdbPath)) {
    if (ctx.skipMissingMdb) {
      const msg = `UMAMUSUME_MDB_PATH missing (${ctx.mdbPath || "<unset>"}) — skipped extract-mdb`;
      console.log(`[skip] ${msg}`);
      return { stage: "extract-mdb", status: "skipped", summary: msg };
    }
    // Throw clear actionable error when live extract-mdb is requested without master.mdb
    openMdbReadOnly(ctx.mdbPath);
  }

  const db = openMdbReadOnly(ctx.mdbPath);
  try {
    const { data: hachimi } = loadHachimiTextData(ctx);
    const hachimiCards = hachimi?.["4"] ?? {};
    const hachimiEffectTypes = hachimi?.["151"] ?? {};
    const hachimiUniqueEffects = hachimi?.["155"] ?? {};

    const scenariosCount = extractScenarioLinks(db, ctx);
    const { careers } = extractAffinityAndCareers(db, ctx);
    const cardsInfo = extractCardsIndex(db, ctx, hachimiCards);
    const charsInfo = extractCharactersAndGrowthRates(db, ctx);
    const cardEffectsCount = extractCardEffects(db, ctx, hachimiEffectTypes, hachimiUniqueEffects);
    const g1CalendarCount = extractG1Calendar(db, ctx, careers);
    const g1RacesCount = extractG1Races(db, ctx);
    // Before gold-to-white and evolutions, which copy skill names.
    const backfilledSkills = backfillMissingSkills(db, ctx);
    const g2wCount = extractGoldToWhite(db, ctx);
    const skillTablesInfo = extractSkillTablesAndEvolutions(db, ctx);
    const courseFlagsCount = extractCourseFlags(db, ctx);
    const successionEvoCount = extractSuccessionEvo(db, ctx);
    const inheritInfo = extractInheritSkills(db, ctx);
    const factorsCompactCount = extractFactorsCompact(db, ctx);

    const summary =
      `MDB extract: ${cardsInfo.total} cards (+${cardsInfo.added}), ${charsInfo.total} chars (+${charsInfo.added}), ` +
      `${cardEffectsCount} card-effects, ${scenariosCount} scenarios, ${g1CalendarCount} calendar races, ` +
      `${g1RacesCount} G1 races, ${g2wCount} g2w, ${inheritInfo.entries} inherit skills, ` +
      `${successionEvoCount} succession-evo, ${factorsCompactCount} compact factors, +${backfilledSkills} backfilled skills`;
    console.log(summary);
    return {
      stage: "extract-mdb",
      status: ctx.dryRun ? "dry-run" : "ok",
      summary,
      details: {
        cardsInfo,
        charsInfo,
        cardEffectsCount,
        scenariosCount,
        g1CalendarCount,
        g1RacesCount,
        g2wCount,
        ...skillTablesInfo,
        backfilledSkills,
        courseFlagsCount,
        successionEvoCount,
        inheritInfo,
        factorsCompactCount,
      },
    };
  } finally {
    db.close();
  }
}
