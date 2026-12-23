"use client";

import { Button } from "react-aria-components/Button";

import { type CharacterIndexEntry, getCharacterImageUrl } from "@/lib/api";
import { getAptitudeGradeStyle } from "@/app/common/ui/primitives/aptitude-grade-grid";

interface CharacterItemProps {
  character: CharacterIndexEntry;
  details: [number, number] | undefined;
  onSelect: (character: CharacterIndexEntry) => void;
}

const COMPACT_APTITUDE_SLOTS = [
  { idx: 0, label: "Turf" },
  { idx: 1, label: "Dirt" },
  { idx: 2, label: "Sht" },
  { idx: 3, label: "Mil" },
  { idx: 4, label: "Med" },
  { idx: 5, label: "Lng" },
] as const;

export function CharacterItem({
  character,
  details,
  onSelect,
}: CharacterItemProps) {
  const isOwned = details !== undefined;
  const [currentStars, currentTalent] = details || [character.rarity, 1];
  const topAptitudes = COMPACT_APTITUDE_SLOTS.filter((slot) => {
    const g = (character.aptitude?.[slot.idx] || "").toUpperCase();
    return g === "S" || g === "A";
  }).slice(0, 3);

  return (
    <Button
      onPress={() => onSelect(character)}
      className={`group flex cursor-pointer select-none flex-col justify-between rounded-xl border bg-[var(--bg-panel)] p-2 text-left shadow-[var(--card-shadow)] outline-none transition-[border-color,background-color,box-shadow,transform] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 active:scale-[0.98] sm:p-2.5 ${
        isOwned && currentStars === 5
          ? "border-[var(--gold)]/75 ring-1 ring-[var(--gold)]/25"
          : "border-[var(--line)]"
      }`}
    >
      <div>
        {/* Avatar from CDN with unified 8px radius */}
        <div className="relative mb-1.5 aspect-square w-full overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
          <img
            src={character.imgUrl}
            alt={character.nameEn}
            loading="lazy"
            className="h-full w-full object-contain filter drop-shadow-xs transition-transform duration-200 ease-out-expo group-hover:scale-105"
            onError={(e) => {
              // Fallback if avatar is not yet cached
              e.currentTarget.src = getCharacterImageUrl(character.charId, character.id, "01");
            }}
          />
        </div>

        {/* Name & Costume Title */}
        <div className="mb-0.5 flex items-center justify-between gap-1">
          <span className="text-[10px] font-bold tracking-wide text-[var(--gold-dark)] dark:text-[var(--gold)]">
            {"★".repeat(isOwned ? currentStars : character.rarity)}
          </span>
          {topAptitudes.length > 0 && (
            <div className="flex items-center gap-0.5">
              {topAptitudes.map((slot) => {
                const grade = (character.aptitude?.[slot.idx] || "A").toUpperCase();
                const style = getAptitudeGradeStyle(grade);
                return (
                  <span
                    key={slot.label}
                    style={{ backgroundColor: style.bgVar }}
                    className={`rounded-md px-1 py-0.5 text-[9px] font-bold leading-none ${style.textClass}`}
                    title={`${slot.label}: ${grade}`}
                  >
                    {slot.label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <h4 className="line-clamp-1 text-xs font-semibold text-[var(--ink-1)] transition-colors group-hover:text-[var(--turf-ink)]">
          {character.nameEn}
        </h4>
        <p className="line-clamp-1 text-[11px] text-[var(--ink-2)]">
          {character.titleEn || character.titleJp || character.nameJp}
        </p>
      </div>

      {/* Bottom Inspection Indicator */}
      <div className="mt-2 flex items-center justify-between border-t border-[var(--divider)] pt-2 text-[11px] text-[var(--ink-3)] transition-colors group-hover:text-[var(--turf-ink)]">
        <span className="font-mono text-[10px] font-medium tabular-nums">
          {isOwned ? `${currentStars}★ · Lv ${currentTalent}` : "Inspect"}
        </span>
        <span className="text-xs font-semibold opacity-80 transition-[transform,opacity] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
          Skills ↗
        </span>
      </div>
    </Button>
  );
}
