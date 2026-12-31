import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import { CardSkillsSheet } from "@/features/deck/components";
import ParentDeckView from "@/features/deck/screens/parent-deck-view";
import { DeckProvider } from "@/features/deck/state";
import { api } from "@/lib/api";
import { PRESETS_STORAGE_KEY } from "@/lib/deck/constants";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Air Shakur [Cocoon]: Fuse and Surprise Attack are each a hint, a white event and
// the white version of a gold event (Chain Reaction on C1, Like a blaze on C2).
const AIR_SHAKUR = 30226;
// Duramente [Tranquillo]: golds Soaring Stride (-> Driving Force) and Phantom
// (-> Chase my shadow, which is also a hint).
const DURAMENTE = 30262;
// Narita Taishin hints Driving Force, the white of Soaring Stride.
const NARITA_TAISHIN = 30201;

const deck = (...ids: number[]) => [...ids, ...Array(6 - ids.length).fill(null)];

async function openSheet(
  cardId: number,
  mode: "main" | "parent",
  { main = [] as number[], parent = [] as number[] } = {},
) {
  localStorage.setItem(
    PRESETS_STORAGE_KEY,
    JSON.stringify([
      {
        id: "s",
        name: "Sheet",
        mainDeckIds: deck(...main),
        parentDeckIds: deck(...parent),
        // Tokyo turf 2400m, any style
        trackInfo: { trackId: 10006, courseId: 10606, runningStyle: null, racerCount: 12 },
      },
    ]),
  );
  const card = (await api.listCardIndex()).find((c) => c.id === cardId);
  if (!card) throw new Error(`card ${cardId} missing`);
  render(
    <DeckProvider>
      <ApplicationSkillInspectorProvider>
        <CardSkillsSheet card={card} isOpen onClose={() => {}} mode={mode} />
      </ApplicationSkillInspectorProvider>
    </DeckProvider>,
  );
  await waitFor(() => expect(rows().length).toBeGreaterThan(0));
}

const rows = () => within(screen.getByRole("dialog")).queryAllByRole("listitem");
/** Rows whose own skill (not the gold it came from) has this name. */
const rowsFor = (name: string) =>
  rows().filter((row) => row.querySelector(".skill-item-content")?.textContent?.includes(name));

describe("Card skill sheet", () => {
  test("parent: a skill granted by hint and event is one row and one unique target", async () => {
    await openSheet(AIR_SHAKUR, "parent");
    await waitFor(() =>
      expect(within(rowsFor("Surprise Attack")[0]).queryAllByText("Unique Target")).toHaveLength(1),
    );
    expect(rowsFor("Surprise Attack")).toHaveLength(1);
    expect(rowsFor("Fuse")).toHaveLength(1);
    expect(within(rowsFor("Surprise Attack")[0]).getByText("HINT")).toBeTruthy();
    expect(within(rowsFor("Surprise Attack")[0]).getAllByText("EVENT").length).toBeGreaterThan(0);
    // 5 event + 7 hint grants are 8 different skills.
    expect(rows()).toHaveLength(8);
    expect(screen.getByText("Granted Skills (8)")).toBeTruthy();
  });

  test("parent: chain golds are listed as the white a parent passes on, naming the gold", async () => {
    await openSheet(DURAMENTE, "parent");
    for (const [white, gold] of [
      ["Driving Force", "Soaring Stride"],
      ["Chase my shadow", "Phantom"],
    ]) {
      expect(rowsFor(white)).toHaveLength(1);
      expect(within(rowsFor(white)[0]).getByText(gold)).toBeTruthy();
      expect(rowsFor(gold)).toHaveLength(0);
    }
  });

  test("parent: a gold on an unselected choice is marked without hiding the source in use", async () => {
    await openSheet(AIR_SHAKUR, "parent");
    const row = within(rowsFor("Surprise Attack")[0]);
    expect(row.getByText("Like a blaze")).toBeTruthy();
    expect(row.getAllByText("Unselected")).toHaveLength(1);
    expect(row.queryByText("Unselected Choice")).toBeNull();
  });

  test("parent: a gold is not a unique target when the Main Deck already has its white", async () => {
    await openSheet(DURAMENTE, "parent", { main: [NARITA_TAISHIN] });
    const row = () => within(rowsFor("Driving Force")[0]);
    await waitFor(() => expect(row().queryByText("In Main Deck")).toBeTruthy());
    expect(row().queryByText("Unique Target")).toBeNull();
  });

  test("parent: a gold here duplicates the white another parent card grants", async () => {
    await openSheet(DURAMENTE, "parent", { parent: [NARITA_TAISHIN] });
    const row = () => within(rowsFor("Driving Force")[0]);
    await waitFor(() => expect(row().queryByText("duplicate with")).toBeTruthy());
    expect(row().getByText("Narita Taishin")).toBeTruthy();
    expect(row().queryByText("Unique Target")).toBeNull();
  });

  test("main: golds stay golds, and hint + event skills are still one row", async () => {
    await openSheet(AIR_SHAKUR, "main");
    expect(rowsFor("Chain Reaction")).toHaveLength(1);
    expect(rowsFor("Fuse")).toHaveLength(1);
    expect(rowsFor("Surprise Attack")).toHaveLength(1);
  });
});

describe("Parent Deck skill list", () => {
  for (const view of ["Unified", "By Card"]) {
    test(`${view}: a white that is both a hint and a gold event names the gold`, async () => {
      localStorage.setItem(
        PRESETS_STORAGE_KEY,
        JSON.stringify([{ id: "s", name: "List", mainDeckIds: deck(), parentDeckIds: deck(DURAMENTE) }]),
      );
      render(
        <DeckProvider>
          <ApplicationSkillInspectorProvider>
            <ParentDeckView onNavigateToParenting={() => {}} />
          </ApplicationSkillInspectorProvider>
        </DeckProvider>,
      );
      const list = screen.getByRole("region", { name: "Parent & Lineage Skills" });
      const listRows = () =>
        within(list)
          .queryAllByRole("listitem")
          .filter((row) =>
            row.querySelector(".skill-item-content")?.textContent?.includes("Chase my shadow"),
          );
      await waitFor(() => expect(listRows()).toHaveLength(1));
      await userEvent.setup().click(within(list).getByRole("radio", { name: view }));
      await waitFor(() => expect(within(listRows()[0]).queryByText("Phantom")).toBeTruthy());
      expect(listRows()).toHaveLength(1);
    });
  }
});
