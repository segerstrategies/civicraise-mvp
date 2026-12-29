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
export async function congressRecord(path:string,key:string|undefined, limit=50, page=1){
  if(!key) throw Error("Congress.gov credentials unavailable");
  // All paths are composed from validated enums, numeric IDs or fixed endpoint names.
  const response=await fetch("https://api.congress.gov/v3/"+path+"?format=json&limit="+limit+"&offset="+((page-1)*limit),{headers:{"X-Api-Key":key},next:{revalidate:3600},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error("Congress.gov unavailable");
  return record(await response.json());
}
export async function catalog(key:string|undefined,congress:number,type:unknown,pageValue:unknown,query:unknown){
  const page=pageNumber(pageValue), t=typeof type==="string"&&Object.hasOwn(TYPES,type)?type:"", q=string(query).slice(0,120).toLowerCase();
  if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
  try {const b=await congressRecord("bill/"+congress+(t?"/"+t:""),key,100,page);
    if(!Array.isArray(b.bills))throw Error("Missing bill records");
    const bills=rows(b.bills).map(normalizeBill).filter((x):x is Bill=>!!x&&x.id.startsWith(congress+"/"));
    const unique=[...new Map(bills.map(x=>[x.id,x])).values()];
    return {available:true,bills:unique.filter(x=>!q||(x.title+" "+x.code+" "+x.action).toLowerCase().includes(q)),scanned:b.bills.length,page,hasNext:!!string(record(b.pagination).next),type:t,query:q};
  }catch {return {available:false,bills:[] as Bill[],scanned:0,page,hasNext:false,type:t,query:q};}
}
export async function billDetails(key:string|undefined,id:string){
  if(!validBillId(id))return null;
  const [detail,actions,summaries,committees]=await Promise.allSettled([congressRecord("bill/"+id,key),congressRecord("bill/"+id+"/actions",key,100),congressRecord("bill/"+id+"/summaries",key,100),congressRecord("bill/"+id+"/committees",key,100)]);
  const detailRecord=detail.status==="fulfilled"?record(detail.value.bill):{};
  const bill=normalizeBill(detailRecord); if(!bill||bill.id!==id)return null;
  const list=(p:PromiseSettledResult<Record<string,unknown>>,field:string)=>p.status==="fulfilled"&&Array.isArray(p.value[field])?rows(p.value[field]):null;
  return {bill,policyArea:string(record(detailRecord.policyArea).name),introduced:string(detailRecord.introducedDate),sponsors:rows(detailRecord.sponsors).map(s=>({name:string(s.fullName),state:string(s.state),party:string(s.party),id:string(s.bioguideId)})),
    actions:list(actions,"actions")?.map(a=>({date:string(a.actionDate),text:string(a.text)})).sort((a,b)=>b.date.localeCompare(a.date))??null,
    summaries:list(summaries,"summaries")?.map(s=>({date:string(s.actionDate),text:plainText(s.text),version:string(s.actionDesc)})).sort((a,b)=>b.date.localeCompare(a.date))??null,
    committees:list(committees,"committees")?.map(c=>({name:string(c.name),activities:rows(c.activities).map(a=>({name:string(a.name),date:string(a.date)}))}))??null};
}
export async function latestBill(key:string|undefined,id:string):Promise<Bill|null>{if(!validBillId(id))return null;try{const b=normalizeBill((await congressRecord("bill/"+id,key)).bill);return b?.id===id?b:null;}catch{return null;}}
export async function meetings(key:string|undefined,congress:number,chamber:unknown,pageValue:unknown){
  const page=pageNumber(pageValue), chamberName=chamber==="house"||chamber==="senate"?chamber:"";
  try{if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
    const b=await congressRecord("committee-meeting/"+congress+(chamberName?"/"+chamberName:""),key,50,page);if(!Array.isArray(b.committeeMeetings))throw Error("Missing meeting records");
    return {available:true,items:rows(b.committeeMeetings).map(m=>({id:string(m.eventId)||String(m.eventId??""),title:string(m.title),chamber:string(m.chamber),date:string(m.date),status:string(m.meetingStatus),committees:rows(m.committees).map(c=>string(c.name)).filter(Boolean)})),hasNext:!!string(record(b.pagination).next),page};
  }catch{return {available:false,items:[],hasNext:false,page};}
}
export async function members(key:string|undefined,congress:number,state:unknown,pageValue:unknown){
  const page=pageNumber(pageValue), st=typeof state==="string"&&/^[A-Z]{2}$/.test(state)?state:"";
  try{if(!Number.isInteger(congress)||congress<100||congress>199)throw Error("Invalid Congress");
    const b=await congressRecord("member/congress/"+congress+(st?"/"+st:""),key,100,page);if(!Array.isArray(b.members))throw Error("Missing member records");
    return {available:true,items:rows(b.members).map(m=>({id:string(m.bioguideId),name:string(m.name),state:string(m.state),district:typeof m.district==="number"?m.district:null,party:string(m.partyName),terms:rows(record(m.terms).item).map(t=>string(t.chamber))})).filter(m=>/^[A-Z]\d{6}$/.test(m.id)&&m.name),hasNext:!!string(record(b.pagination).next),page,state:st};
  }catch{return {available:false,items:[],hasNext:false,page,state:st};}
}

/** Latest official summary, shared by the feed and the read-only public preview. */
export async function billSummary(key:string|undefined,id:string){
 if(!validBillId(id))return null;
 try{const data=await congressRecord('bill/'+id+'/summaries',key,100);const list=rows(data.summaries).map(a=>({date:string(a.actionDate),text:plainText(a.text),version:string(a.actionDesc)})).filter(a=>a.text).sort((a,b)=>b.date.localeCompare(a.date));return list[0]||null;}catch{return null;}
}
