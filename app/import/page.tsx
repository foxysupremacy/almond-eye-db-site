"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { FileTrigger, Input, SearchField } from "react-aria-components";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  DownloadIcon,
} from "@/app/common/ui/primitives/icons";
import PaletteToggle from "@/app/components/palette-toggle";
import ThemeToggle from "@/app/components/theme-toggle";
import {
  ingestKyumaruData,
  type KyumaruImportSummary,
  readImportedSummary,
  resetAllImportedData,
} from "@/features/importer/ingest-kyumaru";
import { PartnerShareHint } from "@/features/partner";

export default function ImportPage() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [summary, setSummary] = useState<KyumaruImportSummary>({
    cardsCount: 0,
    mlbCount: 0,
    umasCount: 0,
    veteransCount: 0,
    lastSync: null,
  });
  const [sourceLabel, setSourceLabel] = useState<string>("");
  const [importedVeterans, setImportedVeterans] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [pastedData, setPastedData] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [, startTransition] = useTransition();

  const runIngest = useCallback(async (input: string | File, sourceName?: string) => {
    setStatus("loading");
    setErrorMessage("");
    try {
      const result = await ingestKyumaruData(input, { sourceName });
      setSummary({
        cardsCount: result.cardsCount,
        mlbCount: result.mlbCount,
        umasCount: result.umasCount,
        veteransCount: result.veteransCount,
        lastSync: window.localStorage.getItem("almondeye_last_sync"),
      });
      setSourceLabel(result.sourceLabel);
      setImportedVeterans(result.isVeterans);
      setStatus("success");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to process import data.";
      setErrorMessage(message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      const hash = window.location.hash;
      if (hash.startsWith("#data=")) {
        await runIngest(hash, "In-Game One-Click Sync");
        if (active) {
          window.history.replaceState(null, "", window.location.pathname);
        }
        return;
      }

      const current = await readImportedSummary();
      if (active) {
        setSummary(current);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [runIngest]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        startTransition(() => {
          void runIngest(file, file.name);
        });
      }
    },
    [runIngest],
  );

  const handleConfirmReset = async () => {
    await resetAllImportedData();
    setSummary({
      cardsCount: 0,
      mlbCount: 0,
      umasCount: 0,
      veteransCount: 0,
      lastSync: null,
    });
    setImportedVeterans(false);
    setSourceLabel("");
    setStatus("idle");
    setIsResetConfirmOpen(false);
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-1)]">
      {/* Turf Green Top Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[var(--topbar-border)] bg-[var(--topbar-bg)] text-[var(--topbar-ink)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/deck"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--topbar-ink)]/90 transition-colors hover:bg-[var(--topbar-wash)]/14 hover:text-[var(--topbar-ink)] md:min-h-8"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              <span>Back to Deck</span>
            </Link>
            <span className="h-4 w-px bg-[var(--topbar-wash)]/25" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark className="h-6 w-6 lg:h-6 lg:w-6" />
              <span className="truncate text-xs font-bold text-[var(--topbar-ink)]">
                Kyumaru Sync
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <PaletteToggle tone="topbar" />
            <ThemeToggle tone="topbar" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10">
        <div className="mb-8 text-center">
          <p className="mb-1 text-xs font-semibold text-[var(--turf-ink)]">
            Kyumaru Sync
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-1)]">
            Game Data Import &amp; Ingest
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-2)]">
            Synchronize your owned support cards, playable characters, and Hall of Fame veterans with zero server uploads.
          </p>
        </div>

        {/* Live Local Summary */}
        <SurfaceCard padding="md" className="mb-6">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[var(--ink-2)]">
            <span>
              Last sync:{" "}
              <strong className="font-semibold text-[var(--ink-1)]">
                {summary.lastSync ? new Date(summary.lastSync).toLocaleString() : "Never"}
              </strong>
            </span>
            <AppButton
              type="button"
              variant="quiet"
              size="sm"
              onPress={() => setIsResetConfirmOpen(true)}
              className="text-xs font-semibold text-[var(--danger-dark)] hover:bg-[var(--danger-soft)] dark:text-[var(--danger-ink)]"
            >
              Reset Data
            </AppButton>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-3">
              <div className="font-mono text-2xl font-bold tabular-nums text-[var(--ink-1)]">
                {summary.cardsCount}
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-2)]">Owned Cards</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-3">
              <div className="font-mono text-2xl font-bold tabular-nums text-[var(--gold-dark)]">
                {summary.mlbCount}
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-2)]">MLB Cards</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-3">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#245F94] dark:text-[#9FD0F8]">
                {summary.umasCount}
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-2)]">Owned Umas</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-3">
              <div className="font-mono text-2xl font-bold tabular-nums text-[var(--turf-ink)]">
                {summary.veteransCount}
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-2)]">
                Trained Veterans
              </div>
            </div>
          </div>
        </SurfaceCard>

        {status === "loading" && (
          <SurfaceCard className="mb-8 p-12 text-center">
            <LoadingAnimation
              active={status === "loading"}
              label="Processing Game Data..."
              size="md"
              fill={false}
              className="mb-4 py-6"
            />
            <p className="text-xs text-[var(--ink-2)]">
              Decompressing and storing locally into your browser sandbox.
            </p>
          </SurfaceCard>
        )}

        {status === "success" && (
          <div className="mb-8 rounded-xl border border-[var(--turf-line)] bg-[var(--turf-soft)] p-6 text-left shadow-[var(--card-shadow)]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--turf-line)] bg-[var(--bg-panel)] text-[var(--turf-ink)]">
                <CheckIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[var(--turf-ink)]">
                  Synchronization Complete
                </h2>
                <p className="text-xs text-[var(--ink-2)]">
                  {sourceLabel ? `Source: ${sourceLabel}` : "Saved to local browser storage."}
                </p>
              </div>
            </div>

            {(importedVeterans || summary.veteransCount > 0) && (
              <PartnerShareHint className="mb-4 border-t border-[var(--turf-line)] pt-4" />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--turf-line)] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/deck"
                  className="inline-flex min-h-11 items-center rounded-lg border border-black/15 bg-[var(--turf-fill)] px-4 py-2 text-xs font-semibold text-white shadow-[var(--btn-sheen)] transition-colors hover:bg-[var(--turf-hover)] md:min-h-8"
                >
                  Go to Deck Builder →
                </Link>
                <Link
                  href="/veterans"
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--turf-line)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--turf-ink)] transition-colors hover:bg-[var(--bg-raised)] md:min-h-8"
                >
                  View Trained Umas
                </Link>
              </div>
              <span className="flex items-center gap-1.5 text-xs text-[var(--ink-2)]">
                <span className="inline-block h-2 w-2 rounded-sm bg-[var(--turf)]" />
                100% Client-Side Privacy
              </span>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="mb-8 rounded-xl border border-[var(--danger-line)] bg-[var(--danger-soft)] p-6 text-left shadow-[var(--card-shadow)]">
            <div className="mb-1 flex items-center gap-2 text-[var(--danger-dark)] dark:text-[var(--danger-ink)]">
              <AlertTriangleIcon className="h-4 w-4" />
              <h2 className="text-base font-bold">Import Failed</h2>
            </div>
            <p className="mb-3 text-xs text-[var(--ink-1)]">{errorMessage}</p>
            <p className="text-[11px] text-[var(--ink-2)]">
              Please ensure you selected a valid <code>inventory.json</code> or <code>veterans.json</code> export from Kyumaru.
            </p>
          </div>
        )}

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mb-6 cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? "border-[var(--turf)] bg-[var(--turf-soft)]"
              : "border-[var(--line-strong)] bg-[var(--bg-panel)] hover:border-[var(--sakura)]"
          }`}
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--turf-line)] bg-[var(--turf-soft)] text-[var(--turf-ink)]">
            <DownloadIcon className="h-6 w-6" />
          </div>
          <h3 className="mb-1 text-sm font-semibold text-[var(--ink-1)]">
            Drag &amp; Drop Kyumaru JSON Files
          </h3>
          <p className="mx-auto mb-4 max-w-sm text-xs text-[var(--ink-2)]">
            Drop <code>inventory.json</code> (cards &amp; characters) or <code>veterans.json</code> (trained horses) directly here.
          </p>

          <FileTrigger
            acceptedFileTypes={[".json"]}
            onSelect={(files) => {
              const file = files?.[0];
              if (file) {
                startTransition(() => {
                  void runIngest(file, file.name);
                });
              }
            }}
          >
            <AppButton variant="primary" size="md">
              Choose JSON File
            </AppButton>
          </FileTrigger>
        </div>

        {/* Or Paste Code */}
        <SurfaceCard padding="md">
          <p className="mb-2 text-xs font-medium text-[var(--ink-2)]">
            Or paste a <code>#data=...</code> sync URL or raw JSON snippet:
          </p>
          <div className="flex gap-2">
            <SearchField
              aria-label="Sync URL or JSON snippet"
              value={pastedData}
              onChange={setPastedData}
              className="min-w-0 flex-1"
            >
              <Input
                placeholder="#data=... or raw JSON"
                className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-raised)] px-3 py-2 text-xs text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-8"
              />
            </SearchField>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onPress={() => {
                if (pastedData.trim()) {
                  void runIngest(pastedData.trim(), "Pasted Data");
                }
              }}
            >
              Apply
            </AppButton>
          </div>
        </SurfaceCard>

        {/* Info footer */}
        <div className="mt-8 text-center text-xs text-[var(--ink-3)]">
          <p>
            Need to sync from the game? Open the in-game Hachimi overlay menu in <em>Umamusume</em> and click{" "}
            <strong className="text-[var(--ink-1)]">[ Open in Browser &amp; Sync ]</strong>.
          </p>
        </div>
      </main>

      <AppDialog
        isOpen={isResetConfirmOpen}
        onOpenChange={setIsResetConfirmOpen}
        title="Reset local collection?"
        description="This will permanently clear your synced support cards, owned characters, and Hall of Fame veterans from this browser."
        size="sm"
        overlayLayer="inspection"
        footer={
          <div className="flex justify-end gap-2">
            <AppButton type="button" variant="quiet" size="sm" onPress={() => setIsResetConfirmOpen(false)}>
              Cancel
            </AppButton>
            <AppButton
              type="button"
              variant="destructive"
              size="sm"
              onPress={() => void handleConfirmReset()}
            >
              Clear all data
            </AppButton>
          </div>
        }
      >
        <div className="px-5 py-3 text-xs text-[var(--ink-2)]">
          You can re-import anytime from Kyumaru or your <code>inventory.json</code> /{" "}
          <code>veterans.json</code> backup.
        </div>
      </AppDialog>
    </div>
  );
}
