"use client";

import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { Badge } from "@/app/common/ui/primitives/badge";

// Shared Import Dialog: Triggered when a user opens a link containing #share=... or ?share=...
// Displays the build contents and asks:
// 1. Save as a new preset
// 2. Load into the current active preset
// 3. Cancel

import { useEffect, useState, useMemo } from "react";
import { useDeck } from "@/features/deck/state";
import type { DeckPreset } from "@/lib/deck/types";
import { RUNNING_STYLE_LABELS } from "@/lib/deck/constants";
import {
  decodePresetFromShareCode,
  extractShareCodeFromUrl,
  type SharedBuildData,
} from "@/lib/share-link";
import { XIcon } from "@/app/common/ui/primitives/icons";

export default function SharedImportDialog() {
  const { importPreset, allCards, tracks, activePreset } = useDeck();
  const [sharedData, setSharedData] = useState<SharedBuildData | null>(null);
  const [presetName, setPresetName] = useState("");
  const [isOpen, setIsOpen] = useState(false);


  // Check URL on mount & when hash/search changes
  useEffect(() => {
    function checkUrl() {
      if (typeof window === "undefined") return;
      const code = extractShareCodeFromUrl(window.location.href);
      if (code) {
        const decoded = decodePresetFromShareCode(code);
        if (decoded) {
          setSharedData(decoded);
          setPresetName(decoded.name || "Shared Build");
          setIsOpen(true);
        }
      }
    }

    checkUrl();
    window.addEventListener("hashchange", checkUrl);
    window.addEventListener("popstate", checkUrl);
    return () => {
      window.removeEventListener("hashchange", checkUrl);
      window.removeEventListener("popstate", checkUrl);
    };
  }, []);

  function cleanUrl() {
    if (typeof window === "undefined") return;
    try {
      // Remove #share= or ?share= cleanly without full reload
      const cleanHref = window.location.pathname;
      window.history.replaceState(null, "", cleanHref);
    } catch {}
  }

  function handleSaveAsNew() {
    if (!sharedData) return;
    importPreset(sharedData, true, presetName);
    setIsOpen(false);
    cleanUrl();
  }

  function handleLoadIntoCurrent() {
    if (!sharedData) return;
    importPreset(sharedData, false, presetName);
    setIsOpen(false);
    cleanUrl();
  }

  function handleDismiss() {
    setIsOpen(false);
    cleanUrl();
  }

  const cardsById = useMemo(() => {
    const map = new Map<number, NonNullable<(typeof allCards)>[0]>();
    if (allCards) {
      for (const c of allCards) map.set(c.id, c);
    }
    return map;
  }, [allCards]);

  if (!isOpen || !sharedData) return null;

  const mainCards = sharedData.mainDeckIds.map((id) => (id ? cardsById.get(id) : null));
  const parentCards = sharedData.parentDeckIds.map((id) => (id ? cardsById.get(id) : null));

  const trackName = tracks?.find((t) => t.id === sharedData.trackInfo.trackId)?.nameJa || "Track";
  const styleLabel = sharedData.trackInfo.runningStyle
    ? RUNNING_STYLE_LABELS[sharedData.trackInfo.runningStyle]
    : "Any Style";

  const mainCount = sharedData.mainDeckIds.filter(Boolean).length;
  const parentCount = sharedData.parentDeckIds.filter(Boolean).length;

  return (
    <AppDialog isOpen={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}
      title={"Shared Build Received"} ariaLabel={"Shared Build Received"} size="md" overlayLayer="inspection"
      header={<></>} bodyClassName="contents" className="max-w-lg text-left">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--divider)] bg-[var(--turf-soft)]/70 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-[var(--ink-1)]">
                Shared Build Received
              </h3>
              <Badge size="compact" tone="turf">Import</Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ink-2)]">
              Someone shared a deck build with you. Choose how you would like to load it.
            </p>
          </div>
          <AppButton
            variant="quiet"
            type="button"
            onPress={handleDismiss}
            aria-label="Close shared build dialog"
            iconOnly
          >
            <XIcon className="h-4 w-4" />
          </AppButton>
        </div>

        {/* Content */}
        <div className="max-h-[70vh] space-y-4 overflow-y-auto overscroll-contain p-5">
          {/* Preset Name Input */}
          <div>
            <label htmlFor="shared-preset-name" className="mb-1 block text-xs font-semibold text-[var(--ink-2)]">
              Preset name
            </label>
            <input
              id="shared-preset-name"
              type="text"
              aria-label="Preset name"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-raised)] px-3 py-2 text-xs font-semibold text-[var(--ink-1)] outline-none focus:border-[var(--turf)] md:min-h-8"
            />
          </div>

          {/* Track and Style Info */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--ink-1)]">{trackName}</span>
              <Badge size="compact" tone="neutral">{styleLabel}</Badge>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
              {sharedData.trackInfo.racerCount} racers
            </span>
          </div>

          {/* Main Deck Cards */}
          <div>
            <span className="text-xs font-semibold text-[var(--turf-ink)]">
              Main Deck ({mainCount}/6)
            </span>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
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

          {/* Parent Deck Cards */}
          <div>
            <span className="text-xs font-semibold text-[var(--gold-dark)]">
              Parent Deck ({parentCount}/6)
            </span>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2">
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
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col items-stretch justify-end gap-2 border-t border-[var(--divider)] bg-[var(--bg-panel)] px-5 py-3.5 sm:flex-row sm:items-center">
          <AppButton
            variant="secondary"
            type="button"
            onPress={handleDismiss}
          >
            Cancel
          </AppButton>

          <AppButton
            variant="secondary"
            type="button"
            onPress={handleLoadIntoCurrent}
            title={`Replace active preset "${activePreset.name}" with this build`}
          >
            Load into Current ({activePreset.name})
          </AppButton>

          <AppButton
            variant="primary"
            type="button"
            onPress={handleSaveAsNew}
          >
            + Save as New Preset
          </AppButton>
        </div>
    </AppDialog>
  );
}
