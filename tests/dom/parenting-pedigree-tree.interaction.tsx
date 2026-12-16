import { afterEach, expect, test } from "bun:test";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { charactersById } from "@/lib/data/registry";
import { branchSourceSlots } from "@/lib/parenting/loop-planner";
import { DEFAULT_PARENTING_SETUP } from "@/lib/parenting/state";
import { ParentingLoopOptimizer } from "@/features/parenting/loop-optimizer";

afterEach(cleanup);

const TURF_COURSE = {
  id: 1,
  terrain: 1,
  distance: 4,
  length: 2500,
  turn: 1,
  inout: 1,
  corners: [],
  straights: [],
  slopes: [],
};

test("tapping a GGP tile on phone calls onOpenPicker directly without opening a sheet", async () => {
  const user = userEvent.setup();
  const picked: string[] = [];
  render(
    <ParentingLoopOptimizer
      tier="phone"
      target={charactersById.get(106802)!}
      veterans={[]}
      roster={[]}
      setup={DEFAULT_PARENTING_SETUP}
      targetStage={null}
      onOpenPicker={(slot) => picked.push(slot)}
      updateSetup={() => {}}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Choose P1 GP1 GGP1" }));
  expect(picked).toEqual(["p1_gp1_g1"]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("jumping to a GGP from genetics opens AncestorSheet; Choose uma keeps it open and desktop closes it", async () => {
  const user = userEvent.setup();
  const picked: string[] = [];
  const setupWithRisk = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      ...DEFAULT_PARENTING_SETUP.loopConfig!,
      factorGoals: Object.fromEntries(
        branchSourceSlots("p1").map((slot) => [
          slot,
          { pink: slot.startsWith("p1_gp1_g") ? ("Dirt" as const) : null, pinkStars: slot.startsWith("p1_gp1_g") ? 3 : 0 },
        ]),
      ),
    },
  };
  const props = {
    target: charactersById.get(106802)!,
    veterans: [],
    roster: [],
    setup: setupWithRisk,
    targetStage: null,
    course: TURF_COURSE,
    runningStyle: 2,
    onOpenPicker: (slot: string) => picked.push(slot),
    updateSetup: () => {},
  };
  const { container, rerender } = render(<ParentingLoopOptimizer tier="phone" {...props} />);
  const p1Card = container.querySelector('[data-ancestor-layout="phone"][data-ancestor-slot="p1"]')!;
  await user.click(within(p1Card as HTMLElement).getByRole("button", { name: /P1 genetics/ }));
  const goToGgp = screen.getAllByRole("button", { name: /Go to GGP, Parent 1 · left → left/ })[0];
  await user.click(goToGgp);

  const sheet = await screen.findByRole("dialog", { name: "GGP · Parent 1 · left → left" });
  expect(sheet).toBeTruthy();

  await user.click(within(sheet).getByRole("button", { name: "Choose uma" }));
  expect(picked).toEqual(["p1_gp1_g1"]);
  expect(screen.getByRole("dialog", { name: "GGP · Parent 1 · left → left" })).toBeTruthy();

  await act(async () => rerender(<ParentingLoopOptimizer tier="desktop" {...props} />));
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => rerender(<ParentingLoopOptimizer tier="phone" {...props} />));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("the unified P/GP card opens the picker directly on phone, without a sheet", async () => {
  const user = userEvent.setup();
  const picked: string[] = [];
  render(
    <ParentingLoopOptimizer
      tier="phone"
      target={charactersById.get(106802)!}
      veterans={[]}
      roster={[]}
      setup={DEFAULT_PARENTING_SETUP}
      targetStage={null}
      onOpenPicker={(s) => picked.push(s)}
      updateSetup={() => {}}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Choose P1" }));
  expect(picked).toEqual(["p1"]);
  expect(screen.queryByRole("dialog")).toBeNull();
});
