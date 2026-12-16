"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { CheckIcon, ChevronDownIcon } from "@/app/common/ui/primitives/icons";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { renderCourse } from "@/features/visualizer/rendering";
import { evaluateDemoSkill } from "../demo-model";
import type { LandingDemoData } from "../types";

const mobileQuery = "(max-width: 767px)";
function subscribeToLayout(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const getMobileLayout = () => window.matchMedia(mobileQuery).matches;
const getServerLayout = () => false;

function DemoUnavailable() {
  return (
    <div
      className="mt-9 flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] py-10 text-center text-sm text-[var(--ink-2)] shadow-[var(--card-shadow)]"
      role="status"
    >
      <p>The sample course is unavailable right now.</p>
      <a
        className="inline-flex items-center gap-2 font-semibold text-[var(--turf-ink)] hover:underline"
        href="/race-lab"
      >
        <span>Open the full visualizer</span>
        <ChevronDownIcon className="h-4 w-4 -rotate-90" />
      </a>
    </div>
  );
}

export function SkillZoneDemo({ data }: { data: LandingDemoData | null }) {
  if (!data || !data.skills.length) return <DemoUnavailable />;
  return <InteractiveDemo data={data} />;
}

function InteractiveDemo({ data }: { data: LandingDemoData }) {
  const isMobile = useSyncExternalStore(subscribeToLayout, getMobileLayout, getServerLayout);
  const [selectedId, setSelectedId] = useState(data.skills[0].id);
  const [renderStatus, setRenderStatus] = useState<"loading" | "ready" | "error">("loading");
  const hostRef = useRef<HTMLDivElement>(null);
  const summaryId = useId();
  const selected = data.skills.find((skill) => skill.id === selectedId) ?? data.skills[0];
  const result = useMemo(() => {
    try {
      return evaluateDemoSkill(data.course, selected);
    } catch {
      return null;
    }
  }, [data.course, selected]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!result) {
      host.replaceChildren();
      setRenderStatus("error");
      return;
    }
    try {
      const svg = renderCourse(host, data.course, { zones: result.zones, showSpeedLane: false });
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `${selected.nameEn} activation zones on Tokyo Turf 2000m`);
      svg.setAttribute("aria-describedby", summaryId);
      setRenderStatus("ready");
    } catch {
      host.replaceChildren();
      setRenderStatus("error");
    }
    return () => host.replaceChildren();
  }, [data.course, result, selected.nameEn, summaryId]);

  return (
    <div className="mt-9 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col">
          <strong className="text-lg font-semibold tracking-tight text-[var(--ink-1)]">
            Tokyo
          </strong>
          <span lang="ja" className="text-xs text-[var(--ink-3)]">
            東京
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs font-medium tabular-nums text-[var(--ink-2)]">
          <span className="rounded-md bg-[var(--turf-soft)] px-2 py-0.5 text-[var(--turf-ink)]">Turf</span>
          <span>2000m</span>
          <span>Left-handed</span>
        </div>
      </div>

      <ToggleButtonGroup
        aria-label="Choose a demo skill"
        orientation={isMobile ? "vertical" : "horizontal"}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[String(selected.id)]}
        onSelectionChange={(keys) => {
          const id = Number([...keys][0]);
          if (data.skills.some((skill) => skill.id === id)) setSelectedId(id);
        }}
        className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {data.skills.map((skill) => (
          <ToggleButton
            key={skill.id}
            id={String(skill.id)}
            aria-label={`Show ${skill.nameEn} activation zones`}
            className="group flex min-h-[72px] min-w-0 cursor-pointer items-center gap-3.5 rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] px-4 py-3 text-left outline-none transition-colors duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] data-[selected]:border-[var(--turf)] data-[selected]:bg-[var(--turf-soft)]"
          >
            <SkillIcon iconId={skill.iconId} name={skill.nameEn} size={32} className="h-8 w-8 flex-none object-contain" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-[var(--ink-1)]">
                {skill.nameEn}
              </span>
              <span lang="ja" className="mt-0.5 truncate text-xs text-[var(--ink-3)]">
                {skill.nameJp}
              </span>
            </span>
            <CheckIcon className="h-4 w-4 shrink-0 text-[var(--turf-ink)] opacity-0 transition-opacity group-data-[selected]:opacity-100" />
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <div
        className="relative mt-6 border-y border-[var(--divider)] py-4"
        aria-busy={renderStatus === "loading"}
      >
        <div
          className="overflow-x-auto py-1.5"
          tabIndex={0}
          role="region"
          aria-label="Race timeline, scroll horizontally to explore the full course"
        >
          <div ref={hostRef} className="aspect-[972/256] w-full min-w-[960px]" />
        </div>
        <LoadingAnimation
          active={renderStatus === "loading"}
          variant="overlay"
          size="md"
          label="Preparing the race timeline..."
        />
        {renderStatus === "error" && (
          <p
            className="absolute inset-0 flex items-center justify-center bg-[var(--bg-panel)] p-6 text-center text-sm text-[var(--ink-2)]"
            role="status"
          >
            This skill&apos;s timeline is unavailable. Try another skill or open the full visualizer.
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div>
          <p id={summaryId} className="flex flex-col gap-1 text-sm" role="status" aria-atomic="true">
            <strong className="font-semibold text-[var(--ink-1)]">{selected.nameEn}</strong>
            <span className="text-[var(--ink-2)]">
              {result ? `Possible activation zones: ${result.rangeText}` : "Activation zones are unavailable for this skill."}
            </span>
          </p>
          {result && (
            <p className="mt-2 font-mono text-xs text-[var(--ink-3)]">
              {result.conditionText}
            </p>
          )}
        </div>

        {result && (
          <div className="flex shrink-0 items-center gap-2 text-xs text-[var(--ink-2)]">
            <span
              className={`h-3 w-6 shrink-0 rounded-sm border border-[var(--turf)] bg-[var(--turf-soft)] ${
                result.isRandom ? "border-dashed" : "border-solid"
              }`}
              aria-hidden="true"
            />
            <span>{result.isRandom ? "Random trigger location" : "Deterministic trigger location"}</span>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-[var(--divider)] pt-4 sm:flex-row sm:items-center">
        <p className="text-xs text-[var(--ink-3)]">
          These are candidate zones, not a guaranteed activation.
        </p>
        <a
          href="/race-lab"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--turf-ink)] hover:underline"
        >
          <span>Open the full visualizer</span>
          <ChevronDownIcon className="h-4 w-4 -rotate-90" />
        </a>
      </div>
    </div>
  );
}
