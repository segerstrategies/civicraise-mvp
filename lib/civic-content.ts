/** Neutral presentation of source text, not inferred political positions. */
export const STATES='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP VI'.split(' ');
export function validState(value:unknown):value is string{return typeof value==='string'&&STATES.includes(value);}
export function districtNumber(value:unknown):number|null{return typeof value==='string'&&/^(0|[1-9]|[1-4]\d|5[0-2])$/.test(value)?Number(value):null;}
export function briefText(summary:unknown, title:string){
 const text=typeof summary==='string'?summary.replace(/\s+/g,' ').trim():'';
 const sentences=Array.from(new Intl.Segmenter('en',{granularity:'sentence'}).segment(text),segment=>segment.segment);
 let result='';for(const sentence of sentences){const next=(result+' '+sentence.trim()).trim();if(next.length>460)break;result=next;if(result.length>=170)break;}
 return result&&result!==title?result:'';
}
export function briefHeading(title:string,summary:string){
 // Only use an entire declarative source sentence. Never invent intent or ask leading questions.
 const match=summary.match(/^(This (?:bill|resolution) (?:would |requires |directs |authorizes |establishes |prohibits |amends |extends |reauthorizes |creates |provides |revises |increases |reduces )[^.!?]{12,145}[.!?])(?:\s|$)/i);
 if(!match)return {headline:title,officialTitle:'',body:summary};
 return {headline:match[1].replace(/[.]$/,''),officialTitle:title,body:summary.slice(match[0].length).trim()};
}
export type Viewpoint={side:'SUPPORT'|'OPPOSE';name:string;date:string;summary:string;url:string};
// Public, non-paid source statements, paraphrased and attributed. Historical versions are labeled.
export const viewpoints:Record<string,Viewpoint[]>={
 '119/hr/1':[
  {side:'SUPPORT',name:'Heritage Action',date:'2025-07-03',summary:'Supported passage of the Senate amendment, emphasizing the preservation of its preferred tax and policy priorities.',url:'https://heritageaction.com/press/heritage-action-issues-key-vote-urging-house-passage-of-the-one-big-beautiful-bill-act'},
  {side:'OPPOSE',name:'Rep. Jahana Hayes',date:'2025-07-03',summary:'Opposed the final House vote, arguing that Medicaid and nutrition-program changes would harm families and health care access.',url:'https://hayes.house.gov/2025/7/hayes-statement-on-h-r-1-the-one-big-beautiful-bill'}],
 '119/hr/22':[
  {side:'SUPPORT',name:'Rep. Rick W. Allen',date:'2025-04-10',summary:'Supported the measure because he believes stronger citizenship documentation requirements protect federal elections.',url:'https://allen.house.gov/news/documentsingle.aspx?DocumentID=6720'},
  {side:'OPPOSE',name:'League of Women Voters',date:'2025-02-20',summary:'Opposed the documentary citizenship requirements, arguing they would create barriers for eligible citizens registering to vote.',url:'https://www.lwv.org/sites/default/files/2025-04/LWV%20SAVE%20Act%20letter%20HOUSE%2002202025%20FINAL.pdf'}]
};
export function calendarCandidate(action:string){return /\bplaced on (?:the )?(?:house|senate|union|legislative|calendar of business)\s*(?:calendar)?\b|\bscheduled for (?:consideration|vote)\b/i.test(action)&&!(/\b(?:passed|failed|withdrawn|removed from|became law)\b/i.test(action));}
