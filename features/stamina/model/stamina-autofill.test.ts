import { describe, expect, it } from "bun:test";
import type { SkillDetail } from "@/lib/data/types";
import { defaultRaceImpactProfile } from "@/lib/race-impact";
import { kyoto2200 } from "@/lib/stamina-sim/test-fixtures";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { defaultStaminaInput } from "./stamina-prefs";
import { autofillStaminaFromDeck, autofillStaminaFromVeteran } from "./stamina-autofill";

const MOCK_SKILLS = new Map<number, SkillDetail>([
  [
    200012,
    {
      id: 200012,
      nameEn: "Right-Handed ○",
      nameJp: "右回り○",
      descEn: "Moderately increases performance on right-handed tracks.",
      rarity: 1,
      conditionGroups: [
        {
          condition: "rotation==1",
          precondition: "",
          base_time: -1,
          effects: [{ type: 1, value: 400000, target: 1 }],
        },
      ],
    },
  ],
  [
    200351,
    {
      id: 200351,
      nameEn: "Swinging Maestro",
      nameJp: "円弧のマエストロ",
      descEn: "Recovers endurance on a corner.",
      rarity: 2,
      conditionGroups: [
        {
          condition: "corner!=0",
          precondition: "",
          base_time: 0,
          effects: [{ type: 9, value: 550, target: 1 }],
        },
      ],
    },
  ],
]);

describe("stamina-autofill", () => {
  it("populates stats, style, green buckets, and recovery buckets from active deck + profile", () => {
    const profile = {
      ...defaultRaceImpactProfile(),
      stats: { speed: 1650, stamina: 1100, power: 1300, guts: 950, wisdom: 1250 },
    };

    const res = autofillStaminaFromDeck({
      mainSkillIds: [200012, 200351],
      skillsById: MOCK_SKILLS,
      course: kyoto2200,
      raceParams: {},
      runningStyle: 3,
      raceImpactProfile: profile,
      currentInput: defaultStaminaInput(),
    });

    expect(res.input.stats).toEqual({
      speed: 1650,
      stamina: 1100,
      power: 1300,
      guts: 950,
      wisdom: 1250,
    });
    expect(res.input.style).toBe(3);
    expect(res.input.greens.spd40).toBe(1);
    expect(res.input.recovery[2]).toBe(1); // 5.5% is index 2 in [9.5, 7.5, 5.5, ...]
    expect(res.summary).toContain("1 recovery, 1 green");
  });

  it("populates stats, aptitudes, style, and skill buckets from a veteran record", () => {
    const veteran: KyumaruVeteranItem = {
      card_id: 100101,
      name: "Special Week",
      speed: 1500,
      stamina: 1200,
      power: 1150,
      guts: 800,
      wiz: 1050,
      rank_score: 21500,
      rank: 10,
      running_style: 2,
      proper_ground_turf: 8, // S
      proper_ground_dirt: 1, // G
      proper_distance_middle: 7, // A
      proper_running_style_senko: 7, // A
      skill_array: [
        { skill_id: 200012, level: 1 },
        { skill_id: 200351, level: 1 },
      ],
    };

    const res = autofillStaminaFromVeteran({
      veteran,
      skillsById: MOCK_SKILLS,
      course: kyoto2200,
      raceParams: {},
      currentInput: defaultStaminaInput(),
      fallbackName: "Special Week",
    });

    expect(res.input.stats).toEqual({
      speed: 1500,
      stamina: 1200,
      power: 1150,
      guts: 800,
      wisdom: 1050,
    });
    expect(res.input.style).toBe(2);
    expect(res.input.aptitude).toEqual({ ground: "S", distance: "A", style: "A" });
    expect(res.input.greens.spd40).toBe(1);
    expect(res.input.recovery[2]).toBe(1);
    expect(res.summary).toContain("Special Week");
  });
});
