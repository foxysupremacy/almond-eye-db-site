"use client";

import type { RefObject } from "react";
import { Button } from "react-aria-components/Button";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import SkillItem from "@/app/common/ui/skills/skill-item";
import { SkillIndicator } from "@/app/common/ui/skills/skill-badges";
import { type RarityFilterKey } from "@/lib/skills/rarity";
import { AppButton } from "@/app/common/ui/controls/app-button";
import type { VisualizerSkill } from "@/lib/visualizer/skills";
import { SkillSourceBadges } from "@/app/common/ui/skills/provenance/skill-source-badges";
import { ChartIcon } from "@/app/common/ui/primitives/icons";

interface TrackSkillSidebarProps {
  visualizerDeck: "main" | "parent";
  onVisualizerDeckChange: (deck: "main" | "parent") => void;
  rarityFilter: RarityFilterKey;
  onRarityFilterChange: (filter: RarityFilterKey) => void;
  activeSkills: VisualizerSkill[];
  displayedSkills: VisualizerSkill[];
  selectedSkillId: number | null;
  onSelectSkill: (id: number) => void;
  firesOnCourse: (id: number) => boolean | null;
  conditionViewerRef?: RefObject<HTMLDivElement | null>;
  isSkillBanned?: (id: number) => boolean;
  onOpenEffectGraph?: (id: number) => void;
}

