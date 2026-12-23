"use client";

import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import { AptitudeGradeGrid } from "@/app/common/ui/primitives/aptitude-grade-grid";
import { CheckIcon, StarIcon } from "@/app/common/ui/primitives/icons";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { getSkillRarityStyle, RARITY_META } from "@/app/common/ui/skills/skill-rarity";
import type { DecodedFactor } from "@/lib/lineage/factor-decoder";
import type { AffinityCalculationResult } from "@/lib/lineage/affinity-engine";
import type { PartnerSection } from "@/lib/veterans/share/partner-codec";
import type { CharacterIndexEntry } from "@/lib/api";
import type { PartnerAptitude, PartnerCardModel, PartnerSparkGroup } from "../model/partner-card-model";

export const PARTNER_SECTION_LABELS: Record<PartnerSection, string> = {
  "support-cards": "Support Cards",
  skills: "Skills",
  sparks: "Sparks",
  affinity: "Affinity",
  wins: "G1 Wins",
};

const SPARK_TONE: Record<"blue" | "pink" | "green" | "white", string> = {
  blue: "border-[#549EE0]/40 bg-[var(--pill-inherit-bg)] text-[var(--pill-inherit-fg)]",
  pink: "border-[var(--game-pink-line)] bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)]",
  green: "border-[var(--game-green-line)] bg-[var(--game-green-soft)] text-[var(--game-green-ink)]",
  white: "border-[var(--line)] bg-[var(--bg-raised)] text-[var(--ink-1)]",
};

const SPARK_OWNER_LABEL: Record<PartnerSparkGroup["owner"], string> = {
  self: "Own sparks",
  parent1: "Parent 1",
  parent2: "Parent 2",
};

const STAT_COLOR_VARS = ["var(--st-spd)", "var(--st-sta)", "var(--st-pwr)", "var(--st-gut)", "var(--st-wit)"] as const;

/** Exact nested-radius segmented control (`12px` rail / `8px` items). */
export const SEGMENT_GROUP_CLASS =
  "inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-1";
export const SEGMENT_CLASS =
  "inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--ink-2)] outline-none transition-colors duration-150 hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8 data-[selected]:bg-[var(--bg-panel)] data-[selected]:font-semibold data-[selected]:text-[var(--turf-ink)] data-[selected]:shadow-[var(--card-shadow)]";

