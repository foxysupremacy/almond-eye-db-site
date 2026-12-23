"use client";

import { Button } from "react-aria-components/Button";

import type { CardIndexEntry } from "@/lib/api";
import CardTypeIcon from "@/app/common/ui/cards/card-type-icon";

interface SupportCardItemProps {
  card: CardIndexEntry;
  limitBreak: number | undefined;
  onSelect: (card: CardIndexEntry) => void;
}

const LB_LABELS = ["0 LB", "1 LB", "2 LB", "3 LB", "MLB"] as const;

export function SupportCardItem({
  card,
  limitBreak,
  onSelect,
}: SupportCardItemProps) {
  const isOwned = limitBreak !== undefined;
  const lb = limitBreak;

  return (
    <Button
      onPress={() => onSelect(card)}
      className={`group flex cursor-pointer select-none flex-col justify-between rounded-xl border bg-[var(--bg-panel)] p-2 text-left shadow-[var(--card-shadow)] outline-none transition-[border-color,background-color,box-shadow,transform] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 active:scale-[0.98] sm:p-2.5 ${
        isOwned && lb === 4
          ? "border-[var(--gold)]/75 ring-1 ring-[var(--gold)]/25"
          : "border-[var(--line)]"
      }`}
    >
      <div>
        {/* Card Art / Portrait (1:1 with unified 8px radius) */}
        <div className="relative mb-2 aspect-square w-full overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
          <img
            src={card.portraitUrl}
            alt={card.nameEn || card.nameJp}
            loading="lazy"
            className="h-full w-full object-contain filter drop-shadow-xs transition-transform duration-200 ease-out-expo group-hover:scale-105"
            onError={(e) => {
              if (e.currentTarget.src !== card.imgUrl) {
                e.currentTarget.src = card.imgUrl;
              }
            }}
          />

          {/* Type marker sits flush at the artwork's top-right corner without a badge. */}
          <CardTypeIcon
            type={card.type}
            className="absolute right-0 top-0 h-6 w-6 object-contain drop-shadow-md"
          />

          {/* Keep limit-break information for owned cards; preserve w-11 LB chip contract. */}
          {isOwned && (
            <div className="absolute left-1.5 top-1.5">
              <span
                className={`inline-flex w-11 items-center justify-center rounded-md border px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums shadow-xs ${
                  lb === 4
                    ? "border-black/15 bg-[var(--gold)] text-[#2E1F08]"
                    : "border-black/15 bg-[var(--turf-fill)] text-white"
                }`}
              >
                {lb !== undefined ? LB_LABELS[lb] : null}
              </span>
            </div>
          )}
        </div>

        {/* Card Title & Character Name */}
        <h4 className="line-clamp-1 text-xs font-semibold text-[var(--ink-1)] transition-colors group-hover:text-[var(--turf-ink)]">
          {card.charName || card.nameEn}
        </h4>
        <p className="mb-1 line-clamp-1 text-[11px] text-[var(--ink-2)]">
          {card.titleEn || card.titleJa || card.nameJp}
        </p>
      </div>

      {/* Bottom Inspection Indicator */}
      <div className="mt-1 flex min-h-8 items-center border-t border-[var(--divider)] pt-2 text-[10px] font-semibold text-[var(--ink-3)] transition-colors group-hover:text-[var(--turf-ink)]">
        <span className="truncate">
          {isOwned && lb !== undefined ? `${LB_LABELS[lb]} · ` : "Inspect · "}Skills & Stats ↗
        </span>
      </div>
    </Button>
  );
}
