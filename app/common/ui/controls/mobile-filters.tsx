"use client";

import { useState, type ReactNode } from "react";
import { MobileSheet } from "@/app/common/ui/controls/mobile-sheet";
import { FilterIcon } from "@/app/common/ui/primitives/icons";

export function MobileFilters({
  children,
  count = 0,
  title = "Skill filters",
  summary,
}: {
  children: ReactNode;
  count?: number;
  title?: string;
  summary?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex min-w-0 items-center gap-3 md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3 text-sm font-medium text-[var(--ink-1)] transition-colors duration-150 hover:bg-[var(--bg-raised)]"
          aria-haspopup="dialog"
        >
          <FilterIcon className="h-4 w-4 text-[var(--ink-2)]" />
          <span>Filters</span>
          {count > 0 && (
            <span className="rounded-md bg-[var(--sakura-soft)] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)]">
              {count}
            </span>
          )}
        </button>
        {summary && <span className="min-w-0 text-xs text-[var(--ink-3)]">{summary}</span>}
      </div>
      <div className="hidden md:contents">{children}</div>
      <MobileSheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="mobile-filter-controls flex flex-col gap-4">{children}</div>
      </MobileSheet>
    </>
  );
}
