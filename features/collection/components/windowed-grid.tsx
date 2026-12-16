"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";

export interface WindowedGridProps<T> {
  items: readonly T[];
  renderItem: (item: T, index: number) => ReactNode;
  getKey: (item: T, index: number) => string | number;
  /** Initial number of items rendered in the DOM (default 48). */
  initialCount?: number;
  /** Number of additional items appended per scroll/click batch (default 48). */
  batchSize?: number;
  /** Change this key when filters/sorts change to reset the visible window. */
  resetKey?: string;
  id?: string;
  className?: string;
  itemLabel?: string;
}

/**
 * Zero-dependency windowed grid that keeps the initial DOM lightweight (<= 48 items)
 * and loads subsequent batches smoothly via IntersectionObserver or explicit click.
 */
export function WindowedGrid<T>({
  items,
  renderItem,
  getKey,
  initialCount = 48,
  batchSize = 48,
  resetKey = "",
  id,
  className = "grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3.5 md:grid-cols-5 lg:grid-cols-6",
  itemLabel = "items",
}: WindowedGridProps<T>) {
  const [visibleCount, setVisibleCount] = useState(initialCount);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(initialCount);
  }, [resetKey, initialCount]);

  const effectiveCount = Math.min(visibleCount, items.length);
  const hasMore = effectiveCount < items.length;

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === "undefined") return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(items.length, prev + batchSize));
        }
      },
      { rootMargin: "320px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, batchSize, items.length, effectiveCount]);

  const visibleItems = items.slice(0, effectiveCount);

  return (
    <div className="flex flex-col gap-4">
      <div id={id} className={className}>
        {visibleItems.map((item, idx) => (
          <div key={getKey(item, idx)} className="contents">
            {renderItem(item, idx)}
          </div>
        ))}
      </div>

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex flex-col items-center justify-center gap-2 border-t border-[var(--divider)] pt-4"
        >
          <p className="text-xs font-mono tabular-nums text-[var(--ink-3)]">
            Showing {effectiveCount} of {items.length} {itemLabel}
          </p>
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            onPress={() => setVisibleCount((prev) => Math.min(items.length, prev + batchSize))}
          >
            Load {Math.min(batchSize, items.length - effectiveCount)} more
          </AppButton>
        </div>
      )}
    </div>
  );
}
