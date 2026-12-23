"use client";

import { AppV2MobileNav } from "@/app/common/ui/controls/app-v2-mobile-nav";
import { TabSkeleton } from "@/app/components/tab-skeleton";

/**
 * Route-level loading state for Database routes (`/database`, `/supports`, `/characters`, `/veterans`).
 */
export function CollectionRouteLoading({
  activeRoute: _activeRoute = "supports",
}: {
  activeRoute?: "supports" | "characters" | "veterans";
}) {
  return (
    <div className="app-shell flex min-h-dvh min-w-0 flex-col bg-[var(--bg-canvas)] text-[var(--ink-1)]">
      <main id="main-content" className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-6">
        <TabSkeleton />
      </main>
      <AppV2MobileNav activeRoute="database" />
    </div>
  );
}
