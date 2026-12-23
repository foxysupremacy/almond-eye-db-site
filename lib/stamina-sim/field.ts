import type { RunningStyle } from "../deck/types";

/**
 * Spec §6 field model: one simulated uma and a generic field. Whether "the pacemaker is too far ahead", "an uma is
 * nearby" or "a same-strategy rival exists" is a per-check probability, not a multi-uma simulation. The doc gives the
 * entry conditions; these numbers are the builder's choice (spec §10) and are provisional.
 *
 * - racers 12: the Rankings default racer count.
 * - pChaseNeeded (per position-keep check; front runners: not 1st overall -> overtake mode (mechanics v2); others:
 *   further than the max distance from the pacemaker -> pace up mode):
 *     1 Runner 0.35: a 12-uma field usually has 1-3 front runners, so she is not 1st overall about a third of the time.
 *     2 Leader 0.25: the 3 m .. 5xCourseFactor m band is wide, so she is outside it on either side only sometimes.
 *     3 Betweener 0.35, 4 Chaser 0.35: their band is only 0.5xCourseFactor m wide, so she is often outside it.
 *     5 Runaway 0.2: oonige usually leads alone; trailing another oonige is uncommon.
 * - pTooClose (per check; front runners: first but within 4.5 m / 17.5 m (oonige) of the uma behind -> speed up mode;
 *   others: closer than the min distance -> pace down mode): 0.1 for every style, fitted in Task 7 (below).
 * - pNearbyRival 0.5: mid-race packs are common in 12 umas, so about half the checks find an uma close by (compete
 *   before spurt) or a behind-strategy uma eating into the lead (secure lead).
 * - pSameStyleFrontRunner 0.5: with ~1-2 front runners per 12-uma field, another one is within 10 m about half the time.
 * - pDuelPartner 0.5: on the final straight a 12-uma field usually has a rival alongside about half the time (Task 5).
 * - leadDeficitMax 5 m: entering overtake mode she trails the strategy leader by up to ~2 lengths (checks every 2 s
 *   keep the deficit small); the doc's 10 m / 27.5 m exit lead is added on top.
 *
 * Task 7 calibration (60 saved Kyoto 2200 Champions Meeting races, lib/stamina-sim/validation.test.ts):
 * - pTooClose 0.3/0.25/0.35/0.35/0.4 -> 0.1 for every style. Real HP drain from the start to L/6 matches the bare model
 *   (median sim - real -2 HP, n 407); with the old values pace down (x0.6 HP) fired so often that the simulated drain was
 *   30 HP short (median of 8-seed means), and 0.1 brings it to -13 HP. Pace down still occurs, just less often.
 * - pNearbyRival kept at 0.5. Under R4 (competition HP per second) sections 11-16 drained 115 HP more than real (median,
 *   n 442); ruling R8 (HP once per activation) brings that to -1 HP with this value unchanged.
 *
 * - pNoFrontRunner 0.1 (builder's choice; the saved races carry no race grouping to measure it): a field with no Front
 *   Runner, where a Pace Chaser is the pacemaker and Pace Chasers never pace down (doc §Pace down).
 * - pSameStyleFrontRunner also decides the lone-Front-Runner Speed Up threshold (12.5 m instead of 4.5 m).
 *
 * Mechanics v2 refit (ebiten0533 doc, 2026-12-16): compete now rolls far 8·log10(Wiz)² % and near
 * √(150(n+2ns)/N)·log10(Guts) % with a 4 s re-check after a success; secure lead rolls 20·log10(Wiz) % and keeps
 * running in Stamina Keep. Activations became rarer, so with the old 0.5 values sections 11-16 drained 33 HP less than
 * real. Refit on the same races (8-seed means): pNearbyRival 0.8, pLeadShort 0.8 (split out of pNearbyRival for secure
 * lead), nearbyCount 3, pSameStyleNearby ~ one strategy's share of the field -> drain median -6.5 HP (n 441), 2L/3
 * median +2.69% (n 28, max 6.96%), L/6 unchanged (+0.41%). Phase 3 (Conserve Power / Release, the Pace Down and
 * lone-Front-Runner rules) left the fit in place: drain -6.4 HP, 2L/3 +2.74% (max 6.82%), L/6 +0.37%.
 */
export interface GenericField {
  racers: number;
  pChaseNeeded: Record<RunningStyle, number>;
  pTooClose: Record<RunningStyle, number>;
  pNearbyRival: number;
  /** Secure lead: per check, an opponent (ahead or behind) is inside the desirable-lead distance. */
  pLeadShort: number;
  pSameStyleFrontRunner: number;
  /** Per run: the field has no Front Runner, so a Pace Chaser is the pacemaker and Pace Chasers never pace down. */
  pNoFrontRunner: number;
  /** Umas in the compete "near" window (10 m ahead .. 5 m behind) when a pack is close (pNearbyRival). */
  nearbyCount: number;
  /** Per nearby uma: chance it shares this uma's strategy (near chance ns, minority bonus). */
  pSameStyleNearby: Record<RunningStyle, number>;
  pDuelPartner: number;
  leadDeficitMax: number;
}

export const GENERIC_FIELD: GenericField = {
  racers: 12,
  pChaseNeeded: { 1: 0.35, 2: 0.25, 3: 0.35, 4: 0.35, 5: 0.2 },
  pTooClose: { 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.1, 5: 0.1 },
  pNearbyRival: 0.8,
  pLeadShort: 0.8,
  pSameStyleFrontRunner: 0.5,
  pNoFrontRunner: 0.1,
  nearbyCount: 3,
  pSameStyleNearby: { 1: 0.15, 2: 0.25, 3: 0.25, 4: 0.25, 5: 0.1 },
  pDuelPartner: 0.5,
  leadDeficitMax: 5,
};
