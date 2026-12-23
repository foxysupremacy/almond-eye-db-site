import { afterEach, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CourseDiagram2D } from "@/features/visualizer/components/course-diagram-2d";
import { TrackSkillSidebar } from "@/features/visualizer/components/track-skill-sidebar";
import { TrackUnifiedTooltip } from "@/features/visualizer/components/track-unified-tooltip";
import type { VisualizerSkill } from "@/lib/visualizer/skills";
import type { Course } from "@/lib/skill-engine/types";
import type { SkillZoneResult } from "@/lib/skill-engine/zones";
import type { RaceEffectTrace } from "@/lib/race-impact/types";

afterEach(cleanup);

const skill: VisualizerSkill = {
  id: 120171,
  nameEn: "Cascading Might",
  nameJp: "カスケーディング・マイト",
  rarity: 5,
  iconId: null,
  filterCategory: "unique",
  origins: [],
};

function renderSidebar(
  skills: VisualizerSkill[],
  selected: number[],
  opened: number[],
) {
  return render(
    <TrackSkillSidebar
      visualizerDeck="main"
      onVisualizerDeckChange={() => {}}
      rarityFilter="all"
      onRarityFilterChange={() => {}}
      activeSkills={skills}
      displayedSkills={skills}
      selectedSkillId={null}
      onSelectSkill={(id) => selected.push(id)}
      onOpenEffectGraph={(id) => opened.push(id)}
      firesOnCourse={() => true}
      isSkillBanned={() => false}
    />,
  );
}

test("graph icon opens the effect graph; row click only selects", async () => {
  const user = userEvent.setup();
  const selected: number[] = [];
  const opened: number[] = [];
  renderSidebar([skill], selected, opened);

  await user.click(screen.getByRole("button", { name: "Open effect graph for Cascading Might" }));
  expect(opened).toEqual([120171]);
  expect(selected).toEqual([]);

  await user.click(screen.getByRole("button", { name: /Cascading Might/, pressed: false }));
  expect(selected).toEqual([120171]);
  expect(opened).toEqual([120171]);
});

test("graph button is not nested inside the row button", () => {
  renderSidebar([skill], [], []);
  const graphButton = screen.getByRole("button", { name: "Open effect graph for Cascading Might" });
  expect(graphButton.parentElement?.closest("button")).toBeNull();
});

test("graph button label falls back to the Japanese name", () => {
  const jpOnly: VisualizerSkill = { ...skill, id: 1, nameEn: "", nameJp: "日本語スキル" };
  renderSidebar([jpOnly], [], []);
  expect(screen.getByRole("button", { name: "Open effect graph for 日本語スキル" })).toBeTruthy();
});

test("course tooltip has no pin UI and shows meters, segment, and slope", () => {
  const course = {
    id: 10506,
    length: 1600,
    corners: [{ start: 600, end: 1100, number: 3 }],
    straights: [
      { start: 0, end: 600, frontType: 1 },
      { start: 1100, end: 1600, frontType: 1 },
    ],
    slopes: [{ start: 700, end: 900, slope: 20000 }],
  } as unknown as Course;
  render(
    <TrackUnifiedTooltip
      course={course}
      zones={null}
      impact={null}
      hoverMeter={800}
      coords={{ x: 100, y: 100 }}
    />,
  );
  const tip = screen.getByRole("tooltip", { name: "Course position details" });
  expect(tip.className.includes("ring-2")).toBe(false);
  expect(screen.queryByText("Tap to pin")).toBeNull();
  expect(screen.queryByText("Pinned")).toBeNull();
  expect(screen.queryByRole("button", { name: "Unpin course position" })).toBeNull();
  expect(screen.getByText("+0.00 m")).toBeTruthy();
  expect(screen.getByText("0.00 bashin")).toBeTruthy();
  expect(screen.getByText("Final Corner")).toBeTruthy();
  expect(screen.getByText("↗ Uphill +2.0%")).toBeTruthy();
});

