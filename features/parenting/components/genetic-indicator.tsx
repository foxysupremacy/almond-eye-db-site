"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { AlertTriangleIcon, CheckIcon, ChevronDownIcon } from "@/app/common/ui/primitives/icons";
import { branchSourceSlots, factorPlan, type LoopAncestorSlot } from "@/lib/parenting/loop-planner";
import { aceGeneticTarget, suggestPinkReduction, type ParentingMinmaxContext, type SlotGeneticAssessment } from "@/lib/parenting/minmax";
import { ParentingPopover } from "./parenting-popover";
import { ancestorLabel } from "./ancestor-label";
import { GENETIC_TONE_CLASS, geneticStatus } from "./genetic-status";

function slotLabel(slot: string) { return slot.toUpperCase().replaceAll("_", " "); }

export function GeneticDetails({ assessment, context, onNavigate }: { assessment: SlotGeneticAssessment; context: ParentingMinmaxContext; onNavigate?: (slot: LoopAncestorSlot) => void }) {
  const forecasts = assessment.forecasts.filter((forecast) => forecast.stars >= 6);
  const suggestions = useMemo(() => assessment.forecasts.map((forecast) => forecast.stars >= 6
    ? suggestPinkReduction(context, assessment.slot, forecast.aptitude) : null), [assessment, context]);
  const unknownSources = branchSourceSlots(assessment.slot).filter((slot) => !factorPlan(context.ancestors[slot], slot, context.config).known);
  const showSprintTradeoff = aceGeneticTarget(context.course, context.runningStyle).distance === "Sprint";
  function sourceRow(slot: LoopAncestorSlot | "target", detail?: ReactNode) {
    const name = slot === "target" ? context.target?.nameEn : context.ancestors[slot]?.name.trim();
    const label = slot === "target" ? { generation: "Trainee", location: "Target Uma" } : ancestorLabel(slot);
    const content = <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-[var(--ink-1)]">{label.generation}{detail && <> {detail}</>}</span>
        <span className="mt-0.5 block text-[10px] text-[var(--ink-3)]">{name && <>{name} · </>}{label.location}</span>
      </span>
      {onNavigate && slot !== "target" && <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />}
    </>;
    return onNavigate && slot !== "target"
      ? <Button onPress={() => onNavigate(slot)} aria-label={`Go to ${label.generation}${name ? ` ${name}` : ""}, ${label.location}`} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] cursor-pointer">{content}</Button>
      : <div className="flex items-center gap-2 py-1">{content}</div>;
  }
  return <div className="space-y-2 text-xs text-[var(--ink-1)]">
    <h4 className="font-semibold">{ancestorLabel(assessment.slot).generation} · Genetic assessment</h4>
    <p className="text-[var(--ink-3)]">{context.ancestors[assessment.slot]?.name && <>{context.ancestors[assessment.slot]?.name} · </>}{ancestorLabel(assessment.slot).location}</p>
    {assessment.useActual && <div className="border-b border-[var(--divider)] pb-2">
      <p className="font-semibold">Use this trained Uma now</p>
      {assessment.actual.map((gene) => <p key={gene.aptitude} className="text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)]">{gene.aptitude} genetic present · {gene.stars}★</p>)}
      {!assessment.actual.length && <p className="text-[var(--ink-2)]">{assessment.actualKnown ? "No off-target genetics in evaluated groups." : "Imported factors unknown."}</p>}
      {assessment.actual.length > 0 && <p className="mt-1 text-[var(--ink-3)]">Change run or retrain; donor changes cannot remove existing genetics.</p>}
    </div>}
    <p className="font-semibold">{assessment.useActual ? "If retrained with this pedigree" : "Planned training"}</p>
    {!forecasts.length && !unknownSources.length && assessment.forecasts.length > 0 && <p className="text-[var(--ink-3)]">Pink totals below 6★.</p>}
    {assessment.mismatchedTargets.length > 0 && <p className="text-[var(--gold-dark)]">Off-target selected genetics: {assessment.mismatchedTargets.join(" · ")}.</p>}
    <ul className="divide-y divide-[var(--divider)]">
      {forecasts.map((forecast) => {
        const suggestion = suggestions[assessment.forecasts.indexOf(forecast)];
        const tradeoffs = suggestion?.aptitudeChanges.filter((change) => change.aptitude !== "Sprint" || showSprintTradeoff) ?? [];
        return <li key={forecast.aptitude} className="py-2 space-y-1">
          <p className="font-semibold">{forecast.aptitude} {forecast.stars}★ · {forecast.risk === "guaranteed" ? "Guaranteed genetics in this model" : "Frequent roll risk"}</p>
          <p className="text-[var(--ink-3)]">From:</p>
          <ul className="divide-y divide-[var(--divider)]">
            {forecast.sources.filter((source) => source.stars > 0).map((source) => <li key={source.slot}>{sourceRow(source.slot, <>{forecast.aptitude} {source.stars}★{!source.known && <span className="font-normal text-[var(--ink-3)]"> · unconfirmed</span>}</>)}</li>)}
          </ul>
          {suggestion && <div className="text-[var(--ink-2)]">
            <p className="mt-2 font-semibold text-[var(--ink-1)]">Reduce {forecast.aptitude} to {suggestion.totalStars}★:</p>
            <ul className="mt-1 divide-y divide-[var(--divider)]">
              {suggestion.changes.map((change) => <li key={change.slot}>{sourceRow(change.slot, <>{forecast.aptitude} {change.from}★ → {change.replacement ? `${change.replacement.pink} ${change.replacement.stars}★` : change.to ? `${change.to}★` : "No pink"}{change.retrain && <span className="font-normal text-[var(--ink-3)]"> · change run / retrain</span>}</>)}</li>)}
            </ul>
            {tradeoffs.length > 0 && <>
              <p className="mt-2 font-semibold text-[var(--ink-1)]">Tradeoff:</p>
              <ul className="mt-1 divide-y divide-[var(--divider)]">
                {tradeoffs.map((change) => <li key={`${change.slot}:${change.aptitude}`}>{sourceRow(change.slot, <>{change.aptitude} {change.before} → {change.after}{change.required && ` · needs ${change.required}`}</>)}</li>)}
              </ul>
            </>}
            {suggestion.preservesAptitude && <p className="mt-1">Farm targets preserved.</p>}
            {suggestion.lostG1 > 0 && <p className="mt-1">{suggestion.lostG1} fewer schedulable G1s.</p>}
            {!suggestion.complete && <p className="mt-1 text-[var(--gold-dark)]">Incomplete data; aptitude preservation unconfirmed.</p>}
          </div>}
        </li>;
      })}
    </ul>
    {unknownSources.length > 0 && <>
      <p className="text-[var(--ink-3)]">Unknown donor factors:</p>
      <ul className="divide-y divide-[var(--divider)]">{unknownSources.map((slot) => <li key={slot}>{sourceRow(slot, "Factors unknown")}</li>)}</ul>
    </>}
    <p className="text-[10px] text-[var(--ink-3)]">GP = grandparent · GGP = great-grandparent · GGGP = great-great-grandparent. Left / right follows the tree below.{onNavigate && " Tap a row to find it."}</p>
    <p className="border-t border-[var(--divider)] pt-2 text-[var(--ink-3)]">Model: 6–11★ frequent · 12★+ guaranteed.</p>
  </div>;
}

