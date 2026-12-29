"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components/Link";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import {
  ChevronDownIcon,
  DownloadIcon,
  FilterIcon,
  SearchIcon,
} from "@/app/common/ui/primitives/icons";
import PaletteToggle from "@/app/components/palette-toggle";
import ThemeToggle from "@/app/components/theme-toggle";
import { V2_NAV_ITEMS, type V2PrimaryRoute } from "@/app/tabs";

export interface AppTopBarProps {
  activeRoute: V2PrimaryRoute;
  onOpenCommandPalette: () => void;
  onOpenImport: () => void;
  onOpenMobileTools?: () => void;
  onRoutePreload?: (href: string) => void;
  /** Displayed on the compact desktop preset popover button. */
  activePresetName?: string;
  /** Rendered inside the desktop preset popover (e.g. `<PresetManager />`). */
  presetPopoverContent?: ReactNode;
  /** Optional override for theme toggle in tests or custom layouts. */
  themeToggle?: ReactNode;
}

/**
 * Sticky `56px` Turf Green Top Bar (Signature Turf Craft shell chrome).
 * - BrandMark + AlmondEyeDB wordmark
 * - 5 segmented primary routes (`Deck`, `Parenting`, `Race Lab`, `Rankings`, `Database`)
 * - Compact Preset popover, `Search ⌘K`, ThemeToggle, and gold crisp `Sync` CTA
 * - Responsive mobile actions (`Search` + `Build` tools sheet trigger)
 */
export function AppTopBar({
  activeRoute,
  onOpenCommandPalette,
  onOpenImport,
  onOpenMobileTools,
  onRoutePreload,
  activePresetName,
  presetPopoverContent,
  themeToggle,
}: AppTopBarProps) {
  const [presetOpen, setPresetOpen] = useState(false);
  const presetWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!presetOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (presetWrapRef.current?.contains(target)) return;
      // Do not dismiss when interacting with portaled AppSelect / AppDialog layers
      if (target.closest('[data-app-select-layer], [role="dialog"]')) return;
      setPresetOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (document.querySelector('[data-app-select-layer], [role="dialog"]')) return;
      setPresetOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [presetOpen]);

  return (
    <header className="[view-transition-name:app-header] sticky top-0 z-40 flex h-14 w-full shrink-0 items-center border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] px-3 text-[var(--topbar-ink)] sm:px-5">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 xl:gap-3">
        {/* Left: Brand + 5-Route Segmented Nav Rail */}
        <div className="flex min-w-0 items-center gap-2.5 xl:gap-4">
          <AriaLink
            href="/deck"
            onHoverStart={() => onRoutePreload?.("/deck")}
            onFocus={() => onRoutePreload?.("/deck")}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 text-[15px] font-semibold tracking-tight text-[var(--topbar-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/95 p-0.5">
              <BrandMark size="sm" className="h-6 w-6 rounded-md" />
            </span>
            <span className="whitespace-nowrap">
              AlmondEye<span className="ml-0.5 font-semibold text-[var(--topbar-accent)]">DB</span>
            </span>
          </AriaLink>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-0.5 rounded-xl bg-[var(--topbar-rail)] p-1 lg:inline-flex xl:gap-1"
          >
            {V2_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <AriaLink
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onHoverStart={() => onRoutePreload?.(item.href)}
                  onFocus={() => onRoutePreload?.(item.href)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80 xl:px-3 ${
                    active
                      ? "bg-[var(--topbar-active-bg)] font-semibold text-[var(--topbar-active-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                      : "font-medium text-[var(--topbar-ink)]/90 hover:bg-[var(--topbar-wash)]/14 hover:text-[var(--topbar-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </AriaLink>
              );
            })}
          </nav>
        </div>

        {/* Right: Desktop Utility Actions */}
        <div className="hidden shrink-0 items-center gap-1.5 lg:flex xl:gap-2">
          {presetPopoverContent && (
            <div ref={presetWrapRef} className="relative">
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={presetOpen}
                onClick={() => setPresetOpen((prev) => !prev)}
                title="Switch, manage, or share build presets"
                className="inline-flex h-8 max-w-[94px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/12 px-2.5 text-xs font-medium text-[var(--topbar-ink)] outline-none transition-[background-color,transform] duration-150 hover:bg-[var(--topbar-wash)]/20 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80 xl:max-w-[188px]"
              >
                <span className="truncate">{activePresetName || "Build preset"}</span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 shrink-0 opacity-80 transition-transform duration-150 ${
                    presetOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <div
                hidden={!presetOpen}
                role="region"
                aria-label="Build preset controls"
                className={`absolute right-0 top-[calc(100%+8px)] z-50 w-max min-w-[360px] max-w-[480px] rounded-xl border border-[var(--line-strong)] bg-[var(--bg-panel)] p-3 text-[var(--ink-1)] shadow-[var(--float-shadow)] ${
                  presetOpen ? "block" : "hidden"
                }`}
              >
                <p className="mb-2 text-xs font-semibold text-[var(--ink-2)]">Active build preset</p>
                {presetPopoverContent}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Search cards, skills, tracks, or scan skill (⌘K)"
            aria-label="Search cards, skills, tracks, or scan skill (⌘K)"
            className="inline-flex h-8 min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-black/15 bg-white px-2 text-xs font-medium text-[#3A2E39] outline-none transition-[background-color,transform] duration-150 hover:bg-[#FDFBF7] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80 xl:min-w-[164px] xl:gap-2 xl:px-2.5"
          >
            <span className="flex min-w-0 items-center gap-1.5 text-[#6E6470]">
              <SearchIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden truncate xl:inline">Search…</span>
            </span>
            <kbd className="rounded-md border border-[var(--topbar-key-line)] bg-[var(--topbar-key)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6E6470]">
              ⌘K
            </kbd>
          </button>

          <PaletteToggle tone="topbar" />
          {themeToggle ?? <ThemeToggle tone="topbar" />}

          <button
            type="button"
            onClick={onOpenImport}
            title="Sync or import Kyumaru game data"
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-black/15 bg-[var(--topbar-cta)] px-3 text-xs font-semibold text-[var(--topbar-cta-ink)] shadow-[var(--btn-sheen)] outline-none transition-[background-color,transform] duration-150 hover:bg-[var(--topbar-cta-hover)] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80"
          >
            <DownloadIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Sync</span>
          </button>
        </div>

        {/* Right: Mobile & Tablet Compact Actions (>= 44px Apple HIG touch targets) */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          <div className="hidden gap-1.5 sm:flex">
            <PaletteToggle tone="topbar" className="min-h-11 min-w-11" />
            {themeToggle ?? <ThemeToggle tone="topbar" className="min-h-11 min-w-11" />}
          </div>
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Search or scan skill"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/12 text-[var(--topbar-ink)] outline-none transition-colors duration-150 hover:bg-[var(--topbar-wash)]/20 focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80"
          >
            <SearchIcon className="h-4 w-4" />
          </button>
          {onOpenMobileTools && (
            <button
              type="button"
              onClick={onOpenMobileTools}
              aria-label="Build settings"
              aria-haspopup="dialog"
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/12 px-3 text-xs font-semibold text-[var(--topbar-ink)] outline-none transition-colors duration-150 hover:bg-[var(--topbar-wash)]/20 focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80"
            >
              <FilterIcon className="h-4 w-4" />
              <span>Build</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