test("Board 3 and legacy CourseMapCanvas are gone and CourseDiagram2D is exported", async () => {
  const mod = await import("@/features/visualizer/components");
  expect("RaceEffectGraph" in mod).toBe(false);
  expect("CourseMapCanvas" in mod).toBe(false);
  expect("CourseDiagram2D" in mod).toBe(true);
});

test("CourseDiagram2D applies synchronized hover lift and slope highlight without vertical dashed lines", () => {
  const course = {
    id: 10506,
    terrain: 1,
    turn: 1,
    distance: 4,
    inout: 2,
    length: 2000,
    corners: [{ start: 600, end: 1200, number: 3 }],
    straights: [
      { start: 0, end: 600, frontType: 1 },
      { start: 1200, end: 2000, frontType: 1 },
    ],
    slopes: [{ start: 700, end: 1000, slope: 20000 }],
  } as unknown as Course;
  const zones = [
    {
      condition: "corner_random",
      isRandom: true,
      regions: [{ start: 600, end: 1200 }],
    },
  ] as unknown as SkillZoneResult[];

  const { container } = render(<CourseDiagram2D course={course} zones={zones} />);
  expect(container.querySelector("[data-slope-guide]")).toBeNull();
  expect(container.querySelector("[data-active-slope-pill='true']")).toBeNull();

  // Mock plot bounding rect so pointer hover at 40% maps to 800m (inside corner, uphill, and trigger zone)
  const interactive = container.querySelector("[data-courseid='10506'] > div") as HTMLElement;
  const plot = interactive.querySelectorAll(":scope > div")[1] as HTMLElement;
  plot.getBoundingClientRect = () =>
    ({ left: 0, width: 1000, top: 0, bottom: 160, right: 1000, height: 160, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

  fireEvent.pointerMove(interactive, { clientX: 400, clientY: 60 });

  expect(container.querySelector("[data-slope-highlight='up']")).not.toBeNull();
  expect(container.querySelector("[data-active-slope-pill='true']")?.textContent).toContain("+2.0%");
  expect(container.querySelector("[data-slope-direction='up']")?.getAttribute("data-hovered")).toBe("true");
  expect(container.querySelector("[data-segment-kind='corner']")?.getAttribute("data-hovered")).toBe("true");
  expect(container.querySelector("[data-zone-region='true']")?.getAttribute("data-hovered")).toBe("true");

  fireEvent.pointerLeave(interactive);
  expect(container.querySelector("[data-slope-highlight]")).toBeNull();
  expect(container.querySelector("[data-active-slope-pill='true']")).toBeNull();
});

test("CourseDiagram2D draws each trigger's boost length only when asked", () => {
  const course = { id: 10606, terrain: 1, turn: 2, distance: 3, inout: 1, length: 2400, corners: [], straights: [{ start: 0, end: 2400, frontType: 1 }], slopes: [] } as unknown as Course;
  const zones = [
    { isRandom: false, regions: [{ start: 1000, end: 1600 }] },
    { isRandom: false, regions: [{ start: 1200, end: 1224 }] },
  ] as unknown as SkillZoneResult[];
  const trace = { activationMeter: 1000, boostWindows: [
    { triggerIndex: 0, startMeter: 1000, endMeter: 1144, durationSeconds: 7.2 },
    { triggerIndex: 1, startMeter: 1200, endMeter: 1344, durationSeconds: 7.2 },
  ] } as unknown as RaceEffectTrace;

  const { container, rerender } = render(<CourseDiagram2D course={course} zones={zones} trace={trace} />);
  expect(container.querySelector("[data-boost-window]")).toBeNull();

  rerender(<CourseDiagram2D course={course} zones={zones} trace={trace} showBoostLength />);
  const strips = [...container.querySelectorAll<HTMLElement>("[data-boost-window]")];
  expect(strips.map((s) => s.getAttribute("data-boost-window"))).toEqual(["1", "2"]);
  expect(strips.map((s) => s.style.width)).toEqual(["6%", "6%"]);
  expect(strips[1].style.left).toBe("50%");
  expect(screen.getAllByText("Boost ~144m · 7.2s")).toHaveLength(2);
});
