"use client";

import React, { useMemo } from "react";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";
import { getCharacterImageUrl, type CharacterIndexEntry } from "@/lib/api";
import { extractSlotPrimaryFactors } from "@/lib/lineage/factor-decoder";
import type { VeteranTargetFactorMatch } from "@/lib/lineage/parent-factor-matcher";
import { veteranRankIconSrc } from "@/lib/veterans/rank-icon";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { LineageIcon } from "@/app/common/ui/primitives/icons";

interface TrainedUmaCardProps {
  veteran: KyumaruVeteranItem;
  character?: CharacterIndexEntry | null;
  onClick: () => void;
  isParent?: boolean;
  onToggleParent?: (e: React.MouseEvent) => void;
  targetFactorMatch?: VeteranTargetFactorMatch;
  hasTargetSkills?: boolean;
}

function renderStarPill(count: number) {
  return (
    <div className="flex items-center justify-center gap-0.5 text-[8px] leading-none mt-0.5">
      {[1, 2, 3].map((s) => (
        <span
          key={s}
          className={
            s <= count
              ? "text-amber-300 drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] font-black"
              : "text-white/30 font-normal"
          }
        >
          ★
        </span>
      ))}
    </div>
  );
}

export function TrainedUmaCard({
  veteran,
  character,
  onClick,
  isParent = false,
  onToggleParent,
  targetFactorMatch,
  hasTargetSkills = false,
}: TrainedUmaCardProps) {
  const cardId = veteran.card_id;
  const charId = character?.charId || 0;
  const avatarUrl = charId && cardId ? getCharacterImageUrl(charId, cardId) : "";
  const nameEn = character?.nameEn || veteran.name || `Chara ${cardId}`;
  const titleEn = character?.titleEn || character?.titleJp || "";

  const rankIconSrc = veteranRankIconSrc(veteran.rank, "text");

  // Primary 3 factors: Blue, Pink, Green
  const primaryFactors = useMemo(() => {
    return extractSlotPrimaryFactors(veteran.factor_info_array);
  }, [veteran.factor_info_array]);

  const blue = primaryFactors.blue;
  const pink = primaryFactors.pink;
  const green = primaryFactors.green;

  return (
    <div
      onClick={onClick}
      className={`group relative flex cursor-pointer flex-col items-center rounded-xl border px-2.5 pb-2.5 pt-6 shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)] ${
        isParent
          ? "border-[var(--turf)] bg-[var(--turf-soft)]/35 ring-1 ring-[var(--turf)]/30"
          : "border-[var(--line)] bg-[var(--bg-panel)]"
      }`}
      title={`Inspect ${nameEn} (${veteran.rank_score?.toLocaleString()} pts)`}
    >
      {/* Top-Left: Parent Controls & Target Factor Indicator */}
      <div className="absolute left-2 top-2 z-20 flex items-center gap-1">
        {onToggleParent && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleParent(e);
            }}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-xs transition-colors ${
              isParent
                ? "border border-black/15 bg-[var(--turf-fill)] text-white shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)]"
                : "border border-[var(--line)] bg-[var(--bg-subtle)] text-[var(--ink-3)] opacity-75 hover:border-[var(--line-strong)] hover:text-[var(--ink-1)] group-hover:opacity-100"
            }`}
            title={isParent ? "Parent candidate (Click to unmark)" : "Click to mark as Parent candidate"}
            aria-label={isParent ? "Unmark as Parent" : "Mark as Parent"}
          >
            <LineageIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {isParent && hasTargetSkills && (
          <div className="group/factor relative">
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold tracking-tight ${
                (targetFactorMatch?.count || 0) > 0
                  ? "border-[var(--turf-line)] bg-[var(--turf-soft)] text-[var(--turf-ink)]"
                  : "border-[var(--line)] bg-[var(--bg-subtle)] text-[var(--ink-3)]"
              }`}
            >
              +{(targetFactorMatch?.count || 0)} target factor{(targetFactorMatch?.count || 0) === 1 ? "" : "s"}
            </span>

            {/* Hover Tooltip listing matched target factors */}
            {(targetFactorMatch?.count || 0) > 0 && (
              <div
                className="pointer-events-none absolute left-0 top-full z-50 mt-1.5 hidden w-60 max-w-[85vw] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-2.5 text-left text-[var(--ink-1)] shadow-[var(--float-shadow)] animate-in fade-in zoom-in-95 duration-150 group-hover/factor:block sm:w-64"
              >
                <div className="flex items-center justify-between border-b border-[var(--divider)] pb-1.5 text-[10px] font-semibold text-[var(--turf-ink)]">
                  <span>Target Factors ({targetFactorMatch?.count})</span>
                  <span className="font-normal text-[var(--ink-3)]">3-gen Lineage</span>
                </div>
                <div className="mt-2 flex max-h-44 flex-col gap-2 overflow-y-auto pr-0.5">
                  {targetFactorMatch?.matchedSkills.map((m) => (
                    <div key={m.skillId} className="flex flex-col gap-0.5 text-[10px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold text-[var(--ink-1)]">{m.skillNameEn}</span>
                        <span className="shrink-0 font-bold text-[var(--gold-dark)] dark:text-[var(--gold)]">{"★".repeat(m.maxStars)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[9px] text-[var(--ink-3)]">
                        <span lang="ja" className="truncate">{m.skillNameJa}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          {m.occurrences.map((occ, idx) => (
                            <span
                              key={idx}
                              className={`rounded-md border px-1 py-0.5 text-[8px] font-semibold ${
                                occ.origin === "self"
                                  ? "border-[#549EE0]/35 bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]"
                                  : occ.origin === "parent1"
                                    ? "border-[#6C44A8]/35 bg-[#F2ECFA] text-[#5B3B8C] dark:bg-[#6C44A8]/25 dark:text-[#D9C6F7]"
                                    : "border-[var(--game-pink-line)] bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]"
                              }`}
                            >
                              {occ.originLabel} ({occ.stars}★)
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Circular Avatar Container with Pop-out 3D Layering */}
      <div className="relative mt-0.5 flex h-20 w-20 items-center justify-center transition-transform duration-150 ease-out-quart group-hover:scale-105 sm:h-[88px] sm:w-[88px]">
        {/* Layer 1: Golden Circular Frame with Lower Body Clipped Inside */}
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full bg-[var(--bg-subtle)] shadow-sm ring-[2.5px] ring-[var(--gold)]">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={nameEn}
              className="h-full w-full origin-top -translate-y-[17%] scale-[1.65] object-contain filter drop-shadow-xs"
              loading="lazy"
            />
          ) : (
            <BrandMark className="h-8 w-8 opacity-50" />
          )}
        </div>

        {/* Layer 2: Pop-Out Top Half (Ears, hat, hair unclipped & layered over golden border) */}
        {avatarUrl && (
          <div
            className="pointer-events-none absolute inset-0 z-1"
            style={{ clipPath: "inset(-65px -20px 35% -20px)" }}
          >
            <img
              src={avatarUrl}
              alt=""
              aria-hidden="true"
              className="h-full w-full origin-top -translate-y-[17%] scale-[1.65] object-contain filter drop-shadow-xs"
              loading="lazy"
            />
          </div>
        )}

        {/* Layer 3: Top-Right Rank Badge from /assets/rank */}
        <div className="pointer-events-none absolute -right-2.5 -top-2 z-10">
          <img
            src={rankIconSrc}
            alt={`Rank ${veteran.rank}`}
            className="h-7 w-auto object-contain filter drop-shadow-md sm:h-8"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        </div>

        {/* Layer 4: Bottom 3 Spark/Factor Pills (Blue, Pink, Green) */}
        <div className="pointer-events-none absolute -bottom-5.5 inset-x-[-8px] z-10 flex items-center justify-center gap-0.5">
          {/* Blue Stat Factor */}
          <div className="flex max-w-[34px] flex-1 flex-col items-center rounded-md border border-white/25 bg-[#2B6CB0] px-0.5 py-0.5 text-white shadow-xs">
            <span className="w-full truncate text-center text-[8.5px] font-bold leading-tight tracking-tighter">
              {blue?.nameEn || "--"}
            </span>
            {renderStarPill(blue?.stars || 0)}
          </div>

          {/* Pink Aptitude Factor */}
          <div className="flex max-w-[34px] flex-1 flex-col items-center rounded-md border border-white/25 bg-[var(--game-pink-fill)] px-0.5 py-0.5 text-white shadow-xs">
            <span className="w-full truncate text-center text-[8.5px] font-bold leading-tight tracking-tighter">
              {pink?.nameEn || "--"}
            </span>
            {renderStarPill(pink?.stars || 0)}
          </div>

          {/* Green Unique Factor */}
          <div className="flex max-w-[34px] flex-1 flex-col items-center rounded-md border border-white/25 bg-[var(--game-green-fill)] px-0.5 py-0.5 text-white shadow-xs">
            <span className="w-full truncate text-center text-[8.5px] font-bold leading-tight tracking-tighter">
              {green ? "Unique" : "--"}
            </span>
            {renderStarPill(green?.stars || 0)}
          </div>
        </div>
      </div>

      {/* Uma Meta: Name, Score, and Title */}
      <div className="mt-7 w-full text-center">
        <h4 className="truncate text-xs font-semibold leading-snug text-[var(--ink-1)] transition-colors group-hover:text-[var(--turf-ink)]">
          {nameEn}
        </h4>
        <div className="mt-0.5 flex items-center justify-center gap-1">
          <span className="font-mono text-[10px] font-bold tracking-tight tabular-nums text-[var(--turf-ink)]">
            {veteran.rank_score?.toLocaleString()} pts
          </span>
        </div>
        {titleEn && (
          <p className="mt-0.5 truncate text-[10px] text-[var(--ink-3)]">
            {titleEn}
          </p>
        )}
      </div>
    </div>
  );
}
