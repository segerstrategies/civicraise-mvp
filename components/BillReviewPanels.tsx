import Link from 'next/link';
import {ArrowUpRight,BookOpen,ExternalLink,Newspaper} from 'lucide-react';
import {billDetails} from '@/lib/intelligence';
import {billNews,newsSearchUrl} from '@/lib/bill-news';
import type {Story} from '@/lib/briefing';
import WatchButton from '@/components/WatchButton';
import MarkBillSeen from '@/components/MarkBillSeen';
export type ReviewPanel='learn'|'news'|'';
const date=(v:string)=>v||'Date unavailable';
export default async function BillReviewPanels({story,userId,panel,learnHref,newsHref,closeHref,congress,role,saved,watchAvailable}:{story:Story;userId:string;panel:ReviewPanel;learnHref:string;newsHref:string;closeHref:string;congress:number;role:'citizen'|'lobbyist'|'admin'|'unknown';saved:boolean;watchAvailable:boolean}){
 const detail=panel==='learn'?await billDetails(process.env.CONGRESS_API_KEY,story.id):null;
 // Isolated QA exercises the panel and fallback without sending live external requests.
 const news=panel==='news'?(process.env.CIVICRAISE_LOCAL_QA==='1'?{available:false,articles:[]}:await billNews(story,congress)):null;
 const proposal='/campaigns/propose?'+new URLSearchParams({bill:story.curatedCode||story.code,title:story.title,source:story.source,issue_areas:(story.areas.length?story.areas:story.matches||[]).join('|')});
 return <div className="bill-review-panels">
  <div className="bill-panel-links">
   <Link className={'bill-panel-link'+(panel==='learn'?' active':'')} href={panel==='learn'?closeHref:learnHref} prefetch={false} scroll={false} aria-expanded={panel==='learn'} aria-controls="bill-extra-panel"><BookOpen size={24} aria-hidden="true"/><span><strong>Learn more</strong><small>Summary, sponsors, committees and actions</small></span><ArrowUpRight size={20} aria-hidden="true"/></Link>
   <Link className={'bill-panel-link'+(panel==='news'?' active':'')} href={panel==='news'?closeHref:newsHref} prefetch={false} scroll={false} aria-expanded={panel==='news'} aria-controls="bill-extra-panel"><Newspaper size={24} aria-hidden="true"/><span><strong>What the news is saying</strong><small>Related headlines and reporting</small></span><ArrowUpRight size={20} aria-hidden="true"/></Link>
  </div>
  {panel==='learn'&&<section className="bill-extra-panel" id="bill-extra-panel" aria-label="Bill details">
   <div className="bill-panel-title"><h3>Learn more</h3><Link href={closeHref} scroll={false}>Close</Link></div>
   {detail?<><dl className="bill-detail-facts"><div><dt>Introduced</dt><dd>{date(detail.introduced)}</dd></div><div><dt>Policy area</dt><dd>{detail.policyArea||'Not listed'}</dd></div></dl>
    <h4>Official summary</h4>{detail.summaries===null?<p>Official summaries could not be loaded.</p>:detail.summaries.length?<><p className="bill-summary-version">{detail.summaries[0].version} · {date(detail.summaries[0].date)}</p><p className="bill-long-summary">{detail.summaries[0].text}</p></>:<p>No official summary is available yet.</p>}
    <h4>Sponsors</h4>{detail.sponsors.length?<ul>{detail.sponsors.map((s,i)=><li key={s.id||i}>{s.name}{s.state?' · '+s.state:''}{s.party?' · '+s.party:''}</li>)}</ul>:<p>No sponsors listed in this record.</p>}
    <h4>Committees</h4>{detail.committees===null?<p>Committee records could not be loaded.</p>:detail.committees.length?<ul>{detail.committees.map((c,i)=><li key={i}>{c.name}{c.activities.length>0&&<small> — {c.activities.map(a=>a.name+(a.date?' ('+a.date+')':'')).join('; ')}</small>}</li>)}</ul>:<p>No committee records returned.</p>}
    <h4>Recent recorded actions</h4>{detail.actions===null?<p>Action history could not be loaded.</p>:detail.actions.length?<ol>{detail.actions.slice(0,5).map((a,i)=><li key={i}><strong>{date(a.date)}</strong> · {a.text}</li>)}</ol>:<p>No actions returned.</p>}
   </>:<p className="bill-fallback">Official details are unavailable right now. {story.summary?'The stored summary is shown above; it may not reflect the latest version.':'Check the official record for details.'}</p>}
   <div className="bill-secondary-actions">
    <a href={story.source} target="_blank" rel="noreferrer">Official Congress.gov record <ExternalLink size={14}/></a>
    {watchAvailable&&role!=='lobbyist'&&<WatchButton bill={story} userId={userId} initial={saved} compact refreshOnChange/>}
    {story.changed&&<MarkBillSeen bill={story} userId={userId}/>}
    {role==='citizen'&&<Link href={proposal} className="btn">Start a campaign</Link>}
    {role==='lobbyist'&&<Link href="/advocate/rfps" className="btn">Explore opportunities</Link>}
    {role==='admin'&&<Link href="/admin" className="btn">Administration</Link>}
   </div>
  </section>}
  {panel==='news'&&<section className="bill-extra-panel" id="bill-extra-panel" aria-label="Related news">
   <div className="bill-panel-title"><h3>What the news is saying</h3><Link href={closeHref} scroll={false}>Close</Link></div>
   <p className="bill-news-note">Coverage discovered by GDELT from the past three months. Headlines link to original publishers. Matches may mention similarly numbered bills; verify the Congress and measure in the article.</p>
   {!news?.available?<p className="bill-fallback" role="status">The news feed is temporarily unavailable. Use the news search below to look for current coverage.</p>:!news.articles.length?<p role="status">No matching headlines were returned for this bill. This does not mean it has received no coverage.</p>:<div className="bill-news-list">{news.articles.map(a=><article key={a.url} className="bill-news-item"><p>{a.publisher}{a.indexedDate?' · Indexed '+a.indexedDate:''}</p><a href={a.url} target="_blank" rel="noreferrer">{a.title} <ExternalLink size={14} aria-hidden="true"/></a></article>)}</div>}
   <a className="bill-search-news" href={newsSearchUrl(story,congress)} target="_blank" rel="noreferrer">Search more news <ExternalLink size={15} aria-hidden="true"/></a>
  </section>}
 </div>;
}
