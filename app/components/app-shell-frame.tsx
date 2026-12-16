"use client";

import { usePathname, useRouter } from "next/navigation";
import { lazy, type ReactNode, Suspense, useContext, useEffect, useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppSidebar } from "@/app/common/ui/controls/app-sidebar";
import { AppV2MobileNav } from "@/app/common/ui/controls/app-v2-mobile-nav";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { ChevronDownIcon, FilterIcon, PinIcon, SearchIcon } from "@/app/common/ui/primitives/icons";
import { SpatialSkillInspector } from "@/app/common/ui/skills/details/spatial-skill-inspector";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import Footer from "@/app/components/footer";
import GlobalControlsBar from "@/app/components/global-controls-bar";
import { MobileBuildToolsSheet } from "@/app/components/mobile-build-tools-sheet";
import { resolveV2RouteFromPathname, V2_NAV_ITEMS, type V2PrimaryRoute } from "@/app/tabs";
import { DeckProvider, PvpExpiredModal, SharedImportDialog, useDeckPresets } from "@/features/deck";
import { DeckContext } from "@/features/deck/state/deck-context";

const ImportModal = lazy(() => import("@/features/importer").then((m) => ({ default: m.ImportModal })));
const CommandPalette = lazy(() =>
  import("@/features/skill-scan").then((m) => ({ default: m.CommandPalette })),
);

export interface AppShellFrameProps {
  children: ReactNode;
  activeRoute?: V2PrimaryRoute;
  /** Hide docked right spatial inspector on routes that don't need it (e.g. /database). */
  enableSpatialInspector?: boolean;
}