export function GeneticIndicator({
  assessment,
  context,
  onNavigate,
  compactBadge = false,
}: {
  assessment: SlotGeneticAssessment;
  context: ParentingMinmaxContext;
  onNavigate?: (slot: LoopAncestorSlot) => void;
  compactBadge?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { text, tone, alert } = geneticStatus(assessment, context);
  const StatusIcon = alert ? AlertTriangleIcon : CheckIcon;

  if (compactBadge) {
    return (
      <ParentingPopover
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        label={`${slotLabel(assessment.slot)} genetics: ${text}`}
        className={`flex h-6 w-6 items-center justify-center rounded-md shadow-[var(--card-shadow)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] transition-transform hover:scale-105 cursor-pointer ${
          alert
            ? "bg-[var(--gold)] text-[#2E1F08] ring-2 ring-[var(--bg-panel)]"
            : "bg-[var(--turf-fill)] text-white ring-2 ring-[var(--bg-panel)]"
        }`}
        trigger={<StatusIcon className="h-3.5 w-3.5 shrink-0" />}
      >
        <GeneticDetails assessment={assessment} context={context} onNavigate={onNavigate ? (slot) => { setIsOpen(false); onNavigate(slot); } : undefined} />
      </ParentingPopover>
    );
  }

  return (
    <ParentingPopover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      label={`${slotLabel(assessment.slot)} genetics: ${text}`}
      className={`mt-1 flex min-h-7 w-full min-w-0 items-center justify-center gap-1 border-t border-[var(--divider)] px-1 py-1 text-[10px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] ${GENETIC_TONE_CLASS[tone]}`}
      trigger={<><StatusIcon className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 truncate">{text}</span></>}
    >
      <GeneticDetails assessment={assessment} context={context} onNavigate={onNavigate ? (slot) => { setIsOpen(false); onNavigate(slot); } : undefined} />
    </ParentingPopover>
  );
}
