"use client";

import { useEffect, useState } from "react";
import { FileTrigger, Input, SearchField } from "react-aria-components";
import { useOwnedCards } from "@/app/common/hooks/use-owned-cards";
import { useOwnedUmas } from "@/app/common/hooks/use-owned-umas";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { DownloadIcon } from "@/app/common/ui/primitives/icons";
import {
  ingestKyumaruData,
  LAST_SYNC_STORAGE_KEY,
  resetAllImportedData,
} from "@/features/importer/ingest-kyumaru";
import { PartnerShareHint } from "@/features/partner";
import { getVeteransCount } from "@/lib/IndexDB/veterans-db";

export default function ImportModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { totalOwned: totalCards, mlbCount, clearAll: clearCards } = useOwnedCards();
  const { totalOwned: totalUmas, clearAll: clearUmas } = useOwnedUmas();

  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
    veterans?: boolean;
  } | null>(null);
  const [pastedData, setPastedData] = useState("");
  const [veteransCount, setVeteransCount] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLastSync(window.localStorage.getItem(LAST_SYNC_STORAGE_KEY));
    getVeteransCount()
      .then(setVeteransCount)
      .catch(() => setVeteransCount(0));
  }, [isOpen]);

  if (!isOpen) return null;

  const processInput = async (input: string | File, sourceName?: string) => {
    try {
      const result = await ingestKyumaruData(input, { sourceName });
      setVeteransCount(result.veteransCount);
      setLastSync(window.localStorage.getItem(LAST_SYNC_STORAGE_KEY));
      setStatusMessage({
        type: "success",
        text: result.message,
        veterans: result.isVeterans,
      });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to process data.",
      });
    }
  };

  const handleConfirmReset = async () => {
    clearCards();
    clearUmas();
    await resetAllImportedData();
    setVeteransCount(0);
    setLastSync(null);
    setIsResetConfirmOpen(false);
    setStatusMessage({
      type: "success",
      text: "Local inventory and veterans data cleared.",
    });
  };

  return (
    <>
      <AppDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title="Sync / Import Game Data"
        description="Load inventory or trained veterans from Kyumaru."
        size="md"
        className="max-w-lg"
        bodyClassName="min-h-0 flex-1 overflow-y-auto p-5"
        overlayLayer="picker"
        ariaLabel="Sync / Import Game Data"
      >
        {/* Current status summary */}
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2.5">
            <div className="font-mono text-lg font-bold tabular-nums text-[var(--ink-1)]">
              {totalCards}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">{mlbCount} MLB Cards</div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2.5">
            <div className="font-mono text-lg font-bold tabular-nums text-[#245F94] dark:text-[#9FD0F8]">{totalUmas}</div>
            <div className="text-[11px] text-[var(--ink-2)]">Owned Umas</div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2.5">
            <div className="font-mono text-lg font-bold tabular-nums text-[var(--turf-ink)]">
              {veteransCount}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">Trained Veterans</div>
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between gap-2 text-[11px] text-[var(--ink-2)]">
          <span>Last sync: {lastSync ? new Date(lastSync).toLocaleString() : "Never"}</span>
          <AppButton
            type="button"
            variant="quiet"
            size="sm"
            onPress={() => setIsResetConfirmOpen(true)}
            className="text-[11px] font-semibold text-[var(--danger-dark)] hover:bg-[var(--danger-soft)] dark:text-[var(--danger-ink)]"
          >
            Reset Data
          </AppButton>
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`mb-4 rounded-xl border p-3 text-xs font-medium ${
              statusMessage.type === "success"
                ? "border-[var(--turf-line)] bg-[var(--turf-soft)] text-[var(--turf-ink)]"
                : "border-[var(--danger-line)] bg-[var(--danger-soft)] text-[var(--danger-dark)] dark:text-[var(--danger-ink)]"
            }`}
          >
            {statusMessage.text}
          </div>
        )}
        {statusMessage?.veterans && <PartnerShareHint onNavigate={onClose} className="mb-4" />}

        {/* Drag & drop file area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processInput(file, file.name);
          }}
          className={`mb-4 cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging
              ? "border-[var(--turf)] bg-[var(--turf-soft)]"
              : "border-[var(--line-strong)] bg-[var(--bg-subtle)]/70 hover:border-[var(--sakura)]"
          }`}
        >
          <DownloadIcon className="mx-auto mb-2 h-6 w-6 text-[var(--turf-ink)]" />
          <p className="mb-0.5 text-xs font-semibold text-[var(--ink-1)]">
            Drop inventory.json or veterans.json
          </p>
          <p className="mb-3 text-[11px] text-[var(--ink-2)]">
            Located in <code>%USERPROFILE%\Documents\Kyumaru\</code>
          </p>
          <FileTrigger
            acceptedFileTypes={[".json"]}
            onSelect={(files) => {
              const file = files?.[0];
              if (file) void processInput(file, file.name);
            }}
          >
            <AppButton variant="primary" size="sm">
              Browse File
            </AppButton>
          </FileTrigger>
        </div>

        {/* Or Paste Code */}
        <div className="space-y-2">
          <p className="block text-xs font-medium text-[var(--ink-2)]">
            Or paste sync URL / JSON snippet:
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
                if (pastedData.trim()) void processInput(pastedData.trim(), "Pasted Data");
              }}
            >
              Apply
            </AppButton>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--divider)] pt-3 text-[11px] text-[var(--ink-3)]">
          <span>Zero data sent to any server</span>
          <AppButton type="button" variant="quiet" size="sm" onPress={onClose}>
            Close
          </AppButton>
        </div>
      </AppDialog>

      {/* Accessible confirmation dialog replacing native confirm() */}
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
    </>
  );
}
