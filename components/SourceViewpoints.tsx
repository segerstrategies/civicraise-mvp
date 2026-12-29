import {viewpoints} from '@/lib/civic-content';
export default function SourceViewpoints({id}:{id:string}){
 const items=viewpoints[id]||[];
 return <section className="source-viewpoints" aria-label="Independently sourced viewpoints"><h3>What both sides say</h3><p className="muted">Published positions from named sources, not ads or CivicRaise endorsements. Statements concern the version discussed at the time.</p><div className="source-viewpoint-grid">{(['SUPPORT','OPPOSE'] as const).map(side=><div key={side} className="source-viewpoint"><h4>{side==='SUPPORT'?'Supporters':'Opponents'}</h4>{items.filter(i=>i.side===side).length?items.filter(i=>i.side===side).map(i=><article key={i.url}><strong>{i.name}</strong><p>{i.summary}</p><a href={i.url} target="_blank" rel="noopener noreferrer">Source statement · {i.date}</a></article>):<p className="muted">No independently verified statement added for this side yet.</p>}</div>)}</div></section>;
}
