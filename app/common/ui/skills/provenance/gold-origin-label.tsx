"use client";

import { StarIcon } from "@/app/common/ui/primitives/icons";

/** Marks a parent-deck white skill that stands in for a gold: parents pass on
 * the white counterpart, so the row names the gold it was inherited from. */
export function GoldOriginLabel({
  gold,
  className = "",
}: {
  gold: { id?: number; nameEn: string; nameJp?: string };
  className?: string;
}) {
  const name = gold.nameEn || gold.nameJp || "";
  const title = `Inherited white of the gold skill ${gold.nameEn || gold.nameJp}${gold.nameEn && gold.nameJp ? ` (${gold.nameJp})` : ""}`;

  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1 text-[11px] text-[var(--gold-dark)] dark:text-amber-200 ${className}`} title={title}>
      <span className="inline-flex h-5 shrink-0 items-center gap-0.5 rounded-md border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-1.5 text-[10px] font-semibold text-[var(--gold-dark)] dark:text-amber-200">
        <StarIcon className="h-2.5 w-2.5" />
        <span>Gold</span>
      </span>
      <span className="min-w-0 truncate font-semibold">{name}</span>
    </span>
  );
}

export default GoldOriginLabel;
