import { describe, expect, test } from 'bun:test';
import { defaultRaceImpactProfile } from '../race-impact/profile';
import type { RatingBenchmarks, RatingContext, RatingEnvironment, RatingRequest } from './types';
import { createSkillRatingSession } from './session';
import { tierForScore, shapley } from './policy';
import { advanceLaneDodge, createInwardLaneDodge, laneMoveTargetSpeedBonus, runTimeline, simulateTimeline, witLimitBreakMultiplier, witLimitBreakPhaseCoefficient, zenkaiTargetSpeedRate } from './simulator';
import { analyzeSkill } from './conditions';
import type { TriggerPath } from './types';
import { RATING_MODEL_VERSION, RECOVERY_POLICY_VERSION } from './types';

const course = { id:1,length:2400,terrain:1,turn:1,distance:3,inout:1,trackId:10001,corners:[{start:400,end:800},{start:1500,end:1800}],straights:[{start:0,end:400,frontType:1},{start:800,end:1500,frontType:1},{start:1800,end:2400,frontType:1}],slopes:[],spurtStart:{meters:1600},phases:[{id:0,start:0,end:400},{id:1,start:400,end:1600},{id:2,start:1600,end:2000},{id:3,start:2000,end:2400}] };
const context:RatingContext={course,style:2,racerCount:9,raceParameters:{groundCondition:1},profile:defaultRaceImpactProfile()};
const families=['target_speed','current_speed_21','current_speed_22','acceleration','lane_movement','zenkai','recovery','passive_speed','passive_stamina','passive_power','passive_guts','passive_wisdom','start_delay'] as const;
const benchmarks:RatingBenchmarks={modelVersion:RATING_MODEL_VERSION,convention:'test product convention',families:Object.fromEntries(families.map(f=>[f,{benefit:1,payloads:1,fixtures:1}])) as RatingBenchmarks['families'],provenance:['fixture'],recoveryPolicy:{version:RECOVERY_POLICY_VERSION,nominalHP:{benefit:60,payloads:1,fixtures:1}}};
const environment:RatingEnvironment={benchmarks};
const request=(condition:string,effects:any[],base_time=30000):RatingRequest=>({skill:{id:101,rarity:1,conditionGroups:[{condition,base_time,effects}]}});
const path=(effect:any,seconds=4,type:'timed'|'instant'|'persistent'='timed'):TriggerPath=>({triggerIndex:0,regions:[{start:1200,end:2200}],sampling:'immediate',assumptions:[],rankSet:[1],condition:'',precondition:'',dependsOn:[],cooldownSeconds:null,additionalActivations:0,duration:{kind:type,seconds:type==='persistent'?null:seconds},effects:[{...effect,target:effect.target??1}],partialReasons:[],warnings:[]});

