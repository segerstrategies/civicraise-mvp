// News discovery: only public bill identifiers/titles. Never send account data or positions.
// GDELT DOC API indexes external news; this is not official legislative status.
export type NewsArticle={url:string;title:string;publisher:string;indexedDate:string};
export type BillNews={available:boolean;articles:NewsArticle[]};
type PublicBill={id:string;title:string};
const idPattern=/^(1[0-9]{2})\/(hr|s|hjres|sjres|hconres|sconres|hres|sres)\/([1-9]\d{0,6})$/;
const codes:Record<string,string[]>={hr:['H.R.','HR'],s:['S.','Senate Bill'],hjres:['H.J.Res.','HJRes'],sjres:['S.J.Res.','SJRes'],hconres:['H.Con.Res.','HConRes'],sconres:['S.Con.Res.','SConRes'],hres:['H.Res.','HRes'],sres:['S.Res.','SRes']};
const quote=(s:string)=>'"'+s+'"';
function ordinal(n:number){return n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[n%10]||'th';}
export function newsQuery(bill:PublicBill,currentCongress:number):string|null{
 const m=bill.id.match(idPattern);if(!m)return null;
 const [,congress,type,num]=m;
 const code=codes[type].map(c=>quote(c+' '+num));
 // Exact title phrases are used only when distinctive and not generic long-form titles.
 const title=bill.title.replace(/["\\<>\[\]\(\):]+/g,' ').replace(/\s+/g,' ').trim();
 const useTitle=title.length>=12&&title.length<=100&&title.split(' ').length>=3&&!/^(?:to |a bill |a resolution |joint resolution |concurrent resolution |providing for |expressing |recognizing |designating )/i.test(title);
 // Old Congress numbers can be reused; require the explicit Congress for identifier-only matches.
 const context=Number(congress)===currentCongress?'(Congress OR congressional OR "House of Representatives")':quote(congress+ordinal(Number(congress))+' Congress');
 const idTerms='('+code.join(' OR ')+') '+context;
 // GDELT doesn't support nested OR. With a useful short title, use one flat exact-phrase OR
 // and retain a federal context requirement to reduce state/municipal bill collisions.
 return useTitle?'('+[quote(title),...code].join(' OR ')+') '+context:idTerms;
}
function rec(v:unknown):Record<string,unknown>{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};}
function str(v:unknown){return typeof v==='string'?v.trim():'';}
function safeUrl(raw:string):URL|null{try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||/^\d+(\.\d+){3}$/.test(u.hostname)||u.hostname.endsWith('.localhost')||u.hostname.endsWith('.local'))return null;u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(k))u.searchParams.delete(k);return u;}catch{return null;}}
function indexDate(value:unknown){const s=str(value);const m=s.match(/^(\d{4})(\d{2})(\d{2})T\d{6}Z$/);if(!m)return '';const d=m[1]+'-'+m[2]+'-'+m[3];const parsed=new Date(d+'T00:00:00Z');return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===d?d:'';}
export function parseNews(value:unknown):BillNews{
 const raw=rec(value);
 if(!Array.isArray(raw.articles))return {available:false,articles:[]};
 const seen=new Set<string>(),headlines=new Set<string>(),articles:NewsArticle[]=[];
 for(const item of raw.articles.slice(0,50)){
  const a=rec(item),url=safeUrl(str(a.url)),title=str(a.title).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').slice(0,320);
  if(!url||!title||seen.has(url.href)||headlines.has(title.toLowerCase()))continue;
  seen.add(url.href);headlines.add(title.toLowerCase());
  articles.push({url:url.href,title,publisher:url.hostname.replace(/^www\./,''),indexedDate:indexDate(a.seendate)});
 }
 return {available:true,articles:articles.sort((a,b)=>b.indexedDate.localeCompare(a.indexedDate)).slice(0,12)};
}
export async function billNews(bill:PublicBill,currentCongress:number):Promise<BillNews>{
 const query=newsQuery(bill,currentCongress);
 if(!query)return {available:false,articles:[]};
 const url=new URL('https://api.gdeltproject.org/api/v2/doc/doc');
 url.search=new URLSearchParams({query,mode:'artlist',format:'json',timespan:'3months',maxrecords:'25',sort:'datedesc'}).toString();
 try{
  const response=await fetch(url,{next:{revalidate:3600},signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
  if(!response.ok)return {available:false,articles:[]};
  const payload=await response.json();
  return parseNews(payload);
 }catch{return {available:false,articles:[]};}
}
export function newsSearchUrl(bill:PublicBill,currentCongress:number){const q=newsQuery(bill,currentCongress);return q?'https://news.google.com/search?'+new URLSearchParams({q,hl:'en-US',gl:'US',ceid:'US:en'}):'https://news.google.com/';}
