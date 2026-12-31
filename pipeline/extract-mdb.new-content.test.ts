import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  backfillMissingSkills,
  extractCardEffects,
  extractCardsIndex,
  extractCharactersAndGrowthRates,
} from "./stages/extract-mdb.ts";
import { createPipelineContext } from "./utils.ts";
import type { PipelineContext } from "./types.ts";

type Row = Record<string, unknown>;

const JST_2026_12_28_NOON = Date.UTC(2026, 11, 28, 3) / 1000;
const JST_2025_05_12_NOON = Date.UTC(2025, 4, 12, 3) / 1000;

let dir: string;
let db: Database;
let ctx: PipelineContext;

const write = (name: string, data: unknown) => fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data));
const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8")) as T;

const exec = (sql: string) => db.query(sql).run();

function insert(table: string, rows: Row[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  exec(`CREATE TABLE ${table} (${cols.map((c) => `"${c}"`).join(", ")})`);
  for (const r of rows) {
    db.query(`INSERT INTO ${table} VALUES (${cols.map(() => "?").join(", ")})`).run(
      ...cols.map((c) => (r[c] ?? null) as string | number | null),
    );
  }
}

const text = (category: number, index: number, value: string) => ({ category, index, text: value });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "extract-mdb-"));
  db = new Database(":memory:");
  ctx = { ...createPipelineContext(), generatedDir: dir };

  write("cards", [{ id: 10091, nameEn: "Katsuragi Ace", hintSkills: [1], rarity: 1, release: "2023-07-10" }]);
  write("characters", [
    { id: 109001, charId: 1090, nameEn: "Verxina", rarity: 3, release: "2025-05-12", eventSkills: [] },
    { id: 110401, charId: 1104, nameEn: "Katsuragi Ace", rarity: 3, eventSkills: [] },
  ]);
  write("skills", [{ id: 200722, nameEn: "Tempo Up" }]);
  write("character-evolutions", {});

  insert("text_data", [
    text(5, 109002, "[青藍なるアネモネ]"),
    text(6, 1090, "ヴィルシーナ"),
    text(47, 204841, "新風の旗印"),
    text(47, 204842, "先触れ"),
    text(48, 204842, "レース中盤のどこかで前方だと\\n速度が上がる"),
    text(75, 30329, "[紅蓮を纏いて]カツラギエース"),
    text(76, 30329, "[紅蓮を纏いて]"),
    text(77, 30329, "カツラギエース"),
    text(151, 1, "友情ボーナス"),
    text(155, 30329, "ユニーク"),
  ]);
  const card = { rarity: 3, support_card_type: 1, effect_table_id: 1, unique_effect_id: 30329 };
  insert("support_card_data", [
    { ...card, id: 30329, chara_id: 1104, command_id: 105, start_date: JST_2026_12_28_NOON },
    { ...card, id: 10091, chara_id: 1104, rarity: 1, command_id: 101, start_date: JST_2025_05_12_NOON },
  ]);
  insert("single_mode_hint_gain", [
    { id: 2, support_card_id: 30329, hint_group: 2, hint_gain_type: 0, hint_value_1: 204842 },
    { id: 1, support_card_id: 30329, hint_group: 1, hint_gain_type: 0, hint_value_1: 200722 },
    { id: 3, support_card_id: 30329, hint_group: 3, hint_gain_type: 1, hint_value_1: 2 },
  ]);
  insert("support_card_effect_table", [
    { id: 1, type: 1, limit_lv30: 10, limit_lv35: 10, limit_lv40: 10, limit_lv45: 10, limit_lv50: 10 },
  ]);
  insert("support_card_unique_effect", [{ id: 30329, lv: 1, type_0: 1, value_0: 5, type_1: 0, value_1: 0 }]);
  const skill = {
    rarity: 1,
    tag_id: "203/302/401",
    icon_id: 0,
    activate_lot: 1,
    condition_1: "distance_type==3&phase_random==1&order_rate<=50",
    float_ability_time_1: 40000,
    ability_type_1_1: 27,
    float_ability_value_1_1: 500,
    target_type_1_1: 1,
  };
  insert("skill_data", [
    { ...skill, id: 204842, group_id: 20484 },
    { ...skill, id: 204841, group_id: 20484, rarity: 2, float_ability_value_1_1: 2500 },
    { ...skill, id: 200722, group_id: 20072 },
    { ...skill, id: 209991, group_id: 20999 },
  ]);
  insert("skill_upgrade_description", [{ card_id: 1, rank: 3, skill_id: 200722 }]);
  const noGrowth = { talent_speed: 0, talent_stamina: 0, talent_pow: 14, talent_guts: 8, talent_wiz: 8 };
  insert("card_data", [
    { id: 109001, chara_id: 1090, default_rarity: 3, ...noGrowth },
    { id: 109002, chara_id: 1090, default_rarity: 3, ...noGrowth },
  ]);
  insert("chara_data", [{ id: 1090, start_date: JST_2025_05_12_NOON }]);
  insert("gacha_data", [
    { id: 1, start_date: JST_2025_05_12_NOON },
    { id: 2, start_date: JST_2026_12_28_NOON },
    { id: 3, start_date: JST_2026_12_28_NOON + 9_000_000 },
  ]);
  insert("gacha_available", [
    { gacha_id: 1, card_id: 109001 },
    { gacha_id: 2, card_id: 109002 },
    { gacha_id: 3, card_id: 109002 },
  ]);
  insert("available_skill_set", [{ available_skill_set_id: 0, skill_id: 0, need_rank: 0 }]);
  insert("skill_set", [{ id: 0, skill_id1: 0 }]);
  exec(
    `CREATE TABLE card_rarity_data (card_id, rarity, skill_set, speed, stamina, pow, guts, wiz,
      proper_distance_short, proper_distance_mile, proper_distance_middle, proper_distance_long,
      proper_running_style_nige, proper_running_style_senko, proper_running_style_sashi, proper_running_style_oikomi,
      proper_ground_turf, proper_ground_dirt)`,
  );
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("extract-mdb for content GameTora does not list yet", () => {
  test("a new support card gets its type, hints and known English name from the game data", () => {
    extractCardsIndex(db, ctx, {});
    const cards = read<Row[]>("cards");
    expect(cards.find((c) => c.id === 30329)).toMatchObject({
      type: "stamina",
      hintSkills: [200722, 204842],
      nameEn: "Katsuragi Ace",
      charName: "Katsuragi Ace",
      nameJp: "[紅蓮を纏いて] カツラギエース",
      release: "2026-12-28",
    });
    expect(cards.find((c) => c.id === 10091)).toMatchObject({ hintSkills: [1] });
  });

  test("a new outfit uses its own release date, not its character's debut", () => {
    extractCharactersAndGrowthRates(db, ctx);
    expect(read<Row[]>("characters").find((c) => c.id === 109002)).toMatchObject({
      nameEn: "Verxina",
      titleJp: "青藍なるアネモネ",
      release: "2026-12-28",
    });
  });

  test("skills introduced by a support card are backfilled with their gold version", () => {
    extractCardsIndex(db, ctx, {});
    backfillMissingSkills(db, ctx);
    const skills = read<Row[]>("skills");
    expect(skills.map((s) => s.id).sort()).toEqual([200722, 204841, 204842]);
    expect(skills.find((s) => s.id === 204842)).toMatchObject({
      activation: 1,
      tags: ["med"],
      descJp: "レース中盤のどこかで前方だと速度が上がる",
    });
  });

  test("re-extracting effects without a Hachimi dump keeps the English names", () => {
    write("card-effects", {
      10091: { cardId: 10091, effects: [{ type: 1, nameEn: "Friendship Bonus" }], uniqueEffect: { textEn: "", effects: [] } },
      30329: { cardId: 30329, effects: [], uniqueEffect: { textEn: "Unique EN", effects: [] } },
    });
    extractCardEffects(db, ctx, {}, {});
    const effects = read<Record<string, { effects: Row[]; uniqueEffect: { textEn: string; effects: Row[] } }>>("card-effects");
    expect(effects[30329].effects[0].nameEn).toBe("Friendship Bonus");
    expect(effects[30329].uniqueEffect.effects[0].nameEn).toBe("Friendship Bonus");
    expect(effects[30329].uniqueEffect.textEn).toBe("Unique EN");
  });
});

describe("awakening skill order", () => {
  test("follows the unlock level, not the skill id, and repairs an outfit already stored out of order", () => {
    exec("DELETE FROM available_skill_set");
    for (const [skillId, rank] of [
      [203032, 2],
      [200461, 3],
      [201631, 4],
      [204051, 5],
    ]) {
      db.query("INSERT INTO available_skill_set VALUES (?, ?, ?)").run(109002, skillId, rank);
    }
    const awakening = () => read<Row[]>("characters").find((c) => c.id === 109002)?.awakeningSkills;

    extractCharactersAndGrowthRates(db, ctx);
    expect(awakening()).toEqual([203032, 200461, 201631, 204051]);

    write(
      "characters",
      read<Row[]>("characters").map((c) =>
        c.id === 109002 ? { ...c, awakeningSkills: [200461, 201631, 203032, 204051] } : c,
      ),
    );
    extractCharactersAndGrowthRates(db, ctx);
    expect(awakening()).toEqual([203032, 200461, 201631, 204051]);
  });
});
