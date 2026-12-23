"use client";

import { useState, useMemo } from "react";
import { Tabs, TabList, Tab, TabPanel } from "react-aria-components/Tabs";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { XIcon, SparklesIcon, LibraryIcon } from "@/app/common/ui/primitives/icons";
import { type CharacterIndexEntry, getCharacterImageUrl } from "@/lib/api";
import { getCharaIdFromCardId, getCanonicalFactorName } from "@/lib/lineage/affinity-engine";
import { decodeFactor } from "@/lib/lineage/factor-decoder";
import type { ParticipantSlot } from "@/lib/parenting/types";
import { Badge } from "@/app/common/ui/primitives/badge";

interface InheritedSkillsModalProps {
  isOpen: boolean;
  onClose: () => void;
  participants: ParticipantSlot[];
}

export default function InheritedSkillsModal({
  isOpen,
  onClose,
  participants,
}: InheritedSkillsModalProps) {
  const [activeTab, setActiveTab] = useState<"unique" | "factors">("unique");

  // Aggregate white & race factors across all 6 slots
  const aggregatedFactors = useMemo(() => {
    const factorMap = new Map<
      number,
      {
        factorId: number;
        name: string;
        maxStars: number;
        occurrences: { slotLabel: string; stars: number }[];
      }
    >();

    for (const p of participants) {
      if (!p.vet?.factor_info_array) continue;
      for (const f of p.vet.factor_info_array) {
        const id = f.factor_id;
        // White factors are >= 10000 (Skills, Races, Scenarios)
        if (id >= 10000) {
          const stars = Number(String(id).slice(-1)) || 1;
          const canonical = getCanonicalFactorName(id) || decodeFactor(id).name;
          const entry = factorMap.get(id) || {
            factorId: id,
            name: canonical,
            maxStars: stars,
            occurrences: [],
          };
          entry.occurrences.push({ slotLabel: p.slotLabel, stars });
          if (stars > entry.maxStars) entry.maxStars = stars;
          factorMap.set(id, entry);
        }
      }
    }

    return Array.from(factorMap.values()).sort(
      (a, b) => b.maxStars - a.maxStars || a.name.localeCompare(b.name)
    );
  }, [participants]);

  if (!isOpen) return null;

  return (
    <AppDialog
      isOpen={isOpen}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title="Inherited Skills & Factors"
      description="Unique skills and inheritable white factors present across your 6-uma lineage tree."
      size="lg"
      headerAction={<AppButton variant="quiet" iconOnly aria-label="Close inherited skills" onPress={onClose}><XIcon className="h-4 w-4" /></AppButton>}
      footer={<div className="flex justify-end"><AppButton onPress={onClose}>Close</AppButton></div>}
    >
      <Tabs selectedKey={activeTab} onSelectionChange={(key) => setActiveTab(key as "unique" | "factors")}>
        <TabList aria-label="Inherited skill sources" className="flex gap-4 border-b border-[var(--divider)] px-5 pt-2">
          <Tab id="unique" className="flex min-h-11 cursor-pointer items-center gap-1.5 border-b-2 border-transparent pb-2 text-xs font-semibold text-[var(--ink-2)] outline-none transition-colors hover:text-[var(--ink-1)] data-[selected]:border-[var(--turf-fill)] data-[selected]:text-[var(--turf-ink)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]">
            <SparklesIcon className="h-4 w-4" /> Unique Skills
          </Tab>
          <Tab id="factors" className="flex min-h-11 cursor-pointer items-center gap-1.5 border-b-2 border-transparent pb-2 text-xs font-semibold text-[var(--ink-2)] outline-none transition-colors hover:text-[var(--ink-1)] data-[selected]:border-[var(--turf-fill)] data-[selected]:text-[var(--turf-ink)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]">
            <LibraryIcon className="h-4 w-4" /> White Factors <Badge size="compact" tone="neutral">{aggregatedFactors.length}</Badge>
          </Tab>
        </TabList>
        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <TabPanel id="unique" className="outline-none">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {participants.map((p, idx) => {
                const chara = p.chara;
                const charaId = p.vet ? getCharaIdFromCardId(p.vet.card_id) : null;
                const cardId = p.vet?.card_id;

                return (
                  <div
                    key={idx}
                    className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-3 shadow-[var(--card-shadow)]"
                  >
                    <div className="relative w-12 h-12 shrink-0 rounded-lg ring-2 ring-[var(--gold)]/70 overflow-hidden bg-[var(--bg-subtle)] flex items-center justify-center">
                      {cardId && charaId ? (
                        <img
                          src={getCharacterImageUrl(charaId, cardId, "01")}
                          alt=""
                          className="w-full h-full object-contain object-top"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.opacity = "0";
                          }}
                        />
                      ) : (
                        <span className="text-sm text-[var(--ink-3)]">?</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Badge size="compact" tone="neutral">
                          {p.slotLabel}
                        </Badge>
                        <span className="text-[10px] text-[var(--ink-3)] truncate">
                          {p.subLabel}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-[var(--ink-1)] truncate mt-0.5">
                        {chara?.nameEn || p.vet?.name || "Not Selected"}
                      </h4>
                      <p className="text-[11px] text-[var(--turf-ink)] font-medium truncate">
                        {chara?.titleEn || chara?.titleJp || "Inherited Gene"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </TabPanel>
          <TabPanel id="factors" className="outline-none">
            <div>
              {aggregatedFactors.length === 0 ? (
                <div className="py-12 text-center text-[var(--ink-2)] text-xs">
                  No white skill or race factors detected in the current veterans.
                  <br />
                  <span className="text-[11px] text-[var(--ink-3)]">
                    Upload veterans from Kyumaru or select trained parents to inspect inherited factors.
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {aggregatedFactors.map((f) => (
                    <div
                      key={f.factorId}
                      className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-2.5 text-xs shadow-[var(--card-shadow)]"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="font-semibold text-[var(--ink-1)] truncate">
                          {f.name}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[var(--ink-3)] mt-0.5">
                          <span>Inherited from:</span>
                          <span className="text-[var(--ink-2)] font-medium">
                            {f.occurrences.map((o) => o.slotLabel).join(", ")}
                          </span>
                        </div>
                      </div>

                      <Badge size="standard" tone="gold">
                        <span>{"★".repeat(f.maxStars)}</span>
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabPanel>
        </div>
      </Tabs>
    </AppDialog>
  );
}