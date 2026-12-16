import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SkillInspectorProvider } from "@/app/common/ui/skills/details/skill-hover-card";
import { SpatialSkillInspector } from "@/app/common/ui/skills/details/spatial-skill-inspector";
import SkillItem from "@/app/common/ui/skills/skill-item";
import { SkillLedger, type SkillLedgerEntry } from "@/app/common/ui/skills/skill-ledger";

const GOLD_SKILL: SkillLedgerEntry = {
  id: 202551,
  iconId: 20012,
  nameEn: "Divine Speed",
  nameJp: "神速",
  descEn: "Increases speed in the middle leg if positioned well.",
  rarity: 2,
  source: "event",
  cardId: 30308,
  cardName: "Almond Eye",
  grants: [
    {
      cardId: 30308,
      cardName: "Almond Eye",
      source: "event",
      eventMeta: {
        eventId: 1,
        eventType: "chain",
        chainStep: 1,
        eventNameEn: "A Grand Run",
        eventNameJp: "栄光の走り",
        choiceIndex: 1,
        choiceTextEn: "Option 1",
        choiceTextJp: "選択肢1",
        totalChoices: 2,
      },
    },
  ],
};

describe("Core Skill Row & Unified SkillLedger", () => {
  it("enforces lang='ja' and >=11px Japanese subtitle floor on SkillItem", () => {
    const html = renderToStaticMarkup(
      <SkillItem
        skill={{
          id: 202551,
          iconId: 20012,
          nameEn: "Divine Speed",
          nameJp: "神速",
        }}
        size="xs"
      />,
    );
    expect(html).toContain('lang="ja"');
    expect(html).toContain("神速");
    expect(html).not.toContain("text-[8px]");
    expect(html).toContain("text-[11px]");
  });

  it("renders Core Skill Row anatomy without #id and collapsed 2-tier filter rail in main mode", () => {
    const html = renderToStaticMarkup(<SkillLedger mode="main" skills={[GOLD_SKILL]} hasDeck />);
    expect(html).toContain("skill-surface-gold");
    expect(html).toContain("border-l-amber-500");
    expect(html).toContain("Divine Speed");
    expect(html).toContain('lang="ja"');
    expect(html).toContain("神速");
    expect(html).toContain("EVENT");
    expect(html).toContain("Option 1");
    expect(html).not.toContain("#202551");
    expect(html).toContain("bg-[var(--sakura-fill)]");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Filters");
    expect(html).toContain("By Card");
    expect(html).not.toContain("rounded-full");
  });

  it("supports parent-deck scope tabs (All/Cards/Parents/Others) and export controls", () => {
    const html = renderToStaticMarkup(
      <SkillLedger
        mode="parent-deck"
        skills={[
          GOLD_SKILL,
          {
            id: 100101,
            nameEn: "Shooting Star",
            nameJp: "シューティングスター",
            rarity: 3,
            source: "unique",
            cardId: 100101,
            cardName: "Special Week",
            isUniqueTarget: true,
          },
        ]}
        hasDeck
      />,
    );
    expect(html).toContain("Cards");
    expect(html).toContain("Parents");
    expect(html).toContain("Others");
    expect(html).toContain("By Card");
    expect(html).toContain("By Parent");
    expect(html).toContain("Copy (2)");
    expect(html).toContain(".txt");
  });

  it("supports pedigree mode with All/P1/P2 branch tabs", () => {
    const html = renderToStaticMarkup(
      <SkillLedger
        mode="pedigree"
        skills={[
          {
            id: 2001,
            nameEn: "Corner Adept",
            nameJp: "コーナー巧者○",
            rarity: 1,
            source: "hint",
            grants: [{ cardId: 100101, cardName: "Special Week", slotLabel: "Parent 1" }],
          },
        ]}
        hasDeck
      />,
    );
    expect(html).toContain(">All<");
    expect(html).toContain(">P1<");
    expect(html).toContain(">P2<");
    expect(html).toContain("HINT");
  });

  it("renders SpatialSkillInspector with solid Turf hero header, pin control, and zero neon glow", () => {
    const html = renderToStaticMarkup(
      <SkillInspectorProvider
        course={null}
        racerCount={12}
        runningStyle={null}
        activePvpEvent={null}
        raceParams={{}}
        venueLabel="Tokyo 2400m"
      >
        <SpatialSkillInspector pinned onTogglePin={() => {}} onClose={() => {}} />
      </SkillInspectorProvider>,
    );
    expect(html).toContain("bg-[var(--topbar-bg)]");
    expect(html).toContain("Spatial inspector");
    expect(html).toContain("Pinned");
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toContain("uppercase tracking-wider");
    expect(html).not.toContain("shadow-[0_0_");
  });
});
