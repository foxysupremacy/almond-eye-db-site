import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { characters, charactersById } from "@/lib/data/registry";
import { DEFAULT_PARENTING_SETUP } from "@/lib/parenting/state";
import { LOOP_UMA_SLOTS } from "@/lib/parenting/loop-planner";
import { ParentingLoopOptimizer, PEDIGREE_ZOOM_STORAGE_KEY } from "./loop-optimizer";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";

test("Parent Planning shows the Ace profile and actual Dirt warning only on its six P/GP slots", () => {
  const parent = { card_id: 103201, factor_info_array: [{ factor_id: 5000203 }] } as KyumaruVeteranItem;
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={{ ...DEFAULT_PARENTING_SETUP, parent1: parent }} targetStage={null}
    course={{ id: 1, terrain: 1, distance: 4, length: 2500, turn: 1, inout: 1, corners: [], straights: [], slopes: [] }} runningStyle={2}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  expect(markup).toContain("Ace genetics: Turf · Long · Leader");
  expect(markup).not.toContain("planned risks");
  expect(markup).not.toContain("Pink boosts:");
  expect(markup).not.toContain("MDB gene catalog:");
  expect(markup).toContain('aria-label="P1 genetics: 1 unwanted genetics present"');
  for (const slot of ["P2", "P1 GP1", "P1 GP2", "P2 GP1", "P2 GP2"]) expect(markup).toContain(`aria-label="${slot} genetics:`);
  expect(markup).not.toContain('aria-label="P1 GP1 G1 genetics:');
});

test("Parent Planning keeps the pedigree controls without optimizer analysis clutter", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  expect(markup).toContain(">Parent Planning<");
  expect(markup).not.toContain("Parenting loop optimizer");
  expect(markup).not.toContain("Analyze selected");
  expect(markup).not.toContain("Compare alternatives");
  expect(markup).not.toContain("Triple Crown tie-break");
  expect(markup).not.toContain("Tiara tie-break");
  expect(markup).not.toContain("MDB gene catalog:");
  expect(markup).not.toContain("Lineage and pink spark inputs");
  expect(markup).not.toContain("G1 ? · White");
  expect(markup).not.toContain("possible (RNG)");
  expect(markup).toContain("P1 GP1 GGP1 GGGP1 pink spark input");
  expect(markup).not.toContain("Choose P1 GP1 GGP1 GGGP1");
  expect(markup).not.toContain("Aptitude minmax goals");
  expect(markup).not.toContain("Target white factors");
  expect(markup).not.toContain("P1 GP1 GGP1 Target genetic");
  expect(markup).not.toContain("Blue factor:");
  expect(markup).not.toContain("controls & details");
  expect(markup).not.toContain("View Aptitudes");
  expect(markup).not.toContain(">GGP spark sources<");
  expect(markup).not.toContain(">GGGP pink sparks<");
  expect(markup).toContain("max-w-[4rem]");
  expect(markup).toContain('data-pedigree-connector="parent-to-grandparent"');
  expect(markup).toContain('data-pedigree-connector="grandparent-to-great-grandparent"');
  expect(markup).toContain('data-pedigree-connector="great-grandparent-to-great-great-grandparent"');
  expect(markup).not.toContain("Select the remaining");
  expect(markup).toContain("P1 GP1 Dirt: base ?, projected ?");
  expect(markup).not.toContain("P1 GP1 GGP1 Dirt:");
  expect(markup).toContain("P1 Turf: base ?, projected ?");
  expect(markup).toContain("P1 Target genetic");
  expect(markup).not.toContain("<select");
  expect(markup).toContain("grid grid-cols-2 items-stretch gap-0.5 sm:gap-0");
  expect(markup).toContain('aria-hidden="true" class="h-8 w-full"');
});

test("an empty Parent Planning setup keeps the target picker visible without pedigree slots", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={null} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<button aria-label="Select target trainee">Select target trainee</button>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).toContain('aria-label="Select target trainee"');
  expect(markup).toContain("Select a target Uma to build the pedigree.");
  expect(markup).not.toContain('aria-label="Choose P1"');
  expect(markup).not.toContain('aria-label="Choose P2"');
  expect(markup).not.toContain("MDB gene catalog:");
});

