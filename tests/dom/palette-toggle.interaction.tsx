import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PaletteToggle from "@/app/components/palette-toggle";

const palette = () => document.documentElement.getAttribute("data-palette");

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-palette");
});
afterEach(() => cleanup());

describe("Turf / Almond Eye switch", () => {
  test("starts on Turf, switches to Almond Eye and back, and saves the choice", async () => {
    const user = userEvent.setup();
    render(<PaletteToggle />);

    await user.click(screen.getByRole("button", { name: /Colours: Turf/ }));
    expect(palette()).toBe("almond");
    expect(localStorage.getItem("almond_palette")).toBe("almond");

    await user.click(screen.getByRole("button", { name: /Colours: Almond Eye/ }));
    expect(palette()).toBeNull();
    expect(localStorage.getItem("almond_palette")).toBe("turf");
  });

  test("restores a saved choice and ignores a corrupt one", () => {
    localStorage.setItem("almond_palette", "almond");
    const { unmount } = render(<PaletteToggle />);
    expect(screen.getByRole("button", { name: /Colours: Almond Eye/ })).toBeTruthy();
    unmount();

    localStorage.setItem("almond_palette", "neon");
    render(<PaletteToggle />);
    expect(screen.getByRole("button", { name: /Colours: Turf/ })).toBeTruthy();
  });

  test("keeps two mounted switches in sync", async () => {
    const user = userEvent.setup();
    render(<><PaletteToggle tone="topbar" /><PaletteToggle /></>);
    await user.click(screen.getAllByRole("button", { name: /Colours: Turf/ })[0]);
    expect(screen.getAllByRole("button", { name: /Colours: Almond Eye/ })).toHaveLength(2);
  });

  test("still switches for this visit when storage is blocked", async () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error("blocked"); };
    try {
      const user = userEvent.setup();
      render(<PaletteToggle />);
      await user.click(screen.getByRole("button", { name: /Colours: Turf/ }));
      expect(palette()).toBe("almond");
      expect(screen.getByRole("button", { name: /Colours: Almond Eye/ })).toBeTruthy();
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});
