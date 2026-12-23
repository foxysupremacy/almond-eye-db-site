import { describe, it, expect } from "bun:test";
import { PVP_EVENTS, getPvpEventById, getPvpEventStage, getUpcomingPvpPreviews } from "./events";

describe("PvP Presets & Events", () => {
  it("contains all 7 curated PvP events with valid parameters", () => {
    expect(PVP_EVENTS.length).toBe(7);

    const longchampCm = getPvpEventById("cm-classic-2026-09");
    expect(longchampCm).toBeDefined();
    expect(longchampCm?.trackId).toBe(10201); // Longchamp
    expect(longchampCm?.courseId).toBe(11203); // 2400m Turf
    expect(longchampCm?.racerCount).toBe(9);
    expect(longchampCm?.season).toBe("Fall");
    expect(longchampCm?.weather).toBe("Sunny");
    expect(longchampCm?.ground).toBe("Heavy");
    expect(longchampCm?.groundNum).toBe(3);
    expect(longchampCm?.time).toBe("Daytime");
    expect(longchampCm?.noDebuffs).toBe(true);
    expect(longchampCm?.specialRules).toContain("No Debuffs");

    const sepCm = getPvpEventById("cm-mile-2026-09");
    expect(sepCm).toBeDefined();
    expect(sepCm?.trackId).toBe(10006); // Tokyo
    expect(sepCm?.courseId).toBe(10603); // 1800m Turf
    expect(sepCm?.racerCount).toBe(9);
    expect(sepCm?.season).toBe("Fall");
    expect(sepCm?.weather).toBe("Sunny");
    expect(sepCm?.ground).toBe("Good");
    expect(sepCm?.time).toBe("Daytime");

    const octCm = getPvpEventById("cm-classic-2026-10");
    expect(octCm).toBeDefined();
    expect(octCm?.trackId).toBe(10008); // Kyoto
    expect(octCm?.courseId).toBe(10808); // 2200m Turf Outer
    expect(octCm?.racerCount).toBe(9);
    expect(octCm?.weather).toBe("Cloudy");
    expect(octCm?.ground).toBe("Good");

    // The December 2026 event was cancelled.
    expect(getPvpEventById("cm-long-2026-12")).toBeNull();

    const janLongCm = getPvpEventById("cm-long-2027-01");
    expect(janLongCm?.trackId).toBe(10005); // Nakayama
    expect(janLongCm?.courseId).toBe(10506); // 2500m Turf, Right-handed, Inner
    expect(janLongCm?.racerCount).toBe(9);
    expect(janLongCm?.seasonNum).toBe(4);
    expect(janLongCm?.weather).toBe("Sunny");
    expect(janLongCm?.ground).toBe("Good");
    expect(janLongCm?.time).toBe("Daytime");
    expect(janLongCm?.startDate).toBe("2027-01-26T12:00:00+09:00");

    const febLoh = getPvpEventById("league-heroes-2027-02");
    expect(febLoh?.trackId).toBe(10104); // Funabashi
    expect(febLoh?.courseId).toBe(11404); // 2400m Dirt, Left-handed
    expect(febLoh?.racerCount).toBe(12);
    expect(febLoh?.recommendationEventType).toBe(2);
    expect(febLoh?.seasonNum).toBe(4);
    expect(febLoh?.weather).toBeNull();
    expect(febLoh?.ground).toBeNull();
    expect(febLoh?.time).toBe("Daytime");
    expect(febLoh?.startDate).toBe("2027-02-17T12:00:00+09:00");

    const janCm = getPvpEventById("cm-classic-2027-01");
    expect(janCm).toBeDefined();
    expect(janCm?.trackId).toBe(10006); // Tokyo
    expect(janCm?.courseId).toBe(10606); // 2400m Turf, Left-handed
    expect(janCm?.racerCount).toBe(9);
    expect(janCm?.seasonNum).toBe(4);
    expect(janCm?.weather).toBe("Sunny");
    expect(janCm?.ground).toBe("Good");
    expect(janCm?.time).toBe("Daytime");
    expect(janCm?.startDate).toBe("2027-01-07T12:00:00+09:00");

    const novLoh =getPvpEventById("league-heroes-2026-11");
    expect(novLoh).toBeDefined();
    expect(novLoh?.trackId).toBe(10008); // Kyoto
    expect(novLoh?.courseId).toBe(10810); // 3000m Turf Outer
    expect(novLoh?.racerCount).toBe(12);
    expect(novLoh?.weather).toBeNull();
    expect(novLoh?.ground).toBeNull();
  });

  it("keeps the League of Heroes active past the six-day Champions Meeting window", () => {
    const febLoh = getPvpEventById("league-heroes-2027-02")!;
    expect(getPvpEventStage(febLoh, new Date("2027-02-25T12:00:00+09:00"))).not.toBe("ended");
    expect(getPvpEventStage(febLoh, new Date("2027-02-26T12:00:00+09:00"))).toBe("ended");
  });

  it("lists events without an announced venue as previews until their month passes", () => {
    const ids = (date: string) => getUpcomingPvpPreviews(new Date(date)).map((preview) => preview.id);
    expect(ids("2026-12-23T12:00:00+09:00")).toEqual(["cm-mile-2027-03", "cm-classic-2027-04", "league-heroes-2027-05"]);
    expect(ids("2027-04-01T00:00:00+09:00")).toEqual(["cm-classic-2027-04", "league-heroes-2027-05"]);
    expect(ids("2027-06-01T00:00:00+09:00")).toEqual([]);
    // Without a course they must never be selectable as a race preset.
    for (const id of ids("2026-12-23T12:00:00+09:00")) expect(getPvpEventById(id)).toBeNull();
  });
});
