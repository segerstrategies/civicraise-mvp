import test from 'node:test';
import assert from 'node:assert/strict';
import {newsQuery,parseNews,billNews,newsSearchUrl} from '../lib/bill-news.ts';
const bill={id:'119/hr/123',title:'Community School Improvement Act'};
test('public bill query contains exact phrases and Congress context; old Congress explicitly scoped',()=>{
 const q=newsQuery(bill,119);assert(q.includes('"Community School Improvement Act"'));assert(q.includes('"H.R. 123"'));assert(q.includes('Congress'));
 assert(newsQuery(bill,120).includes('"119th Congress"'));
 assert.equal(newsQuery({id:'https://invalid.test',title:'Invalid'},119),null);
 assert(!newsQuery({id:bill.id,title:'To amend federal law'},119).includes('To amend'));
 assert(new URL(newsSearchUrl(bill,119)).searchParams.get('q').includes('"H.R. 123"'));
});
test('news normalization uses publisher URL, indexed dates, deduplication and safe links',()=>{
 const raw={articles:[
  {url:'https://www.example.com/news?utm_source=feed',title:'Title',domain:'wrong.example',seendate:'20261228T103000Z'},
  {url:'https://www.example.com/news',title:'Title',seendate:'20261228T103000Z'},
  {url:'javascript:alert(1)',title:'Bad'},
  {url:'https://example.org/story',title:'Other',seendate:'20261229T140000Z'},
  {url:'https://example.org/duplicate',title:'Other'},
 ]};
 const result=parseNews(raw);assert.equal(result.available,true);assert.equal(result.articles.length,2);assert.equal(result.articles[0].publisher,'example.org');assert.equal(result.articles[0].indexedDate,'2026-12-29');assert.equal(result.articles[1].url,'https://www.example.com/news');assert.equal(result.articles[1].publisher,'example.com');
 assert.deepEqual(parseNews({articles:[]}),{available:true,articles:[]});
 assert.deepEqual(parseNews('Provider error'),{available:false,articles:[]});
});
test('GDELT fetch sends only public bill query and distinguishes failure from no coverage',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async(input,options)=>{const url=new URL(input);assert.equal(url.hostname,'api.gdeltproject.org');assert.equal(url.searchParams.get('mode'),'artlist');assert.equal(url.searchParams.get('timespan'),'3months');assert(url.searchParams.get('query').includes('"H.R. 123"'));assert.equal(options.next.revalidate,3600);return new Response(JSON.stringify({articles:[]}));};
  assert.deepEqual(await billNews(bill,119),{available:true,articles:[]});
  globalThis.fetch=async()=>new Response('Rate limit',{status:429});
  assert.deepEqual(await billNews(bill,119),{available:false,articles:[]});
  globalThis.fetch=async()=>new Response('Not JSON');
  assert.deepEqual(await billNews(bill,119),{available:false,articles:[]});
 }finally{globalThis.fetch=original;}
});
