import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectDemoRfps, selectDemoBallots } from '../lib/demo-marketplace.mjs';
const demo={id:'a',slug:'demo-simulation-repair-access',title:'DEMO — Test',status:'RFP_OPEN'};
const now=Date.parse('2026-12-27T12:00:00Z');
test('bounded demo bid selection rejects real, mislabeled, expired, duplicate and over-limit opportunities',()=>{
  const r=(id,extras={})=>({id,campaign_id:'a',title:'DEMO — RFP',status:'OPEN',budget_cents:10000,deadline:null,...extras});
  const campaigns=[demo,{...demo,id:'b',slug:'real'},{...demo,id:'c',title:'Real'}];
  const candidates=[r('real',{campaign_id:'b'}),r('wrong',{campaign_id:'c'}),r('unlabeled',{title:'Real'}),r('expired',{deadline:'2026-12-26'}),r('prior'),r('closed',{status:'CLOSED'}),r('x'),r('y'),r('z')];
  assert.deepEqual(selectDemoRfps(campaigns,candidates,[{rfp_id:'prior'}],now).map(x=>x.id),['x','y']);
});
test('votes require open demo backer review and marked pledge and never overwrite a vote',()=>{
  const c=[{...demo,status:'BACKER_REVIEW'},{...demo,id:'b',slug:'real',status:'BACKER_REVIEW'}];
  const b=(id,extras={})=>({id,campaign_id:'a',deliverable_id:'d',status:'OPEN',...extras});
  const ballots=[b('prior'),b('closed',{status:'REJECTED'}),b('real',{campaign_id:'b'}),b('x'),b('y'),b('z')];
  assert.deepEqual(selectDemoBallots(c,ballots,[{campaign_id:'a',provider_reference:'DEMO-PERSONA-V1-example'}],[{ballot_id:'prior'}]).map(x=>x.id),['x','y']);
  assert.deepEqual(selectDemoBallots(c,ballots,[{campaign_id:'a',provider_reference:'unmarked'}],[]),[]);
});
