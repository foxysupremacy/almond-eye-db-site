"use client";

import { Link as AriaLink } from "react-aria-components/Link";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { PlusIcon, SearchIcon, SidebarToggleIcon } from "@/app/common/ui/primitives/icons";
import { V2_NAV_ITEMS, type V2PrimaryRoute } from "@/app/tabs";
import type { DeckPreset } from "@/lib/deck/types";

export interface AppSidebarProps {
  activeRoute: V2PrimaryRoute;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenCommandPalette: () => void;
  onRoutePreload?: (href: string) => void;
  presets?: readonly DeckPreset[];
  activePresetId?: string;
  onSelectPreset?: (presetId: string) => void;
  onNewPreset?: () => void;
}

/**
 * Persistent v2 desktop left navigation rail (`232px` expanded <-> `56px` collapsed).
 * Mirrors the 5 top-level destinations in V2_NAV_ITEMS plus Saved Presets and `⌘K` search.
 */
export function AppSidebar({
  activeRoute,
  collapsed,
  onToggleCollapse,
  onOpenCommandPalette,
  onRoutePreload,
  presets = [],
  activePresetId,
  onSelectPreset,
  onNewPreset,
}: AppSidebarProps) {
  return (
    <aside
      aria-label="Application sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--border-hairline)] bg-[var(--graphite-surface)] transition-[width] duration-200 [transition-timing-function:var(--ease-graphite)] sticky top-0 h-dvh select-none z-30 ${
        collapsed ? "w-[56px]" : "w-[232px]"
      }`}
    >
      {/* Top Brand + Collapse Toggle */}
      <div
        className={`flex h-14 items-center border-b border-[var(--border-hairline)] ${collapsed ? "justify-center px-1.5" : "justify-between px-3"}`}
      >
        {!collapsed && (
          <AriaLink
            href="/deck"
            className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
          >
            <BrandMark />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                AlmondEye DB
              </p>
              <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 leading-none">
                v2 Telemetry
              </p>
            </div>
          </AriaLink>
        )}
        <AppButton
          type="button"
          variant="quiet"
          size="sm"
          iconOnly
          onPress={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="h-8 w-8 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <SidebarToggleIcon collapsed={collapsed} className="h-4 w-4" />
        </AppButton>
      </div>

      {/* ⌘K Search & OCR Trigger */}
      <div className={`pt-3 ${collapsed ? "px-2" : "px-3"}`}>
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Search & OCR Scanner (⌘K)"
          aria-label="Search cards, skills, tracks, or scan skill (⌘K)"
          className={`flex w-full items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] text-xs text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-white/15 dark:hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-emerald-500 cursor-pointer ${
            collapsed ? "h-9 justify-center px-0" : "h-8 justify-between px-2.5"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <SearchIcon className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Search / OCR…</span>}
          </span>
          {!collapsed && (
            <kbd className="rounded border border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-[#232325] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {/* 5 Top-Level Destinations */}
      <nav aria-label="Primary navigation" className={`mt-3 space-y-1 ${collapsed ? "px-2" : "px-3"}`}>
        {!collapsed && (
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Workspace
          </p>
        )}
        {V2_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <AriaLink
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              onHoverStart={() => onRoutePreload?.(item.href)}
              onFocus={() => onRoutePreload?.(item.href)}
              className={`group flex h-9 items-center rounded-lg text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
              } ${
                active
                  ? "bg-[var(--graphite-active)] text-zinc-950 font-semibold dark:text-zinc-50 shadow-2xs"
                  : "text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#19191b] dark:hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  active
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200"
                }`}
              />
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {active && (
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  )}
                </>
              )}
            </AriaLink>
          );
        })}
      </nav>

      {/* Saved Presets List */}
      {presets.length > 0 && (
        <div
          className={`mt-4 flex min-h-0 flex-1 flex-col border-t border-[var(--border-hairline)] pt-3 ${collapsed ? "px-2" : "px-3"}`}
        >
          <div
            className={`flex items-center pb-1.5 ${collapsed ? "justify-center" : "justify-between px-2"}`}
          >
            {!collapsed ? (
              <>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Saved Presets
                </span>
                {onNewPreset && (
                  <button
                    type="button"
                    onClick={onNewPreset}
                    title="New preset"
                    aria-label="Create new preset"
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-[#232325] dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <span
                title={`${presets.length} saved presets`}
                className="text-[10px] font-bold tabular-nums text-zinc-400 dark:text-zinc-500"
              >
                {presets.length}
              </span>
            )}
          </div>

          <ul aria-label="Saved presets" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-3 pr-0.5">
            {presets.map((preset) => {
              const isSelected = preset.id === activePresetId;
              const mainCount = preset.mainDeckIds.filter(Boolean).length;
              const parentCount = preset.parentDeckIds.filter(Boolean).length;
              return (
                <li key={preset.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPreset?.(preset.id)}
                    aria-current={isSelected ? "true" : undefined}
                    title={`${preset.name} (${mainCount}/6 Main · ${parentCount}/6 Parent)`}
                    className={`flex w-full items-center rounded-md text-left text-xs transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                      collapsed ? "h-8 justify-center px-0" : "gap-2 px-2 py-1.5"
                    } ${
                      isSelected
                        ? "bg-[var(--graphite-active)] font-semibold text-zinc-900 dark:text-zinc-100"
                        : "text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#19191b] dark:hover:text-zinc-200"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isSelected
                          ? "bg-emerald-500 ring-2 ring-emerald-500/25"
                          : mainCount > 0 || parentCount > 0
                            ? "bg-zinc-400 dark:bg-zinc-600"
                            : "border border-zinc-400 dark:border-zinc-600"
                      }`}
                    />
                    {!collapsed && (
                      <>
                        <span className="min-w-0 flex-1 truncate">{preset.name}</span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">
                          {mainCount}/{parentCount}
                        </span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}
