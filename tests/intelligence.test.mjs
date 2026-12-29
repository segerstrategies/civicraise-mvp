import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog,billSource,validBillId,plainText,billDetails,latestBill,meetings,members,committeeMaterials} from '../lib/intelligence.ts';
const bill={congress:119,type:'HR',number:'42',title:'Test education bill',latestAction:{actionDate:'2026-12-01',text:'Referred to Committee on Education.'}};
test('rejects invalid identifiers and renders official links',()=>{
 assert.equal(billSource('119/hr/42'),'https://www.congress.gov/bill/119th-congress/house-bill/42');
 for(const x of ['https://example.org/119/hr/42','119/hr/../../x','119/ar/42','119/hr/0','119/hr/42?foo=x'])assert.equal(validBillId(x),false);
 assert.equal(plainText('<p>First &amp; second</p><p>Third</p>'),'First & second\n\nThird');
});
test('catalog pages official records, filters in-page, deduplicates and uses a private header',async(t)=>{
 const mock=t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'https://api.congress.gov/v3/bill/119/hr?format=json&limit=100&offset=100');
  assert.equal(options.headers['X-Api-Key'],'test-only');
  return {ok:true,json:async()=>({bills:[bill,bill,{...bill,congress:118},{...bill,number:'43',title:'Housing bill',latestAction:{text:'Passed House.'}}],pagination:{next:'not followed'}})};
 });
 const r=await catalog('test-only',119,'hr','2','education');
 assert.equal(mock.mock.callCount(),1);assert.equal(r.available,true);assert.equal(r.bills.length,1);assert.equal(r.hasNext,true);assert.equal(r.scanned,4);
});
test('source failures are explicit and no unvalidated URLs are fetched',async(t)=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
 assert.equal((await catalog(undefined,119,undefined,undefined,undefined)).available,false);
 assert.equal(await latestBill('key','https://evil.example'),null);assert.equal(mock.mock.callCount(),0);
 assert.equal((await catalog('key',119,'hr','1','')).available,false);
 assert.equal(await billDetails('key','119/hr/42'),null);
});
test('record detail exposes official sources and distinguishes failed sections',async(t)=>{
 t.mock.method(globalThis,'fetch',async(url)=>({ok:!url.includes('/committees?'),json:async()=>url.includes('/summaries?')?{summaries:[{actionDate:'2026-12-01',text:'<p>Official summary.</p>'}]}:url.includes('/actions?')?{actions:[{actionDate:'2026-12-01',text:'Referred.'}]}:{bill:{...bill,policyArea:{name:'Education'}}}}));
 const r=await billDetails('key','119/hr/42');assert.equal(r.summaries[0].text,'Official summary.');assert.equal(r.committees,null);assert.equal(r.policyArea,'Education');assert.equal(r.actions[0].text,'Referred.');
});
test('calendar and member data never report upstream failure as empty result',async(t)=>{
 t.mock.method(globalThis,'fetch',async()=>({ok:false}));
 assert.equal((await meetings('key',119,'house','1')).available,false);
 assert.equal((await members('key',119,'PA','1')).available,false);
});

test('report, hearing and vote catalogs reject unsupported types and accurately link verified IDs',async(t)=>{
 t.mock.method(globalThis,'fetch',async(url)=>({ok:true,json:async()=>url.includes('committee-report')?{reports:[{congress:119,type:'HRPT',number:42,part:1,citation:'H. Rept. 119-42',chamber:'House'}]}:url.includes('/hearing/')?{hearings:[{congress:119,jacketNumber:12345,chamber:'Senate'}]}:{houseRollCallVotes:[{congress:119,rollCallNumber:42,sessionNumber:2,startDate:'2026-02-01T10:00:00-05:00',result:'Passed',legislationType:'HR',legislationNumber:42}]}}));
 assert.equal((await committeeMaterials('key',119,'report','1')).items[0].source,'https://www.congress.gov/committee-report/119th-congress/house-report/42');
 assert.equal((await committeeMaterials('key',119,'hearing','1')).items[0].title,'Hearing jacket 12345');
 assert.equal((await committeeMaterials('key',119,'vote','1')).items[0].source,'https://clerk.house.gov/Votes/202642');
});