export function PartnerSectionToggles({
  shared,
  visible,
  onToggle,
}: {
  shared: readonly PartnerSection[];
  visible: readonly PartnerSection[];
  onToggle: (section: PartnerSection) => void;
}) {
  return (
    <ToggleButtonGroup
      aria-label="Sections to show"
      selectionMode="multiple"
      selectedKeys={new Set(visible)}
      onSelectionChange={(next) => {
        for (const section of shared) if (visible.includes(section) !== next.has(section)) onToggle(section);
      }}
      className={SEGMENT_GROUP_CLASS}
    >
      {shared.map((section) => (
        <ToggleButton key={section} id={section} className={SEGMENT_CLASS}>
          {({ isSelected }) => (
            <>
              {isSelected && <CheckIcon className="h-3 w-3 flex-none" aria-hidden="true" />}
              {PARTNER_SECTION_LABELS[section]}
            </>
          )}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function SectionHeading({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold text-[var(--ink-1)]">{children}</h2>
      {aside}
    </div>
  );
}

function AptitudeGroupBlock({
  title,
  items,
  columns,
}: {
  title: string;
  items: PartnerAptitude[];
  columns: 2 | 4;
}) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] font-medium text-[var(--ink-3)]">{title}</span>
      <AptitudeGradeGrid
        items={items.map((a) => ({
          label: a.label,
          shortLabel: a.label.slice(0, 3),
          grade: a.grade,
        }))}
        mode="compact"
        columns={columns}
      />
    </div>
  );
}

function SparkChip({ factor }: { factor: DecodedFactor }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${SPARK_TONE[factor.type as keyof typeof SPARK_TONE] ?? SPARK_TONE.white}`}>
      <span className="truncate">{factor.nameEn || factor.name}</span>
      <span className="inline-flex flex-none items-center gap-0.5 font-mono font-bold tabular-nums" aria-label={`${factor.stars} stars`}>
        {factor.stars}
        <StarIcon className="h-2.5 w-2.5" aria-hidden="true" />
      </span>
    </span>
  );
}

function SparkGroup({ group }: { group: PartnerSparkGroup }) {
  const all = [...group.blue, ...group.pink, ...group.green, ...group.white];
  return (
    <div className="py-2.5">
      <p className="mb-1.5 text-[11px] text-[var(--ink-3)]">
        {SPARK_OWNER_LABEL[group.owner]}
        {group.owner !== "self" && <span className="ml-1 font-semibold text-[var(--ink-1)]">{group.ownerName}</span>}
      </p>
      {all.length === 0 ? (
        <p className="text-xs text-[var(--ink-3)]">No sparks</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {all.map((factor, i) => (
            <SparkChip key={`${factor.factorId}-${i}`} factor={factor} />
          ))}
        </div>
      )}
    </div>
  );
}

export function PartnerCard({
  model,
  sections,
  affinity,
  trainee,
  onPickTrainee,
}: {
  model: PartnerCardModel;
  sections: readonly PartnerSection[];
  affinity: AffinityCalculationResult | null;
  trainee: CharacterIndexEntry | null;
  onPickTrainee: () => void;
}) {
  const show = (section: PartnerSection) => sections.includes(section);

  return (
    <article
      className="divide-y divide-[var(--divider)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] sm:p-6"
      aria-label={`${model.nameEn} partner card`}
    >
      {/* Header */}
      <header className="flex flex-col gap-4 pb-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          {model.portraitUrl && (
            <img
              src={model.portraitUrl}
              alt=""
              width={72}
              height={72}
              className="h-[72px] w-[72px] flex-none rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover object-top"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-[11px] text-[var(--ink-2)]">{model.titleEn}</p>
            <h1 className="truncate text-xl font-bold leading-snug text-[var(--ink-1)]">{model.nameEn}</h1>
            {model.nameJp && <p lang="ja" className="mt-0.5 truncate text-xs leading-tight text-[var(--ink-3)]">{model.nameJp}</p>}
          </div>
          <img src={model.rankIconSrc} alt={`Rank ${model.rank}`} width={44} height={44} className="h-11 w-11 flex-none object-contain" />
        </div>
        <div className="grid flex-1 grid-cols-5 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-2 text-center sm:ml-auto sm:max-w-xs">
          {model.stats.map((stat, idx) => (
            <div key={stat.label} className="flex flex-col items-center">
              <p className="flex items-center gap-1 text-[10px] font-medium text-[var(--ink-2)]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: STAT_COLOR_VARS[idx] }} aria-hidden="true" />
                <span>{stat.label}</span>
              </p>
              <p className="font-mono text-sm font-bold tabular-nums text-[var(--ink-1)]">{stat.value}</p>
            </div>
          ))}
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-3" aria-label="Aptitudes">
        <AptitudeGroupBlock title="Surface" items={model.aptitudes.surface} columns={2} />
        <AptitudeGroupBlock title="Distance" items={model.aptitudes.distance} columns={4} />
        <AptitudeGroupBlock title="Style" items={model.aptitudes.style} columns={4} />
      </section>

      {show("support-cards") && (
        <section className="py-4">
          <SectionHeading>Support Cards</SectionHeading>
          {model.supportCards.length === 0 ? (
            <p className="text-xs text-[var(--ink-3)]">No support cards recorded.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {model.supportCards.map((card) => (
                <div key={card.id} className="min-w-0">
                  <div className="relative">
                    <img src={card.imageUrl} alt="" loading="lazy" className="aspect-square w-full rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] object-cover" />
                    <span className={`absolute left-1 top-1 rounded-md px-1 text-[9px] ${RARITY_META[card.rarity]?.chip ?? RARITY_META[3].chip}`}>{RARITY_META[card.rarity]?.label ?? "SSR"}</span>
                    <span className="absolute bottom-1 right-1 inline-flex w-11 items-center justify-center rounded-md bg-[#171319]/85 px-1 font-mono text-[10px] font-semibold tabular-nums text-white">{card.lbLabel}</span>
                  </div>
                  <p className="mt-1 truncate text-[11px] font-semibold leading-snug text-[var(--ink-1)]">{card.nameEn}</p>
                  {card.nameJp && <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">{card.nameJp}</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {show("skills") && (
        <section className="py-4">
          <SectionHeading aside={<span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">{model.skills.length}</span>}>Skills</SectionHeading>
          {model.skills.length === 0 ? (
            <p className="text-xs text-[var(--ink-3)]">No skills recorded.</p>
          ) : (
            <ul className="grid gap-x-4 sm:grid-cols-2">
              {model.skills.map((skill) => {
                const rarity = getSkillRarityStyle(skill.rarity);
                return (
                  <li key={skill.id} className={`flex min-w-0 items-center gap-2.5 border-b border-l-4 border-b-[var(--divider)] px-2.5 py-2 ${rarity.borderClass} ${rarity.bgClass ?? ""}`}>
                    <SkillIcon iconId={skill.iconId} name={skill.nameEn} className="h-7 w-7 flex-none object-contain drop-shadow-2xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-snug text-[var(--ink-1)]">{skill.nameEn}</p>
                      {skill.nameJp && <p lang="ja" className="mt-0.5 truncate text-xs leading-tight text-[var(--ink-3)]">{skill.nameJp}</p>}
                    </div>
                    {skill.level > 1 && <span className="flex-none font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-2)]">Lv{skill.level}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {show("sparks") && (
        <section className="py-4">
          <SectionHeading>Sparks</SectionHeading>
          {model.sparks.length === 0 ? (
            <p className="text-xs text-[var(--ink-3)]">No sparks recorded.</p>
          ) : (
            <div className="divide-y divide-[var(--divider)]">
              {model.sparks.map((group) => (
                <SparkGroup key={group.owner} group={group} />
              ))}
            </div>
          )}
        </section>
      )}

      {show("affinity") && (
        <section className="py-4">
          <SectionHeading
            aside={
              <button
                type="button"
                onClick={onPickTrainee}
                className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-semibold text-[var(--turf-ink)] transition-colors hover:bg-[var(--turf-soft)] hover:underline md:min-h-7"
              >
                {trainee ? "Change trainee" : "Pick trainee"}
              </button>
            }
          >
            Affinity
          </SectionHeading>
          {trainee && affinity ? (
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--ink-1)]">{trainee.nameEn}</p>
                {trainee.nameJp && <p lang="ja" className="mt-0.5 truncate text-xs text-[var(--ink-3)]">{trainee.nameJp}</p>}
              </div>
              <p className="font-mono text-2xl font-bold tabular-nums text-[var(--turf-ink)]">
                {affinity.total}
                <span className="ml-1 font-sans text-xs font-medium text-[var(--ink-3)]">pts</span>
              </p>
              <p className="text-xs text-[var(--ink-2)]">
                Relations {affinity.base} · Shared G1 wins +{affinity.raceBonus}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-3)]">Pick a trainee to see this partner&apos;s affinity with it.</p>
          )}
        </section>
      )}

      {show("wins") && (
        <section className="py-4">
          <SectionHeading aside={<span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">{model.wins.length}</span>}>G1 Wins</SectionHeading>
          {model.wins.length === 0 ? (
            <p className="text-xs text-[var(--ink-3)]">No G1 wins recorded.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
              {model.wins.map((win) => (
                <li key={win.id} className="min-w-0 border-b border-[var(--divider)] py-1.5">
                  <p className="truncate text-xs font-semibold text-[var(--ink-1)]">{win.name}</p>
                  {win.nameJp && <p lang="ja" className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-3)]">{win.nameJp}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  );
}
