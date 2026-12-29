import test from 'node:test';
import assert from 'node:assert/strict';
import {exactBillId,matchTopics,mergeStories,rankStories,pageSlice,feedPage} from '../lib/briefing.ts';
const story=(id,title,date,extra={})=>({id,code:id,title,date,source:'https://www.congress.gov/',action:'Recorded action',stage:'See official action',areas:[],origin:'official',...extra});
test('explicit legislative preferences influence ordering without inferring positions',()=>{
 const stories=[story('119/hr/2','Housing Act','2026-12-20'),story('119/hr/1','Education funding','2026-11-20'),story('119/hr/3','Other bill','2026-12-25',{areas:['Education']})];
 assert.deepEqual(rankStories(stories,['Education'],true).map(x=>x.id),['119/hr/3','119/hr/1','119/hr/2']);
 assert.deepEqual(rankStories(stories,['Education'],false).map(x=>x.id),['119/hr/3','119/hr/2','119/hr/1']);
 assert.deepEqual(matchTopics(story('119/hr/4','Gasoline safety',''),['Climate & energy']),[]);
});
test('official record overrides status and date but retains curated context',()=>{
 const stored=story('119/hr/5','Old title','2026-01-01',{areas:['Housing'],origin:'curated',curatedCode:'H.R. 5',summary:'Curated context'});
 const current=story('119/hr/5','Live title','2026-12-01');
 const merged=mergeStories([current],[stored]);
 assert.equal(merged.length,1);assert.equal(merged[0].title,'Live title');assert.equal(merged[0].origin,'official');assert.equal(merged[0].curatedCode,'H.R. 5');assert.equal(merged[0].summary,'Curated context');
});
test('bill lookup handles common forms and rejects invalid or arbitrary paths',()=>{
 for(const q of ['H.R. 123','HR123','H R 123'])assert.equal(exactBillId(q,119),'119/hr/123');
 assert.equal(exactBillId('S. 45',119),'119/s/45');
 assert.equal(exactBillId('H.J.Res. 22',119),'119/hjres/22');
 assert.equal(exactBillId('S.Con.Res. 5',119),'119/sconres/5');
 assert.equal(exactBillId('H.R. 0',119),null);assert.equal(exactBillId('/119/hr/123',119),null);assert.equal(exactBillId('HR 123',99),null);
});
test('bounded pagination does not return an empty page when batch is out of range',()=>{
 assert.equal(feedPage('0'),1);assert.equal(feedPage(['2']),1);assert.equal(feedPage('9999'),1);
 assert.deepEqual(pageSlice([1,2,3,4,5],'20',2),{items:[5],page:3,total:3});
});
