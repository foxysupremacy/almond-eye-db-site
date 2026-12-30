import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import DeckPicker from "@/features/deck/screens/deck-picker";
import { DeckProvider } from "@/features/deck/state";
import { PRESETS_STORAGE_KEY } from "@/lib/deck/constants";
import { DECK_SLOT_SIZE_STORAGE_KEY } from "@/lib/deck/slot-size-pref";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Team Sirius grants 10 skills, one of which (Japan's #1 Horsegirl) no parent can pass on.
const TEAM_SIRIUS = 30081;
const NON_INHERITABLE = "Japan's #1 Horsegirl";
const INHERITABLE = "Lone Wolf";

function renderDeck(mode: "main" | "parent") {
  const slots = [TEAM_SIRIUS, null, null, null, null, null];
  localStorage.setItem(
    PRESETS_STORAGE_KEY,
    JSON.stringify([{ id: "s", name: "Sirius", mainDeckIds: slots, parentDeckIds: slots }]),
  );
  render(
    <DeckProvider>
      <ApplicationSkillInspectorProvider>
        <DeckPicker mode={mode} />
      </ApplicationSkillInspectorProvider>
    </DeckProvider>,
  );
}

const count = (text: string) => screen.queryAllByText(text).length;

describe("Skills a parent cannot pass on", () => {
  for (const [mode, listed] of [["main", true], ["parent", false]] as const) {
    test(`${mode} deck ${listed ? "lists" : "hides"} them in the card's skill sheet and slot count`, async () => {
      // Only the Large layout shows the skill count.
      localStorage.setItem(DECK_SLOT_SIZE_STORAGE_KEY, JSON.stringify("large"));
      renderDeck(mode);
      const inspect = await screen.findByRole("button", { name: /^\d+ skills ↗$/ });
      const slotCount = Number.parseInt(inspect.textContent ?? "", 10);
      await userEvent.setup().click(inspect);
      await waitFor(() => expect(count(INHERITABLE)).toBeGreaterThan(0));
      expect(count(NON_INHERITABLE) > 0).toBe(listed);
      expect(count(`Granted Skills (${slotCount})`)).toBe(1);
    });
  }

  test("the parent card picker does not offer them as target skills", async () => {
    renderDeck("parent");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Pick Slot 2" }));
    if (!screen.queryByRole("combobox", { name: "Search target skills" })) {
      await user.click(await screen.findByRole("button", { name: "Expand skill panel" }));
    }
    const input = await screen.findByRole("combobox", { name: "Search target skills" });
    await user.type(input, INHERITABLE);
    await waitFor(() => expect(screen.queryAllByRole("option", { name: /Lone Wolf/ }).length).toBe(1));
    await user.clear(input);
    await user.type(input, "Horsegirl");
    await waitFor(() => expect(screen.queryAllByRole("option", { name: /Lone Wolf/ }).length).toBe(0));
    expect(screen.queryAllByRole("option", { name: /Japan's #1 Horsegirl/ }).length).toBe(0);
  });
});
