import {congressRecord,record,rows,string,validBillId} from '@/lib/intelligence';
export type UpcomingMeeting={id:string;title:string;date:string;chamber:'House'|'Senate';committees:string[];bills:string[];source:string};
export function meetingNotice(raw:unknown,congress:number,now=Date.now()):UpcomingMeeting|null{
 const r=record(raw),id=String(r.eventId??''),title=string(r.title),date=string(r.date),chamber=r.chamber,time=Date.parse(date);
 if(!/^\d{1,10}$/.test(id)||!title||(chamber!=='House'&&chamber!=='Senate')||!Number.isFinite(time)||time<now||time>now+14*86400000||!['scheduled','rescheduled'].includes(string(r.meetingStatus).toLowerCase()))return null;
 const related=rows(record(r.relatedItems).bills).map(b=>String(b.congress)+'/'+string(b.type).toLowerCase()+'/'+String(b.number)).filter(validBillId);
 return {id,title,date,chamber,committees:rows(r.committees).map(c=>string(c.name)).filter(Boolean),bills:[...new Set(related)],source:'https://www.congress.gov/event/'+congress+(congress%100>=11&&congress%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[congress%10]||'th')+'-congress/'+chamber.toLowerCase()+'-event/'+id};
}
/** Bounded, cached public schedule scan; only explicitly associated bills can be matched. */
export async function upcomingMeetings(key:string|undefined,congress:number){
 const now=Date.now();try{const data=await congressRecord('committee-meeting/'+congress,key,100);if(!Array.isArray(data.committeeMeetings))throw Error();
  const list=rows(data.committeeMeetings).map(r=>meetingNotice(r,congress,now)).filter((m):m is UpcomingMeeting=>!!m).sort((a,b)=>a.date.localeCompare(b.date));
  const results=await Promise.allSettled(list.slice(0,12).map(async m=>{const data=await congressRecord('committee-meeting/'+congress+'/'+m.chamber.toLowerCase()+'/'+m.id,key);return meetingNotice(data.committeeMeeting,congress,now)||null;}));
  // If the detail cannot be verified, do not infer any associations from title text.
  return {available:results.every(r=>r.status==='fulfilled'),items:results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]),scanned:Math.min(list.length,12)};
 }catch{return {available:false,items:[] as UpcomingMeeting[],scanned:0};}
}
