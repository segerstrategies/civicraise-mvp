import {test} from 'node:test';import assert from 'node:assert/strict';import {validateDemoConfig,resolveDemoCohort,runDemoPersonas,DEMO_RUNNER_VERSION} from '../lib/demo-runner.mjs';
const creds=Array.from({length:10},(_,i)=>({email:`demo-civicraise-${String(i+1).padStart(2,'0')}@civicraise-test.invalid`,password:'fictional-test-only'}));
const good={url:'https://ydnznicjouoknfgxziws.supabase.co',key:'test',expectedRef:'ydnznicjouoknfgxziws',creds};
test('only exactly ten ordered fictional accounts and a confirmed project',()=>{assert.doesNotThrow(()=>validateDemoConfig(good));for(const bad of [{...good,creds:creds.slice(1)},{...good,creds:[creds[0],...creds.slice(0,9)]},{...good,creds:[{email:'real@example.com',password:'fictional-test-only'},...creds.slice(1)]},{...good,url:'https://wrong.supabase.co'},{...good,url:'http://ydnznicjouoknfgxziws.supabase.co'}])assert.throws(()=>validateDemoConfig(bad));});

test('cohort classification rejects misplaced or unknown personas',()=>{
  for(let i=0;i<9;i++) assert.equal(resolveDemoCohort(i,['Republican','Democrat','Independent'][i%3]),'constituents');
  assert.equal(resolveDemoCohort(9,'Lobbyist'),'lobbyist');
  for(const pair of [[0,'Lobbyist'],[9,'Independent'],[2,undefined],[1,'Unknown'],[10,'Lobbyist']]) assert.throws(()=>resolveDemoCohort(...pair));
});

function mockClients({mislabelLobbyist=false}={}) {
  const writes=[],reads=[],events=[];
  const campaigns=[
    {id:'repair',slug:'demo-simulation-repair-access',title:'DEMO — Repair',status:'FUNDING'},
    {id:'health',slug:'demo-simulation-community-health',title:'DEMO — Health',status:'FUNDING'},
    {id:'tech',slug:'demo-simulation-technology-access',title:'DEMO — Technology',status:'BACKER_REVIEW'},
    {id:'rfp',slug:'demo-simulation-advocacy-rfp',title:'DEMO — RFP',status:'RFP_OPEN'},
  ];
  const bill={bill_code:'H.R. 42',title:'Test bill',issue_areas:['Health'],source_url:'https://www.congress.gov/bill/example'};
  function factory() {
    let persona;
    return {
      auth:{
        async signInWithPassword(credential){persona=creds.findIndex(c=>c.email===credential.email)+1;return {data:{user:{id:'fixture-'+persona}},error:null};},
        async signOut(){}
      },
      async rpc(name,payload){writes.push({persona,kind:'rpc',name,payload});return {error:null};},
      from(table) {
        const filters={}; let fields='', mutation='', payload, singleton=false;
        const query={
          select(value){fields=value;return this;},
          eq(key,value){filters[key]=value;return this;},
          in(key,value){filters[key]=value;return this;},
          like(){return this;},order(){return this;},limit(){return this;},
          single(){singleton=true;return this;},maybeSingle(){singleton=true;return this;},
          insert(value){mutation='insert';payload=value;return this;},
          upsert(value){mutation='upsert';payload=value;return this;},
          then(resolve,reject){
            if(mutation){
              writes.push({persona,kind:mutation,table,payload});
              return Promise.resolve({data:singleton?{id:'fixture-proposal'}:null,error:null}).then(resolve,reject);
            }
            reads.push({persona,table,fields});
            let data;
            switch(table){
              case 'profiles': data=fields==='full_name'?{full_name:'DEMO — Test fixture'}:{interest_areas:['Health']};break;
              case 'demo_personas': data={budget_cents:10000,affiliation:persona===10&&!mislabelLobbyist?'Lobbyist':'Independent'};break;
              case 'legislation_items':data=[bill];break;
              case 'campaign_proposals':data=[];break;
              case 'campaigns':data=campaigns.filter(c=>filters.slug.includes(c.slug));break;
              case 'pledges':data=fields==='id'?null:fields==='amount_cents'?[]:[{campaign_id:'tech',provider_reference:'DEMO-PERSONA-V1-test'}];break;
              case 'legislation_stances':data=null;break;
              case 'ratification_ballots':data=[{id:'fixture-ballot',campaign_id:'tech',deliverable_id:'fixture-deliverable',status:'OPEN'}];break;
              case 'ratification_votes':data=[];break;
              case 'rfps':data=[
                {id:'fixture-rfp',campaign_id:'rfp',title:'DEMO — RFP',budget_cents:10000,status:'OPEN',deadline:null},
                {id:'non-demo',campaign_id:'rfp',title:'Not a demo',budget_cents:10000,status:'OPEN',deadline:null}
              ];break;
              case 'bids':data=[];break;
              default:throw new Error('Unexpected table '+table);
            }
            return Promise.resolve({data,error:null}).then(resolve,reject);
          }
        };
        return query;
      }
    };
  }
  return {factory,writes,reads,events};
}

