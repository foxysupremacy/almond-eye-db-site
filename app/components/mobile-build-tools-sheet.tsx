"use client";

import { AppButton } from "@/app/common/ui/controls/app-button";
import { MobileSheet } from "@/app/common/ui/controls/mobile-sheet";
import { DownloadIcon, ScanTextIcon } from "@/app/common/ui/primitives/icons";
import { GlobalRaceControls } from "@/app/components/global-track-bar";
import PaletteToggle from "@/app/components/palette-toggle";
import ThemeToggle from "@/app/components/theme-toggle";
import { PresetManager } from "@/features/deck";

interface MobileBuildToolsSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenImport: () => void;
  onOpenSkillScanner: () => void;
}

/** Shared mobile home for target-race, preset, import, scan, and theme controls. */
export function MobileBuildToolsSheet({
  open,
  onClose,
  onOpenImport,
  onOpenSkillScanner,
}: MobileBuildToolsSheetProps) {
  return (
    <MobileSheet
      open={open}
      onClose={onClose}
      title="Your build"
      description="Choose a target race, switch builds, share your deck, or import your collection."
    >
      <MobileBuildToolsContent
        onOpenImport={onOpenImport}
        onOpenSkillScanner={onOpenSkillScanner}
      />
    </MobileSheet>
  );
}

/** Content is separate so the shared controls can be rendered and verified without an overlay portal. */
export function MobileBuildToolsContent({
  onOpenImport,
  onOpenSkillScanner,
}: Pick<MobileBuildToolsSheetProps, "onOpenImport" | "onOpenSkillScanner">) {
  return (
    <div className="mobile-build-tools space-y-5">
      <section aria-labelledby="mobile-target-race-heading" className="space-y-3">
        <h2 id="mobile-target-race-heading" className="text-sm font-semibold text-[var(--ink-1)]">
          Target race
        </h2>
        <GlobalRaceControls layout="stacked" />
      </section>
      <PresetManager />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--divider)] pt-4">
        <div className="flex flex-wrap gap-2">
          <AppButton type="button" variant="secondary" size="md" onPress={onOpenImport}>
            <DownloadIcon className="h-4 w-4 text-[var(--turf-ink)]" />
            <span>Import game data</span>
          </AppButton>
          <AppButton type="button" variant="secondary" size="md" onPress={onOpenSkillScanner}>
            <ScanTextIcon className="h-4 w-4 text-[var(--turf-ink)]" />
            <span>Scan skill</span>
          </AppButton>
        </div>
        <div className="flex gap-2">
          <PaletteToggle />
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
