"use client";

import { useContext, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link as AriaLink } from "react-aria-components/Link";
import CardTypeIcon from "@/app/common/ui/cards/card-type-icon";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import { FlagIcon, ScanTextIcon, SearchIcon } from "@/app/common/ui/primitives/icons";
import { SegmentedTabs } from "@/app/common/ui/primitives/segmented-tabs";
import { useSpatialSkillInspector } from "@/app/common/ui/skills/details/skill-hover-card";
import { CardSourceIcon } from "@/app/common/ui/skills/skill-badges";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import { DeckPresetsContext } from "@/features/deck/state/deck-presets-context";
import { DeckTrackContext } from "@/features/deck/state/deck-track-context";
import { api, type CardIndexEntry, type CharacterIndexEntry, type SkillDetail } from "@/lib/api";
import { G1_RACES } from "@/lib/deck/g1-races";
import { SkillScannerContent } from "./skill-scanner-dialog";

export type CommandPaletteTab = "search" | "ocr";

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: CommandPaletteTab;
  onOpenChange?: (open: boolean) => void;
  enableShortcut?: boolean;
  onUseSkill?: (skill: SkillDetail) => void;
  onSelectCard?: (cardId: number) => void;
  onSelectCharacter?: (characterId: number) => void;
}

interface PaletteData {
  cards: CardIndexEntry[];
  characters: CharacterIndexEntry[];
  skills: SkillDetail[];
}

const MAX_RESULTS_PER_GROUP = 6;

/**
 * Global `⌘K` Command Palette + Integrated OCR Skill Scanner.
 * Searches Support Cards, Characters, Skills, G1 Tracks, and Saved Presets,
 * or switches straight to Japanese screenshot OCR & clickable source lookup.
 */
