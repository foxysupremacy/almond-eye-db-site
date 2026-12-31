"use client";

import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";



import { CheckIcon, XIcon } from "@/app/common/ui/primitives/icons";
import React, { useEffect, useMemo, useState } from "react";
import { api, type CardIndexEntry, type CardSkills } from "@/lib/api";
import { useDeck } from "@/features/deck/state";
import { RARITY_META, getSkillRarityStyle } from "@/app/common/ui/skills/skill-rarity";
import CardTypeIcon, { formatCardType } from "@/app/common/ui/cards/card-type-icon";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import SkillItem from "@/app/common/ui/skills/skill-item";
import DuplicateSkillBadge from "@/app/common/ui/skills/provenance/duplicate-skill-badge";
import GoldOriginLabel from "@/app/common/ui/skills/provenance/gold-origin-label";
import { isSkillBanned, getPvpRaceParameters } from "@/lib/pvp/events";
import { SkillIndicatorGroup, SkillSourceIcons, SourceBadge } from "@/app/common/ui/skills/skill-badges";
import { buildDuplicateSkillIndex, type DuplicateSkillIndex } from "@/lib/skills/duplicates";
import { evaluateSkillActivation } from "@/lib/parenting/skill-evaluator";
import { listCardSkillRows, resolveCardGrants, type CardSkillGrant, type CardSkillRow } from "@/lib/deck/card-grants";
import EventChainAttribution from "@/app/common/ui/skills/provenance/event-chain-attribution";

interface CardSkillsSheetProps {
  card: CardIndexEntry;
  isOpen: boolean;
  onClose: () => void;
  onPick?: (card: CardIndexEntry) => void;
  mode?: "main" | "parent";
}

