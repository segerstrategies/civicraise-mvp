import Link from 'next/link';
import {ArrowRight,ArrowUpRight,Bookmark,CalendarDays,ChevronLeft,ChevronRight,Search,Settings2} from 'lucide-react';
import {createClient} from '@/lib/supabase-server';
import {billSource,catalog,latestBill,validBillId} from '@/lib/intelligence';
import {committeeStage,congressBillPath,currentCongress,fetchCommitteePage} from '@/lib/congress';
import {exactBillId,feedPage,mergeStories,pageSlice,rankStories,type Story} from '@/lib/briefing';
import FeedStoryActions from '@/components/FeedStoryActions';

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
 const sourcePage=feedPage(params.page),congress=currentCongress(),key=process.env.CONGRESS_API_KEY;
 const sb=await createClient(),user=(await sb?.auth.getUser())?.data.user;
 if(!sb||!user)return <section className="card"><h1>Your legislative feed</h1><p>Sign in to see your legislative feed.</p><Link className="btn primary" href="/auth?next=%2Fdashboard">Sign in</Link></section>;
 const [profile,advocate,curatedResult,stanceResult,countResult]=await Promise.all([
  sb.from('profiles').select('role,interest_areas').eq('id',user.id).maybeSingle(),
  sb.from('advocate_profiles').select('id').eq('id',user.id).maybeSingle(),
  sb.from('legislation_items').select('bill_code,title,summary,issue_areas,source_url,bill_status,latest_action,verified_at').eq('published',true).order('title').limit(100),
  sb.from('legislation_stances').select('bill_code,stance').eq('user_id',user.id),
  sb.from('legislative_watchlist').select('bill_id',{count:'exact',head:true}).eq('user_id',user.id),
 ]);
 const interests:string[]=Array.isArray(profile.data?.interest_areas)?profile.data.interest_areas.filter((x:unknown):x is string=>typeof x==='string'):[];
 const lobbyist=profile.data?.role==='advocate'||!!advocate.data;
 const canAct=!lobbyist&&!profile.error&&!advocate.error;
 const positions=new Map<string,'SUPPORT'|'OPPOSE'>((stanceResult.data||[]).map(s=>[s.bill_code.trim().toUpperCase(),s.stance as 'SUPPORT'|'OPPOSE']));
 const curated:Story[]=(curatedResult.data||[]).flatMap(row=>{
  const id=congressBillPath(row.source_url||'');
  if(!validBillId(id))return [];
  return [{id,code:codeOf(id),title:row.title,source:billSource(id),...splitAction(row.latest_action),stage:row.bill_status||'Stored record',summary:row.summary||undefined,areas:Array.isArray(row.issue_areas)?row.issue_areas:[],curatedCode:row.bill_code,origin:'curated' as const}];
 });
 const currentCurated=curated.filter(s=>s.id.startsWith(congress+'/'));
 const curatedMatches=(q:string)=>currentCurated.filter(s=>!q||(s.title+' '+s.code+' '+s.action+' '+(s.summary||'')).toLowerCase().includes(q.toLowerCase()));
 const href=(v:View,page=1,batch=1,q='')=>'/dashboard?'+new URLSearchParams({view:v,...(q?{q}:{}),...(page>1?{page:String(page)}:{}),...(batch>1?{batch:String(batch)}:{})}).toString();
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
  const exactId=exactBillId(query,congress);
  if(exactId){
   exact=true;const live=await latestBill(key,exactId);unavailable=!live;
   const old=currentCurated.filter(s=>s.id===exactId);
   stories=mergeStories(live?[{...live,code:codeOf(live.id),areas:[],origin:'official'}]:[],old);
   coverage='Direct bill-number lookup · Congress '+congress+'.';
  }else{
   const result=await catalog(key,congress,'',String(sourcePage),query);
   unavailable=!result.available;hasNext=result.hasNext;
   const official:Story[]=result.bills.map(s=>({...s,code:codeOf(s.id),stage:committeeStage(s.action)||s.stage,areas:[],origin:'official'}));
   const matches=result.available?(view==='for-you'&&!query&&sourcePage===1?currentCurated:currentCurated.filter(s=>official.some(o=>o.id===s.id))):(sourcePage===1?curatedMatches(query):[]);
   stories=mergeStories(official,matches);
   coverage=result.available?(result.scanned+' official measures checked on source page '+sourcePage+(query?' · Text search covers this page only.':'.')):'Published curated records only · Official source unavailable.';
  }
  stories=rankStories(stories,interests,view==='for-you');
 }
 const sliced=view==='following'?{items:stories,page:1,total:1}:pageSlice(stories,params.batch);
 if(view!=='following'&&sliced.items.length){
  const result=await sb.from('legislative_watchlist').select('bill_id').eq('user_id',user.id).in('bill_id',sliced.items.map(s=>s.id));
  watchError=!!result.error;watchedIds=new Set((result.data||[]).map(r=>r.bill_id));
 }
 const canPrev=!exact&&(sourcePage>1||sliced.page>1),canNext=!exact&&(sliced.page<sliced.total||hasNext)&&sourcePage<999;
 const previous=href(view,sliced.page>1?sourcePage:Math.max(1,sourcePage-1),sliced.page>1?sliced.page-1:1,query);
 const next=href(view,sliced.page<sliced.total?sourcePage:sourcePage+1,sliced.page<sliced.total?sliced.page+1:1,query);
 return <div className="briefing-workspace">
  <div className="briefing-main">
   <div className="briefing-heading"><div><h1>Your legislative feed</h1><p>Follow Congress. Find bills. Take action.</p></div><Link href="/onboarding" className="briefing-preferences" aria-label="Edit issue preferences"><Settings2 size={19} aria-hidden="true"/><span>Preferences</span></Link></div>
   <form className="briefing-search" action="/dashboard"><input type="hidden" name="view" value="latest"/><Search size={20} aria-hidden="true"/><input name="q" aria-label="Search legislation" placeholder="Search bills or enter a bill number" defaultValue={query} maxLength={120}/><button type="submit">Search</button></form>
   <nav aria-label="Feed sections" className="briefing-tabs">{tabs.map(t=><Link key={t.id} href={href(t.id)} aria-current={view===t.id?'page':undefined}>{t.label}</Link>)}</nav>
   {view==='for-you'&&<div className="briefing-topics">{interests.length?<><span>Based on your selected issues</span><div className="briefing-topic-list">{interests.map(i=><span key={i}>{i}</span>)}</div></>:<span><Link href="/onboarding">Choose your issues</Link> to personalize your feed.</span>}</div>}
   {view==='committee'&&<div className="briefing-query"> <Link href="/legislation/meetings">Committee calendar</Link> <Link href="/legislation/committee">Full committee view</Link></div>}
   {query&&(view==='latest'||view==='for-you')&&<div className="briefing-query">Results for <strong>{query}</strong><Link href={href(view)}>Clear</Link></div>}
   <div className="briefing-coverage" role="status">{coverage}{view==='for-you'&&interests.length?' · Issue tags and title matches first.':''}</div>
   {unavailable&&<p className="briefing-source-notice">{exact?'The official record could not be verified right now.':view==='committee'?'Official committee records are unavailable right now.':view==='following'?'Some records could not be refreshed. Saved actions are shown, not current status.':'Live congressional updates are unavailable. Stored records are marked below.'} <a href="https://www.congress.gov/" target="_blank" rel="noreferrer">Congress.gov <ArrowUpRight size={13}/></a></p>}
   {(watchError||curatedResult.error||stanceResult.error)&&<p role="status" className="briefing-source-notice">Some account or curated data could not be loaded. Refresh to retry.</p>}
   <section className="briefing-stream" aria-label="Legislative stories">
   {sliced.items.length?sliced.items.map(story=><article className="briefing-story" key={story.id}>
     <div className="briefing-meta"><span className="briefing-code">{story.code}</span><span className={'briefing-stage'+(story.origin==='official'&&committeeStage(story.action)?' committee':'')}>{story.changed?'Action changed':story.origin==='saved'?'Saved · not current':story.origin==='curated'?'Curated · not live':story.stage}</span>{story.date&&<time dateTime={story.date}>{formatDate(story.date)}</time>}</div>
     <h2><Link href={'/legislation/record/'+story.id}>{story.title}</Link></h2>
     {story.summary&&<p className="briefing-summary">{story.summary}</p>}
     {story.action&&<p className="briefing-action"><span>{story.origin==='official'?'Latest recorded action':story.origin==='saved'?'Last reviewed action':'Stored action'}</span>{story.action}</p>}
     {!!(story.matches?.length||story.areas.length)&&<div className="briefing-story-topics">{(story.matches?.length?story.matches:story.areas).slice(0,3).map(area=><span key={area}>{area}</span>)}</div>}
     <FeedStoryActions story={story} userId={user.id} saved={watchedIds.has(story.id)} position={story.curatedCode&&!stanceResult.error?(positions.get(story.curatedCode.trim().toUpperCase())||null):null} canAct={canAct} lobbyist={lobbyist} positionsAvailable={!stanceResult.error} watchAvailable={!watchError&&(watchedIds.has(story.id)||!!(story.date&&story.action))} refreshWatch/>
    </article>):<div className="briefing-empty"><h2>{watchError&&view==='following'?'Watchlist unavailable':view==='following'?'No followed bills on this page':unavailable?'No verified records to show':'No matching records on this page'}</h2><p>{view==='following'?'Follow bills from the feed to keep track of changes.':view==='committee'?'Browse another source page or check the official committee records.':query?'Try a bill number such as H.R. 123, a different keyword, or another source page.':'Check back for updates or browse other sections.'}</p>{view==='following'&&<Link className="btn primary" href={href('for-you')}>Find bills</Link>}</div>}
   </section>
   {(canPrev||canNext)&&<nav className="briefing-pagination" aria-label="Feed pagination">{canPrev?<Link href={previous}><ChevronLeft size={17}/> Previous</Link>:<span/>}<span>Source page {sourcePage}{sliced.total>1?' · '+sliced.page+' of '+sliced.total:''}</span>{canNext?<Link href={next}>More results <ChevronRight size={17}/></Link>:<span/>}</nav>}
  </div>
  <aside className="briefing-sidebar" aria-label="Your workspace">
   <div className="briefing-side-section"><h2>Your watchlist</h2><Link className="briefing-side-feature" href={href('following')}><Bookmark size={22}/><div><strong>{countResult.error?'View followed bills':(countResult.count??0)+' followed bills'}</strong><span>Review legislative updates</span></div><ArrowRight size={16}/></Link></div>
   <div className="briefing-side-section"><h2>{lobbyist?'Lobbyist workspace':'Your advocacy'}</h2>{lobbyist?<><Link href="/advocate/rfps">Open opportunities <ArrowRight size={15}/></Link><Link href="/advocate/dashboard">My work <ArrowRight size={15}/></Link></>:<><Link href="/campaigns">Explore campaigns <ArrowRight size={15}/></Link><Link href="/dashboard/activity">My activity <ArrowRight size={15}/></Link><Link href="/ratification">Campaign reviews <ArrowRight size={15}/></Link></>}</div>
   <div className="briefing-side-section"><h2>Congressional records</h2><Link href="/legislation/meetings"><CalendarDays size={17}/> Committee calendar <ArrowRight size={15}/></Link><Link href="/legislation/members">Members &amp; votes <ArrowRight size={15}/></Link><Link href="/legislation">Curated legislation <ArrowRight size={15}/></Link><Link href="/legislation/discover">Advanced bill search <ArrowRight size={15}/></Link></div>
   {canAct&&<p className="briefing-privacy">Positions are private. Starting a campaign opens a proposal, not a pledge or public post.</p>}
  </aside>
 </div>;
}