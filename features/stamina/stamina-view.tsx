"use client";

import { useId, type ReactNode } from "react";
import { RUNNING_STYLE_LABELS } from "@/lib/deck/constants";
import { RACE_CONDITION_OPTIONS } from "@/lib/deck/race-conditions";
import type { Motivation, Proficiency } from "@/lib/race-impact/adjusted-stats";
import type { Course } from "@/lib/skill-engine/types";
import { GREEN_BUCKETS, HP_LOSS_BUCKETS, RECOVERY_BUCKETS, type StaminaInput } from "@/lib/stamina-sim";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppSelect } from "@/app/common/ui/controls/app-select";
import { StatIcon, StatusRankIcon } from "@/app/common/ui/primitives/status-icons";
import { ZapIcon } from "@/app/common/ui/primitives/icons";
import { BucketCounter } from "./components/bucket-counter";
import { MechanicToggles } from "./components/mechanic-toggles";
import { ResultCircles } from "./components/result-circles";
import { StatInputs } from "./components/stat-inputs";
import { GREEN_ICONS, HP_LOSS_ICONS, MOOD_ICONS, RECOVERY_ICONS } from "./model/stamina-icons";
import { GREEN_KEYS, GROUNDS, MOTIVATIONS, PROFICIENCIES, STYLES } from "./model/stamina-prefs";
import { useStaminaCalculator, useStaminaViewModel, type StaminaViewModel } from "./view-models/use-stamina-view-model";
import type { StaminaRunner } from "./view-models/use-stamina-sim";

type Ground = StaminaInput["groundCondition"];

// Site-wide ground names (race conditions), with the in-game JP mark as a muted suffix.
const GROUND_JP: Record<Ground, string> = { 1: "良", 2: "稍重", 3: "重", 4: "不良" };
const groundLabel = (g: Ground) => `${RACE_CONDITION_OPTIONS.groundCondition[g - 1]} (${GROUND_JP[g]})`;
const MOOD_LABELS: Record<Motivation, string> = { best: "Great", good: "Good", normal: "Normal", bad: "Bad", worst: "Awful" };
const GREEN_STAT_LABELS = { speed: "Speed", stamina: "Stamina", power: "Power", guts: "Guts", wisdom: "Wit" } as const;
const GREEN_STATS = Object.keys(GREEN_STAT_LABELS) as (keyof typeof GREEN_STAT_LABELS)[];

const isGround = (v: unknown): v is Ground => GROUNDS.includes(v as Ground);
const proficiencyOptions = PROFICIENCIES.map((p) => ({
  value: p,
  label: p,
  icon: <StatusRankIcon grade={p} decorative className="h-5 w-5 flex-none" />,
  iconOnly: true,
}));
// The badge already spells out the mood, so the text label is only for assistive tech.
const moodOptions = MOTIVATIONS.map((m) => ({
  value: m,
  label: MOOD_LABELS[m],
  icon: <img src={MOOD_ICONS[m]} alt="" aria-hidden="true" className="h-5 w-auto flex-none object-contain" />,
  iconOnly: true,
}));