function AppShellInner({
  children,
  activeRoute: routeOverride,
  enableSpatialInspector = true,
}: AppShellFrameProps) {
  const pathname = usePathname() ?? "/deck";
  const router = useRouter();
  const activeRoute = routeOverride ?? resolveV2RouteFromPathname(pathname);
  const activeItem = V2_NAV_ITEMS.find((item) => item.id === activeRoute) ?? V2_NAV_ITEMS[0];

  const { presets, activePresetId, setActivePresetId, addPreset } = useDeckPresets();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(Boolean(activeItem.autoCollapseSidebar));
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [paletteState, setPaletteState] = useState<{ open: boolean; tab: "search" | "ocr" }>({
    open: false,
    tab: "search",
  });
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  useEffect(() => {
    try {
      const savedControls = localStorage.getItem("almond_controls_collapsed");
      if (savedControls === "true") setControlsCollapsed(true);
      const savedInspector = localStorage.getItem("almond_inspector_collapsed");
      if (savedInspector === "true") setInspectorOpen(false);
    } catch {}
  }, []);

  useEffect(() => {
    if (activeItem.autoCollapseSidebar) {
      setSidebarCollapsed(true);
      return;
    }
    try {
      const saved = localStorage.getItem("almond_sidebar_collapsed");
      setSidebarCollapsed(saved === "true");
    } catch {}
  }, [activeItem.autoCollapseSidebar]);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (!activeItem.autoCollapseSidebar) {
        try {
          localStorage.setItem("almond_sidebar_collapsed", String(next));
        } catch {}
      }
      return next;
    });
  };

  const toggleControls = () => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("almond_controls_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  const toggleInspector = () => {
    setInspectorOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("almond_inspector_collapsed", String(!next));
      } catch {}
      return next;
    });
  };

  return (
    <ApplicationSkillInspectorProvider docked={enableSpatialInspector && inspectorOpen}>
      <div className="app-shell flex min-h-dvh min-w-0 bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[400] focus:rounded-lg focus:bg-emerald-700 focus:p-3 focus:text-white"
        >
          Skip to content
        </a>

        {/* Left Collapsible Sidebar (Desktop) */}
        <AppSidebar
          activeRoute={activeRoute}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
          onOpenCommandPalette={() => setPaletteState({ open: true, tab: "search" })}
          onRoutePreload={(href) => router.prefetch(href)}
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={setActivePresetId}
          onNewPreset={() => {
            const id = addPreset();
            setActivePresetId(id);
          }}
        />

        {/* Center Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--graphite-surface)]/95 px-4 backdrop-blur-md lg:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
                  AlmondEye DB
                </p>
                <h1 className="truncate text-base font-semibold">{activeItem.label}</h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <AppButton
                type="button"
                variant="quiet"
                size="sm"
                iconOnly
                aria-label="Search or scan skill"
                onPress={() => setPaletteState({ open: true, tab: "search" })}
              >
                <SearchIcon className="h-4 w-4" />
              </AppButton>
              <AppButton
                type="button"
                variant="quiet"
                size="md"
                aria-label="Build settings"
                aria-haspopup="dialog"
                onPress={() => setMobileToolsOpen(true)}
              >
                <FilterIcon className="h-5 w-5" />
                <span>Build</span>
              </AppButton>
            </div>
          </header>

          {/* Desktop Global Context Bar Header */}
          <div className="hidden items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--graphite-surface)]/80 px-4 py-1.5 lg:flex">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{activeItem.label}</span>
            <div className="flex items-center gap-1.5">
              <AppButton
                type="button"
                variant="quiet"
                size="sm"
                onPress={toggleControls}
                aria-expanded={!controlsCollapsed}
                aria-controls="global-controls"
                className="h-7 px-2 text-xs"
              >
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 transition-transform duration-200 ease-in-out-cubic ${
                    controlsCollapsed ? "" : "rotate-180"
                  }`}
                />
                <span>Race Context</span>
              </AppButton>
              {enableSpatialInspector && (
                <AppButton
                  type="button"
                  variant="quiet"
                  size="sm"
                  onPress={toggleInspector}
                  aria-expanded={inspectorOpen}
                  className="hidden h-7 px-2 text-xs xl:inline-flex"
                >
                  <PinIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{inspectorOpen ? "Hide Inspector" : "Inspector"}</span>
                </AppButton>
              )}
            </div>
          </div>

          <GlobalControlsBar
            isCollapsed={controlsCollapsed}
            onOpenImport={() => setIsImportOpen(true)}
            onOpenSkillScanner={() => setPaletteState({ open: true, tab: "ocr" })}
            onOpenCommandPalette={() => setPaletteState({ open: true, tab: "search" })}
          />

          <main
            id="main-content"
            className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-6"
          >
            {children}
          </main>

          <Footer />
        </div>

        {/* Docked Right Spatial Skill Inspector (xl+) */}
        {enableSpatialInspector && inspectorOpen && (
          <aside
            aria-label="Docked spatial skill inspector"
            className="hidden w-[360px] shrink-0 sticky top-0 h-dvh xl:flex flex-col"
          >
            <SpatialSkillInspector onClose={toggleInspector} />
          </aside>
        )}

        {/* 1-to-1 5-Item Mobile Bottom Bar */}
        <AppV2MobileNav activeRoute={activeRoute} onRoutePreload={(href) => router.prefetch(href)} />

        {/* Mobile Build Tools Sheet */}
        <MobileBuildToolsSheet
          open={mobileToolsOpen}
          onClose={() => setMobileToolsOpen(false)}
          onOpenImport={() => {
            setMobileToolsOpen(false);
            setIsImportOpen(true);
          }}
          onOpenSkillScanner={() => {
            setMobileToolsOpen(false);
            setPaletteState({ open: true, tab: "ocr" });
          }}
        />

        {/* Shared URL Import & Expired PvP Dialogs */}
        <SharedImportDialog />
        <PvpExpiredModal />

        {/* Unified Kyumaru Importer */}
        {isImportOpen && (
          <Suspense fallback={null}>
            <ImportModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
          </Suspense>
        )}

        {/* Global ⌘K Command Palette + Integrated OCR Scanner */}
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={paletteState.open}
            initialTab={paletteState.tab}
            onClose={() => setPaletteState((prev) => ({ ...prev, open: false }))}
            onOpenChange={(open) => setPaletteState((prev) => ({ ...prev, open }))}
          />
        </Suspense>
      </div>
    </ApplicationSkillInspectorProvider>
  );
}

/**
 * Persistent v2 Application Shell Frame.
 * Automatically reuses an ancestor DeckProvider if already mounted, or creates one.
 */
export function AppShellFrame(props: AppShellFrameProps) {
  const existingDeck = useContext(DeckContext);
  if (existingDeck) {
    return <AppShellInner {...props} />;
  }
  return (
    <DeckProvider>
      <AppShellInner {...props} />
    </DeckProvider>
  );
}