export default function CardSkillsSheet({ card, isOpen, onClose, onPick, mode = "main" }: CardSkillsSheetProps) {
  const {
    skillsByCard,
    mainSkillIdSet,
    parentSlots,
    activePvpEvent,
    activeRaceParameters,
    course,
    runningStyle,
    activePreset,
  } = useDeck();
  const [loadedSkills, setLoadedSkills] = useState<CardSkills | null>(null);
  const [loading, setLoading] = useState(false);
  const isParent = mode === "parent";
  const raceParams = activeRaceParameters;


  // Fetch skills dynamically if not already in deck store
  useEffect(() => {
    if (!isOpen || !card) return;
    if (skillsByCard[card.id]) {
      setLoadedSkills(skillsByCard[card.id]);
    } else {
      setLoading(true);
      api
        .cardSkills(card.id)
        .then((data) => {
          setLoadedSkills(data);
          setLoading(false);
        })
        .catch(() => {
          setLoadedSkills(null);
          setLoading(false);
        });
    }
  }, [isOpen, card?.id, skillsByCard]);



  // Parent mode: map skillId -> every equipped parent card (this one included)
  // that also grants it, so rows can show the "duplicate with N cards" badge
  const parentDuplicateCardsMap = useMemo<DuplicateSkillIndex>(() => {
    if (!isParent) return new Map();
    return buildDuplicateSkillIndex(
      parentSlots.flatMap((c) => {
        if (!c) return [];
        const cs = skillsByCard[c.id];
        if (!cs) return [];
        return [{
          card: {
          cardId: c.id,
          cardName: c.nameEn || c.nameJp || `Card #${c.id}`,
          cardNameJp: c.nameJp,
          rarity: c.rarity,
          type: c.type,
          portraitUrl: c.portraitUrl,
          imgUrl: c.imgUrl,
          },
          grants: resolveCardGrants(c, cs, true, activePreset.parentChainChoices)
            .filter((g) => g.active)
            .map((g) => ({ id: g.skill.id, source: g.source, eventMeta: g.eventMeta ?? null })),
        }];
      })
    );
  }, [isParent, parentSlots, skillsByCard, activePreset.parentChainChoices]);

  if (!isOpen) return null;

  const cardSkills = skillsByCard[card.id] ?? loadedSkills;
  // One row per skill; a Parent Deck lists the whites a parent can pass on
  const chainChoices = isParent ? activePreset.parentChainChoices : activePreset.mainChainChoices;
  const rows = cardSkills ? listCardSkillRows(card, cardSkills, isParent, chainChoices) : [];
  const eventRows = rows.filter((row) => row.source === "event");
  const hintRows = rows.filter((row) => row.source === "hint");
  const totalCount = rows.length;
  const cardTitle = card.nameEn || card.nameJp;

  function renderGrant(grant: CardSkillGrant, row: CardSkillRow, index: number) {
    // The section heading already names a lone source; spell it out only next to others.
    const plainSource = row.grants.length > 1 ? (
      <SourceBadge source={grant.source} label={grant.source === "hint" ? "HINT" : "EVENT"} density="compact" />
    ) : null;
    const attribution = grant.eventMeta ? <EventChainAttribution eventMeta={grant.eventMeta} /> : plainSource;
    if (!attribution && !grant.originalGoldSkill) return null;
    return (
      <span
        key={index}
        className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 ${row.active && !grant.active ? "opacity-65" : ""}`}
      >
        {attribution}
        {grant.originalGoldSkill && <GoldOriginLabel gold={grant.originalGoldSkill} />}
        {row.active && !grant.active && (
          <span className="text-[11px] text-[var(--ink-3)]" title="From an event choice that is not currently selected">
            Unselected
          </span>
        )}
      </span>
    );
  }

  function renderSkillRow(row: CardSkillRow) {
    const s = row.skill;
    const rStyle = getSkillRarityStyle(s.rarity);
    const isBanned = isSkillBanned(s.id, activePvpEvent);
    const inMainDeck = isParent && mainSkillIdSet.has(s.id);
    const dupEntries = isParent ? parentDuplicateCardsMap.get(s.id) ?? [] : [];
    const isEquipped = parentSlots.some((c) => c?.id === card.id);
    const otherDupEntries = dupEntries.filter((e) => e.cardId !== card.id);
    const isDupAcrossParents = otherDupEntries.length > 0;

    // Check activation against course geometry and running style
    const activation = course
      ? evaluateSkillActivation(s.id, course, runningStyle, raceParams)
      : { activates: false, reason: "Select a track to evaluate skill activation" };
    const canActivate = activation.activates;

    // Unique to this card: not in the main deck, no other parent card has it, activates on track/style, and is on a selected choice branch
    const isUniqueTarget = isParent && !inMainDeck && !isDupAcrossParents && canActivate && row.active;

    return (
      <li
        key={s.id}
        className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition-colors hover:border-[var(--line-strong)] ${
          rStyle.borderClass
        } ${
          isBanned
            ? "border-[var(--danger-line)] bg-[var(--danger-soft)]/50 opacity-65"
            : isParent && !canActivate
              ? "border-[var(--line)] bg-[var(--bg-subtle)]/70 opacity-75"
              : isDupAcrossParents
                ? "bg-[#EAF3FC]/70 dark:bg-[#549EE0]/15"
                : inMainDeck
                  ? "bg-[var(--gold-soft)]/60"
                  : isUniqueTarget
                    ? "bg-[var(--turf-soft)]/70"
                    : rStyle.bgClass ?? "bg-[var(--bg-panel)]"
        }`}
      >
        <div className="min-w-0 flex-1">
          <SkillItem
            skill={{
              id: s.id,
              iconId: s.iconId,
              nameEn: s.nameEn,
              nameJp: s.nameJp,
              rarity: s.rarity,
              cardName: cardTitle,
              cardId: card.id,
            }}
            size="sm"
            showExternalIcon={true}
            isBanned={isBanned}
            trailing={
              <div className={`${isParent ? "mt-1 " : ""}flex flex-wrap items-center gap-1.5`}>
                {isBanned && <SkillIndicatorGroup indicators={[{ kind: "banned", title: "Banned by Special Rule (No Debuffs) - this skill cannot be used and will not activate" }]} />}
                {isParent && (
                  <SkillIndicatorGroup density="standard" indicators={[
                    ...(isUniqueTarget ? [{ kind: "unique-target" as const, title: "Unique to this card — not in the Main Deck and no other picked parent card grants it. Equipping this card is the only way to farm this skill in the current setup." }] : []),
                    ...(!canActivate ? [{ kind: "no-activation" as const, label: activation.reason?.toLowerCase().includes("rank") ? "Rank Trap" : undefined, title: activation.reason || "This skill cannot activate on the selected course or running style" }] : []),
                    ...(!row.active ? [{ kind: "unselected-choice" as const, title: "This skill is from an alternative choice branch and is not currently selected in the event chain" }] : []),
                    ...(inMainDeck ? [{ kind: "in-main-deck" as const }] : []),
                  ]} />
                )}
                {isDupAcrossParents && (
                  <DuplicateSkillBadge
                    cards={isEquipped ? dupEntries : otherDupEntries}
                    currentCardId={card.id}
                    skillName={s.nameEn}
                    variant="sky"
                  />
                )}
              </div>
            }
          >
            {s.descEn && (
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[var(--ink-2)]">
                {s.descEn}
              </p>
            )}
            <div className="mt-1 flex items-start gap-2">
              <SkillSourceIcons className="shrink-0" sources={[{ kind: "card", cardId: card.id, name: cardTitle }]} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {row.grants.map((grant, index) => renderGrant(grant, row, index))}
              </div>
            </div>
          </SkillItem>
        </div>
      </li>
    );
  }

  return (
    <AppDialog isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}
      title={cardTitle} ariaLabel={cardTitle} size="sheet" overlayLayer="inspection"
      header={<></>} bodyClassName="contents" className="max-h-[92dvh] pb-6 text-left sm:max-h-[88vh] sm:max-w-lg sm:pb-0">
        {/* Mobile handle */}
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-md bg-[var(--line-strong)] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between border-b border-[var(--divider)] bg-[var(--bg-panel)] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={card.portraitUrl || card.imgUrl}
              alt={cardTitle}
              className="h-12 w-12 shrink-0 rounded-lg object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${RARITY_META[card.rarity]?.chip ?? "bg-[var(--bg-subtle)] text-[var(--ink-2)]"}`}>
                  {RARITY_META[card.rarity]?.label ?? "R"}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-3)] capitalize">
                  <CardTypeIcon type={card.type} className="h-3.5 w-3.5 flex-none object-contain" />
                  <span>{formatCardType(card.type)}</span>
                </span>
              </div>
              <h3 id="card-skills-title" className="mt-0.5 truncate text-sm font-bold text-[var(--ink-1)]">
                {cardTitle}
              </h3>
              <p lang="ja" className="truncate text-[11px] text-[var(--ink-3)]">{card.nameJp}</p>
            </div>
          </div>

          <AppButton
            variant="quiet"
            type="button"
            onPress={onClose}
            iconOnly
            aria-label="Close"
          >
            <XIcon className="h-4 w-4" />
          </AppButton>
        </div>

        {/* Subtitle count banner */}
        <div className="flex items-center justify-between border-b border-[var(--divider)] bg-[var(--bg-subtle)]/70 px-4 py-2 text-xs">
          <span className="font-semibold text-[var(--ink-1)]">
            Granted Skills ({totalCount})
          </span>
          <span className="text-[11px] text-[var(--ink-3)]">
            Tap or hover any skill to inspect course triggers
          </span>
        </div>

        {/* Skills list */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {eventRows.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#5B3B8C] dark:text-[#D9C6F7]">
                  Event skills
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">({eventRows.length})</span>
              </div>
              <ul className="space-y-1.5">
                {eventRows.map(renderSkillRow)}
              </ul>
            </div>
          )}

          {hintRows.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--turf-ink)]">
                  Hint skills
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">({hintRows.length})</span>
              </div>
              <ul className="space-y-1.5">
                {hintRows.map(renderSkillRow)}
              </ul>
            </div>
          )}

          {loading && !cardSkills && (
            <LoadingAnimation
              active={loading && !cardSkills}
              label="Loading card skills…"
              size="md"
              fill={false}
              className="py-12"
            />
          )}

          {!loading && totalCount === 0 && (
            <p className="py-8 text-center text-xs text-[var(--ink-3)]">
              No skills found for this card.
            </p>
          )}
        </div>

        {onPick && (
          <div className="flex items-center justify-between border-t border-[var(--divider)] bg-[var(--bg-panel)] p-3">
            <span className="text-xs text-[var(--ink-2)]">
              Ready to equip this support card?
            </span>
            <AppButton
              variant="primary"
              type="button"
              onPress={() => {
                onPick(card);
                onClose();
              }}
            >
              <span>Select Card</span>
              <CheckIcon className="h-3.5 w-3.5" />
            </AppButton>
          </div>
        )}
    </AppDialog>
  );
}
