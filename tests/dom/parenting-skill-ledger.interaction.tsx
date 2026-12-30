import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useRef } from "react";
import { ApplicationSkillInspectorProvider } from "@/app/components/application-skill-inspector-provider";
import { DeckProvider } from "@/features/deck/state";
import { PedigreeSkillLedger } from "@/features/parenting/components/pedigree-skill-ledger";
import { useParentingSetup } from "@/features/parenting/hooks";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function SeedParents() {
  const { setParentPair } = useParentingSetup();
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    setParentPair(
      {
        card_id: 100201,
        trained_chara_id: 100201,
        name: "Silence Suzuka",
        factor_info_array: [],
      } as unknown as KyumaruVeteranItem,
      {
        card_id: 100301,
        trained_chara_id: 100301,
        name: "Tokai Teio",
        factor_info_array: [],
      } as unknown as KyumaruVeteranItem,
    );
  }, [setParentPair]);
  return null;
}

describe("PedigreeSkillLedger", () => {
  test("renders empty message when no parents are configured", () => {
    render(
      <DeckProvider>
        <ApplicationSkillInspectorProvider>
          <PedigreeSkillLedger />
        </ApplicationSkillInspectorProvider>
      </DeckProvider>,
    );
    expect(screen.getByRole("region", { name: "Pedigree Inheritable Skills" })).toBeTruthy();
    expect(screen.getByText(/Choose Parent 1 and Parent 2 above/)).toBeTruthy();
  });

  test("displays P1 and P2 inheritable skills in SkillLedger with branch filter and no #id clutter", async () => {
    const user = userEvent.setup();
    render(
      <DeckProvider>
        <ApplicationSkillInspectorProvider>
          <SeedParents />
          <PedigreeSkillLedger />
        </ApplicationSkillInspectorProvider>
      </DeckProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByText(/Choose Parent 1 and Parent 2 above/)).toBeNull();
    });

    const region = screen.getByRole("region", { name: "Pedigree Inheritable Skills" });
    expect(/#\d{5,}/.test(region.textContent ?? "")).toBe(false);

    const branchGroup = screen.getByRole("radiogroup", { name: "Pedigree branch" });
    expect(branchGroup).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "P1" }));
    expect((screen.getByRole("radio", { name: "P1" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText("Parent 2")).toBeNull();

    await user.click(screen.getByRole("radio", { name: "Unified" }));
    expect((screen.getByRole("radio", { name: "Unified" }) as HTMLInputElement).checked).toBe(true);
  });

  test("leaves out skills that cannot be inherited", async () => {
    // Silence Suzuka and Tokai Teio both awaken Twinkling Star, which no parent can pass on.
    const user = userEvent.setup();
    render(
      <DeckProvider>
        <ApplicationSkillInspectorProvider>
          <SeedParents />
          <PedigreeSkillLedger />
        </ApplicationSkillInspectorProvider>
      </DeckProvider>,
    );
    await user.click(screen.getByRole("radio", { name: "Unified" }));
    await waitFor(() => expect(screen.queryAllByRole("listitem").length).toBeGreaterThan(0));
    expect(screen.queryAllByText("Twinkling Star").length).toBe(0);
  });
});
