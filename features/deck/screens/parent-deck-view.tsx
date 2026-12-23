"use client";

// Dedicated Parent Deck Tab:
// 1. Minimal Parent Lineage Summary Strip at the top (Trainee, P1, P2, compatibility rating).
// 2. 6-slot Parent Support Card Deck + Parent Auto Pick.
// 3. Unified SkillLedger in parent-deck mode (All / Cards / Parents / Others + .txt export).

import { AppButton } from "@/app/common/ui/controls/app-button";
import { LineageIcon } from "@/app/common/ui/primitives/icons";
import { Badge } from "@/app/common/ui/primitives/badge";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { SkillLedger } from "@/app/common/ui/skills/skill-ledger";
import { ParentAutoPick } from "@/features/deck/components/parent-auto-pick-bar";
import ParentDeckPicker from "@/features/deck/components/parent-deck-picker";
import { useParentDeckSkillsLedger } from "@/features/deck/view-models/use-parent-deck-skills-ledger";
import { useParentDeckViewModel } from "@/features/deck/view-models/use-parent-deck-view-model";
import { getCharacterImageUrl } from "@/lib/api";
import { getCharaIdFromCardId } from "@/lib/lineage/affinity-engine";

interface ParentDeckViewProps {
  onNavigateToParenting: () => void;
}

export default function ParentDeckView({ onNavigateToParenting }: ParentDeckViewProps) {
  const { state, commands } = useParentDeckViewModel(onNavigateToParenting);
  const ledger = useParentDeckSkillsLedger();
  const {
    targetChara,
    p1Chara,
    p2Chara,
    affinityBreakdown,
    hasLineage,
    setup,
  } = state;

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* 1. Minimal Parent Lineage Summary Strip */}
      <SurfaceCard className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Lineage preview (Trainee + P1 + P2) */}
          <div className="flex flex-wrap items-center gap-3">
            {hasLineage ? (
              <>
                {/* Trainee Chip */}
                <div className="flex items-center gap-2 pr-3 border-r border-[var(--divider)]">
                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border-2 border-[var(--turf)] bg-[var(--bg-subtle)] flex items-center justify-center">
                    {targetChara ? (
                      <img
                        src={getCharacterImageUrl(targetChara.charId, targetChara.id)}
                        alt={targetChara.nameEn}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <LineageIcon className="h-4 w-4 text-[var(--turf-ink)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-[var(--turf-ink)]">
                      Trainee
                    </span>
                    <p className="max-w-[110px] truncate text-xs font-semibold text-[var(--ink-1)]">
                      {targetChara?.nameEn || "Not picked"}
                    </p>
                  </div>
                </div>

                {/* Compatibility Badge */}
                <Badge size="comfortable" tone="gold" className="font-bold tabular-nums">
                  <span>Affinity:</span>
                  <span className={affinityBreakdown.rating.textColor}>
                    {affinityBreakdown.rating.symbol}
                  </span>
                  <span>+{affinityBreakdown.totalScore}</span>
                </Badge>

                {/* Parent 1 */}
                <div className="flex items-center gap-2">
                  <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 border-[var(--teal)] bg-[var(--bg-subtle)] flex items-center justify-center">
                    {setup.parent1 ? (
                      <img
                        src={getCharacterImageUrl(getCharaIdFromCardId(setup.parent1.card_id), setup.parent1.card_id)}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-semibold text-[var(--ink-3)]">P1</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-[#246662] dark:text-[#8AD8D3]">
                      Parent 1
                    </span>
                    <p className="max-w-[100px] truncate text-xs font-semibold text-[var(--ink-1)]">
                      {p1Chara?.nameEn || setup.parent1?.name || "None"}
                    </p>
                  </div>
                </div>

                {/* Parent 2 */}
                <div className="flex items-center gap-2">
                  <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 border-[var(--sakura)] bg-[var(--bg-subtle)] flex items-center justify-center">
                    {setup.parent2 ? (
                      <img
                        src={getCharacterImageUrl(getCharaIdFromCardId(setup.parent2.card_id), setup.parent2.card_id)}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-semibold text-[var(--ink-3)]">P2</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)]">
                      Parent 2
                    </span>
                    <p className="max-w-[100px] truncate text-xs font-semibold text-[var(--ink-1)]">
                      {p2Chara?.nameEn || setup.parent2?.name || "None"}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
                <LineageIcon className="h-4 w-4 shrink-0 text-[var(--turf-ink)]" />
                <span>
                  No parent bloodline configured yet. Plan Trainee &amp; Parents in Parenting to preview inherited skills.
                </span>
              </div>
            )}
          </div>

          {/* Right: Manage Lineage Button */}
          <AppButton
            type="button"
            variant="secondary"
            onPress={commands.navigateToParenting}
            className="border-[var(--turf-line)] text-[var(--turf-ink)] hover:border-[var(--turf)] hover:bg-[var(--turf-soft)]"
          >
            <span>Manage Lineage ↗</span>
          </AppButton>
        </div>
      </SurfaceCard>

      {/* 2. The 6-Slot Support Card Deck, with the Auto Pick bar above the slot grid */}
      <div className="flex flex-col gap-3">
        <ParentAutoPick />
        <ParentDeckPicker />
      </div>

      {/* 3. Unified SkillLedger in Parent Deck mode */}
      <SkillLedger
        mode="parent-deck"
        skills={ledger.skills}
        otherSkills={ledger.otherSkills}
        cardGroups={ledger.cardGroups}
        parentGroups={ledger.parentGroups}
        duplicateSkillCardsMap={ledger.duplicateSkillCardsMap}
        duplicateSkillIdSet={ledger.duplicateSkillIdSet}
        skillDetailsById={ledger.skillDetailsById}
        loading={ledger.loading}
        hasDeck={ledger.hasDeck}
        emptyMessage="Equip Parent Deck cards or configure your bloodline in Parenting to preview inheritable skills."
      />
    </div>
  );
}
