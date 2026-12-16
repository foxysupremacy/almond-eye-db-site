import { describe, expect, test } from "bun:test";
import type { Course } from "@/lib/skill-engine/types";
import {
  buildCourseDiagramModel,
  getCoursePositionInfo,
} from "./course-diagram-model";

const nakayama2500: Course = {
  id: 10506,
  terrain: 1,
  turn: 1,
  distance: 4,
  inout: 2,
  length: 2500,
  corners: [
    { start: 100, end: 246, number: 3 },
    { start: 246, end: 496, number: 4 },
    { start: 875, end: 1125, number: 1 },
    { start: 1125, end: 1375, number: 2 },
    { start: 1700, end: 1950, number: 3 },
    { start: 1950, end: 2190, number: 4 },
  ],
  straights: [
    { start: 496, end: 875, frontType: 1 },
    { start: 1375, end: 1700, frontType: 2 },
    { start: 2190, end: 2500, frontType: 1 },
  ],
  slopes: [
    { start: 621, end: 731, slope: 20000 },
    { start: 825, end: 1025, slope: 15000 },
    { start: 1125, end: 1525, slope: -15000 },
    { start: 2325, end: 2435, slope: 20000 },
  ],
  phases: [
    { id: 0, start: 0, end: 417 },
    { id: 1, start: 417, end: 1667 },
    { id: 2, start: 1667, end: 2083 },
    { id: 3, start: 2083, end: 2500 },
  ],
};

const niigata1000Straight: Course = {
  id: 10301,
  terrain: 1,
  turn: 4,
  distance: 1,
  inout: 1,
  length: 1000,
  corners: [],
  straights: [{ start: 0, end: 1000, frontType: 1 }],
  slopes: [],
};

describe("buildCourseDiagramModel", () => {
  test("models Nakayama 2500m with exact phases, slopes, segments, and staggered boundaries", () => {
    const model = buildCourseDiagramModel(nakayama2500);

    expect(model.length).toBe(2500);
    expect(model.hasSlopes).toBe(true);
    expect(model.phases.map((p) => p.label)).toEqual([
      "Opening Leg",
      "Middle Leg",
      "Late Leg",
      "Last Spurt",
    ]);
    expect(model.phaseDividers.map((d) => d.meter)).toEqual([417, 1667, 2083]);

    expect(model.slopes.map((s) => [s.direction, s.gradePercent, s.shortGrade])).toEqual([
      ["up", 2, "+2.0%"],
      ["up", 1.5, "+1.5%"],
      ["down", 1.5, "-1.5%"],
      ["up", 2, "+2.0%"],
    ]);
    for (const slope of model.slopes) {
      expect(slope.xEnd).toBeGreaterThan(slope.xStart);
      expect(slope.polygonPoints.includes("NaN")).toBe(false);
    }

    expect(model.segments.map((s) => s.label)).toEqual([
      "—",
      "Corner 3",
      "Corner 4",
      "Straight",
      "Corner 1",
      "Corner 2",
      "Straight",
      "Corner 3",
      "Final Corner",
      "Final Straight",
    ]);

    expect(model.boundaries.map((b) => [b.meter, b.placement])).toEqual([
      [100, "top"],
      [246, "bottom"],
      [496, "top"],
      [875, "bottom"],
      [1125, "top"],
      [1375, "bottom"],
      [1700, "top"],
      [1950, "bottom"],
      [2190, "top"],
    ]);

    // Every phase polygon has valid finite coordinates
    for (const phase of model.phases) {
      expect(phase.polygonPoints.includes("NaN")).toBe(false);
      expect(phase.polygonPoints.split(" ").length).toBeGreaterThanOrEqual(4);
    }
  });

  test("handles flat straight courses without slopes or explicit phases", () => {
    const model = buildCourseDiagramModel(niigata1000Straight);

    expect(model.hasSlopes).toBe(false);
    expect(model.phases).toHaveLength(4);
    expect(model.phaseDividers.map((d) => d.meter)).toEqual([167, 667, 833]);
    expect(model.slopes).toEqual([]);
    expect(model.segments).toHaveLength(1);
    expect(model.segments[0].label).toBe("Final Straight");
    expect(model.boundaries).toEqual([]);
    for (const phase of model.phases) {
      expect(phase.polygonPoints.includes("NaN")).toBe(false);
    }
  });

  test("supports numberedSegments mode for Rankings", () => {
    const model = buildCourseDiagramModel(nakayama2500, { numberedSegments: true });
    const cornerLabels = model.segments.filter((s) => s.kind === "corner").map((s) => s.label);
    const straightLabels = model.segments.filter((s) => s.kind === "straight").map((s) => s.label);
    expect(cornerLabels).toEqual([
      "Corner 1",
      "Corner 2",
      "Corner 3",
      "Corner 4",
      "Corner 5",
      "Corner 6",
    ]);
    expect(straightLabels).toEqual(["Straight 1", "Straight 2", "Straight 3"]);
  });
});

describe("getCoursePositionInfo", () => {
  test("resolves active segment and slope at a given meter", () => {
    expect(getCoursePositionInfo(nakayama2500, 50)).toEqual({
      segmentLabel: null,
      segmentKind: "gap",
      slopeDirection: null,
      slopeGradePercent: null,
      slopeLabel: null,
    });

    expect(getCoursePositionInfo(nakayama2500, 680)).toEqual({
      segmentLabel: "Straight",
      segmentKind: "straight",
      slopeDirection: "up",
      slopeGradePercent: 2,
      slopeLabel: "Uphill +2.0%",
    });

    expect(getCoursePositionInfo(nakayama2500, 1250)).toEqual({
      segmentLabel: "Corner 2",
      segmentKind: "corner",
      slopeDirection: "down",
      slopeGradePercent: 1.5,
      slopeLabel: "Downhill -1.5%",
    });

    expect(getCoursePositionInfo(nakayama2500, 2380)).toEqual({
      segmentLabel: "Final Straight",
      segmentKind: "straight",
      slopeDirection: "up",
      slopeGradePercent: 2,
      slopeLabel: "Uphill +2.0%",
    });
  });
});
