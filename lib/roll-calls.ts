export type Chamber='House'|'Senate';
export type Roll={chamber:Chamber;congress:number;session:number;number:number;date:string;url:string};
export type OfficialMember={id:string;name:string;first:string;last:string;state:string;district:number|null;chamber:Chamber};
export type Choice='SUPPORT'|'OPPOSE';
export type ComparedVote={bill:string;title:string;position:Choice;vote:'Yea'|'Nay';date:string;url:string};
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const arr=(v:unknown)=>Array.isArray(v)?v.map(obj):[];
const s=(v:unknown)=>typeof v==='string'?v.trim():'';
export function finalQuestion(text:string){const q=text.trim().toLowerCase();return /\bon (?:passage(?: of the (?:bill|joint resolution|resolution))?|agreeing to the resolution|motion to suspend the rules and (?:pass|agree))\b/.test(q)&&!(/\b(?:cloture|recommit|reconsider|table|previous question|on (?:the )?amendment|agreeing to the amendment|conference report)\b/.test(q));}
export function rollCandidates(actions:unknown,congress:number):Roll[]{
 const candidates:Roll[]=[];for(const a of arr(actions))for(const r of arr(a.recordedVotes)){
  const chamber=r.chamber,number=Number(r.rollNumber),session=Number(r.sessionNumber),date=s(r.date)||s(a.actionDate);
  if((chamber!=='House'&&chamber!=='Senate')||Number(r.congress)!==congress||!Number.isInteger(number)||number<1||number>9999||(session!==1&&session!==2)||!/^\d{4}-\d{2}-\d{2}/.test(date))continue;
  const text=s(a.text);if(!finalQuestion(text)&&!(/\b(?:passed|failed|agreed to) (?:the )?(?:house|senate)\b/i.test(text)&&!/\b(?:cloture|recommit|reconsider|table|previous question|on (?:the )?amendment)\b/i.test(text)))continue;
  const year=1789+(congress-1)*2+(session-1);
  const url=chamber==='House'?'https://clerk.house.gov/evs/'+year+'/roll'+String(number).padStart(3,'0')+'.xml':'https://www.senate.gov/legislative/LIS/roll_call_votes/vote'+congress+session+'/vote_'+congress+'_'+session+'_'+String(number).padStart(5,'0')+'.xml';
  // Require exact government URL from action record; never fetch arbitrary URL supplied by an upstream response.
  if(s(r.url).replace(/^http:/,'https:')!==url)continue;
  candidates.push({chamber,congress,session,number,date:date.slice(0,10),url});
 }
 return [...new Map(candidates.sort((a,b)=>b.date.localeCompare(a.date)||b.session-a.session||b.number-a.number).map(v=>[v.chamber+'/'+v.session+'/'+v.number,v])).values()];
}
const decode=(v:string)=>v.replace(/&amp;/g,'&').replace(/&apos;/g,"'").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
function tag(xml:string,key:string){return decode(xml.match(new RegExp('<'+key+'(?:\\s[^>]*)?>([^<]*)</'+key+'>','i'))?.[1]?.trim()||'');}
const normal=(v:string)=>v.normalize('NFKD').replace(/[^a-z0-9]/gi,'').toLowerCase();
const vote=(v:string):'Yea'|'Nay'|null=>/^(yea|aye)$/i.test(v)?'Yea':/^(nay|no)$/i.test(v)?'Nay':null;
/** Parse only the known official record fields. XML is handled as plain text, never as an entity-bearing document. */
export function readRoll(xml:string,roll:Roll,bill:string,members:OfficialMember[]):Map<string,'Yea'|'Nay'>{
 const result=new Map<string,'Yea'|'Nay'>();if(xml.length>2_000_000||!xml.includes('<')||/<!ENTITY/i.test(xml))return result;
 const [congress,type,number]=bill.split('/');if(Number(congress)!==roll.congress)return result;
 const wanted=normal(type+number);
 if(roll.chamber==='House'){
  if(tag(xml,'congress')!==congress||Number(tag(xml,'rollcall-num'))!==roll.number||normal(tag(xml,'legis-num'))!==wanted||!finalQuestion(tag(xml,'vote-question')))return result;
  for(const match of xml.matchAll(/<recorded-vote\b[^>]*>([\s\S]*?)<\/recorded-vote>/gi)){
   const chunk=match[1],id=chunk.match(/<legislator\b[^>]*\bname-id=["']([A-Z]\d{6})["']/i)?.[1]?.toUpperCase(),v=vote(tag(chunk,'vote'));
   if(id&&v&&members.some(m=>m.chamber==='House'&&m.id===id))result.set(id,v);
  }
 }else{
  if(tag(xml,'congress')!==congress||Number(tag(xml,'session'))!==roll.session||Number(tag(xml,'vote_number'))!==roll.number||normal(tag(xml,'document_type')+tag(xml,'document_number'))!==wanted||!finalQuestion(tag(xml,'vote_question')))return result;
  for(const match of xml.matchAll(/<member\b[^>]*>([\s\S]*?)<\/member>/gi)){
   const chunk=match[1],v=vote(tag(chunk,'vote_cast'));if(!v)continue;
   const state=tag(chunk,'state'),last=normal(tag(chunk,'last_name')),first=normal(tag(chunk,'first_name'));
   const matches=members.filter(m=>m.chamber==='Senate'&&m.state===state&&normal(m.last)===last&&normal(m.first)===first&&first&&last);
   // No fuzzy name matching: a name mismatch or ambiguity yields no score.
   if(matches.length===1)result.set(matches[0].id,v);
  }
 }
 return result;
}
export function agreement(votes:ComparedVote[]){const matches=votes.filter(v=>(v.position==='SUPPORT')===(v.vote==='Yea')).length;return {matches,total:votes.length,percent:votes.length?Math.round(matches/votes.length*100):null};}
