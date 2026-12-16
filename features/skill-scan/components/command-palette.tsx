"use client";

import { useContext, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link as AriaLink } from "react-aria-components/Link";
import { Radio, RadioGroup } from "react-aria-components/RadioGroup";
import CardTypeIcon from "@/app/common/ui/cards/card-type-icon";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { PickerSearchBar } from "@/app/common/ui/controls/picker-search-bar";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import { FlagIcon, ScanTextIcon, SearchIcon } from "@/app/common/ui/primitives/icons";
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
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <RadioGroup
            aria-label="Command palette mode"
            value={tab}
            onChange={(value) => setTab(value as CommandPaletteTab)}
            orientation="horizontal"
            className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs font-medium dark:bg-[#19191b]"
          >
            <Radio
              value="search"
              className={`flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 ${
                tab === "search"
                  ? "bg-white text-zinc-900 font-semibold shadow-2xs dark:bg-[#232325] dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <SearchIcon className="h-3.5 w-3.5" />
              <span>Search</span>
            </Radio>
            <Radio
              value="ocr"
              className={`flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-emerald-500 ${
                tab === "ocr"
                  ? "bg-white text-zinc-900 font-semibold shadow-2xs dark:bg-[#232325] dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <ScanTextIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>OCR Scan</span>
            </Radio>
          </RadioGroup>

          <div className="flex items-center gap-2">
            <kbd className="hidden sm:inline-block rounded border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              ESC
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
            inputClassName="min-h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--graphite-elevated)] px-3.5 py-2 pr-10 text-sm text-zinc-900 outline-none focus:border-emerald-500 dark:text-zinc-100"
          />

          {loading && !data && (
            <LoadingAnimation active={loading} variant="inline" label="Loading database index…" />
          )}

          {/* Skills */}
          {results.skills.length > 0 && (
            <section aria-label="Matched skills">
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Skills
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)]">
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
                      className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-[#232325] cursor-pointer"
                    >
                      <SkillIcon
                        iconId={skill.iconId}
                        name={skill.nameEn}
                        className="h-7 w-7 shrink-0 object-contain"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {skill.nameEn}
                        </span>
                        {skill.nameJp && (
                          <span
                            lang="ja"
                            className="mt-0.5 block truncate text-[11px] text-zinc-400 dark:text-zinc-500"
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
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Support Cards
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {results.cards.map((card) => {
                  const rarity = RARITY_META[card.rarity];
                  const inner = (
                    <>
                      <CardSourceIcon cardId={card.id} cardName={card.nameEn} className="h-8 w-8" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {rarity && (
                            <span
                              className={`inline-flex h-4 items-center rounded px-1 text-[9px] ${rarity.chip}`}
                            >
                              {rarity.label}
                            </span>
                          )}
                          <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {card.nameEn}
                          </span>
                          <CardTypeIcon type={card.type} />
                        </span>
                        {card.nameJp && (
                          <span
                            lang="ja"
                            className="mt-0.5 block truncate text-[11px] text-zinc-400 dark:text-zinc-500"
                          >
                            {card.nameJp}
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true" className="text-xs text-zinc-400">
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
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-100/80 dark:hover:bg-[#232325] cursor-pointer"
                        >
                          {inner}
                        </button>
                      ) : (
                        <AriaLink
                          href={`/supports/${card.id}`}
                          onClick={handleClose}
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-zinc-100/80 dark:hover:bg-[#232325]"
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
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Characters
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {results.characters.map((ch) => {
                  const inner = (
                    <>
                      <CharacterPortrait src={ch.imgUrl} className="h-8 w-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {ch.nameEn}
                        </span>
                        <span
                          lang="ja"
                          className="mt-0.5 block truncate text-[11px] text-zinc-400 dark:text-zinc-500"
                        >
                          {ch.titleEn || ch.titleJp || ch.nameJp}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-xs text-zinc-400">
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
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-100/80 dark:hover:bg-[#232325] cursor-pointer"
                        >
                          {inner}
                        </button>
                      ) : (
                        <AriaLink
                          href={`/characters/${ch.id}`}
                          onClick={handleClose}
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-zinc-100/80 dark:hover:bg-[#232325]"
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
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                G1 Races & Tracks
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {results.races.map((race) => (
                  <li key={race.id}>
                    <button
                      type="button"
                      onClick={() => {
                        trackCtx?.selectG1Race(race);
                        handleClose();
                      }}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs hover:bg-zinc-100/80 dark:hover:bg-[#232325] cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FlagIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                          {race.nameEn}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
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
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Saved Presets
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)]">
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
                        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs hover:bg-zinc-100/80 dark:hover:bg-[#232325] cursor-pointer"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              active ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
                            }`}
                          />
                          <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {preset.name}
                          </span>
                        </span>
                        {active && (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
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
                <p className="text-xs text-zinc-500 dark:text-zinc-400">No direct matches for “{query}”.</p>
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
