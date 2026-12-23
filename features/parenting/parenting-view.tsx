"use client";

// The Parenting Hub for AlmondEye DB — rebuilt around branch compatibility:
// - Target Trainee stage + live lineage affinity header (◎ / ◯ / △)
// - Two parent slots with auto-resolved grandparent chips (from succession history)
// - GameTora-style compatibility lists: best legacies + per-branch sub-legacies,
//   ranked by affinity and filtered by unique-skill track/style suitability.

import CharacterPickerModal from "@/features/parenting/components/character-picker-modal";
import { VeteranPickerModal } from "@/features/veterans";
import InheritedSkillsModal from "@/features/parenting/components/inherited-skills-modal";
import { LineageAffinityHeader } from "@/features/parenting/components/lineage-affinity-header";
import { TraineeSpotlight } from "@/features/parenting/components/trainee-spotlight";
import { PedigreeSkillLedger } from "@/features/parenting/components/pedigree-skill-ledger";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { SurfaceCard } from "@/app/common/ui/primitives/surface-card";
import { ParentShareButton } from "@/features/partner";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { CheckIcon, DeckIcon, LinkIcon } from "@/app/common/ui/primitives/icons";
import { ParentingLoopOptimizer } from "./loop-optimizer";
import { useParentingViewModel } from "./view-models/use-parenting-view-model";

export interface ParentingViewProps {
  onNavigateToParentDeck?: () => void;
}

export default function ParentingView({ onNavigateToParentDeck }: ParentingViewProps) {
  const { state, commands } = useParentingViewModel({ onNavigateToParentDeck });

  const {
    loading,
    veterans,
    characters,
    targetChara,
    setup,
    affinityBreakdown,
    statBonuses,
    participantsList,
    isCompactPage,
    isTraineeModalOpen,
    activePickerSlot,
    pickerRecommendations,
    pickerRecommendationsLoading,
    pickerRecommendationsError,
    isInheritedSkillsOpen,
    copiedLink,
    pageRef,
    course,
    runningStyle,
    pickerContextParent,
    activeSlotLabel,
    isDirectParentSlot,
    excludedCharId,
  } = state;

  // The <section> below is the same element across loading -> loaded so pageRef stays observed.
  const parentDeckBanner = (
    <SurfaceCard
      variant="default"
      padding="md"
      className={
        isCompactPage
          ? "flex items-center justify-between gap-3"
          : "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
      }
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--turf-soft)] text-[var(--turf-ink)] border border-[var(--turf-line)]">
          <DeckIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-[var(--ink-1)]">
            Ready to build your support cards &amp; farm skills?
          </h4>
          {!isCompactPage && (
            <p className="text-xs text-[var(--ink-2)]">
              Go to the Parent Deck tab to select 6 support cards and inspect all inheritable skills.
            </p>
          )}
        </div>
      </div>
      <AppButton
        variant="primary"
        size="sm"
        onPress={
          onNavigateToParentDeck ??
          (() => {
            if (typeof window !== "undefined") window.location.assign("/deck/parent");
          })
        }
        className="px-4 shrink-0"
      >
        Go to Parent Deck
      </AppButton>
    </SurfaceCard>
  );

  return (
    <section ref={pageRef} className="relative w-full flex flex-col gap-6">
      {!loading && (
        <>
          {/* Unified 14-ancestor pedigree and loop planner */}
          <ParentingLoopOptimizer
            target={targetChara}
            course={course}
            runningStyle={runningStyle}
            actions={
              <>
                <AppButton
                  variant="secondary"
                  size="sm"
                  onPress={commands.handleShare}
                  title="Copy shareable link with current setup"
                >
                  {copiedLink ? <CheckIcon className="h-4 w-4 text-[var(--turf-ink)]" /> : <LinkIcon className="h-4 w-4" />}
                  <span>{copiedLink ? "Link Copied!" : "Share Plan"}</span>
                </AppButton>
                <ParentShareButton
                  parent1={setup.parent1}
                  p1IsBorrow={setup.p1IsBorrow ?? false}
                  parent2={setup.parent2}
                  p2IsBorrow={setup.p2IsBorrow ?? false}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-xs font-semibold text-[var(--ink-1)] transition-colors duration-150 hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] md:min-h-8"
                />
                <AppButton
                  variant="quiet"
                  size="sm"
                  onPress={commands.resetParenting}
                  className="border border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-2)] hover:border-[var(--danger-line)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-dark)] dark:hover:text-[var(--danger-ink)]"
                >
                  Reset Setup
                </AppButton>
              </>
            }
            targetStage={
              <div>
                <LineageAffinityHeader
                  affinityBreakdown={affinityBreakdown}
                  onOpenInheritedSkills={commands.openInheritedSkills}
                />
                <TraineeSpotlight
                  compact={isCompactPage}
                  targetChara={targetChara}
                  statBonuses={statBonuses}
                  onSelectTrainee={commands.openTraineeModal}
                />
              </div>
            }
            veterans={veterans}
            roster={characters}
            setup={setup}
            onOpenPicker={commands.openPicker}
            updateSetup={commands.updateSetup}
          />

          {/* 3. NAVIGATION BANNER TO PARENT DECK (desktop: before the skills section) */}
          {!isCompactPage && parentDeckBanner}

          {/* 4. PEDIGREE INHERITABLE SKILLS (Unified v2 SkillLedger) */}
          <PedigreeSkillLedger />

          {/* Phone/tablet: the banner moves after the skills section as a single row */}
          {isCompactPage && parentDeckBanner}

          {/* Trainee Character Picker Modal */}
          <CharacterPickerModal
            isOpen={isTraineeModalOpen}
            onClose={commands.closeTraineeModal}
            characters={characters}
            onSelect={commands.selectTrainee}
            title="Select Target Trainee"
          />

          {/* Veteran / Template Picker Modal */}
          <VeteranPickerModal
            isOpen={activePickerSlot !== null}
            minmaxEnabled
            onClose={commands.closePicker}
            slotLabel={activeSlotLabel}
            directParent={isDirectParentSlot}
            recommendations={pickerRecommendations ?? undefined}
            recommendationsLoading={pickerRecommendationsLoading}
            recommendationsError={pickerRecommendationsError}
            onSelectCandidate={commands.selectCandidate}
            targetCharaId={setup.targetCharaId}
            excludedCharId={excludedCharId}
            veterans={veterans}
            characters={characters}
            contextParent={pickerContextParent}
            onSelectVeteran={commands.selectVeteran}
            onSelectCharacterTemplate={commands.selectTemplate}
          />

      {/* Inherited Skills & Factors Modal */}
          <InheritedSkillsModal
            isOpen={isInheritedSkillsOpen}
            onClose={commands.closeInheritedSkills}
            participants={participantsList}
          />
        </>
      )}
      <LoadingAnimation
        active={loading}
        label="Loading Parenting Hub & Inheritance Engine..."
        className="py-16"
      />
    </section>
  );
}
