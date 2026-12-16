"use client";

import { lazy, Suspense, type ReactNode, useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { DatabaseIcon, DeckIcon, LineageIcon, TrophyIcon } from "@/app/common/ui/primitives/icons";
import { SegmentedTabs, type SegmentedTabOption } from "@/app/common/ui/primitives/segmented-tabs";
import { DatabaseImportContext } from "./database-import-context";

const ImportModal = lazy(() => import("@/features/importer").then((m) => ({ default: m.ImportModal })));

export type DatabaseSubTab = "supports" | "characters" | "veterans";

const DATABASE_TAB_HREFS: Record<DatabaseSubTab, string> = {
  supports: "/supports",
  characters: "/characters",
  veterans: "/veterans",
};

const DATABASE_TABS: readonly {
  id: DatabaseSubTab;
  label: string;
  href: string;
  description: string;
  Icon: typeof DeckIcon;
}[] = [
  {
    id: "supports",
    label: "Supports",
    href: "/supports",
    description: "Support cards, limit breaks, skills & effects",
    Icon: DeckIcon,
  },
  {
    id: "characters",
    label: "Characters",
    href: "/characters",
    description: "Playable costumes, stats, evolutions & careers",
    Icon: LineageIcon,
  },
  {
    id: "veterans",
    label: "Trained Umas",
    href: "/veterans",
    description: "Hall of Fame roster, lineage sparks & runs",
    Icon: TrophyIcon,
  },
];

export interface DatabaseShellProps {
  activeTab: DatabaseSubTab;
  children: ReactNode;
  enableSpatialInspector?: boolean;
}

/**
 * Shared v2 shell for all Database routes (`/database`, `/supports/*`, `/characters/*`, `/veterans`).
 * Wraps content in `AppShellFrame` (full-width list/detail by default while keeping hover/sheet
 * `ApplicationSkillInspectorProvider` active), renders the `Supports | Characters | Trained Umas`
 * `SegmentedTabs` strip, and hosts a single lazy `ImportModal` instance for child views.
 */
export function DatabaseShell({
  activeTab,
  children,
  enableSpatialInspector = false,
}: DatabaseShellProps) {
  const router = useRouter();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const openImport = useCallback(() => setIsImportOpen(true), []);

  const tabOptions = useMemo<readonly SegmentedTabOption<DatabaseSubTab>[]>(
    () =>
      DATABASE_TABS.map(({ id, label, description, Icon }) => ({
        value: id,
        label,
        title: description,
        icon: (
          <Icon
            className={`h-3.5 w-3.5 ${
              activeTab === id ? "text-[var(--turf-ink)]" : "text-[var(--ink-3)]"
            }`}
          />
        ),
      })),
    [activeTab],
  );

  return (
    <AppShellFrame activeRoute="database" enableSpatialInspector={enableSpatialInspector}>
      <DatabaseImportContext.Provider value={{ openImport }}>
        <div className="flex flex-col gap-5">
          <nav
            aria-label="Database sections"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] pb-3"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--turf-soft)] text-[var(--turf-ink)]">
                <DatabaseIcon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-[var(--ink-1)]">
                Database
              </span>
            </div>

            <SegmentedTabs
              ariaLabel="Database sections"
              options={tabOptions}
              value={activeTab}
              onChange={(nextTab) => {
                router.push(DATABASE_TAB_HREFS[nextTab]);
              }}
              size="md"
              tone="surface"
            />
          </nav>

          {children}
        </div>

        {isImportOpen && (
          <Suspense fallback={null}>
            <ImportModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
          </Suspense>
        )}
      </DatabaseImportContext.Provider>
    </AppShellFrame>
  );
}
