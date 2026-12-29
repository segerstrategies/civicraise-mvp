import {congressRecord,members,record,string,validBillId,rows} from '@/lib/intelligence';
import {rollCandidates,readRoll,type OfficialMember,type ComparedVote,type Choice} from '@/lib/roll-calls';
import {congressBillPath} from '@/lib/congress';
export async function scorecardMembers(key:string|undefined,congress:number,state:string,district:number|null){
 const list=await members(key,congress,state,'1');if(!list.available)return {available:false,items:[] as OfficialMember[]};
 const candidates=list.items.filter(m=>m.state===state&&(m.terms.includes('Senate')||(district!==null&&m.district===district))).slice(0,12);
 const checked=await Promise.allSettled(candidates.map(async m=>{
  const result=record((await congressRecord('member/'+m.id,key)).member);if(result.currentMember!==true)return null;
  const terms=rows(result.terms),year=new Date().getUTCFullYear(),latest=terms.find(t=>Number(t.startYear)<=year&&(!t.endYear||Number(t.endYear)>=year));
  const chamber=m.district===null?'Senate':'House';
  if(!m.terms.includes(chamber)&&string(latest?.chamber)!==chamber)return null;
  return {id:m.id,name:m.name,first:string(result.firstName),last:string(result.lastName),state:m.state,district:m.district,chamber} as OfficialMember;
 }));
 return {available:checked.every(r=>r.status==='fulfilled'),items:checked.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[])};
}
export function positionsForScorecard(current:number,stances:{bill_code:string;stance:string}[],curated:{bill_code:string;source_url:string;title:string}[]){
 const rows=stances.flatMap(p=>{const matched=curated.filter(c=>c.bill_code.toUpperCase()===p.bill_code.toUpperCase());const direct=p.bill_code.toLowerCase();const id=validBillId(direct)?direct:matched.length===1?congressBillPath(matched[0].source_url):null;if(!validBillId(id)||!id.startsWith(current+'/')||!['SUPPORT','OPPOSE'].includes(p.stance))return [];return [{id,title:matched[0]?.title||id.split('/').slice(1).join(' ').toUpperCase(),position:p.stance as Choice}];});
 return rows.filter((p,i)=>rows.findIndex(x=>x.id===p.id)===i).slice(0,12);
}
export async function comparePositions(key:string|undefined,congress:number,people:OfficialMember[],positions:ReturnType<typeof positionsForScorecard>){
 const votes:Record<string,ComparedVote[]>={};for(const m of people)votes[m.id]=[];
 let failures=0;
 const results=await Promise.all(positions.map(async p=>{
  try{const record=await congressRecord('bill/'+p.id+'/actions',key,250);if(!Array.isArray(record.actions))throw Error('No actions');const candidates=rollCandidates(record.actions,congress);
   // If an action lists multiple rolls, choose the most recent independently verified final-passage vote per chamber.
   const checked=await Promise.all((['House','Senate'] as const).map(async chamber=>{
    if(!people.some(m=>m.chamber===chamber))return null;
    for(const roll of candidates.filter(v=>v.chamber===chamber).slice(0,2)){
     try{const response=await fetch(roll.url,{redirect:'error',next:{revalidate:86400},signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error('Vote record unavailable');const xml=await response.text();const parsed=readRoll(xml,roll,p.id,people);if(parsed.size)return {roll,parsed};}catch{failures++;}
    }return null;
   }));return {p,checked};
  }catch{failures++;return {p,checked:[]};}
 }));
 for(const {p,checked} of results)for(const entry of checked)if(entry)for(const [id,vote] of entry.parsed)votes[id].push({bill:p.id,title:p.title,position:p.position,vote,date:entry.roll.date,url:entry.roll.url});
 return {votes,failures};
}
