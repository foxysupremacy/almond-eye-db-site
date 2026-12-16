import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppShellHeader } from "@/app/common/ui/controls/app-shell-header";
import { AppSidebar } from "@/app/common/ui/controls/app-sidebar";
import { AppV2MobileNav } from "@/app/common/ui/controls/app-v2-mobile-nav";
import Footer from "@/app/components/footer";
import { resolveV2RouteFromPathname, V2_MOBILE_NAV_ITEMS, V2_NAV_ITEMS } from "@/app/tabs";

describe("v2 Shell & Navigation primitives", () => {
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

  it("renders AppSidebar with 232px/56px widths, ⌘K trigger, and Saved Presets", () => {
    const htmlExpanded = renderToStaticMarkup(
      <AppSidebar
        activeRoute="deck"
        collapsed={false}
        onToggleCollapse={() => {}}
        onOpenCommandPalette={() => {}}
        presets={[
          {
            id: "p1",
            name: "Tokyo 2400m Ace",
            mainDeckIds: [30308, null, null, null, null, null],
            parentDeckIds: [null, null, null, null, null, null],
            mainChainChoices: {},
            parentChainChoices: {},
            trackInfo: { trackId: 10006, courseId: 10606, runningStyle: 2, racerCount: 12 },
          },
        ]}
        activePresetId="p1"
      />,
    );
    expect(htmlExpanded).toContain("w-[232px]");
    expect(htmlExpanded).toContain("⌘K");
    expect(htmlExpanded).toContain("Tokyo 2400m Ace");
    expect(htmlExpanded).toContain('aria-current="page"');

    const htmlCollapsed = renderToStaticMarkup(
      <AppSidebar
        activeRoute="parenting"
        collapsed
        onToggleCollapse={() => {}}
        onOpenCommandPalette={() => {}}
      />,
    );
    expect(htmlCollapsed).toContain("w-[56px]");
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
});
