import Link from 'next/link';
import {notFound} from 'next/navigation';
import {billDetails,billSource,validBillId} from '@/lib/intelligence';
import {briefText,briefHeading} from '@/lib/civic-content';
import ShareBill from '@/components/ShareBill';
import SourceViewpoints from '@/components/SourceViewpoints';
export default async function BillPreview({params}:{params:Promise<{congress:string;type:string;number:string}>}){
 const p=await params,id=p.congress+'/'+p.type+'/'+p.number;if(!validBillId(id))notFound();
 const detail=await billDetails(process.env.CONGRESS_API_KEY,id),source=billSource(id),next='/dashboard?'+new URLSearchParams({view:'latest',q:id}).toString();
 const brief=detail?briefHeading(detail.bill.title,briefText(detail.summaries?.[0]?.text,detail.bill.title)):null;
 return <div className="public-bill-preview"><header className="public-preview-top"><Link href="/auth" className="brand">CivicRaise</Link><Link className="btn primary" href={'/auth?'+new URLSearchParams({next}).toString()}>Join or sign in</Link></header><article className="card public-preview-card"><p className="muted">{detail?.bill.code||id} · Congress {p.congress} · Public bill preview</p>{brief&&detail?<><h1>{brief.headline}</h1>{brief.officialTitle&&<p className="bill-official-title">{brief.officialTitle}</p>}{brief.body&&<p className="bill-review-summary">{brief.body}</p>}{detail.summaries?.length?<p className="muted">Official Congress.gov summary · {detail.summaries[0].date||'date unavailable'}</p>:<p className="muted">No official summary available yet.</p>}<h2>Latest recorded action</h2><p>{detail.bill.date} · {detail.bill.action||'No action returned.'}</p><SourceViewpoints id={id}/></>:<><h1>Official bill record unavailable</h1><p>We could not verify this bill right now. Check the source directly.</p></>}<div className="actions"><a className="btn" href={source} target="_blank" rel="noopener noreferrer">Official bill record</a><ShareBill id={id} title={detail?.bill.title||'CivicRaise bill preview'}/></div><div className="public-preview-signup"><h2>Keep track of legislation</h2><p>Join CivicRaise to record a private position, follow updates and participate in the community. All campaign pledges are simulated.</p><Link className="btn primary" href={'/auth?'+new URLSearchParams({next}).toString()}>Join or sign in</Link></div></article></div>;
}
