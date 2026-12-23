"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  SpatialInspectorDrawer,
  type SpatialInspectorDrawerProps,
} from "@/app/common/ui/controls/app-dialog";
import { AppTopBar } from "@/app/common/ui/controls/app-top-bar";
import { AppV2MobileNav } from "@/app/common/ui/controls/app-v2-mobile-nav";
import { useSpatialSkillInspector } from "@/app/common/ui/skills/details/skill-hover-card";
import { SpatialSkillInspector } from "@/app/common/ui/skills/details/spatial-skill-inspector";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import Footer from "@/app/components/footer";
import GlobalControlsBar from "@/app/components/global-controls-bar";
import { MobileBuildToolsSheet } from "@/app/components/mobile-build-tools-sheet";
import { resolveV2RouteFromPathname, type V2PrimaryRoute } from "@/app/tabs";
import {
  DeckProvider,
  PresetManager,
  PvpExpiredModal,
  SharedImportDialog,
  useDeckPresets,
} from "@/features/deck";
import { DeckContext } from "@/features/deck/state/deck-context";

export { SpatialInspectorDrawer, type SpatialInspectorDrawerProps };

const ImportModal = lazy(() => import("@/features/importer").then((m) => ({ default: m.ImportModal })));
const CommandPalette = lazy(() =>
  import("@/features/skill-scan").then((m) => ({ default: m.CommandPalette })),
);

/**
 * Connects `SpatialInspectorDrawer` + `GlobalControlsBar` to the live `SkillInspectorProvider`
 * so clicking any skill in `SkillLedger` automatically opens the 416px right drawer on desktop.
 */
function WorkspaceWithSpatialDrawer({
  children,
  enableSpatialInspector,
  controlsCollapsed,
  onToggleControls,
}: {
  children: ReactNode;
  enableSpatialInspector: boolean;
  controlsCollapsed: boolean;
  onToggleControls: () => void;
}) {
  const spatial = useSpatialSkillInspector();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPinned, setDrawerPinned] = useState(false);

  const pinnedTarget = spatial?.pinnedTarget ?? null;
  const clearPinned = spatial?.clearPinned;
  const lastTargetRef = useRef<typeof pinnedTarget>(null);

  // Reset drawer state if spatial inspector is disabled on the active route (e.g. /race-lab)
  useEffect(() => {
    if (!enableSpatialInspector) {
      setDrawerOpen(false);
      setDrawerPinned(false);
    }
  }, [enableSpatialInspector]);

  // Open automatically whenever a skill is clicked/pinned from any view (e.g. SkillLedger)
  useEffect(() => {
    if (!enableSpatialInspector) return;
    if (pinnedTarget && pinnedTarget !== lastTargetRef.current) {
      setDrawerOpen(true);
    }
    lastTargetRef.current = pinnedTarget;
  }, [enableSpatialInspector, pinnedTarget]);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
    setDrawerPinned(false);
    clearPinned?.();
  }, [clearPinned]);

  const handleToggleInspector = useCallback(() => {
    setDrawerOpen((prev) => {
      if (prev) {
        setDrawerPinned(false);
        return false;
      }
      return true;
    });
  }, []);

  const handleTogglePin = useCallback(() => {
    setDrawerPinned((prev) => !prev);
  }, []);

  const pinnedSkillLabel =
    spatial?.detail?.nameEn ??
    pinnedTarget?.fallbackSkill?.nameEn ??
    pinnedTarget?.fallbackSkill?.nameJp ??
    null;

  return (
    <>
      <GlobalControlsBar
        isCollapsed={controlsCollapsed}
        onToggleCollapse={onToggleControls}
        enableSpatialInspector={enableSpatialInspector}
        inspectorOpen={drawerOpen}
        pinnedSkillLabel={pinnedSkillLabel}
        onToggleInspector={handleToggleInspector}
      />

      <main
        id="main-content"
        className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-3 py-5 sm:px-5 sm:py-6"
      >
        {children}
      </main>

      <Footer />

      {enableSpatialInspector && (
        <SpatialInspectorDrawer
          open={drawerOpen}
          pinned={drawerPinned}
          onClose={handleCloseDrawer}
          onTogglePin={handleTogglePin}
        >
          <SpatialSkillInspector
            onClose={handleCloseDrawer}
            pinned={drawerPinned}
            onTogglePin={handleTogglePin}
          />
        </SpatialInspectorDrawer>
      )}
    </>
  );
}

export interface AppShellFrameProps {
  children: ReactNode;
  activeRoute?: V2PrimaryRoute;
  /** Disable on-demand right spatial inspector on routes that don't need it (e.g. /database). */
  enableSpatialInspector?: boolean;
}

function AppShellInner({
  children,
  activeRoute: routeOverride,
  enableSpatialInspector: enableSpatialInspectorProp,
}: AppShellFrameProps) {
  const pathname = usePathname() ?? "/deck";
  const router = useRouter();
  const activeRoute = routeOverride ?? resolveV2RouteFromPathname(pathname);
  const enableSpatialInspector = enableSpatialInspectorProp ?? activeRoute !== "race-lab";
  const { activePreset } = useDeckPresets();

  const [controlsCollapsed, setControlsCollapsed] = useState(false);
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
    } catch {}
  }, []);

  const toggleControls = useCallback(() => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("almond_controls_collapsed", String(next));
      } catch {}
      return next;
    });
  }, []);

  return (
    <ApplicationSkillInspectorProvider docked={enableSpatialInspector}>
      <div className="app-shell flex min-h-dvh min-w-0 flex-col bg-[var(--bg-canvas)] text-[var(--ink-1)] transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[400] focus:rounded-lg focus:bg-[var(--turf-fill)] focus:px-3 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>

        {/* Signature 56px Turf Green Top Bar (Desktop + Mobile) */}
        <AppTopBar
          activeRoute={activeRoute}
          onOpenCommandPalette={() => setPaletteState({ open: true, tab: "search" })}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenMobileTools={() => setMobileToolsOpen(true)}
          onRoutePreload={(href) => router.prefetch(href)}
          activePresetName={activePreset.name}
          presetPopoverContent={<PresetManager />}
        />
        <div className="almond-ribbon shrink-0" aria-hidden="true" />

        {/* Compact Race Context Ribbon + Full-Width Workspace + On-Demand Spatial Drawer */}
        <WorkspaceWithSpatialDrawer
          enableSpatialInspector={enableSpatialInspector}
          controlsCollapsed={controlsCollapsed}
          onToggleControls={toggleControls}
        >
          {children}
        </WorkspaceWithSpatialDrawer>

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
 * Persistent v2 Turf Craft Application Shell Frame.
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
