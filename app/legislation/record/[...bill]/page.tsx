import Link from "next/link";
import {notFound} from "next/navigation";
import {billDetails,validBillId} from "@/lib/intelligence";
import {createClient} from "@/lib/supabase-server";
import WatchButton from "@/components/WatchButton";
export default async function RecordPage({params}:{params:Promise<{bill:string[]}>}){
 const id=(await params).bill.join("/");if(!validBillId(id))notFound();
 const result=await billDetails(process.env.CONGRESS_API_KEY,id);
 if(!result)return <div className="card"><h1>Official bill record unavailable</h1><p>Try again, or inspect Congress.gov directly.</p><Link href="/legislation/discover">Return to intelligence</Link></div>;
 const {bill}=result,sb=await createClient(),user=(await sb?.auth.getUser())?.data.user;
 const watch=user?await sb!.from("legislative_watchlist").select("bill_id").eq("user_id",user.id).eq("bill_id",id).maybeSingle():null;
 return <><div className="interior-intro"><Link className="workspace-text-link" href="/legislation/discover">← All bills</Link><div className="eyebrow">{bill.code} · {result.policyArea||"Policy area not listed"}</div><h1>{bill.title}</h1><p>Introduced: {result.introduced||"Not available"}. Latest action: {bill.date} — {bill.action||"Not available"}</p><div className="actions"><a className="btn" href={bill.source} target="_blank" rel="noreferrer">Official bill text and record</a>{user&&!watch?.error&&<WatchButton bill={bill} userId={user.id} initial={!!watch?.data}/>}</div></div>
 <section className="card"><h2>Official legislative summary</h2><p className="muted">Congress.gov summary; no inferred policy effects or AI claims.</p>{result.summaries===null?<p>Summary source unavailable.</p>:!result.summaries.length?<p>No published official summary in this response.</p>:result.summaries.slice(0,1).map((s,i)=><div key={i}><p className="muted">{s.date} {s.version}</p><p style={{whiteSpace:"pre-wrap"}}>{s.text}</p></div>)}<a href={bill.source+"/summaries"}>All official summary versions</a></section>
 <section className="card"><h2>Committees & referrals</h2>{result.committees===null?<p>Committee source unavailable.</p>:!result.committees.length?<p>No committee records returned.</p>:result.committees.map((c,i)=><div key={i}><h3>{c.name}</h3>{c.activities.map((a,j)=><p key={j}>{a.date} {a.name}</p>)}</div>)}<p className="muted">Referral history is not proof that a bill remains assigned today.</p><a href={bill.source+"/committees"}>All official committees</a></section>
 <section className="card"><h2>Sponsors</h2>{result.sponsors.length?result.sponsors.map((s,i)=><p key={i}>{s.name} · {s.party} · {s.state}</p>):<p>No sponsor record returned.</p>}<h2>Recorded actions</h2>{result.actions===null?<p>Action source unavailable.</p>:!result.actions.length?<p>No actions returned.</p>:result.actions.map((a,i)=><p key={i}><strong>{a.date}</strong> {a.text}</p>)}<a href={bill.source+"/actions"}>Full action and vote references</a></section></>;
}
