import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import { SkillLedger } from "@/app/common/ui/skills/skill-ledger";
import SkillList from "@/features/deck/screens/skill-list";
import { DeckProvider } from "@/features/deck/state";
import { PRESETS_STORAGE_KEY } from "@/lib/deck/constants";

// Reduced motion turns row animations off, so filtered rows leave the DOM at once
// and no animation is still running when a test unmounts.
const device = (
  window as unknown as { happyDOM: { settings: { device: { prefersReducedMotion: string } } } }
).happyDOM.settings.device;
const originalMotion = device.prefersReducedMotion;
beforeAll(() => {
  device.prefersReducedMotion = "reduce";
});
afterAll(() => {
  device.prefersReducedMotion = originalMotion;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Air Shakur SSR: "Great Haste" needs another style than Runner,
// "Long Distance Corners ○" works for every style.
const CARD_ID = 30326;
const STYLE_LOCKED = "Great Haste";
const ANY_STYLE = "Long Distance Corners ○";
const GOLD = "Lose Yourself";

async function renderDeck(runningStyle: number | null) {
  localStorage.setItem(
    PRESETS_STORAGE_KEY,
    JSON.stringify([
      {
        id: "s",
        name: "Style",
        mainDeckIds: [CARD_ID, null, null, null, null, null],
        parentDeckIds: [null, null, null, null, null, null],
        trackInfo: { trackId: 10006, courseId: 10606, runningStyle, racerCount: 12 },
      },
    ]),
  );
  render(
    <DeckProvider>
      <ApplicationSkillInspectorProvider>
        <SkillList />
      </ApplicationSkillInspectorProvider>
    </DeckProvider>,
  );
  await waitFor(() => expect(shown(ANY_STYLE)).toBe(true));
}

function shown(name: string): boolean {
  const region = screen.getByRole("region", { name: "Deck skills" });
  return within(region)
    .queryAllByRole("listitem")
    .some((row) => row.textContent?.includes(name));
}

describe("Deck skills filters", () => {
  test("Any style keeps every skill", async () => {
    await renderDeck(null);
    expect(shown(STYLE_LOCKED)).toBe(true);
  });

  for (const view of ["Unified", "By Card"]) {
    test(`${view}: a chosen running style hides skills locked to other styles`, async () => {
      await renderDeck(1);
      await userEvent.setup().click(screen.getByRole("radio", { name: view }));
      expect(shown(ANY_STYLE)).toBe(true);
      expect(shown(STYLE_LOCKED)).toBe(false);
    });
  }

  test("an active style is counted on the Filters button", async () => {
    await renderDeck(1);
    expect(screen.getByRole("button", { name: /Filters\s*1/ })).toBeTruthy();
  });

  test("the Filters button opens and closes the drawer while a filter is active", async () => {
    await renderDeck(1);
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: /Filters/ });
    const drawerOpen = () => screen.queryByRole("radiogroup", { name: "Skill source" }) !== null;
    expect(drawerOpen()).toBe(false);

    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(drawerOpen()).toBe(true);

    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(drawerOpen()).toBe(false);
    // Closing the drawer keeps the filter on.
    expect(shown(STYLE_LOCKED)).toBe(false);
  });

  test("rarity chips narrow the list", async () => {
    await renderDeck(null);
    await userEvent.setup().click(screen.getByRole("radio", { name: /^Gold/ }));
    await waitFor(() => expect(shown(ANY_STYLE)).toBe(false));
    expect(shown(GOLD)).toBe(true);
  });

  test("source chips match any card that grants the skill, not just the first", async () => {
    const grant = (cardId: number, source: "hint" | "event") => ({ cardId, cardName: `Card ${cardId}`, source });
    const user = userEvent.setup();
    render(
      <SkillLedger
        mode="main"
        title="Deck skills"
        skills={[
          { id: 1, nameEn: "Both Sources", source: "hint", grants: [grant(1, "hint"), grant(2, "event")] },
          { id: 2, nameEn: "Hint Only", source: "hint", grants: [grant(1, "hint")] },
          { id: 3, nameEn: "Event Only", source: "event", grants: [grant(2, "event")] },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Filters/ }));

    await user.click(screen.getByRole("radio", { name: "Event" }));
    await waitFor(() => expect(shown("Hint Only")).toBe(false));
    expect(shown("Event Only")).toBe(true);
    expect(shown("Both Sources")).toBe(true);

    await user.click(screen.getByRole("radio", { name: "Hint" }));
    await waitFor(() => expect(shown("Event Only")).toBe(false));
    expect(shown("Hint Only")).toBe(true);
    expect(shown("Both Sources")).toBe(true);
  });
});

describe("Parent deck skills categories", () => {
  test("Card Hints and Card Events match any granting card, but not character grants", async () => {
    const grant = (kind: "card" | "character", cardId: number, source: string) => ({
      kind,
      cardId,
      cardName: `${kind} ${cardId}`,
      source,
    });
    const user = userEvent.setup();
    render(
      <SkillLedger
        mode="parent-deck"
        title="Deck skills"
        skills={[
          { id: 1, nameEn: "Hint First", source: "hint", grants: [grant("card", 1, "hint"), grant("card", 2, "event")] },
          { id: 2, nameEn: "Event First", source: "event", grants: [grant("card", 2, "event"), grant("card", 1, "hint")] },
          { id: 3, nameEn: "Hint Plus Uma Event", source: "hint", grants: [grant("card", 1, "hint"), grant("character", 100101, "event")] },
          { id: 4, nameEn: "Event Plus Uma Hint", source: "event", grants: [grant("card", 2, "event"), grant("character", 100101, "hint")] },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Filters/ }));

    await user.click(screen.getByRole("button", { name: "Card Events" }));
    await waitFor(() => expect(shown("Hint Plus Uma Event")).toBe(false));
    expect(shown("Hint First")).toBe(true);
    expect(shown("Event First")).toBe(true);
    expect(shown("Event Plus Uma Hint")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Card Hints" }));
    await waitFor(() => expect(shown("Event Plus Uma Hint")).toBe(false));
    expect(shown("Hint First")).toBe(true);
    expect(shown("Event First")).toBe(true);
    expect(shown("Hint Plus Uma Event")).toBe(true);
  });
});