describe('canonical skill rating session',()=>{
 test('benchmark family payload has unit 100 points and uses one tier policy',()=>{
   const session=createSkillRatingSession(context,environment);
   const result=session.evaluate(request('phase==2&course_distance==2400',[{type:27,value:3500,target:1}],30000));
   expect(result.eligibility.state).toBe('eligible');
   expect(result.contributions).toHaveLength(1);
   expect(result.contributions[0].points).toBeCloseTo(result.contributions[0].attributedBenefit*100/result.contributions[0].benchmark!);
   expect(tierForScore(120)).toEqual({tier:'S',stars:5});
   expect(tierForScore(90)).toEqual({tier:'A',stars:4});
   expect(tierForScore(65)).toEqual({tier:'B',stars:3});
   expect(tierForScore(40)).toEqual({tier:'C',stars:2});
   expect(tierForScore(20)).toEqual({tier:'D',stars:1});
   expect(tierForScore(19.99)).toEqual({tier:'F',stars:1});
 });
 test('summary and full share scalar results and cache without tracing summary',()=>{
   const session=createSkillRatingSession(context,environment), req=request('phase==2',[{type:22,value:4500,target:1}]);
   const summary=session.evaluate(req,{detail:'summary'}), afterSummary=session.metrics();
   expect(summary.trace).toBeUndefined();
   const full=session.evaluate(req,{detail:'full'});
   expect(full.score).toBe(summary.score); expect(full.eligibility).toEqual(summary.eligibility);
   expect(full.trace).toBeDefined(); expect(session.metrics().simulations).toBeGreaterThan(afterSummary.simulations);
   expect(session.evaluate(req,{detail:'summary'}).score).toBe(summary.score);
 });
 test('special scaling values drive the rating and preserve source skill data',()=>{
   const effects=[{type:22,value:4500,value_scale:36}];
   const req=request('phase==1&corner!=0&order_rate<=50&ground_type==1',effects);
   const result=createSkillRatingSession(context,environment).evaluate(req);
   expect(result.selectedPaths[0].effects[0].value).toBe(6500);
   expect(result.selectedPaths[0].partialReasons).toEqual([]);
   expect(effects[0].value).toBe(4500);
   const love=createSkillRatingSession(context,environment).evaluate(request('phase==1',[{type:27,value:1500,value_scale:30}]));
   expect(love.selectedPaths[0].effects[0].value).toBe(4500);
   expect(love.status).toBe('partial');
   expect(love.partialReasons.some(reason=>reason.includes('assumed')&&reason.includes('Fan Love'))).toBe(true);
 });
 test('scaling metadata comes from the evaluated variant only',()=>{
   const source={id:101,rarity:2,conditionGroups:[{condition:'phase==2',base_time:30000,effects:[{type:27,value:1500,value_scale:30}]}]};
   const variantEnv:RatingEnvironment={...environment,resolveVariant:(_skill,variant)=>variant==='parent-factor'?{id:202,rarity:1,conditionGroups:[{condition:'phase==2',base_time:30000,effects:[{type:27,value:1500}]}]}:null};
   const result=createSkillRatingSession(context,variantEnv).evaluate({skill:source,variant:'parent-factor'});
   expect(result.evaluatedSkillId).toBe(202);
   expect(result.selectedPaths[0].effects[0].value).toBe(1500);
   expect(result.partialReasons.some(reason=>reason.includes('Fan Love'))).toBe(false);
 });
 test('dynamic rank and blocked clauses are assumptions and do not reduce score',()=>{
   const req=request('phase==2&order_rate<=50&blocked_front==1',[{type:27,value:3500,target:1}]);
   const conditional=createSkillRatingSession(context,environment).evaluate(req);
   const lowerWisdom=createSkillRatingSession({...context,profile:{...context.profile,stats:{...context.profile.stats,wisdom:100}}},environment).evaluate(req);
   expect(conditional.eligibility.state).toBe('eligible');
   expect(conditional.assumptions.some(a=>a.kind==='rank')).toBe(true);
   expect(conditional.assumptions.some(a=>a.kind==='dynamic')).toBe(true);
   expect(conditional.score).toBe(lowerWisdom.score);
   expect(conditional.breakdown[0]).toContain('probabilities do not multiply');
 });
 test('track and explicit style mismatches are ineligible at zero',()=>{
   const mismatch=createSkillRatingSession(context,environment).evaluate(request('running_style==1&course_distance==2400',[{type:27,value:3500}]));
   expect(mismatch.eligibility.state).toBe('ineligible'); expect(mismatch.score).toBe(0); expect(mismatch.tier).toBe('F');
 });
 test('missing family benchmark reports partial modeled score and suppresses complete tier',()=>{
   const incomplete={...environment,benchmarks:{...benchmarks,families:{}}};
   const result=createSkillRatingSession(context,incomplete).evaluate(request('phase==2',[{type:27,value:3500}]));
   expect(result.status).toBe('partial'); expect(result.tier).toBeNull(); expect(result.stars).toBeNull();
 });
 test('ineffective acceleration stays zero and full-HP recovery receives nominal reserve value',()=>{
   const session=createSkillRatingSession(context,environment);
   const recovery=session.evaluate(request('always==1',[{type:9,value:1000}],0));
   const acceleration=session.evaluate(request('distance_rate>=25&distance_rate<=30',[{type:31,value:2000}]));
   for(const result of [acceleration]){
     expect(result.score).toBe(0);
     expect(result.activationOutcome).toBe('activated');
     expect(result.status).toBe('provisional');
     expect(result.breakdown).toContain('The modeled effects activated but produced no net race benefit.');
   }
   expect(recovery.simulatedBenefit).toBe(0);
   expect(recovery.score).toBeGreaterThan(0);
   expect(recovery.recovery!.receivedHP).toBe(0);
   expect(recovery.recovery!.wastedHP).toBe(recovery.recovery!.nominalHP);
   expect(recovery.status).toBe('provisional');
 });
 test('older model benchmarks are unavailable rather than a genuine zero benefit',()=>{
   const old={...environment,benchmarks:{...benchmarks,modelVersion:'conditional-v1'}};
   const result=createSkillRatingSession(context,old).evaluate(request('phase==2',[{type:27,value:3500}]));
   expect(result.status).toBe('unavailable');
   expect(result.activationOutcome).toBe('unmodeled');
   expect(result.tier).toBeNull();
   expect(result.breakdown).toContain('No frozen benchmarks for the requested model version.');
 });
 test('OR paths select a real path and enhanced conditions suppress fallback irrespective of points',()=>{
   const skill={id:201,rarity:1,conditionGroups:[
     {condition:'phase==2&order<=2',base_time:30000,effects:[{type:27,value:1500,target:1}]},
     {condition:'phase==2&order<=5',base_time:30000,effects:[{type:27,value:4500,target:1}]},
   ]};
   const result=createSkillRatingSession(context,environment).evaluate({skill});
   expect(result.selectedPaths).toHaveLength(1); expect(result.selectedPaths[0].triggerIndex).toBe(0);
 });
 test('Shapley contributions sum to joint timeline value and retain negative costs',()=>{
   const standalone=shapley(['a','b'],mask=>mask===0?0:mask===1?2:mask===2?-5:-1);
   expect(Math.abs(standalone[0]+standalone[1]+1)).toBeLessThan(1e-9);
   expect(standalone[1]).toBeLessThan(0);
 });
 test('recovery changes with missing HP and is capped at full HP',()=>{
   const heal=path({type:9,value:1000},0,'instant');
   const base={...context,course:{...course,length:3200,phases:undefined,spurtStart:{meters:2133}}};
   const atGate={...heal,regions:[{start:0,end:3200}]};
   const noHeal=runTimeline(base,[]), atFull=simulateTimeline(base,[{path:atGate,meter:0}],false);
   expect(Math.abs(atFull.benefit)).toBeLessThan(1e-5);
   const tired={...base,profile:{...base.profile,stats:{...base.profile.stats,stamina:800}}};
   const tiredRun=simulateTimeline(tired,[{path:heal,meter:1200}],false);
   expect(tiredRun.benefit).toBeGreaterThan(0);
   expect(noHeal.finish).toBeGreaterThan(0);
 });
 test('21 and 22 differ only at expiry and the course finish clips value',()=>{
   const p21=path({type:21,value:4500},2), p22=path({type:22,value:4500},2);
   const run=(p:TriggerPath)=>simulateTimeline(context,[{path:p,meter:1500}]).benefit;
   expect(run(p21)).toBeGreaterThan(0); expect(run(p22)).toBeGreaterThan(0); expect(Math.abs(run(p21)-run(p22))).toBeGreaterThan(0.001);
   const finish=simulateTimeline(context,[{path:{...p21,regions:[{start:2390,end:2400}]},meter:2390}]).benefit;
   expect(finish).toBeLessThan(run(p21));
 });
 test('lane movement uses raw CW/s, makes one inward dodge, and only grants its target-speed bonus after moving',()=>{
   const initial=createInwardLaneDodge(5);
   expect(laneMoveTargetSpeedBonus(initial,1700,true)).toBe(0);
   const ordinary=advanceLaneDodge(initial,1700,0);
   const boosted=advanceLaneDodge(initial,1700,.025);
   expect(boosted.remaining).toBeLessThan(ordinary.remaining);
   expect(laneMoveTargetSpeedBonus(boosted,1700,true)).toBeGreaterThan(0);
   expect(laneMoveTargetSpeedBonus(boosted,1700,false)).toBe(0);
   const lane=path({type:28,value:250},4);
   const result=simulateTimeline(context,[{path:lane,meter:1200}],true);
   expect(result.benefit).toBeGreaterThan(0);
 });
 test('zenkai uses raw profile speed boundary and remains provisional',()=>{
   const zenkai=path({type:48,value:4000},8);
   const high={...context,profile:{...context.profile,stats:{...context.profile.stats,speed:2001,stamina:3000}}};
   const low={...high,profile:{...high.profile,stats:{...high.profile.stats,speed:2000}}};
   expect(simulateTimeline(high,[{path:zenkai,meter:2000}]).benefit).toBeGreaterThan(simulateTimeline(low,[{path:zenkai,meter:2000}]).benefit);
 });
 test('zenkai gate ignores in-race speed stat buffs (mechanics v2: RawSpeed >= 2001)',()=>{
   const zenkai=path({type:48,value:4000},8);
   const buff=path({type:1,value:400000},0,'persistent');
   const ctx={...context,profile:{...context.profile,stats:{...context.profile.stats,speed:1980,stamina:3000}}};
   const buffOnly=simulateTimeline(ctx,[{path:buff,meter:1200}]).benefit;
   const withZenkai=simulateTimeline(ctx,[{path:buff,meter:1200},{path:zenkai,meter:2000}]).benefit;
   expect(withZenkai).toBeCloseTo(buffOnly,9);
 });
 test('ability 48 adds value x 100000 to Power inside the zenkai acceleration (mechanics v2)',()=>{
   const rate=(power:number,L:number)=>.068*.0006*Math.sqrt(500*power)/Math.pow(L/1000,1.5);
   expect(zenkaiTargetSpeedRate(1200,2400,0)).toBeCloseTo(rate(1200,2400),12);
   expect(zenkaiTargetSpeedRate(1200,2400,.2)).toBeCloseTo(rate(21200,2400),12);
   expect(Math.abs(zenkaiTargetSpeedRate(1200,2400,.2)-(rate(1200,2400)+.2*.1))>1e-3).toBe(true);
 });
 test('wit limit break lookup: first threshold strictly above Wit − 1200 (mechanics v2 table)',()=>{
   const cases:[number,number][]=[[1200,0],[1201,.02],[1220,.02],[1221,.04],[1325,.14],[1400,.2],[1401,.26],[1600,.8],[1601,.81],[2000,1],[2001,1.01],[2100,1.01],[2101,1.02],[3000,1.1],[3100,1.11],[3101,1.12],[5000,1.12]];
   for(const [wisdom,multiplier] of cases) expect(witLimitBreakMultiplier(wisdom)).toBeCloseTo(multiplier,12);
 });
 test('wit limit break phase coefficient follows the race phase 0–3 (the doc Last Spurt column is phase 3)',()=>{
   expect(witLimitBreakPhaseCoefficient(4,1)).toBeCloseTo(.17,12);
   expect(witLimitBreakPhaseCoefficient(4,2)).toBeCloseTo(.25,12);
   expect(witLimitBreakPhaseCoefficient(4,3)).toBeCloseTo(.27,12);
   expect(witLimitBreakPhaseCoefficient(1,0)).toBeCloseTo(.26,12);
   expect(witLimitBreakPhaseCoefficient(5,3)).toBeCloseTo(.16,12);
 });
 test('wit limit break covers rarity 2–6 (★3 uniques included) and skips white and inherited skills',()=>{
   const gain=(rarity:number,flag?:boolean)=>{
     const p:TriggerPath={...path({type:27,value:3500},4),rarity,...(flag===undefined?{}:{witLimitBreak:flag})};
     const at=(wisdom:number)=>simulateTimeline({...context,profile:{...context.profile,stats:{...context.profile.stats,wisdom}}},[{path:p,meter:1200}]).benefit;
     return at(1800)-at(1200);
   };
   expect(gain(4)).toBeGreaterThan(1e-3);
   expect(gain(2)).toBeGreaterThan(1e-3);
   expect(Math.abs(gain(1))).toBeLessThan(1e-6);
   expect(Math.abs(gain(6,false))).toBeLessThan(1e-6);
   const unique={id:91101351,rarity:6,conditionGroups:[{condition:'phase==1',base_time:30000,effects:[{type:27,value:3500,target:1}]}]};
   const flags=(env:RatingEnvironment)=>analyzeSkill({skill:unique},context,env).scenarios.flatMap(s=>s.paths.map(p=>p.witLimitBreak));
   expect(flags(environment).every(f=>f===true)).toBe(true);
   expect(flags({...environment,isInheritedSkill:id=>id===91101351}).every(f=>f===false)).toBe(true);
 });
 test('wit limit break: an active target-speed bonus is recalculated when the race phase changes',()=>{
   // End Closer, Wit 2000 (x1.00): phase 2 coefficient .25, phase 3 .27. Speed 2000 and stamina 1200: no Zenkai or Stamina Limit Break to blur the comparison.
   const ctx={...context,style:4,profile:{...context.profile,stats:{...context.profile.stats,wisdom:2000,stamina:1200,speed:2000}}};
   const p:TriggerPath={...path({type:27,value:10000},0,'persistent'),rarity:2,regions:[{start:1700,end:2200}]};
   const skill=runTimeline(ctx,[{path:p,meter:1700}],'self',true).points!;
   const base=runTimeline(ctx,[],'self',true).points!;
   const diffAt=(meter:number)=>{const s=skill.find(q=>q.x>=meter)!,b=base.find(q=>q.x>=meter)!;return s.target-b.target;};
   expect(diffAt(1900)).toBeCloseTo(1*(1+1*.25),6);
   expect(diffAt(2300)).toBeCloseTo(1*(1+1*.27),6);
 });
 test('style-independent benchmark lookup remains fixed while course profile changes impact',()=>{
   const fixed=environment.benchmarks.families.target_speed!.benefit;
   const a=createSkillRatingSession(context,environment).evaluate(request('always==1',[{type:27,value:3500,target:1}]));
   const b=createSkillRatingSession({...context,course:{...course,length:1200,spurtStart:{meters:800}},profile:{...context.profile,stats:{...context.profile.stats,stamina:800}}},environment).evaluate(request('always==1',[{type:27,value:3500,target:1}]));
   expect(a.contributions[0].benchmark).toBe(fixed); expect(b.contributions[0].benchmark).toBe(fixed); expect(a.simulatedBenefit).not.toBe(b.simulatedBenefit);
 });
});

