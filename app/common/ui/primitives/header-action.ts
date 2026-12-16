/** Shared Crisp Surface control styling for header/toolbar action controls (`8px` radius). */
export const HEADER_ACTION_CLASS =
  "inline-flex min-h-11 md:min-h-8 h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-1)] transition-colors duration-150 hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/70 cursor-pointer";

export const HEADER_ICON_ACTION_CLASS = `${HEADER_ACTION_CLASS} w-11 md:w-8 px-0`;
