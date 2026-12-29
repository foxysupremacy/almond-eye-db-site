"use client";

import { useState, useRef } from "react";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { Badge } from "@/app/common/ui/primitives/badge";
import { useDeckPresets } from "@/features/deck/state";
import type { DeckPreset } from "@/lib/deck/types";
import ShareModal from "./share-modal";
import { LinkIcon, XIcon, EditIcon, PlusIcon, ListIcon, ChevronUpIcon, ChevronDownIcon } from "@/app/common/ui/primitives/icons";

export default function PresetManager() {
  const {
    presets,
    activePresetId,
    activePreset,
    setActivePresetId,
    addPreset,
    duplicatePreset,
    updatePresetName,
    deletePreset,
    reorderPresets,
  } = useDeckPresets();

  const [isOpen, setIsOpen] = useState(false);
  const [sharingPreset, setSharingPreset] = useState<DeckPreset | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  function startRename(p: DeckPreset) {
    setEditingId(p.id);
    setEditName(p.name);
  }

  function commitRename(id: string) {
    if (editName.trim()) {
      updatePresetName(id, editName.trim());
    }
    setEditingId(null);
  }

  function handleDragStart(index: number) {
    setDraggedIndex(index);
  }

  function handleDragOver(e: React.DragEvent, index: number) {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    setDragOverIndex(index);
  }

  function handleDrop(index: number) {
    if (draggedIndex !== null && draggedIndex !== index) {
      reorderPresets(draggedIndex, index);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  return (
    <>
      {/* Inline Preset Bar */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <label className="grid min-w-24 flex-1 grid-cols-1 sm:flex sm:min-w-0 sm:flex-initial items-center gap-1.5 text-xs font-medium text-[var(--ink-2)]">
          <span className="hidden shrink-0 sm:inline">Build:</span>
          <AppSelect
            value={activePresetId}
            onValueChange={(value) => setActivePresetId(value)}
            className="w-full max-w-full sm:w-auto"
            label="Build"
            options={presets.map((p) => ({ value: p.id, label: p.name }))}
          />
        </label>

        <AppButton
          type="button"
          onPress={() => {
            const id = addPreset();
            setActivePresetId(id);
          }}
          variant="secondary"
          title="New Preset"
          className="min-w-11 sm:min-w-0"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span className="sr-only sm:not-sr-only">New</span>
        </AppButton>

        <AppButton
          type="button"
          onPress={() => setIsOpen(true)}
          variant="secondary"
          title="Manage build presets"
          className="max-[360px]:min-w-11"
        >
          <ListIcon className="hidden h-3.5 w-3.5 max-[360px]:block sm:block" />
          <span className="max-[360px]:sr-only">Manage ({presets.length})</span>
        </AppButton>

        <AppButton
          type="button"
          onPress={() => setSharingPreset(activePreset)}
          variant="secondary"
          title="Share active build with ultra-compact URL"
        >
          <LinkIcon className="hidden h-3.5 w-3.5 sm:block text-[var(--turf-ink)]" />
          <span>Share</span>
        </AppButton>
      </div>

      {/* Preset Management Modal */}
      <AppDialog
        isOpen={isOpen}
        onOpenChange={(open) => { setIsOpen(open); if (!open) setEditingId(null); }}
        title="Manage Build Presets"
        ariaLabel="Manage Build Presets"
        size="md"
        overlayLayer="share"
        dialogRef={modalRef}
        header={<></>}
        bodyClassName="contents"
        className="max-h-[85vh] max-w-lg text-left"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--divider)] bg-[var(--bg-panel)] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-[var(--ink-1)]">Manage Build Presets</h3>
            <p className="mt-0.5 text-xs text-[var(--ink-2)]">
              Each preset bundles Main Deck + Parent Deck + Track info. Drag handles to reorder.
            </p>
          </div>
          <AppButton
            variant="quiet"
            type="button"
            aria-label="Close build manager"
            iconOnly
            onPress={() => {
              setIsOpen(false);
              setEditingId(null);
            }}
          >
            <XIcon className="h-4 w-4" />
          </AppButton>
        </div>

        {/* Presets List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2 touch-auto">
          {presets.map((p, idx) => {
            const isActive = p.id === activePresetId;
            const isEditing = editingId === p.id;
            const isDragOver = dragOverIndex === idx;

            const mainCount = p.mainDeckIds.filter(Boolean).length;
            const parentCount = p.parentDeckIds.filter(Boolean).length;

            return (
              <div
                key={p.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={() => handleDrop(idx)}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-[border-color,background-color,box-shadow] duration-150 ${
                  isDragOver
                    ? "border-[var(--turf)] bg-[var(--turf-soft)]"
                    : isActive
                      ? "border-[var(--turf)] bg-[var(--bg-panel)] ring-1 ring-[var(--turf)]/30 shadow-[var(--card-shadow)]"
                      : "border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)] hover:border-[var(--sakura)]"
                }`}
              >
                {/* Drag Handle & Order Controls */}
                <div className="flex items-center gap-1 text-[var(--ink-3)] cursor-grab active:cursor-grabbing">
                  <ListIcon className="h-4 w-4" />
                  <div className="flex flex-col">
                    <AppButton
                      variant="quiet"
                      type="button"
                      isDisabled={idx === 0}
                      onPress={() => reorderPresets(idx, idx - 1)}
                      className="min-h-6 md:min-h-4 h-4 w-6 md:w-5 px-0 text-[var(--ink-3)] hover:text-[var(--ink-1)]"
                      iconOnly
                      aria-label={`Move ${p.name} up`}
                    >
                      <ChevronUpIcon className="h-3.5 w-3.5" />
                    </AppButton>
                    <AppButton
                      variant="quiet"
                      type="button"
                      isDisabled={idx === presets.length - 1}
                      onPress={() => reorderPresets(idx, idx + 1)}
                      className="min-h-6 md:min-h-4 h-4 w-6 md:w-5 px-0 text-[var(--ink-3)] hover:text-[var(--ink-1)]"
                      iconOnly
                      aria-label={`Move ${p.name} down`}
                    >
                      <ChevronDownIcon className="h-3.5 w-3.5" />
                    </AppButton>
                  </div>
                </div>

                {/* Preset Info / Rename Input */}
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename(p.id);
                          if (e.key === "Escape") { e.stopPropagation(); setEditingId(null); }
                        }}
                        aria-label="Preset name"
                        className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-raised)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-1)] outline-none focus:border-[var(--turf)]"
                      />
                      <AppButton
                        variant="primary"
                        type="button"
                        onPress={() => commitRename(p.id)}
                      >
                        Save
                      </AppButton>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePresetId(p.id)}
                        className="truncate text-left text-sm font-semibold text-[var(--ink-1)] hover:text-[var(--turf-ink)] cursor-pointer transition-colors"
                      >
                        {p.name}
                      </button>
                      {isActive && (
                        <Badge size="compact" tone="turf">
                          Active
                        </Badge>
                      )}
                      <button
                        type="button"
                        onClick={() => startRename(p)}
                        className="rounded-lg p-1 text-[var(--ink-3)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-1)] cursor-pointer transition-colors"
                        title="Rename preset"
                        aria-label={`Rename ${p.name}`}
                      >
                        <EditIcon className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                    <span>Main: {mainCount}/6</span>
                    <span>·</span>
                    <span>Parent: {parentCount}/6</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1">
                  <AppButton
                    variant="secondary"
                    type="button"
                    onPress={() => setSharingPreset(p)}
                    className="px-2 text-[11px] text-[var(--turf-ink)] hover:border-[var(--turf)] hover:bg-[var(--turf-soft)]"
                    title="Share preset build"
                  >
                    Share
                  </AppButton>
                  <AppButton
                    variant="secondary"
                    type="button"
                    onPress={() => duplicatePreset(p.id)}
                    className="px-2 text-[11px]"
                    title="Duplicate preset"
                  >
                    Duplicate
                  </AppButton>
                  <AppButton
                    variant="secondary"
                    type="button"
                    isDisabled={presets.length <= 1}
                    onPress={() => deletePreset(p.id)}
                    className="px-2 text-[11px] text-[var(--ink-2)] hover:border-[var(--danger-line)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:hover:text-[var(--danger-ink)]"
                    title={presets.length <= 1 ? "Cannot delete the only preset" : "Delete preset"}
                  >
                    Delete
                  </AppButton>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[var(--divider)] bg-[var(--bg-panel)] px-5 py-3">
          <AppButton
            variant="secondary"
            type="button"
            onPress={() => {
              const id = addPreset();
              setActivePresetId(id);
            }}
            className="border-dashed border-[var(--turf-line)] text-[var(--turf-ink)] hover:border-[var(--turf)] hover:bg-[var(--turf-soft)]"
          >
            <PlusIcon className="h-3.5 w-3.5" /> Add New Preset
          </AppButton>

          <AppButton
            variant="primary"
            type="button"
            onPress={() => {
              setIsOpen(false);
              setEditingId(null);
            }}
          >
            Done
          </AppButton>
        </div>
      </AppDialog>

      {/* Share Preset Modal */}
      <ShareModal
        preset={sharingPreset || activePreset}
        isOpen={Boolean(sharingPreset)}
        onClose={() => setSharingPreset(null)}
      />
    </>
  );
}