test("unique skill row uses Turf Craft surface tokens", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      geneGoals: {},
      aptitudeGoals: {},
      slotAptitudeGoals: {},
      factorGoals: {},
      selectedSlots: { p1: `r:${tachyon.id}` },
      lockedSlots: {},
      includeTripleCrownAffinity: false,
      includeTiaraAffinity: false,
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={setup} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  expect(markup).toContain("bg-[var(--bg-canvas)]");
  expect(markup).toContain("border-[var(--line)]");
});

test("Parent Planning identity buttons use Trained Umas portrait and name styling at each selectable generation", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      geneGoals: {},
      aptitudeGoals: {},
      slotAptitudeGoals: {},
      factorGoals: {},
      selectedSlots: {
        p1: `r:${tachyon.id}`,
        p1_gp1: `r:${tachyon.id}`,
        p1_gp1_g1: `r:${tachyon.id}`,
      },
      lockedSlots: {},
      includeTripleCrownAffinity: false,
      includeTiaraAffinity: false,
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={setup} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).toContain('data-ancestor-identity="parent"');
  expect(markup).toContain('data-ancestor-identity="grandparent"');
  expect(markup).toContain('data-ancestor-identity="great-grandparent"');
  expect(markup).toContain("ring-[2.5px] ring-amber-400/95 dark:ring-amber-400/80");
  expect(markup).toContain("scale-[1.65] origin-top -translate-y-[17%]");
  expect(markup).toContain("group-hover/avatar:text-[var(--turf-ink)]");
  expect(markup.match(/Agnes Tachyon/g)?.length).toBeGreaterThanOrEqual(3);
  expect(markup).not.toContain("utx_txt_rank_");
  expect(markup).not.toContain("target factor");
  expect(markup).not.toContain("bg-gradient-to-b");
});

test("selected ancestor portrait clips the top 90-degree pop-out relative to the circle, outside the scaled image", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      geneGoals: {},
      aptitudeGoals: {},
      slotAptitudeGoals: {},
      factorGoals: {},
      selectedSlots: { p1: `r:${tachyon.id}` },
      lockedSlots: {},
      includeTripleCrownAffinity: false,
      includeTiaraAffinity: false,
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={setup} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  const backLayer = markup.indexOf('data-portrait-layer="back"');
  const frameLayer = markup.indexOf('data-portrait-layer="frame"');
  const frontLayer = markup.indexOf('data-portrait-layer="front"');

  expect(backLayer).toBeGreaterThanOrEqual(0);
  expect(frameLayer).toBeGreaterThan(backLayer);
  expect(frontLayer).toBeGreaterThan(frameLayer);
  const frontWrapper = markup.match(/<div[^>]*data-portrait-layer="front"[^>]*>(<img[^>]*>)<\/div>/);
  expect(frontWrapper).not.toBeNull();
  expect(frontWrapper![0]).toContain('class="pointer-events-none absolute inset-0 z-20 overflow-visible"');
  expect(frontWrapper![0]).toContain("clip-path:polygon(0 -100%, 100% -100%, 100% 0, 50% 50%, 0 0)");
  expect(frontWrapper![1]).toContain("scale-[1.65] origin-top -translate-y-[17%]");
  expect(frontWrapper![1]).not.toContain("clip-path");
  expect(markup).not.toContain("bg-gradient-to-b");
});

test("ancestor cards reserve extra top space for the portrait pop-out", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).toContain("p-1 pt-2 sm:p-1.5 sm:pt-3");
  expect(markup).toContain("px-1 pb-1 pt-2");
});

test("empty Parent Planning character slots keep accessible pick labels and touch-sized triggers", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).toContain('aria-label="Choose P1"');
  expect(markup).toContain('aria-label="Choose P1 GP1"');
  expect(markup).toContain('aria-label="Choose P1 GP1 GGP1"');
  expect(markup).toContain("min-h-9 max-w-full");
  expect(markup.match(/>Select parent<\/span>/g)?.length).toBe(LOOP_UMA_SLOTS.length);
});

test("a selected factor does not highlight aptitude on the same Uma card", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      geneGoals: {},
      aptitudeGoals: {},
      slotAptitudeGoals: {},
      selectedSlots: { p1_gp1: `r:${tachyon.id}` },
      lockedSlots: {},
      includeTripleCrownAffinity: false,
      includeTiaraAffinity: false,
      factorGoals: { p1_gp1: { pink: "Medium" as const, pinkStars: 3 } },
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={setup} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).not.toContain("border-[var(--game-pink-fill)]");
  expect(markup).toContain("P1 GP1 Red factor: Medium");
});

