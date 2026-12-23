import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { SpatialInspectorDrawer } from "@/app/common/ui/controls/app-dialog";
import { AppShellHeader } from "@/app/common/ui/controls/app-shell-header";
import { AppTopBar } from "@/app/common/ui/controls/app-top-bar";
import { AppV2MobileNav } from "@/app/common/ui/controls/app-v2-mobile-nav";
import { AptitudeGradeGrid } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { FilterChip } from "@/app/common/ui/primitives/filter-chip";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { StatBarsPanel } from "@/app/common/ui/primitives/stat-bars-panel";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import Footer from "@/app/components/footer";
import GlobalControlsBar from "@/app/components/global-controls-bar";
import { resolveV2RouteFromPathname, V2_MOBILE_NAV_ITEMS, V2_NAV_ITEMS } from "@/app/tabs";

describe("v2 Turf Craft Shell & Navigation primitives", () => {
  it("defines 5 top-level destinations mirrored 1-to-1 on mobile without Library", () => {
    expect(V2_NAV_ITEMS.map((item) => item.label)).toEqual([
      "Deck",
      "Parenting",
      "Race Lab",
      "Rankings",
      "Database",
    ]);
    expect(V2_MOBILE_NAV_ITEMS.map((item) => item.label)).toEqual([
      "Deck",
      "Parenting",
      "Race Lab",
      "Rankings",
      "Database",
    ]);
    expect(resolveV2RouteFromPathname("/deck/parent")).toBe("deck");
    expect(resolveV2RouteFromPathname("/race-lab/stamina")).toBe("race-lab");
    expect(resolveV2RouteFromPathname("/supports/30308")).toBe("database");
  });

  it("renders sticky 56px Turf Green AppTopBar with 5 segmented routes, preset trigger, ⌘K search, and Sync CTA", () => {
    const html = renderToStaticMarkup(
      <AppTopBar
        activeRoute="deck"
        onOpenCommandPalette={() => {}}
        onOpenImport={() => {}}
        onOpenMobileTools={() => {}}
        activePresetName="Tokyo 2400 · Late Ace"
        presetPopoverContent={<div>Preset controls</div>}
      />,
    );

    expect(html).toContain("h-14");
    expect(html).toContain("bg-[var(--topbar-bg)]");
    expect(html).toContain("AlmondEye");
    expect(html).toContain("Deck");
    expect(html).toContain("Parenting");
    expect(html).toContain("Race Lab");
    expect(html).toContain("Rankings");
    expect(html).toContain("Database");
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Tokyo 2400 · Late Ace");
    expect(html).toContain("⌘K");
    expect(html).toContain("Sync");
    expect(html).toContain("Build");
  });

  it("renders compact Race Context Ribbon collapsed 1-line summary and Inspector trigger without duplicate topbar actions", () => {
    const collapsedHtml = renderToStaticMarkup(
      <GlobalControlsBar
        isCollapsed
        onToggleCollapse={() => {}}
        enableSpatialInspector
        inspectorOpen={false}
        onToggleInspector={() => {}}
        summaryOverride={{
          venueLabel: "Tokyo · Turf 2400m (Left)",
          styleLabel: "Late Surger",
          racerCount: 12,
          eventLabel: "Spring CM",
          noDebuffs: true,
          courseLength: 2400,
        }}
      />,
    );

    expect(collapsedHtml).toContain('data-collapsed="true"');
    expect(collapsedHtml).toContain("Tokyo · Turf 2400m (Left)");
    expect(collapsedHtml).toContain("Late Surger");
    expect(collapsedHtml).toContain("12 racers");
    expect(collapsedHtml).toContain("Spring CM · No Debuff");
    expect(collapsedHtml).toContain("Spatial Inspector");
    expect(collapsedHtml).toContain("2400m");
    expect(collapsedHtml).not.toContain("Sync Data");
    expect(collapsedHtml).not.toContain("Scan Skill");
    expect(collapsedHtml).not.toContain("⌘K");
  });

  it("renders On-Demand SpatialInspectorDrawer closed by default, open with backdrop, and pinned without blocking backdrop", () => {
    const closedHtml = renderToStaticMarkup(
      <SpatialInspectorDrawer open={false} pinned={false} onClose={() => {}} onTogglePin={() => {}}>
        <div>Inspector Body</div>
      </SpatialInspectorDrawer>,
    );
    expect(closedHtml).toContain('data-open="false"');
    expect(closedHtml).toContain("translate-x-[102%]");
    expect(closedHtml).toContain("w-[416px]");

    const openHtml = renderToStaticMarkup(
      <SpatialInspectorDrawer open pinned={false} onClose={() => {}} onTogglePin={() => {}}>
        <div>Inspector Body</div>
      </SpatialInspectorDrawer>,
    );
    expect(openHtml).toContain('data-open="true"');
    expect(openHtml).toContain("translate-x-0");
    expect(openHtml).toContain('data-testid="spatial-drawer-backdrop"');

    const pinnedHtml = renderToStaticMarkup(
      <SpatialInspectorDrawer open pinned onClose={() => {}} onTogglePin={() => {}}>
        <div>Inspector Body</div>
      </SpatialInspectorDrawer>,
    );
    expect(pinnedHtml).toContain('data-pinned="true"');
    expect(pinnedHtml).not.toContain('data-testid="spatial-drawer-backdrop"');
  });

  it("dismisses open SpatialInspectorDrawer via Escape key and backdrop click when unpinned", async () => {
    const wasRegistered = typeof window !== "undefined" && typeof document !== "undefined";
    const prevActEnv = (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT;
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    if (!wasRegistered) {
      GlobalRegistrator.register({ width: 1440, height: 900, url: "http://localhost/" });
    }
    try {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      let closeCount = 0;
      const onClose = () => {
        closeCount += 1;
      };

      await act(async () => {
        root.render(
          <SpatialInspectorDrawer open pinned={false} onClose={onClose} onTogglePin={() => {}}>
            <div>Inspector Body</div>
          </SpatialInspectorDrawer>,
        );
      });

      const backdrop = container.querySelector('[data-testid="spatial-drawer-backdrop"]') as HTMLElement | null;
      expect(backdrop).not.toBeNull();
      await act(async () => {
        backdrop?.click();
      });
      expect(closeCount).toBe(1);

      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(closeCount).toBe(2);

      await act(async () => {
        root.unmount();
      });
      container.remove();
    } finally {
      (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
      if (!wasRegistered) {
        GlobalRegistrator.unregister();
      }
    }
  });

  it("bootstraps Light-first Turf Daylight theme when almond_theme is unset while honoring dark/light/system", () => {
    const layoutPath = fileURLToPath(new URL("../layout.tsx", import.meta.url));
    const layoutSource = readFileSync(layoutPath, "utf8");
    expect(layoutSource).toContain("Plus+Jakarta+Sans");
    expect(layoutSource).toContain("JetBrains+Mono");

    const scriptMatch = layoutSource.match(/const THEME_BOOTSTRAP_SCRIPT = `([^`]+)`;/);
    expect(scriptMatch).not.toBeNull();
    const bootstrapCode = scriptMatch![1];

    const runBootstrap = (stored: string | null, prefersDark: boolean) => {
      const classes = new Set<string>(["dark"]);
      const fakeLocalStorage = { getItem: () => stored };
      const fakeWindow = {
        matchMedia: () => ({ matches: prefersDark }),
        addEventListener: () => {},
      };
      const fakeDocument = {
        documentElement: {
          classList: {
            add: (c: string) => classes.add(c),
            remove: (c: string) => classes.delete(c),
          },
        },
      };
      const fn = new Function("localStorage", "window", "document", bootstrapCode);
      fn(fakeLocalStorage, fakeWindow, fakeDocument);
      return classes.has("dark");
    };

    // Unset defaults to Light even if OS prefers dark
    expect(runBootstrap(null, true)).toBe(false);
    expect(runBootstrap(null, false)).toBe(false);
    // Explicit user overrides honored
    expect(runBootstrap("dark", false)).toBe(true);
    expect(runBootstrap("light", true)).toBe(false);
    expect(runBootstrap("system", true)).toBe(true);
    expect(runBootstrap("system", false)).toBe(false);
  });

  it("renders shared Turf Craft primitives with unified 12px/8px/6px radius scale", () => {
    const cardHtml = renderToStaticMarkup(
      <SurfaceCard padding="md" interactive>
        Panel content
      </SurfaceCard>,
    );
    expect(cardHtml).toContain("rounded-xl");
    expect(cardHtml).toContain("bg-[var(--bg-panel)]");

    const chipHtml = renderToStaticMarkup(
      <FilterChip active count={6}>
        Gold
      </FilterChip>,
    );
    expect(chipHtml).toContain("rounded-lg");
    expect(chipHtml).not.toContain("rounded-full");
    expect(chipHtml).toContain("bg-[var(--sakura-fill)]");

    const btnHtml = renderToStaticMarkup(<AppButton variant="primary">Share build</AppButton>);
    expect(btnHtml).toContain("rounded-lg");
    expect(btnHtml).toContain("bg-[var(--turf-fill)]");
    expect(btnHtml).toContain("min-h-11");

    const tabsHtml = renderToStaticMarkup(
      <SegmentedTabs
        ariaLabel="View mode"
        value="unified"
        onChange={() => {}}
        options={[
          { value: "unified", label: "Unified" },
          { value: "card", label: "By Card" },
        ]}
      />,
    );
    expect(tabsHtml).toContain("rounded-xl");
    expect(tabsHtml).toContain("rounded-lg");

    const aptHtml = renderToStaticMarkup(
      <AptitudeGradeGrid aptitude={["A", "G", "B", "A", "A", "B", "E", "A", "A", "C"]} />,
    );
    expect(aptHtml).toContain("rounded-md");
    expect(aptHtml).toContain("var(--gA)");
    expect(aptHtml).toContain("var(--gG)");

    const statsHtml = renderToStaticMarkup(
      <StatBarsPanel stats={[108, 96, 102, 88, 104]} growthRates={[10, 0, 20, 0, 0]} />,
    );
    expect(statsHtml).toContain("var(--st-spd)");
    expect(statsHtml).toContain("+10%");
    expect(statsHtml).toContain("+20%");
  });

  it("renders 5-item mobile bottom nav without Library sheet", () => {
    const html = renderToStaticMarkup(<AppV2MobileNav activeRoute="race-lab" />);
    expect(html).toContain("grid-cols-5");
    expect(html).not.toContain("Library");
    expect(html).toContain('href="/race-lab"');
    expect(html).toContain('aria-current="page"');
  });

  it("removes unwired MenuIcon button from AppShellHeader", () => {
    const html = renderToStaticMarkup(
      <AppShellHeader
        activeRoute="main"
        isControlsCollapsed={false}
        mobileTitle="Main Deck"
        onToggleControls={() => {}}
      />,
    );
    expect(html).not.toContain('aria-label="Menu"');
  });

  it("fixes footer links to point to valid routes and real GitHub repo", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).not.toContain("/tournament_swiss_schedule.html");
    expect(html).not.toContain('href="#parent"');
    expect(html).toContain('href="/#parenting"');
    expect(html).toContain("https://github.com/foxysupremacy/almond-eye-db-site");
  });

  it("keeps base link reset inside @layer base so Tailwind v4 text-* utilities work on AppTopBar active links", () => {
    const cssPath = fileURLToPath(new URL("../globals.css", import.meta.url));
    const css = readFileSync(cssPath, "utf8");
    expect(css).toContain("@layer base {");
    expect(/\n\na \{\n\s*color: inherit;\n\}/.test(css)).toBe(false);
  });

  it("omits Spatial Inspector button when enableSpatialInspector is false and disables it on Race Lab routes", () => {
    const html = renderToStaticMarkup(
      <GlobalControlsBar
        isCollapsed={true}
        onToggleCollapse={() => {}}
        enableSpatialInspector={false}
        onToggleInspector={() => {}}
        summaryOverride={{
          venueLabel: "Tokyo · Turf 2400m",
          styleLabel: "Front Runner",
          racerCount: 9,
          courseLength: 2400,
        }}
      />,
    );
    expect(html).not.toContain("Spatial Inspector");
    expect(html).not.toContain('aria-controls="spatial-inspector-drawer"');

    const raceLabPage = readFileSync(fileURLToPath(new URL("../race-lab/page.tsx", import.meta.url)), "utf8");
    const staminaPage = readFileSync(fileURLToPath(new URL("../race-lab/stamina/page.tsx", import.meta.url)), "utf8");
    expect(raceLabPage).toContain("enableSpatialInspector={false}");
    expect(staminaPage).toContain("enableSpatialInspector={false}");
  });
});
