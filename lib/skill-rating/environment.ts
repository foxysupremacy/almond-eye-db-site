import { BANNED_DEBUFF_SKILL_IDS } from "../pvp/events";
import { createSkillRatingSession } from "./index";
import type { RatingBenchmarks, RatingContext, RatingEnvironment, SkillRatingSession } from "./types";

/** Champions Meeting "No Debuffs": banned debuffs are not rated. Shared by every rating environment. */
export function isRatingSkillAllowed(skillId: number, context: RatingContext): boolean {
  return !context.raceParameters?.noDebuffs || !BANNED_DEBUFF_SKILL_IDS.has(skillId);
}

/** Data a Web Worker needs to rate skills. Workers never read the registry, so the main thread sends this. */
export interface WorkerRatingData {
  benchmarks: RatingBenchmarks;
  /** Inherited uniques and evolved succession uniques (no Wit Limit Break for these). */
  inheritedSkillIds: readonly number[];
}

/**
 * Registry-free environment for Web Workers. It rates skills as given: workers send already-resolved
 * skills (an inherited unique, not the unique it comes from). A variant it cannot resolve without the
 * registry (a gold skill's white version) is reported as missing, never replaced by the stronger skill.
 */
export function createWorkerRatingEnvironment(data: WorkerRatingData): RatingEnvironment {
  const inherited = new Set(data.inheritedSkillIds);
  return {
    benchmarks: data.benchmarks,
    isSkillAllowed: isRatingSkillAllowed,
    isInheritedSkill: (skillId) => inherited.has(skillId),
    resolveVariant(skill, variant) {
      if (variant === "original" || inherited.has(skill.id) || skill.rarity === 1 || skill.rarity === 6) return skill;
      return null;
    },
  };
}

// The main thread registers the registry-backed environment (lib/skill-rating/application.ts, loaded by
// lib/api). Workers have none and pass their own through the evaluator's options.
let defaultEnvironment: RatingEnvironment | null = null;

export function setDefaultRatingEnvironment(environment: RatingEnvironment | null): void {
  defaultEnvironment = environment;
}

export function getDefaultRatingEnvironment(): RatingEnvironment | null {
  return defaultEnvironment;
}

// A session caches every rating it computes, and a first rating costs ~7-13 ms, so screens that rate many
// skills (the parent picker, Recommended) share one session per context instead of starting cold each call.
const SESSION_CACHE_LIMIT = 8;
const sessionCaches = new WeakMap<RatingEnvironment, Map<string, SkillRatingSession>>();

function sessionKey(context: RatingContext, environment: RatingEnvironment): string {
  const course = context.course;
  return JSON.stringify([
    // Benchmarks arrive with the data shards; a session built before they load must not be reused after.
    environment.benchmarks.modelVersion ?? null,
    course ? [course.id, course.trackId ?? null, course.length, course.spurtStart?.meters ?? null] : null,
    context.style, context.racerCount, context.raceParameters ?? null, context.profile,
    context.modelVersion ?? null, context.hpEnvironment ?? null, context.skillScaling ?? null,
  ]);
}

/** Least-recently-used cache of rating sessions, per environment and rating context. */
export function getCachedRatingSession(context: RatingContext, environment: RatingEnvironment): SkillRatingSession {
  let cache = sessionCaches.get(environment);
  if (!cache) sessionCaches.set(environment, (cache = new Map()));
  const key = sessionKey(context, environment);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const session = createSkillRatingSession(context, environment);
  cache.set(key, session);
  if (cache.size > SESSION_CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  return session;
}
