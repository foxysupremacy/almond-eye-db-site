"use client";

import { ComboBox, Input, ListBox, ListBoxItem, Popover, Button } from "react-aria-components/ComboBox";
import { Tag, TagGroup, TagList } from "react-aria-components/TagGroup";
import type { SkillDetail } from "@/lib/api";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { getSkillRarityStyle } from "@/app/common/ui/skills/skill-rarity";
import { XIcon } from "@/app/common/ui/primitives/icons";

/** Presentation only: the picker owns matching, equivalence and selected-skill state. */
export function CardTargetSkillSearch({ query, results, selected, onQueryChange, onAdd, onRemove }: {
  query: string;
  results: readonly SkillDetail[];
  selected: readonly SkillDetail[];
  onQueryChange: (value: string) => void;
  onAdd: (skill: SkillDetail) => void;
  onRemove: (skillId: number) => void;
}) {
  return <>
    <ComboBox aria-label="Search target skills" items={results} value={null} inputValue={query} allowsCustomValue menuTrigger="input"
      onInputChange={onQueryChange}
      onChange={(id) => {
        const skill = results.find((entry) => entry.id === id);
        if (skill) onAdd(skill);
        onQueryChange("");
      }} className="relative">
      <Input placeholder="Search skill to filter (e.g. Arc Maestro, Tail Flare)…" className="min-h-11 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 pr-11 text-base text-[var(--ink-1)] outline-none placeholder:text-[var(--ink-3)] focus:border-[var(--turf)] sm:min-h-8 sm:text-xs" />
      {query && <Button slot={null} onPress={() => onQueryChange("")} aria-label="Clear target skill query" className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[var(--ink-3)] outline-none hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] sm:h-7 sm:w-7"><XIcon className="h-3.5 w-3.5" /></Button>}
      <Popover className="z-[410] w-[var(--trigger-width)] max-w-[calc(100vw-24px)] rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--float-shadow)] outline-none" offset={4} containerPadding={12}>
        <ListBox items={results} className="max-h-56 overflow-y-auto overscroll-contain divide-y divide-[var(--divider)] outline-none">
          {(skill) => {
            const rarity = getSkillRarityStyle(skill.rarity);
            return <ListBoxItem id={skill.id} textValue={skill.nameEn || skill.nameJp} className="flex min-h-11 cursor-pointer items-center gap-2 px-2.5 py-2 outline-none data-[focused]:bg-[var(--turf-soft)]">
              <SkillIcon iconId={skill.iconId} name={skill.nameEn} size={18} className="h-4 w-4 shrink-0 object-contain" />
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${rarity.badgeClass}`}>{rarity.badgeLabel}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-[var(--ink-1)]">{skill.nameEn || skill.nameJp}</p>{skill.nameJp && skill.nameEn && <p lang="ja" className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">{skill.nameJp}</p>}</div>
              <span className="shrink-0 text-[11px] font-semibold text-[var(--turf-ink)]">+ Add</span>
            </ListBoxItem>;
          }}
        </ListBox>
      </Popover>
    </ComboBox>
    {selected.length > 0 && <TagGroup aria-label="Selected target skills" onRemove={(keys) => { for (const key of keys) onRemove(Number(key)); }}>
      <TagList items={selected} className="flex flex-wrap items-center gap-1.5 pt-2">
        {(skill) => {
          const rarity = getSkillRarityStyle(skill.rarity);
          return <Tag id={skill.id} textValue={skill.nameEn || skill.nameJp} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] px-2 text-[var(--ink-1)] outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] sm:min-h-8">
            <SkillIcon iconId={skill.iconId} name={skill.nameEn} size={16} className="h-4 w-4 shrink-0 object-contain" />
            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${rarity.badgeClass}`}>{rarity.badgeLabel}</span>
            <span className="min-w-0 max-w-40 sm:max-w-52"><span className="block truncate text-xs font-semibold">{skill.nameEn || skill.nameJp}</span>{skill.nameEn && skill.nameJp && <span lang="ja" className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]">{skill.nameJp}</span>}</span>
            <Button slot="remove" aria-label="Remove" className="ml-auto grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[var(--ink-3)] outline-none hover:text-[var(--sakura-text)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] sm:h-7 sm:w-7"><XIcon className="h-3.5 w-3.5" /></Button>
          </Tag>;
        }}
      </TagList>
    </TagGroup>}
  </>;
}