function Section({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 px-4 py-3.5 sm:px-5">
      <div>
        <h2 id={id} className="text-xs font-semibold text-[var(--ink-1)]">{title}</h2>
        {caption ? <p className="mt-0.5 text-[11px] text-[var(--ink-2)]">{caption}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span aria-hidden="true" className="text-[11px] font-medium text-[var(--ink-2)]">{label}</span>
      {children}
    </div>
  );
}

const PROVISIONAL_NOTE =
  "Estimates, calibrated on Champions Meeting races. Provisional parts: Zenkai Spurt, Spot Struggle, Dueling and repositioning, " +
  "which are inferred from game parameters. Position keeping, Conserve Power, Stamina Keep, Compete Before Spurt and Secure Lead use the documented formulas against a simplified generic field. " +
  "Pace Up Ex, blocking, and the exact entry rules for Dueling and Spot Struggle are not modelled.";

export interface StaminaViewProps {
  course: Course | null;
  loading: boolean;
  /** Ground condition set by the active race (1..4), or null when the race leaves it open. */
  raceGround: number | null;
  caption?: string;
  runner?: StaminaRunner;
}

function StaminaScreen({ vm }: { vm: StaminaViewModel }) {
  const { state, commands } = vm;
  const { course, loading, caption, input, status, result, error, stale, autofill } = state;
  const { update, setCount, resetInputs, calculate } = commands;

  if (!course) {
    return (
      <section aria-label="Stamina" className="relative flex flex-col gap-3">
        {!loading && (
          <p className="py-10 text-center text-sm text-[var(--ink-2)]">Pick a race in the header to calculate stamina.</p>
        )}
        <LoadingAnimation active={loading} label="Loading race…" />
      </section>
    );
  }

  return (
    <section aria-label="Stamina" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] px-4 py-2.5 shadow-[var(--card-shadow)]">
        {caption ? <p className="text-xs font-semibold text-[var(--ink-1)]">{caption}</p> : <span />}
        {autofill && (
          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onPress={autofill.onFillFromDeck}
              title="Populate stats from Race Impact Profile, running style, and green/recovery skills from your active Main Deck"
            >
              <ZapIcon className="h-3.5 w-3.5 text-[var(--turf-ink)]" />
              <span>Fill from Active Deck{autofill.mainSkillCount > 0 ? ` (${autofill.mainSkillCount})` : ""}</span>
            </AppButton>
            {autofill.veteranOptions.length > 0 && (
              <div className="flex items-center gap-1.5">
                <AppSelect
                  label="Select veteran"
                  value={autofill.selectedVeteranKey}
                  onValueChange={autofill.onSelectVeteranKey}
                  options={autofill.veteranOptions}
                  className="max-w-[200px]"
                />
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onPress={autofill.onFillFromVeteran}
                  title="Populate stats, aptitudes, style, and green/recovery skills from the selected veteran"
                >
                  <span>Fill Veteran</span>
                </AppButton>
              </div>
            )}
          </div>
        )}
      </div>
      {autofill?.statusMessage && (
        <p className="text-xs font-semibold text-[var(--turf-ink)]">{autofill.statusMessage}</p>
      )}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <form
          aria-label="Stamina inputs"
          onSubmit={(e) => { e.preventDefault(); calculate(); }}
          className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--card-shadow)]"
        >
          <Section title="Stats" caption="Raw stats as shown in game, 1–2500.">
            <StatInputs stats={input.stats} onChange={(stats) => update({ stats })} />
            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-5">
              <Field label="Strategy">
                <AppSelect label="Strategy" value={String(input.style)} onValueChange={(v) => update({ style: STYLES.find((s) => String(s) === v) ?? input.style })} options={STYLES.map((s) => ({ value: String(s), label: RUNNING_STYLE_LABELS[s] }))} className="w-full" />
              </Field>
              <Field label="Mood">
                <AppSelect label="Mood" value={input.motivation} onValueChange={(v) => update({ motivation: MOTIVATIONS.find((m) => m === v) ?? input.motivation })} options={moodOptions} className="w-full" />
              </Field>
              {(["ground", "distance", "style"] as const).map((k) => (
                <Field key={k} label={k === "ground" ? "Track aptitude" : k === "distance" ? "Distance aptitude" : "Strategy aptitude"}>
                  <AppSelect
                    label={k === "ground" ? "Track aptitude" : k === "distance" ? "Distance aptitude" : "Strategy aptitude"}
                    value={input.aptitude[k]}
                    onValueChange={(v) => update({ aptitude: { ...input.aptitude, [k]: (PROFICIENCIES.find((p) => p === v) ?? input.aptitude[k]) as Proficiency } })}
                    options={proficiencyOptions}
                    className="w-full"
                  />
                </Field>
              ))}
            </div>
          </Section>

          <Section title="Green skills" caption="Passive stat skills, always active. A skill that raises two stats counts once under each.">
            <div className="flex flex-col divide-y divide-[var(--divider)]">
              {GREEN_STATS.map((stat) => {
                const statLabel = GREEN_STAT_LABELS[stat];
                return (
                  <div key={stat} role="group" aria-label={`${statLabel} green skills`} className="py-1.5 first:pt-0 last:pb-0">
                    <p className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-2)]"><StatIcon stat={statLabel} className="h-4 w-4 flex-none" />{statLabel}</p>
                    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 md:grid-cols-3">
                      {GREEN_KEYS.filter((k) => GREEN_BUCKETS[k][0] === stat).map((k) => {
                        const bonus = GREEN_BUCKETS[k][1];
                        return <BucketCounter key={k} iconId={GREEN_ICONS[k]} label={`+${bonus}`} name={`${statLabel} +${bonus}`} value={input.greens[k]} onChange={(n) => update({ greens: { ...input.greens, [k]: n } })} />;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Recovery skills" caption="Heals, as % of max HP. Count each skill; each activates at a random mid-race point.">
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 md:grid-cols-3">
              {RECOVERY_BUCKETS.map((pct, i) => (
                <BucketCounter key={pct} iconId={RECOVERY_ICONS[i]} label={`${pct}%`} name={`${pct}% recovery`} value={input.recovery[i]} onChange={(n) => setCount("recovery", i, n)} />
              ))}
            </div>
          </Section>

          <Section title="HP-loss skills" caption="Debuffs aimed at you, as % of max HP. They always land.">
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 md:grid-cols-3">
              {HP_LOSS_BUCKETS.map((pct, i) => (
                <BucketCounter key={pct} iconId={HP_LOSS_ICONS[i]} label={`${pct}%`} name={`${pct}% HP loss`} value={input.hpLoss[i]} onChange={(n) => setCount("hpLoss", i, n)} />
              ))}
            </div>
          </Section>

          <Section title="Race options">
            <MechanicToggles value={input.toggles} onChange={(toggles) => update({ toggles })} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Field label="Ground">
                <AppSelect label="Ground" value={String(input.groundCondition)} onValueChange={(v) => { const g = Number(v); if (isGround(g)) update({ groundCondition: g }); }} options={GROUNDS.map((g) => ({ value: String(g), label: groundLabel(g) }))} className="w-full" />
              </Field>
            </div>
          </Section>

          <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <AppButton type="submit" variant="primary" size="md" isDisabled={status === "running"} className="w-full sm:w-auto">Calculate</AppButton>
            <AppButton variant="quiet" onPress={resetInputs}>Reset inputs</AppButton>
          </div>
        </form>

        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] px-4 py-3.5 shadow-[var(--card-shadow)]">
            <ResultCircles status={status} result={result} error={error} stale={stale} />
          </div>
          <p role="note" className="text-[11px] leading-relaxed text-[var(--ink-2)]">{PROVISIONAL_NOTE}</p>
        </div>
      </div>
    </section>
  );
}

/** Props-driven entry (race context passed in); the page uses `StaminaFeature`. */
export function StaminaView({ runner, ...track }: StaminaViewProps) {
  return <StaminaScreen vm={useStaminaCalculator(track, runner)} />;
}

/** Stamina page: course and ground come from the global race bar. */
export function StaminaFeature({ runner }: { runner?: StaminaRunner } = {}) {
  return <StaminaScreen vm={useStaminaViewModel(runner)} />;
}
