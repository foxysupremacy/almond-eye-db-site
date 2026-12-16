import { describe, expect, it } from "bun:test";
import { resolveLegacyRootRedirect } from "./root-redirect";

describe("resolveLegacyRootRedirect", () => {
  it("redirects bare / to /deck", () => {
    expect(resolveLegacyRootRedirect("", "")).toBe("/deck");
  });

  it("preserves #share=, ?share=, #s=, and ?s= payloads onto /deck", () => {
    expect(resolveLegacyRootRedirect("", "#share=abc123")).toBe("/deck#share=abc123");
    expect(resolveLegacyRootRedirect("?share=xyz789", "")).toBe("/deck?share=xyz789");
    expect(resolveLegacyRootRedirect("", "#s=v4payload")).toBe("/deck#s=v4payload");
    expect(resolveLegacyRootRedirect("?s=v4query", "")).toBe("/deck?s=v4query");
  });

  it("preserves #parenting=<deflate> payloads onto /parenting", () => {
    expect(resolveLegacyRootRedirect("", "#parenting=eJzLSM3JyQcAA_IBeQ")).toBe(
      "/parenting#parenting=eJzLSM3JyQcAA_IBeQ",
    );
  });

  it("redirects all legacy hash tabs to canonical v2 routes while preserving search params", () => {
    expect(resolveLegacyRootRedirect("", "#main")).toBe("/deck");
    expect(resolveLegacyRootRedirect("", "#parent-deck")).toBe("/deck/parent");
    expect(resolveLegacyRootRedirect("", "#parenting")).toBe("/parenting");
    expect(resolveLegacyRootRedirect("", "#visualizer")).toBe("/race-lab");
    expect(resolveLegacyRootRedirect("", "#stamina")).toBe("/race-lab/stamina");
    expect(resolveLegacyRootRedirect("", "#rankings")).toBe("/rankings");
    expect(resolveLegacyRootRedirect("", "#veterans")).toBe("/veterans");
    expect(resolveLegacyRootRedirect("", "#collection")).toBe("/supports");
    expect(resolveLegacyRootRedirect("?foo=1", "#visualizer")).toBe("/race-lab?foo=1");
  });
});