test("GGGP factor controls show Set and three muted stars until a factor is chosen", () => {
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      geneGoals: {},
      aptitudeGoals: {},
      slotAptitudeGoals: {},
      selectedSlots: {},
      lockedSlots: {},
      includeTripleCrownAffinity: false,
      includeTiaraAffinity: false,
      factorGoals: { p1_gp1_g1_g1: { pink: "Dirt" as const, pinkStars: 1 } },
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={setup} targetStage={<p>Target unique</p>}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);

  expect(markup).toContain(">Set</span>");
  expect(markup).toContain(">Dirt</span>");
  expect(markup).toContain("text-[var(--game-pink)]");
  expect(markup).toContain("text-[var(--ink-3)]/40");
  expect(markup).not.toContain("border-t border-pink-800/40");
});

test("AptitudeCell displays boosted grade and highlights when pink sparks are supplied", () => {
  const { characters } = require("@/lib/data/registry");
  const { AptitudeCell } = require("./components/aptitude-controls");
  const { evaluateParentingBranch, buildLoopCandidates } = require("@/lib/parenting/loop-planner");

  const mcqueen = characters.find((c: any) => c.nameEn.includes("McQueen"));
  const candidates = buildLoopCandidates([], characters);
  const mcqueenCandidate = candidates.find((c: any) => c.charId === mcqueen.charId && c.source === "roster-goal");

  // With 12 stars of Mile across GGGP slots
  const config = {
    geneGoals: {},
    aptitudeGoals: {},
    slotAptitudeGoals: {},
    factorGoals: {
      p1_gp1_g1_g1: { pink: "Mile", pinkStars: 3 },
      p1_gp1_g1_g2: { pink: "Mile", pinkStars: 3 },
      p1_gp1_g2_g1: { pink: "Mile", pinkStars: 3 },
      p1_gp1_g2_g2: { pink: "Mile", pinkStars: 3 },
    },
    selectedSlots: { p1_gp1: mcqueenCandidate.key },
    lockedSlots: {},
    includeTripleCrownAffinity: false,
    includeTiaraAffinity: false,
  };

  const assessment = evaluateParentingBranch("p1_gp1", { p1_gp1: mcqueenCandidate }, config);
  const mileMarkup = renderToStaticMarkup(<AptitudeCell
    aptitude="Mile"
    assessment={assessment}
    label="P1 GP1"
    sources={[]}
  />);

  // Mejiro McQueen base Mile is F, +4 ranks from 12★ boosts to B
  expect(mileMarkup).toContain('data-aptitude-grade="B"');
  expect(mileMarkup).toContain("var(--gB)");
  // 12★ also makes the Mile white genetic farmable (guaranteed), which takes the genetic ring highlight
  expect(mileMarkup).toContain("ring-[#7C4DDB]");
  expect(mileMarkup).toContain('data-genetic-farmable="guaranteed"');
  expect(mileMarkup).toContain("Mile: Base F → Boosted B (12★)");
  expect(mileMarkup).toContain("P1 GP1 Mile: base F, projected ?");

  // Sprint is unboosted (base G)
  const sprintMarkup = renderToStaticMarkup(<AptitudeCell
    aptitude="Sprint"
    assessment={assessment}
    label="P1 GP1"
    sources={[]}
  />);
  expect(sprintMarkup).toContain('data-aptitude-grade="G"');
  expect(sprintMarkup).toContain("var(--gG)");
  expect(sprintMarkup).not.toContain("ring-[var(--game-pink)]");
  expect(sprintMarkup).toContain("Sprint: Base G");
});

