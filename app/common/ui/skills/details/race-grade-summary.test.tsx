import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RaceGrade } from "@/lib/race-impact/grade";
import { RaceGradeSummary } from "./race-grade-summary";

const grade: RaceGrade = {
  score: 72.7, tier: "B", stars: 3, skillId: 110301, bashin: 1.2, scale: "own", fires: true, style: 3, bestOfStyles: false,
  recoveryHpPercent: 5.5, recoveryPoints: 11, provisional: false,
};
const text = (over: Partial<RaceGrade>) => renderToStaticMarkup(<RaceGradeSummary grade={{ ...grade, ...over }} />).replace(/<[^>]+>/g, "");

test("healing in the grade is explained with its points", () => {
  expect(text({})).toContain("Also restores 5.5% HP, which adds 11 pts to this grade");
});

test("healing without points and HP costs say they are not counted", () => {
  expect(text({ recoveryPoints: undefined })).toContain("Also restores 5.5% HP, which earns no points here");
  expect(text({ recoveryPoints: undefined, recoveryHpPercent: -1 })).toContain("Also costs 1% HP, which is not part of this grade.");
  expect(text({ recoveryPoints: undefined, recoveryHpPercent: null })).not.toContain("HP");
});
