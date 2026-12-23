"use client";

import React, { useMemo, useState } from "react";
import type { CardIndexEntry, SkillSummary } from "@/lib/api";
import { useDeck } from "@/features/deck/state";
import { getDefaultChoiceIndex } from "@/lib/deck/event-choices";
import { ChainArrowIcon, ChainStepBadge } from "@/app/common/ui/skills/provenance/chain-arrow-icon";
import { SkillHoverCard } from "@/app/common/ui/skills/details/skill-hover-card";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { getInheritableSkillForGold } from "@/lib/skills/rarity";
import { ZapIcon } from "@/app/common/ui/primitives/icons";
import { AppDialog } from "@/app/common/ui/controls/app-dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { Radio, RadioGroup } from "react-aria-components/RadioGroup";
import { XIcon } from "@/app/common/ui/primitives/icons";

interface CardChainSelectorProps {
  card: CardIndexEntry;
  mode: "main" | "parent";
}

export default function CardChainSelector({ card, mode }: CardChainSelectorProps) {
  const { setChainChoice, getChainChoice, resetCardChainChoices, skillsByCard } = useDeck();
  const [isOpen, setIsOpen] = useState(false);

  // Only SSR cards (rarity 3) have continuous chain choices
  const chainEvents = useMemo(() => {
    if (card.rarity !== 3 || !card.eventDetails) return [];
    return card.eventDetails
      .filter((ev) => ev.eventType === "chain" || (ev.chainStep != null && ev.chainStep > 0))
      .sort((a, b) => (a.chainStep ?? 0) - (b.chainStep ?? 0));
  }, [card]);

  const cardSkills = skillsByCard[card.id];
  const cardTitle = card.nameEn || card.nameJp;

  // Fallback skills for cards without a continuous chain (e.g. SR/R cards)
  const fallbackSkills = useMemo(() => {
    if (chainEvents.length > 0 || !cardSkills) return [];
    const all = [
      ...(cardSkills.eventSkills.map((s) => ({ ...s, source: "event" as const })) ?? []),
      ...(cardSkills.hintSkills.map((s) => ({ ...s, source: "hint" as const })) ?? []),
    ];
    return all.slice(0, 2);
  }, [chainEvents.length, cardSkills]);

  // Derive picked chain skills across each step of the continuous chain
  const pickedChainSkills = useMemo(() => {
    if (!cardSkills || chainEvents.length === 0) return [];
    const results: Array<{
      step: number;
      isClimax: boolean;
      skill: SkillSummary;
      inheritedWhiteSkill?: { whiteId: number; whiteNameEn: string; whiteNameJp: string };
    }> = [];

    chainEvents.forEach((ev) => {
      const stepNumber = ev.chainStep ?? 1;
      const isClimax = stepNumber === chainEvents.length;
      const defaultChoice = getDefaultChoiceIndex(ev, (id) => {
        const sk = cardSkills.eventSkills.find((s) => s.id === id);
        return sk?.rarity ?? 1;
      });
      const selectedChoice = getChainChoice(mode, card.id, ev.eventId, defaultChoice);
      const choiceObj = ev.choices.find((ch) => ch.index === selectedChoice);
      if (choiceObj) {
        const granted = cardSkills.eventSkills.filter((s) => choiceObj.skillIds.includes(s.id));
        granted.forEach((sk) => {
          let inheritedWhiteSkill: { whiteId: number; whiteNameEn: string; whiteNameJp: string } | undefined;
          if (mode === "parent" && sk.rarity === 2) {
            const mapped = getInheritableSkillForGold(sk.id);
            if (mapped) {
              inheritedWhiteSkill = mapped;
            }
          }
          results.push({ step: stepNumber, isClimax, skill: sk, inheritedWhiteSkill });
        });
      }
    });
    return results;
  }, [cardSkills, chainEvents, card.id, mode, getChainChoice]);

  // Final event summary for the chain path button
  const finalEvent = chainEvents[chainEvents.length - 1];
  const finalDefaultChoice = finalEvent
    ? getDefaultChoiceIndex(finalEvent, (id) => {
        const sk = cardSkills?.eventSkills.find((s) => s.id === id);
        return sk?.rarity ?? 1;
      })
    : 1;
  const finalSelectedChoice = finalEvent
    ? getChainChoice(mode, card.id, finalEvent.eventId, finalDefaultChoice)
    : 1;
  const finalChoiceObj = finalEvent?.choices.find((ch) => ch.index === finalSelectedChoice);
  const finalGrantedSkills = (cardSkills?.eventSkills ?? []).filter((s) =>
    finalChoiceObj?.skillIds.includes(s.id),
  );

  let triggerSummary = "Default Path";
  let isGoldOutcome = false;
  if (finalGrantedSkills.length > 0) {
    const goldSkill = finalGrantedSkills.find((s) => s.rarity === 2);
    if (goldSkill) {
      triggerSummary = `★ ${goldSkill.nameEn || goldSkill.nameJp}`;
      isGoldOutcome = true;
    } else {
      triggerSummary = finalGrantedSkills.map((s) => s.nameEn || s.nameJp).join(" + ");
    }
  } else if (finalChoiceObj?.statSummary) {
    triggerSummary = finalChoiceObj.statSummary;
  }

  // Skills to display on the card face:
  // For chain cards: display up to 2 skills, prioritizing gold skills from the climax chain step
  // For non-chain cards: fallback to top 2 event/hint skills, prioritizing gold
  const displayedSkills = useMemo(() => {
    if (chainEvents.length > 0) {
      const scored = pickedChainSkills.map((p, idx) => {
        let score = 0;
        const isGold = p.skill.rarity === 2;
        if (p.isClimax && isGold) {
          score = 1500;
        } else if (p.isClimax) {
          score = 1000;
        } else if (isGold) {
          score = 500;
        } else {
          score = 100 + p.step * 10;
        }
        return { item: p, score, originalIdx: idx };
      });

      // Sort descending by score
      scored.sort((a, b) => b.score - a.score || a.originalIdx - b.originalIdx);

      // Take top 2 and re-sort them chronologically by chain step ascending
      const top2 = scored.slice(0, 2);
      top2.sort((a, b) => a.item.step - b.item.step || a.originalIdx - b.originalIdx);

      return top2.map(({ item: p }) => {
        const isGold = p.skill.rarity === 2;
        const displayName =
          mode === "parent" && p.inheritedWhiteSkill
            ? p.inheritedWhiteSkill.whiteNameEn || p.inheritedWhiteSkill.whiteNameJp
            : p.skill.nameEn || p.skill.nameJp;

        return {
          key: `${p.step}-${p.skill.id}`,
          skillId: mode === "parent" && p.inheritedWhiteSkill ? p.inheritedWhiteSkill.whiteId : p.skill.id,
          name: displayName,
          nameJp: mode === "parent" && p.inheritedWhiteSkill ? p.inheritedWhiteSkill.whiteNameJp : p.skill.nameJp,
          rarity: mode === "parent" && p.inheritedWhiteSkill ? 1 : p.skill.rarity,
          iconId: p.skill.iconId,
          badgeLabel: `Lv ${p.step}`,
          isClimax: p.isClimax,
          isGold,
          isChain: true,
        };
      });
    }

    const sortedFallback = [...fallbackSkills].sort((a, b) => (b.rarity ?? 1) - (a.rarity ?? 1));
    return sortedFallback.slice(0, 2).map((sk) => ({
      key: String(sk.id),
      skillId: sk.id,
      name: sk.nameEn || sk.nameJp,
      nameJp: sk.nameJp,
      rarity: sk.rarity,
      iconId: sk.iconId,
      badgeLabel: sk.source === "event" ? "Event" : "Hint",
      isClimax: false,
      isGold: sk.rarity === 2,
      isChain: false,
    }));
  }, [chainEvents.length, pickedChainSkills, fallbackSkills, mode]);

  return (
    <>
      <div className="flex flex-col gap-2">
        {/* Top 2 Skills from Selected Chain (or fallback for non-chain) */}
        <div className="flex min-h-[58px] flex-col gap-1.5">
            {displayedSkills.map((item) => (
              <SkillHoverCard
                key={item.key}
                skillId={item.skillId}
                fallbackSkill={{
                  nameEn: item.name,
                  nameJp: item.nameJp,
                  rarity: item.rarity,
                  iconId: item.iconId,
                }}
                cardName={cardTitle}
                className="w-full"
              >
                <div
                  className={`flex min-w-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-xs transition-colors sm:gap-1.5 sm:px-2 ${
                    item.isGold && mode !== "parent"
                      ? "border-[var(--gold)]/45 bg-[var(--gold-soft)] font-medium text-[var(--gold-dark)]"
                      : "border-[var(--line)] bg-[var(--bg-subtle)] text-[var(--ink-1)] hover:border-[var(--sakura)]"
                  }`}
                >
                  {/* Chain Level Badge (Lv 1, Lv 2, Lv 3) or Event/Hint */}
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                      item.isChain
                        ? item.isClimax
                          ? "bg-[var(--gold)] text-[#2E1F08]"
                          : "bg-[var(--bg-panel)] text-[var(--ink-2)] border border-[var(--line)]"
                        : "bg-[var(--bg-panel)] text-[var(--ink-2)] border border-[var(--line)] font-semibold"
                    }`}
                  >
                    {item.badgeLabel}
                  </span>
                  <SkillIcon
                    iconId={item.iconId}
                    name={item.name}
                    className="h-3.5 w-3.5 flex-none object-contain"
                  />
                  <span className="flex-1 truncate text-left text-[10.5px] sm:text-[11px]">
                    {item.name}
                  </span>
                  {item.isGold && (
                    <span className="flex-none text-[9px] font-bold text-[var(--gold-dark)]">
                      {mode === "parent" ? "Inherits" : "★ Gold"}
                    </span>
                  )}
                </div>
              </SkillHoverCard>
            ))}
        </div>

        {/* Previous Chain Path Button */}
        {chainEvents.length > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(true);
            }}
            className={`group flex w-full cursor-pointer items-center justify-between gap-1 rounded-lg border px-1.5 py-1 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.98] sm:gap-1.5 sm:px-2 sm:py-1.5 ${
              isGoldOutcome
                ? "border-[var(--gold)]/55 bg-[var(--gold-soft)] text-[var(--gold-dark)] hover:border-[var(--gold)]"
                : mode === "parent"
                  ? "border-[var(--turf-line)] bg-[var(--bg-panel)] text-[var(--turf-ink)] hover:border-[var(--turf)]"
                  : "border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-1)] hover:border-[var(--sakura)]"
            }`}
            title="Configure continuous event chain choices (opens path selector)"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <ChainArrowIcon
                step={chainEvents.length}
                size="sm"
                className={isGoldOutcome ? "text-[var(--gold-dark)]" : "text-[var(--turf-ink)]"}
              />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold leading-none text-[var(--ink-3)]">
                  Chain path
                </span>
                <span className={`mt-0.5 block truncate text-[11px] font-semibold ${isGoldOutcome ? "text-[var(--gold-dark)]" : "text-[var(--ink-1)]"}`}>
                  {triggerSummary}
                </span>
              </div>
            </div>
            <span
              className="shrink-0 rounded-md p-1 text-[var(--ink-3)] transition-colors group-hover:bg-[var(--bg-hover)] group-hover:text-[var(--ink-1)]"
              aria-hidden="true"
            >
              <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 3l5 5-5 5" />
              </svg>
            </span>
          </button>
        ) : (
          <div
            className="flex min-h-[38px] w-full select-none items-center justify-between gap-1.5 rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-subtle)]/60 px-2 py-1"
            aria-hidden="true"
          >
            <div className="min-w-0">
              <span className="block text-[10px] font-medium leading-none text-[var(--ink-3)]">
                Chain path
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]">
                None (Single events)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Centered Modal Dialog / Bottom Sheet on Mobile */}
      <AppDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={cardTitle}
        ariaLabel={`Continuous event chain for ${cardTitle}`}
        size="sheet"
        overlayLayer="picker"
        className="max-h-[88dvh] max-w-lg text-left overscroll-contain touch-pan-y"
        header={
          <div className="flex shrink-0 items-start justify-between border-b border-[var(--divider)] bg-[var(--bg-panel)] p-4">
            <div className="flex min-w-0 items-center gap-3">
              <img src={card.portraitUrl || card.imgUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-md border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--gold-dark)]">SSR</span>
                  <span className="text-xs font-semibold text-[var(--ink-2)]">Continuous event chain</span>
                </div>
                <h3 className="mt-0.5 truncate text-sm font-bold text-[var(--ink-1)]" title={cardTitle}>{cardTitle}</h3>
                <p lang="ja" className="truncate text-[11px] text-[var(--ink-3)]">{card.nameJp}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <AppButton variant="secondary" onPress={() => resetCardChainChoices(mode, card.id)} title="Reset all choices for this card to recommended defaults">Reset</AppButton>
              <AppButton variant="quiet" iconOnly aria-label="Close dialog" onPress={() => setIsOpen(false)}><XIcon className="h-4 w-4" /></AppButton>
            </div>
          </div>
        }
        bodyClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] text-[var(--ink-2)]">Active path updates deck skills instantly</div>
            <AppButton variant="primary" onPress={() => setIsOpen(false)}>Done</AppButton>
          </div>
        }
      >
            <div className="divide-y divide-[var(--divider)] px-4">
              {chainEvents.map((ev) => {
                const defaultChoice = getDefaultChoiceIndex(ev, (id) => {
                  const sk = cardSkills?.eventSkills.find((s) => s.id === id);
                  return sk?.rarity ?? 1;
                });
                const selectedChoice = getChainChoice(mode, card.id, ev.eventId, defaultChoice);
                const stepNumber = ev.chainStep ?? 1;
                const isClimaxStep = stepNumber === chainEvents.length;

                return (
                  <section key={ev.eventId} className="py-4 first:pt-3 last:pb-3">
                    {/* Step Title Header */}
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <ChainStepBadge step={stepNumber} isClimax={isClimaxStep} />
                        <span className="truncate text-xs font-semibold text-[var(--ink-1)]" title={`${ev.nameEn} (${ev.nameJp})`}>
                          {ev.nameEn || ev.nameJp}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-[var(--ink-3)]">
                        {ev.choices.length} {ev.choices.length === 1 ? "option" : "options"}
                      </span>
                    </div>

                    {/* Choices share this one flat step surface; selection is conveyed by tint, not nested cards. */}
                    <RadioGroup aria-label={`Choices for ${ev.nameEn || ev.nameJp}`} value={String(selectedChoice)} onChange={(value) => setChainChoice(mode, card.id, ev.eventId, Number(value))} className="divide-y divide-[var(--divider)]">
                      {ev.choices.map((ch) => {
                        const isSelected = selectedChoice === ch.index;

                        // Find skills granted by this choice
                        const grantedSkills = (cardSkills?.eventSkills ?? []).filter((s) =>
                          ch.skillIds.includes(s.id),
                        );
                        const hasGoldSkill = grantedSkills.some((s) => s.rarity === 2);

                        return (
                          <Radio
                            key={ch.index}
                            value={String(ch.index)}
                            className={`flex w-full cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-150 ${
                              isSelected
                                ? "bg-[var(--turf-soft)]"
                                : hasGoldSkill
                                  ? "bg-[var(--gold-soft)]/50 hover:bg-[var(--gold-soft)]"
                                  : "hover:bg-[var(--bg-raised)]"
                            }`}
                          >
                            {/* Radio Circle Indicator */}
                            <div className="mt-0.5 shrink-0">
                              <div
                                className={`flex h-4 w-4 items-center justify-center rounded-md border transition-colors ${
                                  isSelected
                                    ? "border-[var(--turf-fill)] bg-[var(--turf-fill)] text-white"
                                    : "border-[var(--line-strong)] bg-[var(--bg-panel)]"
                                }`}
                              >
                                {isSelected && (
                                  <div className="h-1.5 w-1.5 rounded-sm bg-white" />
                                )}
                              </div>
                            </div>

                            {/* Choice Content */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-[var(--ink-1)]">
                                  Option {ch.index}: {ch.textEn || ch.textJp || `Choice ${ch.index}`}
                                </span>
                                {ch.textJp && ch.textEn && (
                                  <span lang="ja" className="text-[11px] italic text-[var(--ink-3)]">
                                    {ch.textJp}
                                  </span>
                                )}
                              </div>

                              {/* Reward Badges */}
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {grantedSkills.map((sk) => {
                                  const isGold = sk.rarity === 2;
                                  return (
                                    <SkillHoverCard
                                      key={sk.id}
                                      skillId={sk.id}
                                      fallbackSkill={sk}
                                      cardName={cardTitle}
                                    >
                                      <span
                                        className={`inline-flex cursor-help items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                          isGold
                                            ? "border-[var(--gold)]/55 bg-[var(--gold-soft)] font-bold text-[var(--gold-dark)] hover:border-[var(--gold)]"
                                            : "border-[var(--line)] bg-[var(--bg-subtle)] text-[var(--ink-1)] hover:border-[var(--line-strong)]"
                                        }`}
                                      >
                                        <SkillIcon iconId={sk.iconId} name={sk.nameEn} className="h-3.5 w-3.5 flex-none object-contain" />
                                        {isGold && <span className="font-bold text-[var(--gold-dark)]">★</span>}
                                        <span>{sk.nameEn || sk.nameJp}</span>
                                        <span className="text-[10px] font-normal opacity-75">
                                          ({isGold ? "Gold" : "White"})
                                        </span>
                                      </span>
                                    </SkillHoverCard>
                                  );
                                })}

                                {ch.statSummary && (
                                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#549EE0]/35 bg-[#EAF3FC] px-2 py-0.5 text-[10px] font-medium text-[#245F94] dark:bg-[#549EE0]/20 dark:text-[#9FD0F8]">
                                    <ZapIcon className="h-3 w-3 flex-none" />
                                    <span>{ch.statSummary}</span>
                                  </span>
                                )}

                                {grantedSkills.length === 0 && !ch.statSummary && (
                                  <span className="text-[11px] italic text-[var(--ink-3)]">
                                    No direct skill reward
                                  </span>
                                )}
                              </div>
                            </div>
                          </Radio>
                        );
                      })}
                    </RadioGroup>
                  </section>
                );
              })}
            </div>

      </AppDialog>
    </>
  );
}
