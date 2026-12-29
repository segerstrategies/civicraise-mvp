// Pure presentation helpers. Personalization uses only explicit issue selections,
// never inferred ideology, demographics, district, or support/oppose history.
import type {Bill} from './intelligence';
export type Story=Bill & {summary?:string;areas:string[];curatedCode?:string;origin:'official'|'curated'|'saved';matches?:string[];changed?:boolean};
const topics:Record<string,string[]>={
  'Agriculture & food systems':['agriculture','farm','farming','crop','food','nutrition','rural'],
  'Climate & energy':['climate','energy','emissions','electric','renewable','environment','oil','gas','coal','nuclear'],
  'Civil rights':['civil rights','equal protection','discrimination','voting rights','accessibility'],
  'Education':['education','school','student','teacher','college','university'],
  'Health care':['health','healthcare','hospital','medicare','medicaid','medical','patient','drug'],
  'Housing':['housing','mortgage','tenant','homeless','rent'],
  'Immigration':['immigration','immigrant','visa','border','refugee','asylum','citizenship'],
  'Jobs & labor':['labor','workforce','employment','worker','wage','union'],
  'Technology & privacy':['technology','privacy','cybersecurity','artificial intelligence','broadband','internet','data protection','semiconductor'],
  'Taxes & small business':['tax','taxes','small business','entrepreneur','revenue'],
  'Transportation & infrastructure':['transportation','infrastructure','highway','rail','road','airport','bridge','transit'],
  'Veterans':['veterans','veteran','servicemember','military families'],
};
const normal=(x:string)=>x.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function matchTopics(story:Story,interests:string[]):string[]{
 const title=' '+normal(story.title)+' ';
 return interests.filter(area=>story.areas.some(x=>normal(x)===normal(area))||(topics[area]??[]).some(word=>title.includes(' '+normal(word)+' ')));
}
export function rankStories(stories:Story[],interests:string[],personalized:boolean){
 return stories.map(s=>({...s,matches:matchTopics(s,interests)})).sort((a,b)=>
  (personalized?b.matches.length-a.matches.length:0)||
  b.date.localeCompare(a.date)||
  (a.origin==='curated'?1:0)-(b.origin==='curated'?1:0)||
  a.code.localeCompare(b.code));
}
export function mergeStories(official:Story[],curated:Story[]):Story[]{
 const byId=new Map(curated.map(s=>[s.id,s]));
 for(const live of official){const old=byId.get(live.id);byId.set(live.id,old?{...old,...live,areas:old.areas,summary:old.summary,curatedCode:old.curatedCode}:live);}
 return [...byId.values()];
}
export function exactBillId(query:string,congress:number):string|null{
 const match=query.trim().toLowerCase().match(/^(h\s*\.?\s*(?:con\s*\.?\s*res|j\s*\.?\s*res|res|r)|s\s*\.?\s*(?:con\s*\.?\s*res|j\s*\.?\s*res|res)?)[\.\s-]*([1-9]\d{0,6})$/i);
 if(!match||!Number.isInteger(congress)||congress<100||congress>199)return null;
 const type=match[1].replace(/[^a-z]/g,'');
 if(!['hr','s','hjres','sjres','hconres','sconres','hres','sres'].includes(type))return null;
 return congress+'/'+type+'/'+match[2];
}
export function feedPage(value:unknown){return typeof value==='string'&&/^[1-9]\d{0,2}$/.test(value)?Number(value):1;}
export function pageSlice<T>(items:T[],value:unknown,size=12){const total=Math.max(1,Math.ceil(items.length/size));const page=Math.min(feedPage(value),total);return {items:items.slice((page-1)*size,page*size),page,total};}

// Preserve the existing curated bill-code keys; full Congress-qualified identifiers
// avoid collisions for bills that are not in the curated catalog.
export function positionKey(story:Pick<Story,'id'|'curatedCode'>){return (story.curatedCode||story.id).trim().toUpperCase();}
