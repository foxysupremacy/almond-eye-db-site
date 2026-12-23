import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const css = read("./globals.css");

function tokens(selector: string): Map<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`Missing CSS block: ${selector}`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return new Map([...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));
}

const turfLight = tokens(":root");
const turfDark = new Map([...turfLight, ...tokens(".dark")]);
const almondLightOwn = tokens('[data-palette="almond"]');
const almondDarkOwn = tokens('.dark[data-palette="almond"]');
const almondLight = new Map([...turfLight, ...almondLightOwn]);
const almondDark = new Map([...turfDark, ...almondLightOwn, ...almondDarkOwn]);

function resolve(theme: Map<string, string>, name: string): string {
  const value = theme.get(name);
  if (!value) throw new Error(`Missing token ${name}`);
  const alias = value.match(/^var\((--[\w-]+)\)$/);
  return (alias ? resolve(theme, alias[1]) : value).toLowerCase();
}

type Rgb = [number, number, number];

/** Parses hex or rgba(), compositing translucent colours over `under`. */
function rgb(value: string, under: Rgb = [255, 255, 255]): Rgb {
  if (value.startsWith("#")) {
    return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
  }
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number);
  return [r, g, b].map((channel, i) => channel * a + under[i] * (1 - a)) as Rgb;
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(theme: Map<string, string>, ink: string, surface: string): number {
  const panel = rgb(resolve(theme, "--bg-panel"));
  const back = rgb(resolve(theme, surface), panel);
  const front = ink.startsWith("--") ? rgb(resolve(theme, ink), back) : rgb(ink);
  const [hi, lo] = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = "#ffffff";
const TEXT_PAIRS: [ink: string, surface: string][] = [
  ...["--bg-canvas", "--bg-subtle", "--bg-panel", "--bg-raised"].flatMap((surface) =>
    ["--ink-1", "--ink-2", "--ink-3"].map((ink): [string, string] => [ink, surface]),
  ),
  ["--ink-1", "--turf-soft"],
  ["--ink-1", "--sakura-soft"],
  ["--topbar-ink", "--topbar-bg"],
  ["--topbar-accent", "--topbar-bg"],
  ["#6e6470", "--topbar-key"],
  ["--topbar-active-ink", "--topbar-active-bg"],
  ["--topbar-cta-ink", "--topbar-cta"],
  ["--topbar-cta-ink", "--topbar-cta-hover"],
  [WHITE, "--turf-fill"],
  [WHITE, "--turf-hover"],
  [WHITE, "--turf-dark"],
  ["--turf-ink", "--turf-soft"],
  ["--turf-ink", "--bg-panel"],
  ["--turf-ink", "--bg-canvas"],
  [WHITE, "--sakura-fill"],
  [WHITE, "--sakura-dark"],
  ["--sakura-ink", "--sakura-soft"],
  ["--sakura-ink", "--bg-panel"],
  ["--sakura-text", "--bg-panel"],
  [WHITE, "--danger-fill"],
  [WHITE, "--danger-dark"],
  ["--danger-ink", "--danger-soft"],
  ["--danger-ink", "--bg-panel"],
  ["--danger-text", "--bg-panel"],
  ["--danger-text", "--bg-canvas"],
  ["--game-pink-ink", "--game-pink-soft"],
  ["--game-pink-ink", "--bg-panel"],
  ["--game-green-ink", "--game-green-soft"],
  ["--game-green-ink", "--bg-panel"],
  ["#2e1f08", "--gold"],
  ["--gold-dark", "--gold-soft"],
  ["--gold-dark", "--bg-panel"],
  ["--pill-event-fg", "--pill-event-bg"],
  ["--pill-hint-fg", "--pill-hint-bg"],
  ["--pill-unique-fg", "--pill-unique-bg"],
  ["--pill-inherit-fg", "--pill-inherit-bg"],
];

describe("Almond Eye palette", () => {
  for (const [name, theme] of [["Sky dress", almondLight], ["Night race", almondDark]] as const) {
    it(`${name} keeps every text pair at 4.5:1 or better`, () => {
      const failures = TEXT_PAIRS.map(([ink, surface]) => ({ pair: `${ink} on ${surface}`, ratio: contrast(theme, ink, surface) }))
        .filter(({ ratio }) => ratio < 4.5)
        .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`);
      expect(failures).toEqual([]);
    });
  }

  it("overrides the same tokens in light and dark so no light colour leaks into dark mode", () => {
    expect([...almondDarkOwn.keys()].sort()).toEqual([...almondLightOwn.keys()].sort());
  });

  it("leaves data colours alone", () => {
    const data = /^--(g[S-SA-G]|st-|phase-|course-|track-)/;
    expect([...almondLightOwn.keys()].filter((key) => data.test(key))).toEqual([]);
  });

  it("keeps spark and rarity colours identical to Turf in both modes", () => {
    const game = [...turfLight.keys()].filter((key) => key.startsWith("--game-"));
    expect(game.length).toBeGreaterThan(0);
    for (const key of game) {
      expect(`${key} ${resolve(almondLight, key)}`).toBe(`${key} ${resolve(turfLight, key)}`);
      expect(`${key} ${resolve(almondDark, key)}`).toBe(`${key} ${resolve(turfDark, key)}`);
    }
  });

  it("does not move Turf's own colours", () => {
    const expected = [
      ["--topbar-bg", "#347b1e", "#27541b"],
      ["--topbar-ink", "#ffffff", "#ffffff"],
      ["--topbar-wash", "#ffffff", "#ffffff"],
      ["--topbar-key", "#f3ebdc", "#f3ebdc"],
      ["--topbar-key-line", "#e4dacb", "#e4dacb"],
      ["--topbar-accent", "#ffe7b3", "#ffe7b3"],
      ["--topbar-star", "#f2a93b", "#f0b048"],
      ["--topbar-cta", "#f2a93b", "#f0b048"],
      ["--topbar-cta-hover", "#e69c2c", "#f5bc5e"],
      ["--topbar-cta-ink", "#2e1f08", "#2e1f08"],
      ["--bg-canvas", "#fbf5ea", "#171319"],
      ["--turf-fill", "#347b1e", "#3d8a24"],
      ["--sakura-fill", "#c23b6a", "#c84372"],
      ["--sakura-ink", "#a62f59", "#f9a8c4"],
      ["--danger-fill", "#c23b6a", "#c84372"],
      ["--danger-ink", "#a62f59", "#f9a8c4"],
      ["--game-pink-fill", "#c23b6a", "#c84372"],
      ["--game-green-fill", "#347b1e", "#3d8a24"],
    ];
    for (const [key, light, dark] of expected) {
      expect([key, resolve(turfLight, key), resolve(turfDark, key)]).toEqual([key, light, dark]);
    }
  });
});

describe("palette startup script", () => {
  const code = read("./layout.tsx").match(/const THEME_BOOTSTRAP_SCRIPT = `([^`]+)`;/)![1];

  function boot(getItem: (key: string) => string | null) {
    const attributes = new Map<string, string>();
    const classes = new Set<string>();
    new Function("localStorage", "window", "document", code)(
      { getItem },
      { matchMedia: () => ({ matches: false }), addEventListener: () => {} },
      {
        documentElement: {
          classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
          setAttribute: (k: string, v: string) => attributes.set(k, v),
          removeAttribute: (k: string) => attributes.delete(k),
        },
      },
    );
    return { palette: attributes.get("data-palette"), dark: classes.has("dark") };
  }

  const stored = (values: Record<string, string>) => boot((key) => values[key] ?? null);

  it("applies Almond Eye before first paint, independent of dark mode", () => {
    expect(stored({ almond_palette: "almond" })).toEqual({ palette: "almond", dark: false });
    expect(stored({ almond_palette: "almond", almond_theme: "dark" })).toEqual({ palette: "almond", dark: true });
  });

  it("falls back to Turf when unset, corrupt, or storage is blocked", () => {
    expect(stored({}).palette).toBeUndefined();
    expect(stored({ almond_palette: "turf" }).palette).toBeUndefined();
    expect(stored({ almond_palette: '{"x":1}' }).palette).toBeUndefined();
    expect(boot(() => { throw new Error("blocked"); }).palette).toBeUndefined();
  });
});
