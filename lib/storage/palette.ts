import { notifyLocalUpdate, subscribeLocalUpdates } from "./persistence";

export type Palette = "turf" | "almond";

/** Raw string (not JSON): the startup script in app/layout.tsx compares it directly. */
export const PALETTE_STORAGE_KEY = "almond_palette";
const PALETTE_EVENT = "almond_palette_updated";

/** Holds the choice for this visit when the browser refuses to store it. */
let unsavedPalette: Palette | null = null;

export function readPalette(): Palette {
  if (unsavedPalette) return unsavedPalette;
  try {
    return localStorage.getItem(PALETTE_STORAGE_KEY) === "almond" ? "almond" : "turf";
  } catch {
    return "turf";
  }
}

export function savePalette(palette: Palette): void {
  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, palette);
    unsavedPalette = null;
  } catch {
    unsavedPalette = palette;
  }
  notifyLocalUpdate(PALETTE_EVENT);
}

export function subscribePalette(handler: () => void): () => void {
  return subscribeLocalUpdates(PALETTE_EVENT, handler);
}