const course = { id: 1, terrain: 1, distance: 4, length: 2500, turn: 1, inout: 1, corners: [], straights: [], slopes: [] };
test("phone tier renders inline unified P/GP cards with auto-fit container and both branches", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer tier="phone" course={course} runningStyle={2}
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target</p>}
    onOpenPicker={() => {}} updateSetup={() => {}} />);
  expect(markup).toContain('data-pedigree-autofit="true"');
  expect(markup.match(/data-ancestor-tile="great-grandparent"/g)).toHaveLength(8);
  expect(markup).not.toContain('data-ancestor-tile="parent"');
  expect(markup).not.toContain('data-ancestor-tile="grandparent"');
  expect(markup).not.toContain("data-tile-grade=");
  expect(markup.match(/pink spark input/g)).toHaveLength(16);
  expect(markup.match(/data-ancestor-layout="phone"/g)).toHaveLength(30);
  expect(markup).toContain('aria-label="Choose P1"');
  expect(markup).toContain('aria-label="Choose P1 GP1"');
  expect(markup).toContain("P1 Turf: base ?, projected ?");
  expect(markup).toContain("P1 Target genetic");
  expect(markup).not.toContain("Zoom in branch");
  expect(markup).not.toContain("Swipe left or right");
  expect(markup).not.toContain('role="tablist"');
  expect(markup).toContain("Ace genetics: Turf · Long · Leader");
  expect(markup).toContain("w-[148px]");
  expect(markup).toContain("h-11 w-11");
  expect(markup).toContain("width:660px");
});

test("tablet tier shows both branches, all 16 spark inputs and the same unified P/GP cards", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer tier="tablet"
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target</p>}
    onOpenPicker={() => {}} updateSetup={() => {}} />);
  expect(markup.match(/pink spark input/g)).toHaveLength(16);
  expect(markup.match(/data-ancestor-layout="tablet"/g)).toHaveLength(30);
  expect(markup).not.toContain("data-tile-grade=");
  expect(markup).toContain("P1 GP1 Dirt: base ?, projected ?");
  expect(markup).toContain("w-[280px]");
  expect(markup).toContain("width:1180px");
});

test("pedigree tree renders ancestors in branch-first tree order across all generations", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer tier="tablet"
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={null}
    onOpenPicker={() => {}} updateSetup={() => {}} />);
  const order = [...markup.matchAll(/data-ancestor-slot="(\w+)" data-ancestor-layout="tablet"/g)].map((m) => m[1]);
  expect(order).toHaveLength(30);
  expect(order[0]).toBe("p1");
  expect(order).toContain("p1_gp1");
  expect(order).toContain("p1_gp2");
  expect(order).toContain("p2");
  expect(order).toContain("p2_gp1");
  expect(order).toContain("p2_gp2");
});

test("pedigree canvas provides zoom in, zoom out, and reset zoom controls", () => {
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer tier="desktop"
    target={charactersById.get(106802)!} veterans={[]} roster={[]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={<p>Target</p>}
    onOpenPicker={() => {}} updateSetup={() => {}} />);
  expect(markup).toContain('aria-label="Pedigree zoom controls"');
  expect(markup).toContain('aria-label="Zoom in"');
  expect(markup).toContain('aria-label="Zoom out"');
  expect(markup).toContain("100%");
});

test("PEDIGREE_ZOOM_STORAGE_KEY is configured for zoom persistence", () => {
  expect(PEDIGREE_ZOOM_STORAGE_KEY).toBe("almond_pedigree_zoom");
});


test("suggest sparks chips render per branch and enable only for complete branches", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const setup = {
    ...DEFAULT_PARENTING_SETUP,
    loopConfig: {
      ...DEFAULT_PARENTING_SETUP.loopConfig!,
      selectedSlots: {
        p1: `r:${tachyon.id}`,
        p1_gp1: `r:${tachyon.id}`,
        p1_gp2: `r:${tachyon.id}`,
      },
    },
  };
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={setup} targetStage={null}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  // Complete P1 branch → enabled popover trigger; incomplete P2 branch → disabled hint.
  expect(markup).toContain('aria-label="Suggest P1 branch sparks"');
  expect(markup).toContain("Select P2 and both of its grandparents to auto-plan their sparks");
});

test("farm focus toggles render beside the Ace genetics line", () => {
  const tachyon = characters.find((character) => character.nameEn === "Agnes Tachyon")!;
  const markup = renderToStaticMarkup(<ParentingLoopOptimizer
    target={charactersById.get(106802)!} veterans={[]} roster={[tachyon]}
    setup={DEFAULT_PARENTING_SETUP} targetStage={null}
    onOpenPicker={() => {}} updateSetup={() => {}}
  />);
  expect(markup).toContain('aria-label="Farm focus"');
  expect(markup).toContain("Farm focus: all");
});
