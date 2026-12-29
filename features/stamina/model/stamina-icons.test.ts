import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { STAT_CAP } from "@/lib/race-impact/adjusted-stats";
import { HP_LOSS_BUCKETS, RECOVERY_BUCKETS } from "@/lib/stamina-sim";
import { GREEN_KEYS, MOTIVATIONS } from "./stamina-prefs";
import { GREEN_ICONS, HP_LOSS_ICONS, MOOD_ICONS, RECOVERY_ICONS, statRank } from "./stamina-icons";

const PUBLIC = join(process.cwd(), "public");
const inPublic = (src: string) => existsSync(join(PUBLIC, src));

describe("statRank", () => {
  // Both edges of each step, so an off-by-one in either direction fails.
  const STEPS: readonly (readonly [number, string])[] = [
    [1, "G"], [50, "G"], [51, "G+"], [99, "G+"], [100, "F"], [149, "F"], [150, "F+"], [399, "D+"],
    [400, "C"], [499, "C"], [500, "C+"], [600, "B"], [800, "A"], [900, "A+"], [999, "A+"],
    [1000, "S"], [1049, "S"], [1050, "S+"], [1100, "SS"], [1150, "SS+"], [1200, "SS+"],
    [1201, "UG"], [1209, "UG"], [1210, "UG1"], [1299, "UG9"], [1300, "UF"], [1900, "US"], [1990, "US9"], [2000, "US9"],
    [2001, "LG"], [2005, "LG"], [2006, "LG1"], [2125, "LG24"], [2126, "LF"], [2250, "LF24"], [2251, "LE"], [2500, "LD24"],
  ];
  test("each rank starts and ends on the right stat", () => {
    expect(STEPS.map(([value]) => [value, statRank(value).label])).toEqual(STEPS.map(([value, label]) => [value, label]));
  });

  test("every stat up to the cap has a badge file", () => {
    const srcs = new Set<string>();
    for (let v = 1; v <= STAT_CAP; v++) srcs.add(statRank(v).src);
    expect(srcs.size).toBe(198); // 00 (G) … 197 (LD24), none skipped
    expect([...srcs].filter((src) => !inPublic(src))).toEqual([]);
  });
});

describe("icon maps", () => {
  test("cover every bucket and mood, with files that exist", () => {
    expect(Object.keys(GREEN_ICONS).sort()).toEqual([...GREEN_KEYS].sort());
    expect(RECOVERY_ICONS).toHaveLength(RECOVERY_BUCKETS.length);
    expect(HP_LOSS_ICONS).toHaveLength(HP_LOSS_BUCKETS.length);
    const skillIds = [...Object.values(GREEN_ICONS), ...RECOVERY_ICONS, ...HP_LOSS_ICONS];
    expect(skillIds.filter((id) => !inPublic(`/assets/skills/utx_ico_skill_${id}.webp`))).toEqual([]);
    expect(MOTIVATIONS.filter((m) => !inPublic(MOOD_ICONS[m]))).toEqual([]);
  });

  test("moods run from 00 (Awful) to 04 (Great)", () => {
    expect(MOOD_ICONS.worst.endsWith("_00.webp")).toBe(true);
    expect(MOOD_ICONS.normal.endsWith("_02.webp")).toBe(true);
    expect(MOOD_ICONS.best.endsWith("_04.webp")).toBe(true);
  });
});
