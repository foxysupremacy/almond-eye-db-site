import React, { useState, useRef } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppPopover } from "@/app/common/ui/controls/app-popover";
import { AlertCircleIcon, XIcon } from "@/app/common/ui/primitives/icons";
import type { FullLineageAffinityBreakdown } from "@/lib/lineage/affinity-engine";

export interface LineageAffinityHeaderProps {
  affinityBreakdown: FullLineageAffinityBreakdown;
  onOpenInheritedSkills: () => void;
  className?: string;
}

export function LineageAffinityHeader({
  affinityBreakdown,
  onOpenInheritedSkills,
  className = "",
}: LineageAffinityHeaderProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const triggerRef = useRef<HTMLSpanElement>(null);

  return (
    <div className={`relative z-20 mb-2 flex items-center justify-center gap-2 ${className}`}>
      {/* Center Compatibility: Affinity : ◎ 383 */}
      <div className="relative flex items-center justify-center gap-1.5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-xs sm:text-sm font-semibold text-[var(--gold-dark)]">
            Affinity :
          </span>
          <span
            className={`text-xl sm:text-2xl font-bold ${affinityBreakdown.rating.textColor}`}
          >
            {affinityBreakdown.rating.symbol}
          </span>
          <span className="font-mono text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[var(--gold-dark)]">
            {affinityBreakdown.totalScore}
          </span>
        </div>

        {/* Info Button for Affinity Breakdown Popover */}
        <span ref={triggerRef}>
          <AppButton variant="quiet" iconOnly aria-label="View affinity score breakdown" aria-haspopup="dialog" aria-expanded={showTooltip} onPress={() => setShowTooltip((open) => !open)}>
            <AlertCircleIcon className="h-4 w-4" />
          </AppButton>
        </span>

        {/* Affinity Breakdown Floating Popover */}
        <AppPopover triggerRef={triggerRef} isOpen={showTooltip} onOpenChange={setShowTooltip} placement="bottom" className="w-64 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--float-shadow)]">
          <Dialog aria-label="Affinity breakdown" className="space-y-1.5 p-3 text-xs outline-none">
            <div className="flex items-center justify-between font-semibold border-b border-[var(--divider)] pb-1">
              <span>Affinity Breakdown</span>
              <AppButton
                variant="quiet"
                onPress={() => setShowTooltip(false)}
                iconOnly
                aria-label="Close affinity breakdown"
              >
                <XIcon className="h-3.5 w-3.5" />
              </AppButton>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ink-2)]">Trainee ↔ Parent 1:</span>
              <strong className="font-mono tabular-nums text-[var(--turf-ink)]">
                +{affinityBreakdown.p1Affinity?.total ?? 0}
              </strong>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ink-2)]">Trainee ↔ Parent 2:</span>
              <strong className="font-mono tabular-nums text-[var(--turf-ink)]">
                +{affinityBreakdown.p2Affinity?.total ?? 0}
              </strong>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ink-2)]">Parent 1 ↔ Parent 2:</span>
              <strong className="font-mono tabular-nums text-[var(--teal)]">
                +{affinityBreakdown.pairAffinity?.total ?? 0}
              </strong>
            </div>
            <div className="flex justify-between text-[11px] border-t border-[var(--divider)] pt-1 font-semibold">
              <span>Rating:</span>
              <span className={affinityBreakdown.rating.textColor}>
                {affinityBreakdown.rating.symbol} ({affinityBreakdown.rating.label})
              </span>
            </div>
          </Dialog>
        </AppPopover>
      </div>

      {/* Right Button: Inherited Skills */}
      <AppButton
        variant="primary"
        size="sm"
        onPress={onOpenInheritedSkills}
        className="px-3.5"
      >
        <span>Inherited Skills</span>
      </AppButton>
    </div>
  );
}
