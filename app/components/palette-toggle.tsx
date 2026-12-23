"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { HEADER_ICON_ACTION_CLASS } from "@/app/common/ui/primitives/header-action";
import { BowIcon } from "@/app/common/ui/primitives/icons";
import { TOPBAR_BUTTON_CLASS, type ThemeToggleProps } from "@/app/components/theme-toggle";
import { readPalette, savePalette, subscribePalette, type Palette } from "@/lib/storage/palette";

const serverPalette = (): Palette => "turf";

/** Switches the colour palette (Turf / Almond Eye); light and dark stay with ThemeToggle. */
export default function PaletteToggle({ tone = "default", className = "" }: ThemeToggleProps) {
  const palette = useSyncExternalStore(subscribePalette, readPalette, serverPalette);

  useEffect(() => {
    // Read storage again: the first pass after hydration still holds the server value.
    if (readPalette() === "almond") document.documentElement.setAttribute("data-palette", "almond");
    else document.documentElement.removeAttribute("data-palette");
  }, [palette]);

  const almond = palette === "almond";
  const label = `Colours: ${almond ? "Almond Eye" : "Turf"}. Switch to ${almond ? "Turf" : "Almond Eye"}.`;
  const toggle = () => savePalette(almond ? "turf" : "almond");
  const icon = <BowIcon filled={almond} className="h-4 w-4" />;

  if (tone === "topbar") {
    return (
      <button type="button" onClick={toggle} title={label} aria-label={label} className={`${TOPBAR_BUTTON_CLASS} ${className}`}>
        {icon}
      </button>
    );
  }

  return (
    <AppButton
      type="button"
      onPress={toggle}
      variant="secondary"
      iconOnly
      title={label}
      aria-label={label}
      className={`${HEADER_ICON_ACTION_CLASS} ${className}`}
    >
      {icon}
    </AppButton>
  );
}
