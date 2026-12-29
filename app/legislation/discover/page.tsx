import Link from "next/link";
import {currentCongress} from "@/lib/congress";
import {catalog,TYPES} from "@/lib/intelligence";
import {createClient} from "@/lib/supabase-server";
import WatchButton from "@/components/WatchButton";

export default async function Discover({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams, congress=currentCongress(), result=await catalog(process.env.CONGRESS_API_KEY,congress,params.type,params.page,params.q);
 const sb=await createClient(); const user=(await sb?.auth.getUser())?.data.user;
 const watched=user?await sb!.from("legislative_watchlist").select("bill_id").eq("user_id",user.id):null;
 const ids=new Set((watched?.data??[]).map(x=>x.bill_id));
 const href=(p:number)=>"/legislation/discover?"+new URLSearchParams({page:String(p),type:result.type,q:result.query});
 return <><div className="interior-intro"><h1>Congressional intelligence</h1><p className="muted">Official records for Congress {congress}. Filter by type or search within the current source page.</p></div>
 <form action="/legislation/discover" className="card form legislation-filter-bar"><label>Measure type<select name="type" defaultValue={result.type}><option value="">All bills and resolutions</option>{Object.entries(TYPES).map(([code,label])=><option key={code} value={code}>{label.replaceAll("-"," ")}</option>)}</select></label><label>Search this page<input name="q" defaultValue={result.query} maxLength={120} placeholder="Bill number, title or latest action"/></label><button className="btn primary">Search</button></form>
 <p className="muted" role="status">{result.available?result.bills.length+" matches from "+result.scanned+" records on page "+result.page:"Official source unavailable. No absence of legislation can be inferred."}</p>
 <div className="bill-list">{result.bills.map(b=><article className="card bill-row" key={b.id}><div className="eyebrow">{b.code} · {b.date||"Date unavailable"}</div><h2><Link href={"/legislation/record/"+b.id}>{b.title}</Link></h2><p className="bill-latest">{b.action||"Latest action unavailable."}</p><p className="bill-stage">{b.stage}</p><div className="actions"><a className="workspace-text-link" href={b.source} target="_blank" rel="noreferrer">Official record</a>{user&&!watched?.error&&<WatchButton bill={b} initial={ids.has(b.id)} userId={user.id}/>}</div></article>)}</div>
 {watched?.error&&<p className="notice">Watchlists are temporarily unavailable.</p>}<div className="actions">{result.page>1&&<Link className="btn" href={href(result.page-1)}>Previous</Link>}{result.hasNext&&result.page<999&&<Link className="btn" href={href(result.page+1)}>Next source page</Link>}</div></>;
}
