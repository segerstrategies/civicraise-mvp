import Link from 'next/link';
import {ArrowRight,ArrowUpRight,Bookmark,ChevronLeft,ChevronRight,Search,Settings2,Landmark} from 'lucide-react';
import {createClient} from '@/lib/supabase-server';
import {billSource,billSummary,catalog,latestBill,validBillId,TYPES} from '@/lib/intelligence';
import {committeeStage,congressBillPath,currentCongress,fetchCommitteePage} from '@/lib/congress';
import {exactBillId,feedPage,mergeStories,pageSlice,positionKey,rankStories,type Story} from '@/lib/briefing';
import FeedStoryActions from '@/components/FeedStoryActions';
import BillReviewPanels,{type ReviewPanel} from '@/components/BillReviewPanels';
import WatchButton from '@/components/WatchButton';
import ShareBill from '@/components/ShareBill';
import {briefText,briefHeading,calendarCandidate} from '@/lib/civic-content';
import {upcomingMeetings} from '@/lib/legislative-alerts';

type View='for-you'|'latest'|'committee'|'following';
const tabs:{id:View;label:string}[]=[{id:'for-you',label:'For you'},{id:'latest',label:'Latest'},{id:'committee',label:'In committee'},{id:'following',label:'Following'}];
const labels:Record<string,string>={hr:'H.R.',s:'S.',hjres:'H.J.Res.',sjres:'S.J.Res.',hconres:'H.Con.Res.',sconres:'S.Con.Res.',hres:'H.Res.',sres:'S.Res.'};
function codeOf(id:string){const [,t,n]=id.split('/');return (labels[t]||t.toUpperCase())+' '+n;}
function splitAction(value:string|null){const action=value||'';const match=action.match(/^(\d{4}-\d{2}-\d{2}):\s*([\s\S]*)$/);return {action:match?match[2]:action,date:match?match[1]:''};}
function formatDate(date:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';const d=new Date(date+'T12:00:00Z');return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});}
export default async function Dashboard({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 const view:View=tabs.some(t=>t.id===params.view)?params.view as View:'for-you';
 const query=typeof params.q==='string'?params.q.trim().slice(0,120):'';
 const measureType=typeof params.type==='string'&&Object.hasOwn(TYPES,params.type)?params.type:'';
 const panel:ReviewPanel=params.panel==='learn'||params.panel==='news'||params.panel==='supporters'||params.panel==='opponents'?params.panel:'';
 const sourcePage=feedPage(params.page),congress=currentCongress(),key=process.env.CONGRESS_API_KEY;
 const sb=await createClient(),user=(await sb?.auth.getUser())?.data.user;
 if(!sb||!user)return <section className="card"><h1>Your legislative feed</h1><p>Sign in to see your legislative feed.</p><Link className="btn primary" href="/auth?next=%2Fdashboard">Sign in</Link></section>;
 const [profile,advocate,curatedResult]=await Promise.all([
  sb.from('profiles').select('role,interest_areas').eq('id',user.id).maybeSingle(),
  sb.from('advocate_profiles').select('id').eq('id',user.id).maybeSingle(),
  sb.from('legislation_items').select('bill_code,title,summary,issue_areas,source_url,bill_status,latest_action,verified_at').eq('published',true).order('verified_at',{ascending:false,nullsFirst:false}).order('title').limit(1000),
 ]);
 const interests:string[]=Array.isArray(profile.data?.interest_areas)?profile.data.interest_areas.filter((x:unknown):x is string=>typeof x==='string'):[];
 const lobbyist=profile.data?.role==='advocate'||!!advocate.data;
 const role=profile.error?'unknown':profile.data?.role==='admin'?'admin':advocate.error?'unknown':lobbyist?'lobbyist':profile.data?.role==='citizen'?'citizen':'unknown';
 const canSavePosition=role==='citizen'||role==='admin';
 const curated:Story[]=(curatedResult.data||[]).flatMap(row=>{
  const id=congressBillPath(row.source_url||'');
  if(!validBillId(id))return [];
  return [{id,code:codeOf(id),title:row.title,source:billSource(id),...splitAction(row.latest_action),stage:row.bill_status||'Stored record',summary:row.summary||undefined,areas:Array.isArray(row.issue_areas)?row.issue_areas:[],curatedCode:row.bill_code,origin:'curated' as const}];
 });
 const currentCurated=curated.filter(s=>s.id.startsWith(congress+'/'));
 const curatedMatches=(q:string)=>currentCurated.filter(s=>!q||(s.title+' '+s.code+' '+s.action+' '+(s.summary||'')).toLowerCase().includes(q.toLowerCase()));
 const href=(v:View,page=1,batch=1,q='',extra:ReviewPanel='',bill='',type='')=>'/dashboard?'+new URLSearchParams({view:v,...(q?{q}:{}),...(type?{type}:{}),...(page>1?{page:String(page)}:{}),...(batch>1?{batch:String(batch)}:{}),...(extra?{panel:extra}:{}),...(bill?{bill}:{} )}).toString();
 let stories:Story[]=[],coverage='',unavailable=false,watchError=false,hasNext=false,watchedIds=new Set<string>(),exact=false;
 if(view==='following'){
  const result=await sb.from('legislative_watchlist').select('bill_id,title,last_seen_date,last_seen_action',{count:'exact'}).eq('user_id',user.id).order('created_at',{ascending:false}).order('bill_id').range((sourcePage-1)*12,sourcePage*12-1);
  watchError=!!result.error;hasNext=(result.count??0)>sourcePage*12;
  const saved=(result.data||[]).filter(r=>validBillId(r.bill_id));
  watchedIds=new Set(saved.map(r=>r.bill_id));
  stories=await Promise.all(saved.map(async row=>{
   const live=await latestBill(key,row.bill_id),old=curated.find(s=>s.id===row.bill_id);
   return {...(live?{...live,code:codeOf(row.bill_id)}:{id:row.bill_id,code:codeOf(row.bill_id),title:row.title,source:billSource(row.bill_id),date:row.last_seen_date||'',action:row.last_seen_action||'',stage:'Saved record'}),areas:old?.areas||[],summary:old?.summary,curatedCode:old?.curatedCode,origin:live?'official' as const:'saved' as const,changed:!!(live?.date&&live.action&&(live.date!==row.last_seen_date||live.action!==row.last_seen_action))};
  }));
  coverage=(result.count===null?'Your saved bills':result.count+' tracked bills')+' · Updates flagged until reviewed.';
  unavailable=stories.some(s=>s.origin==='saved');
 }else if(view==='committee'){
  const result=await fetchCommitteePage(key,String(sourcePage));
  stories=mergeStories(result.matches.map(s=>({id:s.id,code:s.code,title:s.title,source:s.source,date:s.actionDate,action:s.latestAction,stage:s.stage,areas:[],origin:'official'})),curated.filter(s=>result.matches.some(m=>m.id===s.id)));
  // Keep older referrals prominent rather than assuming they are resolved.
  stories.sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code));
  unavailable=result.unavailable;hasNext=result.hasNext;
  coverage='Latest-action candidates · '+result.scanned+' measures checked on source page '+sourcePage+'. Not a complete inventory of outstanding referrals.';
 }else{
  const exactId=validBillId(query)?query:exactBillId(query,congress);
  if(exactId){
   exact=true;const live=await latestBill(key,exactId);unavailable=!live;
   const old=curated.filter(s=>s.id===exactId);
   stories=mergeStories(live?[{...live,code:codeOf(live.id),areas:[],origin:'official'}]:[],old);
   coverage='Direct bill-number lookup · Congress '+exactId.split('/')[0]+'.';
  }else{
   const result=await catalog(key,congress,measureType,String(sourcePage),query);
   unavailable=!result.available;hasNext=result.hasNext;
   const official:Story[]=result.bills.map(s=>({...s,code:codeOf(s.id),stage:committeeStage(s.action)||s.stage,areas:[],origin:'official'}));
   const matches=(result.available?(view==='for-you'&&!query&&!measureType&&sourcePage===1?currentCurated:currentCurated.filter(s=>official.some(o=>o.id===s.id))):(sourcePage===1?curatedMatches(query):[])).filter(s=>!measureType||s.id.split('/')[1]===measureType);
   stories=mergeStories(official,matches);
   coverage=result.available?(result.scanned+' official measures checked on source page '+sourcePage+(query?' · Text search covers this page only.':'.')):'Published curated records only · Official source unavailable.';
  }
  stories=rankStories(stories,interests,view==='for-you');
 }
 const selected=validBillId(params.bill)?stories.findIndex(s=>s.id===params.bill):-1;
 const sliced=pageSlice(stories,selected>=0?String(selected+1):params.batch,1);
 if(view!=='following'&&sliced.items.length){
  const result=await sb.from('legislative_watchlist').select('bill_id').eq('user_id',user.id).in('bill_id',sliced.items.map(s=>s.id));
  watchError=!!result.error;watchedIds=new Set((result.data||[]).map(r=>r.bill_id));
 }
 const canPrev=!exact&&(sourcePage>1||sliced.page>1),canNext=!exact&&(sliced.page<sliced.total||(hasNext&&sourcePage<999));
 const previous=href(view,sliced.page>1?sourcePage:Math.max(1,sourcePage-1),sliced.page>1?sliced.page-1:999,query,'','',measureType);
 const next=href(view,sliced.page<sliced.total?sourcePage:sourcePage+1,sliced.page<sliced.total?sliced.page+1:1,query,'','',measureType);
 let story=sliced.items[0];
 if(story&&exact&&watchedIds.has(story.id)&&story.origin==='official'){const saved=await sb.from('legislative_watchlist').select('last_seen_date,last_seen_action').eq('bill_id',story.id).eq('user_id',user.id).maybeSingle();if(saved.data)story={...story,changed:!!(story.date&&story.action&&(story.date!==saved.data.last_seen_date||story.action!==saved.data.last_seen_action))};}
 const stanceResult=canSavePosition&&story?await sb.from('legislation_stances').select('stance').eq('user_id',user.id).eq('bill_code',positionKey(story)).maybeSingle():{data:null,error:null};
 const [liveSummary,upcoming]=await Promise.all([story?.origin==='official'?billSummary(key,story.id):Promise.resolve(null),story?.origin==='official'&&(view==='committee'||view==='following')?upcomingMeetings(key,congress):Promise.resolve(null)]);
 const relatedMeetings=upcoming?.items.filter(m=>m.bills.includes(story?.id||''))||[];
 const summary=story?briefText(liveSummary?.text||story.summary,story.title):'';
 const brief=story?briefHeading(story.title,summary):null;
 const billContent=story&&brief?<>
    <div className="briefing-meta"><span className="bill-review-number">{story.code} <span>· Congress {story.id.split('/')[0]}</span></span><span className={'briefing-stage'+(story.origin==='official'&&committeeStage(story.action)?' committee':'')}>{story.changed?'Action changed':story.origin==='saved'?'Saved · not current':story.origin==='curated'?'Stored · not live':story.stage==='See official action'?'Official record':story.stage}</span>{story.date&&<time dateTime={story.date}>{formatDate(story.date)}</time>}</div>
    <h2>{brief.headline}</h2>
    {brief.officialTitle&&<p className="bill-official-title">{brief.officialTitle}</p>}
    {brief.body&&<p className="bill-review-summary">{brief.body}</p>}
    {summary&&<p className="bill-summary-attribution">{liveSummary?'Official Congress.gov summary · '+(liveSummary.date||'date unavailable'):'Stored editorial summary · verify official text'}</p>}
    {!summary&&<p className="muted">A short summary is not available yet. Open Learn more for the official record.</p>}
    {relatedMeetings.map(m=><p key={m.chamber+'/'+m.id} className="calendar-alert"><strong>Upcoming committee meeting:</strong> {m.title} · {new Date(m.date).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'})} ET <Link href="/notifications">See alerts</Link></p>)}
    {story.origin==='official'&&calendarCandidate(story.action)&&<p className="calendar-alert">On the legislative calendar — a specific vote time is not confirmed. <Link href="/notifications">Track updates</Link></p>}
    {story.action&&<div className="bill-review-latest"><strong>{story.origin==='official'?'Latest update':story.origin==='saved'?'Last reviewed action':'Last recorded update'}</strong><p>{story.action}</p></div>}
    {!!(story.matches?.length||story.areas.length)&&<div className="briefing-story-topics">{(story.matches?.length?story.matches:story.areas).slice(0,3).map(area=><span key={area}>{area}</span>)}</div>}
 </>:null;
 const panelHref=(extra:ReviewPanel)=>href(view,sourcePage,sliced.page,query,extra,story?.id||'',measureType);
 return <div className="bill-review-workspace">
  <div className="bill-review-header">
   <div className="bill-review-header-top"><h1>Your legislative feed</h1><div className="bill-header-actions">{role==='citizen'&&<Link href="/my-congress" className="briefing-preferences" aria-label="My Congress"><Landmark size={19} aria-hidden="true"/><span>My Congress</span></Link>}<Link href="/onboarding" className="briefing-preferences" aria-label="Edit issue preferences"><Settings2 size={19} aria-hidden="true"/><span>My issues</span></Link></div></div>
   <form className="briefing-search" action="/dashboard"><input type="hidden" name="view" value="latest"/><Search size={20} aria-hidden="true"/><input name="q" aria-label="Search legislation" placeholder="Search bills or bill numbers" defaultValue={query} maxLength={120}/><button type="submit">Search</button></form>
   <nav aria-label="Feed sections" className="briefing-tabs">{tabs.map(t=><Link key={t.id} href={href(t.id)} aria-current={view===t.id?'page':undefined}>{t.label}</Link>)}</nav>
   {view==='committee'&&<div className="bill-context-link"><Link href="/legislation/meetings">Committee calendar <ArrowUpRight size={13}/></Link></div>}
   {query&&(view==='latest'||view==='for-you')&&<div className="briefing-query">Results for <strong>{query}</strong><Link href={href(view)}>Clear</Link></div>}
   {view==='for-you'&&!interests.length&&<div className="bill-context-link"><Link href="/onboarding">Choose the issues you want to follow</Link></div>}
   {measureType&&<div className="bill-context-link">Filtered by {TYPES[measureType as keyof typeof TYPES].replaceAll('-',' ')} <Link href={href(view)}>Clear filter</Link></div>}
  </div>
  {unavailable&&<p className="briefing-source-notice">{exact?'The official bill could not be verified right now.':view==='committee'?'Official committee records are unavailable right now.':view==='following'?'Some bill records could not be refreshed. Saved actions are not current status.':'Live updates are unavailable. Stored bill information is labeled below.'} <a href="https://www.congress.gov/" target="_blank" rel="noreferrer">Congress.gov <ArrowUpRight size={13}/></a></p>}
  {(watchError||curatedResult.error||stanceResult.error||role==='unknown')&&<p role="status" className="briefing-source-notice">Some account or curated data could not be loaded. Refresh to retry.</p>}
  {story?<section aria-label="Legislative story" className="bill-review-card" key={story.id}>
   <nav className="bill-review-pagination" aria-label="Bill navigation">
    {canPrev?<Link href={previous} prefetch={false} aria-label="Previous bill"><ChevronLeft size={21}/> <span>Previous bill</span></Link>:<span className="bill-nav-disabled"><ChevronLeft size={21}/> <span>Previous bill</span></span>}
    <span className="bill-review-count" role="status">{sliced.page} of {stories.length}{sourcePage>1?' · Page '+sourcePage:''}</span>
    {canNext?<Link href={next} prefetch={false} aria-label="Next bill"><span>Next bill</span> <ChevronRight size={21}/></Link>:<span className="bill-nav-disabled"><span>Next bill</span> <ChevronRight size={21}/></span>}
   </nav>
   <article className="bill-review-story">
    {canSavePosition?<FeedStoryActions key={story.id} story={story} userId={user.id} position={stanceResult.data?.stance==='SUPPORT'||stanceResult.data?.stance==='OPPOSE'?stanceResult.data.stance:null} positionsAvailable={!stanceResult.error} nextHref={canNext&&panel!=='supporters'&&panel!=='opponents'?next:null} refreshOnSave={panel==='supporters'||panel==='opponents'}>{billContent}</FeedStoryActions>:billContent}
    <div className="bill-review-actions">
     <div className="bill-quick-actions"><ShareBill id={story.id} title={story.title}/>{role==='citizen'&&(!watchError&&(watchedIds.has(story.id)||!!(story.date&&story.action)))&&<WatchButton key={'quick-'+story.id} bill={story} userId={user.id} initial={watchedIds.has(story.id)} refreshOnChange compact/>}</div>
     {role==='lobbyist'&&<section className="bill-choice-group" aria-label="Lobbyist bill tracking"><div className="bill-choice-heading"><h3>Track this bill</h3><span>Private watchlist</span></div>{!watchError&&(watchedIds.has(story.id)||!!(story.date&&story.action))?<WatchButton key={story.id} bill={story} userId={user.id} initial={watchedIds.has(story.id)} refreshOnChange compact/>:<p>Tracking is unavailable for this record.</p>}</section>}
     {role==='admin'&&<section className="bill-choice-group"><div className="bill-choice-heading"><h3>Administration</h3></div><Link className="btn" href="/admin">Open admin workspace</Link></section>}
     <BillReviewPanels story={story} userId={user.id} role={role} panel={panel} congress={congress} closeHref={panelHref('')} learnHref={panelHref('learn')} newsHref={panelHref('news')} supportersHref={panelHref('supporters')} opponentsHref={panelHref('opponents')} position={stanceResult.data?.stance==='SUPPORT'||stanceResult.data?.stance==='OPPOSE'?stanceResult.data.stance:null} saved={watchedIds.has(story.id)} watchAvailable={!watchError&&(watchedIds.has(story.id)||!!(story.date&&story.action))}/>
    </div>
   </article>
   {canNext&&panel&&<div className="bill-review-next"><Link href={next} prefetch={false}>Next bill <ArrowRight size={19}/></Link></div>}
  </section>:<section className="bill-review-card briefing-empty"><h2>{watchError&&view==='following'?'Watchlist unavailable':view==='following'?'No followed bills on this page':unavailable?'No verified bills available':'No matching bills'}</h2><p>{view==='following'?'Follow a bill to see future updates.':view==='committee'?'Browse another source page or check the official committee records.':query?'Try a different bill number or keyword.':'Try a different feed section.'}</p>{view==='following'&&<Link className="btn primary" href={href('for-you')}>Find bills</Link>}{(canPrev||canNext)&&<nav className="briefing-pagination" aria-label="Feed pagination">{canPrev?<Link href={previous}>Previous page</Link>:<span/>}<span>Source page {sourcePage}</span>{canNext?<Link href={next}>Next page</Link>:<span/>}</nav>}</section>}
  <div className="bill-review-source" role="status">{coverage}{view==='for-you'&&interests.length?' · Sorted by the issues you chose.':''}</div>
 </div>;
}
