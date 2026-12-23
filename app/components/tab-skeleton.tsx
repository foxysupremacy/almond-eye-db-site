"use client";

import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";

/**
 * Suspense fallback for the lazy feature tabs. The fallback unmounts the
 * moment the chunk resolves, so only the enter + loop clips ever play here —
 * the exit clip cannot (see DESIGN.md §13.6).
 */
export function TabSkeleton() {
  return (
    <LoadingAnimation
      active
      label="Loading section"
      fill={false}
      className="min-h-[50vh]"
      fallback={<TabSkeletonLayout />}
    />
  );
}

function TabSkeletonLayout() {
  return (
    <div
      role="status"
      aria-label="Loading section"
      className="flex min-w-0 flex-col gap-5 animate-pulse"
    >
      {/* Top Banner / Controls bar skeleton */}
      <div className="flex flex-col items-stretch justify-between gap-4 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-4 shadow-[var(--card-shadow)] sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 rounded-lg bg-[var(--bg-subtle)]" />
          <div className="space-y-1.5">
            <div className="h-4 w-36 rounded-md bg-[var(--bg-subtle)]" />
            <div className="h-3 w-56 rounded-md bg-[var(--bg-subtle)] opacity-75" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 rounded-lg bg-[var(--bg-subtle)]" />
          <div className="h-8 w-20 rounded-lg bg-[var(--bg-subtle)]" />
        </div>
      </div>

      {/* Grid / Content skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-3 shadow-[var(--card-shadow)]"
          >
            <div className="aspect-square w-full rounded-lg bg-[var(--bg-subtle)]" />
            <div className="space-y-1">
              <div className="h-3.5 w-4/5 rounded-md bg-[var(--bg-subtle)]" />
              <div className="h-2.5 w-3/5 rounded-md bg-[var(--bg-subtle)] opacity-75" />
            </div>
            <div className="flex gap-1 pt-1">
              <div className="h-4 w-10 rounded-md bg-[var(--bg-subtle)]" />
              <div className="h-4 w-12 rounded-md bg-[var(--bg-subtle)]" />
            </div>
          </div>
        ))}
      </div>

      {/* Detail panel skeleton */}
      <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)]">
        <div className="h-4 w-48 rounded-md bg-[var(--bg-subtle)]" />
        <div className="space-y-2">
          <div className="h-3 w-full rounded-md bg-[var(--bg-subtle)] opacity-75" />
          <div className="h-3 w-5/6 rounded-md bg-[var(--bg-subtle)] opacity-75" />
          <div className="h-3 w-3/4 rounded-md bg-[var(--bg-subtle)] opacity-75" />
        </div>
      </div>
    </div>
  );
}
