// Public congressional records only. The API key never enters URLs or client props.
export const TYPES = {hr:"house-bill",s:"senate-bill",hjres:"house-joint-resolution",sjres:"senate-joint-resolution",hconres:"house-concurrent-resolution",sconres:"senate-concurrent-resolution",hres:"house-resolution",sres:"senate-resolution"} as const;
type BillType = keyof typeof TYPES;
export type Bill = {id:string; code:string; title:string; source:string; action:string; date:string; stage:string};
export const record = (v:unknown):Record<string,unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : {};
export const rows = (v:unknown):Record<string,unknown>[] => Array.isArray(v) ? v.map(record) : [];
export const string = (v:unknown) => typeof v === "string" ? v.trim() : "";
export function pageNumber(v:unknown) { return typeof v==="string" && /^[1-9]\d{0,2}$/.test(v) ? Number(v) : 1; }
export function validBillId(v:unknown):v is string { return typeof v==="string" && /^1[0-9]{2}\/(hr|s|hjres|sjres|hconres|sconres|hres|sres)\/[1-9]\d{0,6}$/.test(v); }
function suffix(n:number){return n%100>=11&&n%100<=13?"th":({1:"st",2:"nd",3:"rd"} as Record<number,string>)[n%10]||"th";}
export function billSource(id:string):string { if(!validBillId(id))return ""; const [c,t,n]=id.split("/");return "https://www.congress.gov/bill/"+c+suffix(Number(c))+"-congress/"+TYPES[t as BillType]+"/"+n; }
export function plainText(v:unknown) { return string(v).replace(/<\/(?:p|li|div|h[1-6])\s*>/gi,"\n\n").replace(/<[^>]*>/g,"").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").trim(); }
function normalizeBill(v:unknown):Bill|null{
  const b=record(v), t=string(b.type).toLowerCase(), number=String(b.number??""), id=String(b.congress)+"/"+t+"/"+number;
  if(!validBillId(id)||!string(b.title))return null;
  const a=record(b.latestAction),action=string(a.text),date=string(a.actionDate);
  return {id,code:t.toUpperCase()+" "+number,title:string(b.title),source:billSource(id),action,date,stage:/\b(?:referred|ordered (?:to be )?reported|hearings? held|markup session held)\b/i.test(action)&&!(/\b(?:discharged|passed|became law|reported to|placed on)\b/i.test(action))?"Committee candidate":"See official action"};
}
async function get(path:string,key:string|undefined, limit=50, page=1){
  if(!key) throw Error("Congress.gov credentials unavailable");
  // All paths are composed from validated enums, numeric IDs or fixed endpoint names.
  const response=await fetch("https://api.congress.gov/v3/"+path+"?format=json&limit="+limit+"&offset="+((page-1)*limit),{headers:{"X-Api-Key":key},next:{revalidate:3600},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error("Congress.gov unavailable");
  return record(await response.json());
}
export async function catalog(key:string|undefined,congress:number,type:unknown,pageValue:unknown,query:unknown){
  const page=pageNumber(pageValue), t=typeof type==="string"&&Object.hasOwn(TYPES,type)?type:"", q=string(query).slice(0,120).toLowerCase();
  if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
  try {const b=await get("bill/"+congress+(t?"/"+t:""),key,100,page);
    if(!Array.isArray(b.bills))throw Error("Missing bill records");
    const bills=rows(b.bills).map(normalizeBill).filter((x):x is Bill=>!!x&&x.id.startsWith(congress+"/"));
    const unique=[...new Map(bills.map(x=>[x.id,x])).values()];
    return {available:true,bills:unique.filter(x=>!q||(x.title+" "+x.code+" "+x.action).toLowerCase().includes(q)),scanned:b.bills.length,page,hasNext:!!string(record(b.pagination).next),type:t,query:q};
  }catch {return {available:false,bills:[] as Bill[],scanned:0,page,hasNext:false,type:t,query:q};}
}
export async function billDetails(key:string|undefined,id:string){
  if(!validBillId(id))return null;
  const [detail,actions,summaries,committees]=await Promise.allSettled([get("bill/"+id,key),get("bill/"+id+"/actions",key,100),get("bill/"+id+"/summaries",key,100),get("bill/"+id+"/committees",key,100)]);
  const detailRecord=detail.status==="fulfilled"?record(detail.value.bill):{};
  const bill=normalizeBill(detailRecord); if(!bill||bill.id!==id)return null;
  const list=(p:PromiseSettledResult<Record<string,unknown>>,field:string)=>p.status==="fulfilled"&&Array.isArray(p.value[field])?rows(p.value[field]):null;
  return {bill,policyArea:string(record(detailRecord.policyArea).name),introduced:string(detailRecord.introducedDate),sponsors:rows(detailRecord.sponsors).map(s=>({name:string(s.fullName),state:string(s.state),party:string(s.party),id:string(s.bioguideId)})),
    actions:list(actions,"actions")?.map(a=>({date:string(a.actionDate),text:string(a.text)})).sort((a,b)=>b.date.localeCompare(a.date))??null,
    summaries:list(summaries,"summaries")?.map(s=>({date:string(s.actionDate),text:plainText(s.text),version:string(s.actionDesc)})).sort((a,b)=>b.date.localeCompare(a.date))??null,
    committees:list(committees,"committees")?.map(c=>({name:string(c.name),activities:rows(c.activities).map(a=>({name:string(a.name),date:string(a.date)}))}))??null};
}
export async function latestBill(key:string|undefined,id:string):Promise<Bill|null>{if(!validBillId(id))return null;try{const b=normalizeBill((await get("bill/"+id,key)).bill);return b?.id===id?b:null;}catch{return null;}}
export async function meetings(key:string|undefined,congress:number,chamber:unknown,pageValue:unknown){
  const page=pageNumber(pageValue), chamberName=chamber==="house"||chamber==="senate"?chamber:"";
  try{if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
    const b=await get("committee-meeting/"+congress+(chamberName?"/"+chamberName:""),key,50,page);if(!Array.isArray(b.committeeMeetings))throw Error("Missing meeting records");
    return {available:true,items:rows(b.committeeMeetings).map(m=>({id:string(m.eventId)||String(m.eventId??""),title:string(m.title),chamber:string(m.chamber),date:string(m.date),status:string(m.meetingStatus),committees:rows(m.committees).map(c=>string(c.name)).filter(Boolean)})),hasNext:!!string(record(b.pagination).next),page};
  }catch{return {available:false,items:[],hasNext:false,page};}
}
export async function members(key:string|undefined,congress:number,state:unknown,pageValue:unknown){
  const page=pageNumber(pageValue), st=typeof state==="string"&&/^[A-Z]{2}$/.test(state)?state:"";
  try{if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
    const b=await get("member/congress/"+congress+(st?"/"+st:""),key,100,page);if(!Array.isArray(b.members))throw Error("Missing member records");
    return {available:true,items:rows(b.members).map(m=>({id:string(m.bioguideId),name:string(m.name),state:string(m.state),district:typeof m.district==="number"?m.district:null,party:string(m.partyName),terms:rows(record(m.terms).item).map(t=>string(t.chamber))})).filter(m=>/^[A-Z]\d{6}$/.test(m.id)&&m.name),hasNext:!!string(record(b.pagination).next),page,state:st};
  }catch{return {available:false,items:[],hasNext:false,page,state:st};}
}

export type Material={id:string;title:string;chamber:string;updated:string;description:string;source:string};
export async function committeeMaterials(key:string|undefined,congress:number,kind:unknown,pageValue:unknown){
 const page=pageNumber(pageValue),type=kind==="hearing"?"hearing":kind==="vote"?"vote":"report";
 const endpoint=type==="hearing"?"hearing":type==="vote"?"house-vote":"committee-report";
 const field=type==="hearing"?"hearings":type==="vote"?"houseRollCallVotes":"reports";
 try{
   if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
   const b=await get(endpoint+"/"+congress,key,50,page);
   if(!Array.isArray(b[field]))throw Error("Records unavailable");
   const items:Material[]=[];
   for(const x of rows(b[field])){
     if(Number(x.congress)!==congress)continue;
     const updated=string(x.updateDate), chamber=string(x.chamber);
     if(type==="report"){
       const t=string(x.type).toLowerCase(),n=String(x.number??""),p=String(x.part??"1"),reportType=({hrpt:"house-report",srpt:"senate-report",erpt:"executive-report"} as Record<string,string>)[t];
       if(!reportType||!/^\d{1,6}$/.test(n)||!/^\d{1,4}$/.test(p))continue;
       items.push({id:t+"/"+n+"/"+p,title:string(x.citation)||t.toUpperCase()+" "+n,chamber,updated,description:"Report part "+p,source:"https://www.congress.gov/committee-report/"+congress+suffix(congress)+"-congress/"+reportType+"/"+n});
     }else if(type==="hearing"){
       const jacket=String(x.jacketNumber??"");if(!/^\d{1,7}$/.test(jacket))continue;
       items.push({id:chamber+"/"+jacket,title:"Hearing jacket "+jacket,chamber,updated,description:x.number?"Hearing number "+String(x.number):"Hearing number unavailable",source:"https://www.congress.gov/committee-schedule"});
     }else{
       const n=String(x.rollCallNumber??""),date=string(x.startDate),session=String(x.sessionNumber??"");
       if(!/^\d{1,6}$/.test(n)||!/^20\d{2}-\d{2}-\d{2}/.test(date)||!["1","2"].includes(session))continue;
       const bill=string(x.legislationType)+" "+String(x.legislationNumber??""),amendment=string(x.amendmentType)+" "+String(x.amendmentNumber??"");
       items.push({id:session+"/"+n,title:"House roll call "+n,chamber:"House",updated,description:date.slice(0,10)+" · "+(bill.trim()||amendment.trim()||"Measure not supplied")+" · "+(string(x.result)||"Result unavailable"),source:"https://clerk.house.gov/Votes/"+date.slice(0,4)+n});
     }
   }
   return {available:true,type,page,items,hasNext:!!string(record(b.pagination).next)};
 }catch{return {available:false,type,page,items:[] as Material[],hasNext:false};}
}
