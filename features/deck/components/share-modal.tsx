"use client";

import { useState, useMemo } from "react";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { Badge } from "@/app/common/ui/primitives/badge";
import { useDeck } from "@/features/deck/state";
import type { DeckPreset } from "@/lib/deck/types";
import { RUNNING_STYLE_LABELS } from "@/lib/deck/constants";
import { buildShareUrl } from "@/lib/share-link";
import { XIcon, CheckIcon, ClipboardIcon } from "@/app/common/ui/primitives/icons";

export default function ShareModal({
  preset,
  isOpen,
  onClose,
}: {
  preset?: DeckPreset;
  isOpen: boolean;
  onClose: () => void;
}) {
  const { activePreset, allCards, tracks, trackDetail, course } = useDeck();
  const targetPreset = preset || activePreset;

  const [copied, setCopied] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const cardsById = useMemo(() => {
    const map = new Map<number, NonNullable<(typeof allCards)>[0]>();
    if (allCards) {
      for (const c of allCards) map.set(c.id, c);
    }
    return map;
  }, [allCards]);

  const shareUrl = useMemo(() => {
    return buildShareUrl(targetPreset);
  }, [targetPreset]);

  if (!isOpen) return null;

  const mainCards = targetPreset.mainDeckIds.map((id) => (id ? cardsById.get(id) : null));
  const parentCards = targetPreset.parentDeckIds.map((id) => (id ? cardsById.get(id) : null));

  const trackName = tracks?.find((t) => t.id === targetPreset.trackInfo.trackId)?.nameJa || "Track";
  const courseLength = course?.distance || 2400;
  const styleLabel = targetPreset.trackInfo.runningStyle
    ? RUNNING_STYLE_LABELS[targetPreset.trackInfo.runningStyle]
    : "Any Style";

  const mainCount = targetPreset.mainDeckIds.filter(Boolean).length;
  const parentCount = targetPreset.parentDeckIds.filter(Boolean).length;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.getElementById("share-url-input") as HTMLInputElement;
      if (input) {
        input.select();
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  }

  async function handleCopySummary() {
    const text = `${targetPreset.name} | ${trackName} ${courseLength}m (${styleLabel})\nMain Deck: ${mainCount}/6 | Parent Deck: ${parentCount}/6\n${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {}
  }

  return (
    <AppDialog isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}
      title={"Share Build"} ariaLabel={"Share Build"} size="md" overlayLayer="share"
      header={<></>} bodyClassName="contents" className="max-w-lg text-left">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--divider)] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold text-[var(--ink-1)]">
                Share Build
              </span>
              <Badge size="compact" tone="turf">
                Compact URL
              </Badge>
            </div>
            <p className="mt-0.5 max-w-[340px] truncate text-xs text-[var(--ink-2)]">
              {targetPreset.name}
            </p>
          </div>
          <AppButton
            variant="quiet"
            type="button"
            onPress={onClose}
            aria-label="Close dialog"
            iconOnly
          >
            <XIcon className="h-4 w-4" />
          </AppButton>
        </div>

        {/* Build Preview Cards */}
        <div className="max-h-[70vh] space-y-4 overflow-y-auto overscroll-contain p-5 touch-auto">
          {/* Track and Style Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--ink-1)]">
                {trackName} {courseLength}m
              </span>
              <Badge size="compact" tone="neutral">
                {styleLabel}
              </Badge>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
              {targetPreset.trackInfo.racerCount} racers
            </span>
          </div>

          {/* Main Deck Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--turf-ink)]">
                Main Deck ({mainCount}/6)
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
              {mainCards.map((card, idx) => (
                <div
                  key={idx}
                  className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]"
                  title={card ? (card.nameEn || card.nameJp) : `Slot ${idx + 1}: Empty`}
                >
                  {card ? (
                    <img
                      src={card.portraitUrl || card.imgUrl}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-[var(--ink-3)]">
                      {idx + 1}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Parent Deck Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--gold-dark)]">
                Parent Deck ({parentCount}/6)
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
              {parentCards.map((card, idx) => (
                <div
                  key={idx}
                  className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]"
                  title={card ? (card.nameEn || card.nameJp) : `Slot ${idx + 1}: Empty`}
                >
                  {card ? (
                    <img
                      src={card.portraitUrl || card.imgUrl}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-[var(--ink-3)]">
                      {idx + 1}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Link Box */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <label htmlFor="share-url-input" className="text-xs font-semibold text-[var(--ink-2)]">
                Shareable link
              </label>
              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                Length: {shareUrl.length} chars
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                aria-label="Share URL"
                id="share-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="min-h-11 flex-1 select-all rounded-lg border border-[var(--line-strong)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--ink-1)] outline-none focus:border-[var(--turf)] md:min-h-8"
              />
              <AppButton
                variant="primary"
                type="button"
                onPress={handleCopy}
              >
                {copied ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckIcon className="h-3.5 w-3.5" />
                    Copied!
                  </span>
                ) : (
                  "Copy Link"
                )}
              </AppButton>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-[var(--divider)] bg-[var(--bg-panel)] px-5 py-3">
          <AppButton
            variant="quiet"
            type="button"
            onPress={handleCopySummary}
            title="Copy build title, cards count, track info and link"
          >
            {copiedSummary ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--turf-ink)]">
                <CheckIcon className="h-3.5 w-3.5" />
                Summary Copied!
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <ClipboardIcon className="h-3.5 w-3.5" />
                Copy Build Summary
              </span>
            )}
          </AppButton>

          <AppButton
            variant="secondary"
            type="button"
            onPress={onClose}
          >
            Close
          </AppButton>
        </div>
    </AppDialog>
  );
}
