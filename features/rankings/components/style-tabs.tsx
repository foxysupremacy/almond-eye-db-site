"use client";

import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import type { StyleTab } from "../model/rankings-prefs";

export const STYLE_TABS: { id: StyleTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: 1, label: "Runner" },
  { id: 2, label: "Leader" },
  { id: 3, label: "Betweener" },
  { id: 4, label: "Chaser" },
];

const keyOf = (tab: StyleTab) => String(tab);
const tabOf = (key: string): StyleTab => (key === "all" ? "all" : (Number(key) as 1 | 2 | 3 | 4));

/** Running-style segmented control (single selection → radiogroup semantics). */
export function StyleTabs({ value, onChange, sticky }: { value: StyleTab; onChange(tab: StyleTab): void; sticky: boolean }) {
  return (
    <div className={`${sticky ? "sticky top-14 z-20 bg-[var(--bg-canvas)]/95 backdrop-blur-xs" : ""} -mx-1 overflow-x-auto px-1 py-1`}>
      <ToggleButtonGroup
        aria-label="Running style"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={new Set([keyOf(value)])}
        onSelectionChange={(keys) => {
          const next = [...keys][0];
          if (next != null) onChange(tabOf(String(next)));
        }}
        className="inline-flex min-w-max items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1"
      >
        {STYLE_TABS.map((tab) => (
          <ToggleButton
            key={keyOf(tab.id)}
            id={keyOf(tab.id)}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-xs font-medium text-[var(--ink-2)] outline-none transition-colors duration-150 hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] data-[selected]:bg-[var(--bg-panel)] data-[selected]:font-semibold data-[selected]:text-[var(--ink-1)] data-[selected]:shadow-[var(--card-shadow)] md:min-h-8"
          >
            {tab.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}
