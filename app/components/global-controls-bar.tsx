"use client";

import GlobalTrackBar from "@/app/components/global-track-bar";
import ThemeToggle from "@/app/components/theme-toggle";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { HEADER_ACTION_CLASS } from "@/app/common/ui/primitives/header-action";
import { DownloadIcon, ScanTextIcon } from "@/app/common/ui/primitives/icons";
import { PresetManager } from "@/features/deck";

interface GlobalControlsBarProps {
  isCollapsed: boolean;
  onOpenImport: () => void;
  onOpenSkillScanner: () => void;
  onOpenCommandPalette?: () => void;
}

/** Shared desktop control bar for every application route. */
export default function GlobalControlsBar({ isCollapsed, onOpenImport, onOpenSkillScanner, onOpenCommandPalette }: GlobalControlsBarProps) {
  if (isCollapsed) return null;

  return (
    <section id="global-controls" aria-label="Global controls" className="hidden border-b border-[var(--border-hairline)] bg-[var(--graphite-surface)]/80 lg:block">
      <div className="mx-auto max-w-5xl px-3 py-2.5 sm:px-6">
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
          {onOpenCommandPalette && (
            <AppButton type="button" onPress={onOpenCommandPalette} className={HEADER_ACTION_CLASS} title="Quick search cards, skills, tracks, or OCR (⌘K)" variant="secondary">
              <span>Search</span>
              <kbd className="rounded border border-zinc-300/80 dark:border-white/15 bg-zinc-100 dark:bg-[#232325] px-1 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">⌘K</kbd>
            </AppButton>
          )}
          <AppButton type="button" onPress={onOpenImport} className={HEADER_ACTION_CLASS} title="Sync or Import Kyumaru Game Data" variant="secondary">
            <DownloadIcon className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Sync Data</span>
          </AppButton>
          <AppButton type="button" onPress={onOpenSkillScanner} className={HEADER_ACTION_CLASS} title="Scan a Japanese skill name to find its sources" variant="secondary">
            <ScanTextIcon className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Scan Skill</span>
          </AppButton>
          <PresetManager />
          <ThemeToggle />
        </div>
        <GlobalTrackBar />
      </div>
    </section>
  );
}