test('full simulated run separates the lobbyist from constituents and preserves demo-only boundaries',async()=>{
  const m=mockClients();
  const result=await runDemoPersonas({...good,clientFactory:m.factory,onAction:e=>m.events.push(e)});
  assert.equal(result.version,DEMO_RUNNER_VERSION);
  assert.equal(result.completed,10);
  assert.deepEqual(result.failures,[]);
  assert.equal(result.cohorts.constituents.completed,9);
  assert.equal(result.cohorts.lobbyist.completed,1);
  assert.equal(result.reports.length,10);
  assert.equal(result.reports.filter(r=>r.cohort==='constituents').length,9);
  assert.equal(result.reports.filter(r=>r.cohort==='lobbyist').length,1);
  assert.ok(result.reports.every(r=>r.note.length>0));
  assert.deepEqual(result.cohorts.lobbyist.counts,{lobbyist_legislative_review:1,lobbyist_campaign_review:1,lobbyist_demo_bid:1});
  assert.ok(result.cohorts.constituents.counts.test_pledge>0);
  assert.ok(result.cohorts.constituents.counts.bill_position>0);
  assert.ok(result.cohorts.constituents.counts.demo_vote>0);
  assert.ok(result.cohorts.constituents.counts.campaign_proposal>0);
  const lobbyWrites=m.writes.filter(w=>w.persona===10);
  assert.equal(lobbyWrites.length,1);
  assert.equal(lobbyWrites[0].table,'bids');
  assert.equal(lobbyWrites[0].payload.rfp_id,'fixture-rfp');
  assert.ok(m.writes.filter(w=>w.persona<10).every(w=>w.table!=='bids'));
  assert.ok(m.events.every(e=>e.cohort===(e.persona===10?'lobbyist':'constituents')));
  assert.ok(m.reads.filter(r=>r.persona===10).every(r=>['profiles','demo_personas','legislation_items','campaigns','rfps','bids'].includes(r.table)));
});

test('proposals-only run does not let the lobbyist write or create constituent proposals',async()=>{
  const m=mockClients();
  const result=await runDemoPersonas({...good,proposalsOnly:true,testDayIndex:'3',clientFactory:m.factory});
  assert.equal(result.completed,10);
  assert.equal(result.cohorts.lobbyist.completed,1);
  assert.deepEqual(result.cohorts.lobbyist.counts,{});
  assert.ok(m.writes.every(w=>w.persona!==10));
  assert.ok(m.writes.some(w=>w.table==='campaign_proposals'));
});

test('misclassified lobbyist is blocked before any activity',async()=>{
  const m=mockClients({mislabelLobbyist:true});
  const result=await runDemoPersonas({...good,clientFactory:m.factory});
  assert.equal(result.completed,9);
  assert.equal(result.cohorts.lobbyist.completed,0);
  assert.equal(result.cohorts.lobbyist.failures.length,1);
  assert.equal(result.failures[0].cohort,'lobbyist');
  assert.ok(m.writes.every(w=>w.persona!==10));
});