export function CommandPalette({
  isOpen,
  onClose,
  onOpenChange,
  initialTab = "search",
  enableShortcut = true,
  onUseSkill,
  onSelectCard,
  onSelectCharacter,
}: CommandPaletteProps) {
  const [tab, setTab] = useState<CommandPaletteTab>(initialTab);
  const [query, setQuery] = useState("");
  const [ocrSeed, setOcrSeed] = useState("");
  const [data, setData] = useState<PaletteData | null>(null);
  const [loading, setLoading] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const presetsCtx = useContext(DeckPresetsContext);
  const trackCtx = useContext(DeckTrackContext);
  const spatial = useSpatialSkillInspector();

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    if (!enableShortcut || !onOpenChange) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!isOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enableShortcut, isOpen, onOpenChange]);

  useEffect(() => {
    if (!isOpen || data || loading) return;
    setLoading(true);
    Promise.all([api.listCardIndex(), api.listCharacters(), api.listSkills()])
      .then(([cards, characters, skills]) => setData({ cards, characters, skills }))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, data, loading]);

  const results = useMemo(() => {
    const q = deferredQuery;
    const presets = presetsCtx?.presets ?? [];

    const matchedPresets = q
      ? presets.filter((p) => p.name.toLowerCase().includes(q)).slice(0, MAX_RESULTS_PER_GROUP)
      : presets.slice(0, 4);

    const matchedRaces = q
      ? G1_RACES.filter((r) =>
          `${r.nameEn} ${r.nameJa ?? ""} ${r.distance}m`.toLowerCase().includes(q),
        ).slice(0, MAX_RESULTS_PER_GROUP)
      : G1_RACES.slice(0, 4);

    if (!data || !q) {
      return {
        presets: matchedPresets,
        races: matchedRaces,
        cards: [] as CardIndexEntry[],
        characters: [] as CharacterIndexEntry[],
        skills: [] as SkillDetail[],
      };
    }

    const cards = data.cards
      .filter((c) => `${c.nameEn} ${c.nameJp} ${c.titleJa ?? ""}`.toLowerCase().includes(q))
      .slice(0, MAX_RESULTS_PER_GROUP);

    const characters = data.characters
      .filter((ch) =>
        `${ch.nameEn} ${ch.nameJp} ${ch.titleEn ?? ""} ${ch.titleJp ?? ""}`.toLowerCase().includes(q),
      )
      .slice(0, MAX_RESULTS_PER_GROUP);

    const skills = data.skills
      .filter((s) => `${s.nameEn} ${s.nameJp ?? ""}`.toLowerCase().includes(q))
      .slice(0, MAX_RESULTS_PER_GROUP);

    return { presets: matchedPresets, races: matchedRaces, cards, characters, skills };
  }, [deferredQuery, data, presetsCtx?.presets]);

  const handleClose = () => {
    onOpenChange?.(false);
    onClose();
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      title="Quick Search & Skill OCR"
      ariaLabel="Command palette"
      size="lg"
      overlayLayer="picker"
      header={
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--divider)] px-4 py-3">
          <SegmentedTabs
            ariaLabel="Command palette mode"
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "search",
                label: "Search",
                icon: <SearchIcon className="h-3.5 w-3.5" />,
              },
              {
                value: "ocr",
                label: "OCR Scan",
                icon: <ScanTextIcon className="h-3.5 w-3.5 text-[var(--turf-ink)]" />,
              },
            ]}
          />

          <div className="flex items-center gap-2">
            <kbd className="hidden rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-2)] sm:inline-block">
              Esc
            </kbd>
            <AppButton variant="quiet" size="sm" onPress={handleClose}>
              Close
            </AppButton>
          </div>
        </header>
      }
    >
      {tab === "ocr" ? (
        <SkillScannerContent
          active={isOpen && tab === "ocr"}
          onClose={handleClose}
          onUseSkill={onUseSkill}
          initialQuery={ocrSeed}
          onSelectCard={onSelectCard}
          onSelectCharacter={onSelectCharacter}
        />
      ) : (
        <div className="space-y-4 p-4">
          <PickerSearchBar
            label="Search cards, characters, skills, tracks, presets"
            value={query}
            onChange={setQuery}
            autoFocus
            placeholder="Search supports, trainees, skills, G1 tracks, or presets…"
            inputClassName="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-raised)] px-3.5 py-2 pr-10 text-sm text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none focus:border-[var(--turf)] md:min-h-10"
          />

          {loading && !data && (
            <LoadingAnimation active={loading} variant="inline" label="Loading database index…" />
          )}

          {/* Skills */}
          {results.skills.length > 0 && (
            <section aria-label="Matched skills">
              <h3 className="mb-1 text-xs font-semibold text-[var(--ink-3)]">
                Skills
              </h3>
              <ul className="divide-y divide-[var(--divider)]">
                {results.skills.map((skill) => (
                  <li key={skill.id} className="flex items-center justify-between gap-2 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (spatial) {
                          spatial.pinSkill({
                            key: `cmd-${skill.id}`,
                            skillId: skill.id,
                            anchor: document.body,
                            fallbackSkill: {
                              nameEn: skill.nameEn,
                              nameJp: skill.nameJp,
                              rarity: skill.rarity,
                              iconId: skill.iconId,
                            },
                          });
                          handleClose();
                        } else {
                          setOcrSeed(skill.nameJp || skill.nameEn);
                          setTab("ocr");
                        }
                      }}
                      className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-[var(--bg-raised)] md:min-h-10"
                    >
                      <SkillIcon
                        iconId={skill.iconId}
                        name={skill.nameEn}
                        className="h-7 w-7 shrink-0 object-contain"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[var(--ink-1)]">
                          {skill.nameEn}
                        </span>
                        {skill.nameJp && (
                          <span
                            lang="ja"
                            className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]"
                          >
                            {skill.nameJp}
                          </span>
                        )}
                      </span>
                    </button>
                    <AppButton
                      type="button"
                      variant="quiet"
                      size="sm"
                      onPress={() => {
                        setOcrSeed(skill.nameJp || skill.nameEn);
                        setTab("ocr");
                      }}
                    >
                      Sources ↗
                    </AppButton>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Support Cards */}
          {results.cards.length > 0 && (
            <section aria-label="Matched support cards">
              <h3 className="mb-1 text-xs font-semibold text-[var(--ink-3)]">
                Support cards
              </h3>
              <ul className="divide-y divide-[var(--divider)]">
                {results.cards.map((card) => {
                  const rarity = RARITY_META[card.rarity];
                  const inner = (
                    <>
                      <CardSourceIcon cardId={card.id} cardName={card.nameEn} className="h-8 w-8 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {rarity && (
                            <span
                              className={`inline-flex h-4 items-center rounded-md px-1.5 text-[9px] font-bold ${rarity.chip}`}
                            >
                              {rarity.label}
                            </span>
                          )}
                          <span className="truncate text-xs font-semibold text-[var(--ink-1)]">
                            {card.nameEn}
                          </span>
                          <CardTypeIcon type={card.type} />
                        </span>
                        {card.nameJp && (
                          <span
                            lang="ja"
                            className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]"
                          >
                            {card.nameJp}
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true" className="text-xs text-[var(--ink-3)]">
                        ↗
                      </span>
                    </>
                  );
                  return (
                    <li key={card.id}>
                      {onSelectCard ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCard(card.id);
                            handleClose();
                          }}
                          className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-raised)] md:min-h-10"
                        >
                          {inner}
                        </button>
                      ) : (
                        <AriaLink
                          href={`/supports/${card.id}`}
                          onClick={handleClose}
                          className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-raised)] md:min-h-10"
                        >
                          {inner}
                        </AriaLink>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Characters */}
          {results.characters.length > 0 && (
            <section aria-label="Matched characters">
              <h3 className="mb-1 text-xs font-semibold text-[var(--ink-3)]">
                Characters
              </h3>
              <ul className="divide-y divide-[var(--divider)]">
                {results.characters.map((ch) => {
                  const inner = (
                    <>
                      <CharacterPortrait src={ch.imgUrl} className="h-8 w-8 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[var(--ink-1)]">
                          {ch.nameEn}
                        </span>
                        <span
                          lang="ja"
                          className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]"
                        >
                          {ch.titleEn || ch.titleJp || ch.nameJp}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-xs text-[var(--ink-3)]">
                        ↗
                      </span>
                    </>
                  );
                  return (
                    <li key={ch.id}>
                      {onSelectCharacter ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCharacter(ch.id);
                            handleClose();
                          }}
                          className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-raised)] md:min-h-10"
                        >
                          {inner}
                        </button>
                      ) : (
                        <AriaLink
                          href={`/characters/${ch.id}`}
                          onClick={handleClose}
                          className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-raised)] md:min-h-10"
                        >
                          {inner}
                        </AriaLink>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* G1 Races / Tracks */}
          {results.races.length > 0 && (
            <section aria-label="G1 Tracks">
              <h3 className="mb-1 text-xs font-semibold text-[var(--ink-3)]">
                G1 races &amp; tracks
              </h3>
              <ul className="divide-y divide-[var(--divider)]">
                {results.races.map((race) => (
                  <li key={race.id}>
                    <button
                      type="button"
                      onClick={() => {
                        trackCtx?.selectG1Race(race);
                        handleClose();
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-[var(--bg-raised)] md:min-h-9"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FlagIcon className="h-3.5 w-3.5 shrink-0 text-[var(--turf-ink)]" />
                        <span className="truncate font-semibold text-[var(--ink-1)]">
                          {race.nameEn}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-2)]">
                        {race.terrain === 2 ? "Dirt" : "Turf"} · {race.distance}m
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Saved Presets */}
          {results.presets.length > 0 && (
            <section aria-label="Saved presets">
              <h3 className="mb-1 text-xs font-semibold text-[var(--ink-3)]">
                Saved presets
              </h3>
              <ul className="divide-y divide-[var(--divider)]">
                {results.presets.map((preset) => {
                  const active = preset.id === presetsCtx?.activePresetId;
                  return (
                    <li key={preset.id}>
                      <button
                        type="button"
                        onClick={() => {
                          presetsCtx?.setActivePresetId(preset.id);
                          handleClose();
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-[var(--bg-raised)] md:min-h-9"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-sm ${
                              active ? "bg-[var(--turf)]" : "bg-[var(--line-strong)]"
                            }`}
                          />
                          <span className="truncate font-semibold text-[var(--ink-1)]">
                            {preset.name}
                          </span>
                        </span>
                        {active && (
                          <span className="text-[11px] font-semibold text-[var(--turf-ink)]">
                            Active
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {deferredQuery &&
            results.cards.length === 0 &&
            results.characters.length === 0 &&
            results.skills.length === 0 &&
            results.races.length === 0 &&
            results.presets.length === 0 && (
              <div className="py-6 text-center">
                <p className="text-xs text-[var(--ink-2)]">No direct matches for “{query}”.</p>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setOcrSeed(query);
                    setTab("ocr");
                  }}
                  className="mt-2"
                >
                  <ScanTextIcon className="h-3.5 w-3.5" />
                  <span>Try OCR / Fuzzy Skill Lookup</span>
                </AppButton>
              </div>
            )}
        </div>
      )}
    </AppDialog>
  );
}
