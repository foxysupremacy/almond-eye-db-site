/** Stable public entry point for the in-memory game data API. */
export * from "./client";
// Registers the registry-backed skill-rating environment, so evaluateSkillForTrack grades with the
// canonical rating engine on the main thread (Web Workers pass their own; they never load lib/api).
import "../skill-rating/application";

// Synchronous lookups are needed by render-time projections. Keep these
// registry-backed reads behind the same public boundary as the async API.
export {
  cardsById,
  charactersByCharId,
  charactersById,
  skillsById,
  uniqueInheritMap,
} from "../data/registry";
