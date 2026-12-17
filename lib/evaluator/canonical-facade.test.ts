import { describe, expect, test } from "bun:test";
import { describeEffect, classifyEffect } from "./effects";
import { applicationRatingEnvironment } from "../skill-rating/application";
import { resetRegistryForTests, skillsById, uniqueInheritMap } from "../data/registry";

describe("effect and inherited-variant contracts", () => {
  test("a missing inherited variant never reuses stronger original effects", () => {
    const gold = { id: -42, rarity: 2, conditionGroups: [{ effects: [{ type: 27, value: 4500 }] }] };
    expect(applicationRatingEnvironment.resolveVariant?.(gold, "parent-factor")).toBeNull();
    expect(applicationRatingEnvironment.resolveVariant?.({ ...gold, rarity: 5 }, "inherited-unique")).toBeNull();
    const white = { ...gold, rarity: 1 };
    expect(applicationRatingEnvironment.resolveVariant?.(white, "parent-factor")).toBe(white);
  });

  test("a 3-star unique (rarity 4) resolves to its inherited version, never the full unique", () => {
    const unique = skillsById.get(100071)!;
    expect(unique.rarity).toBe(4);
    const inherited = applicationRatingEnvironment.resolveVariant?.(unique, "inherited-unique");
    expect(inherited?.id).toBe(uniqueInheritMap["100071"]);
    expect(inherited?.rarity).toBe(1);
  });

  test("evolved inherited uniques count as inherited (no Wit Limit Break)", () => {
    for (const id of [91101351, 91101411, 92111091]) expect(applicationRatingEnvironment.isInheritedSkill?.(id)).toBe(true);
    expect(applicationRatingEnvironment.isInheritedSkill?.(101351)).toBe(false);
  });

  test("self costs and start-delay modifiers are distinct from opponent debuffs", () => {
    expect(classifyEffect({ type: 21, value: -2500 })).toBe("current_speed");
    expect(describeEffect({ type: 21, value: -2500 }).sign).toBe("cost");
    expect(classifyEffect({ type: 10, value: 9000 })).toBeNull();
    expect(describeEffect({ type: 10, value: 9000 }).family).toBe("start_delay");
    expect(classifyEffect({ type: 27, value: -1000, target: 9 })).toBe("debuff");
  });
});

describe("inherited-skill lookup follows the registry after load", () => {
  test("reads the registry when called, not when the module was imported", () => {
    // In the browser the maps fill after the data shards load; resetting empties the evolution map.
    resetRegistryForTests({ rehydrateSync: false });
    expect(applicationRatingEnvironment.isInheritedSkill?.(91101351)).toBe(false);
    resetRegistryForTests({ rehydrateSync: true });
    expect(applicationRatingEnvironment.isInheritedSkill?.(91101351)).toBe(true);
  });
});