describe('K2: enhanced precedence needs the enhanced branch to actually activate', () => {
  const twoBranch = { id: 123, rarity: 1, conditionGroups: [
    { condition: 'phase==3&hp_per>=100', base_time: 30000, effects: [{ type: 27, value: 5500 }] },
    { condition: 'phase==3', base_time: 30000, effects: [{ type: 27, value: 3500 }] },
  ] };

  test('the fallback still counts when the enhanced branch cannot activate (HP is never 100% that late)', () => {
    const session = createSkillRatingSession(context, environment);
    const both = session.evaluate({ skill: twoBranch });
    const fallbackOnly = session.evaluate({ skill: { ...twoBranch, id: 124, conditionGroups: twoBranch.conditionGroups.slice(1) } });
    expect(fallbackOnly.activationOutcome).toBe('activated');
    expect(both.activationOutcome).toBe('activated');
    expect(both.score).toBeCloseTo(fallbackOnly.score, 6);
  });

  test('the enhanced branch still wins outright when it activates', () => {
    const session = createSkillRatingSession(context, environment);
    const reachable = { ...twoBranch, id: 125, conditionGroups: [
      { ...twoBranch.conditionGroups[0], condition: 'phase==3&distance_type==3' },
      twoBranch.conditionGroups[1],
    ] };
    const both = session.evaluate({ skill: reachable });
    const enhancedOnly = session.evaluate({ skill: { ...reachable, id: 126, conditionGroups: reachable.conditionGroups.slice(0, 1) } });
    expect(both.activationOutcome).toBe('activated');
    expect(both.score).toBeCloseTo(enhancedOnly.score, 6);
  });
});
