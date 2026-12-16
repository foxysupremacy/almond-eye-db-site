"use client";

import { Link as AriaLink } from "react-aria-components/Link";
import { V2_NAV_ITEMS } from "@/app/tabs";

const RACE_LAB_SUB_TABS = V2_NAV_ITEMS.find((item) => item.id === "race-lab")?.subTabs ?? [
  { id: "visualizer", label: "Visualizer", href: "/race-lab" },
  { id: "stamina", label: "Stamina", href: "/race-lab/stamina" },
];

export interface RaceLabSubTabsProps {
  activeTab: "visualizer" | "stamina";
}

export function RaceLabSubTabs({ activeTab }: RaceLabSubTabsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--divider)] pb-3">
      <nav
        aria-label="Race Lab tabs"
        className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1 text-xs"
      >
        {RACE_LAB_SUB_TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <AriaLink
              key={tab.id}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-lg px-3 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
                isActive
                  ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                  : "font-medium text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              {tab.label}
            </AriaLink>
          );
        })}
      </nav>
    </div>
  );
}