export function TrackSkillSidebar({
  visualizerDeck,
  onVisualizerDeckChange,
  rarityFilter,
  onRarityFilterChange,
  activeSkills,
  displayedSkills,
  selectedSkillId,
  onSelectSkill,
  firesOnCourse,
  conditionViewerRef,
  isSkillBanned,
  onOpenEffectGraph,
}: TrackSkillSidebarProps) {
  return (
    <div className="order-2 flex max-h-[480px] min-w-0 flex-col rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)] md:order-1 md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:self-start">
      <div className="flex flex-col gap-2 border-b border-[var(--divider)] px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--ink-1)]">
              {visualizerDeck === "main" ? "Main Deck Skills" : "Parent Deck Skills"}
            </h3>
            <p className="text-[11px] text-[var(--ink-3)]">
              <span className="font-mono tabular-nums">{displayedSkills.length}</span> of{" "}
              <span className="font-mono tabular-nums">{activeSkills.length}</span> skills ·{" "}
              <span className="font-semibold text-[var(--turf-ink)]">
                highlighted = triggers
              </span>
            </p>
          </div>
          <ToggleButtonGroup
            aria-label="Skill deck"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[visualizerDeck]}
            onSelectionChange={(keys) => { const key = [...keys][0]; if (key === "main" || key === "parent") onVisualizerDeckChange(key); }}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1 text-xs"
          >
            <ToggleButton
              id="main"
              className={`min-h-9 cursor-pointer rounded-lg px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
                visualizerDeck === "main"
                  ? "bg-[var(--bg-panel)] font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)]"
                  : "font-medium text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              Main
            </ToggleButton>
            <ToggleButton
              id="parent"
              className={`min-h-9 cursor-pointer rounded-lg px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
                visualizerDeck === "parent"
                  ? "bg-[var(--turf-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                  : "font-medium text-[var(--ink-2)] hover:text-[var(--ink-1)]"
              }`}
            >
              Parent
            </ToggleButton>
          </ToggleButtonGroup>
        </div>

        <ToggleButtonGroup
          aria-label="Skill rarity"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[rarityFilter]}
          onSelectionChange={(keys) => { const key = [...keys][0]; if (key && key !== rarityFilter) onRarityFilterChange(key as RarityFilterKey); }}
          className="flex flex-wrap items-center gap-1 text-[11px] font-medium"
        >
          <ToggleButton
            id="all"
            className={`min-h-10 cursor-pointer rounded-lg border px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
              rarityFilter === "all"
                ? "border-black/15 bg-[var(--sakura-fill)] font-semibold text-white shadow-[var(--btn-sheen)]"
                : "border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
            }`}
          >
            All
          </ToggleButton>
          <ToggleButton
            id="white"
            className={`min-h-10 cursor-pointer rounded-lg border px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
              rarityFilter === "white"
                ? "border-black/15 bg-[var(--ink-1)] font-semibold text-[var(--bg-panel)]"
                : "border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink-1)]"
            }`}
          >
            White
          </ToggleButton>
          <ToggleButton
            id="gold"
            className={`min-h-10 cursor-pointer rounded-lg border px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
              rarityFilter === "gold"
                ? "border-black/15 bg-[var(--gold)] font-bold text-[#2E1F08]"
                : "border-[var(--gold)]/35 bg-[var(--gold-soft)]/70 font-medium text-[var(--gold-dark)] hover:bg-[var(--gold-soft)]"
            }`}
          >
            Gold
          </ToggleButton>
          <ToggleButton
            id="unique"
            className={`min-h-10 cursor-pointer rounded-lg border px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
              rarityFilter === "unique"
                ? "border-black/15 bg-[var(--game-pink-fill)] font-bold text-white shadow-[var(--btn-sheen)]"
                : "border-[var(--game-pink-line)] bg-[var(--game-pink-soft)]/70 text-[var(--game-pink-dark)] hover:bg-[var(--game-pink-soft)] dark:text-[var(--game-pink-ink)]"
            }`}
          >
            Unique
          </ToggleButton>
          <ToggleButton
            id="evolved"
            className={`min-h-10 cursor-pointer rounded-lg border px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:min-h-7 ${
              rarityFilter === "evolved"
                ? "border-black/15 bg-[#5B3B8C] font-bold text-white shadow-[var(--btn-sheen)]"
                : "border-[#6C44A8]/30 bg-[#F2ECFA] text-[#5B3B8C] hover:bg-[#E7DBF7] dark:bg-[#6C44A8]/20 dark:text-[#D9C6F7]"
            }`}
          >
            Evo
          </ToggleButton>
        </ToggleButtonGroup>
      </div>

      <div className="flex flex-1 flex-col divide-y divide-[var(--divider)] overflow-y-auto">
        {displayedSkills.length === 0 ? (
          rarityFilter === "unique" || rarityFilter === "evolved" ? (
            <div className="p-4 text-center">
              <p className="text-xs font-semibold text-[var(--ink-2)]">
                No {rarityFilter === "unique" ? "Unique" : "Evolved"} Skills
              </p>
              <p className="mt-1 text-[11px] text-[var(--ink-3)]">
                {visualizerDeck === "parent"
                  ? "Unique skills can be inherited directly from Parent characters."
                  : "Unique and Evolved skills come from Trainee/Parent characters."}
              </p>
            </div>
          ) : (
            <p className="p-4 text-center text-xs text-[var(--ink-3)]">
              No skills match.
            </p>
          )
        ) : (
          displayedSkills.map((s) => {
            const active = s.id === selectedSkillId;
            const isBanned = isSkillBanned ? isSkillBanned(s.id) : false;
            const fires = !isBanned && firesOnCourse(s.id);
            const graphName = s.nameEn || s.nameJp;
            // Selection and graph actions stay siblings within a flat list row.
            return (
              <div
                key={s.id}
                className={`flex w-full min-w-0 items-center transition-colors duration-150 ${
                  isBanned
                    ? "bg-[var(--danger-soft)]/45 opacity-65"
                    : active
                    ? "bg-[var(--turf-soft)]"
                    : "hover:bg-[var(--bg-raised)]"
                }`}
              >
              <Button
                aria-pressed={active}
                onPress={() => {
                  onSelectSkill(s.id);
                  if (typeof window !== "undefined" && window.innerWidth < 768) {
                    conditionViewerRef?.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
                  }
                }}
                className="min-h-11 min-w-0 flex-1 cursor-pointer px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--turf-fill)]"
              >
                <SkillItem
                  skill={{
                    id: s.id,
                    iconId: s.iconId,
                    nameEn: s.nameEn,
                    nameJp: s.nameJp,
                  }}
                  size="sm"
                  interactive={false}
                  isBanned={isBanned}
                  leading={
                    <span
                      className={`mr-0.5 inline-block h-2 w-2 flex-none rounded-sm ${
                        isBanned
                          ? "bg-[var(--danger-fill)]"
                          : fires
                          ? "bg-[var(--turf)]"
                          : "bg-[var(--line-strong)]"
                      }`}
                      title={
                        isBanned
                          ? "Banned in Special Rule (No Debuffs)"
                          : fires
                          ? "Triggers on this course"
                          : "No trigger on this course"
                      }
                    />
                  }
                  trailing={
                    <div className="flex flex-none items-center gap-1">
                      {isBanned && <SkillIndicator kind="banned" density="compact" title="Banned in Special Rule (No Debuffs)" />}
                    </div>
                  }
                >
                  {s.origins && s.origins.length > 0 && (
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[var(--ink-3)]">
                      <span className="font-semibold">Source</span>
                      <SkillSourceBadges origins={s.origins} compact />
                    </div>
                  )}
                </SkillItem>
              </Button>
              {onOpenEffectGraph && (
              <AppButton
                type="button"
                variant="quiet"
                iconOnly
                aria-label={`Open effect graph for ${graphName}`}
                title="Open effect graph"
                className="mr-1.5"
                onPress={() => onOpenEffectGraph(s.id)}
              >
                <ChartIcon className="h-4 w-4 flex-none" />
              </AppButton>
              )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
