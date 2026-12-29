import Link from "next/link";
import {createClient} from "@/lib/supabase-server";
import FeedbackTriage from "@/components/FeedbackTriage";
export default async function Insights(){
 const sb=await createClient(),user=(await sb?.auth.getUser())?.data.user;
 if(!sb||!user)return <p>Administrator sign-in required.</p>;
 const profile=await sb.from("profiles").select("role").eq("id",user.id).maybeSingle();
 const {data:aal}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
 if(profile.data?.role!=="admin"||aal?.currentLevel!=="aal2")return <div className="card"><h1>Administrator verification required</h1><p>Complete two-factor verification before viewing beta insights.</p><Link href="/auth/security">Security settings</Link></div>;
 const since=new Date(Date.now()-7*86400000).toISOString();
 const [demo,profiles,notes,feedback,journeys,campaigns,bids,engagement]=await Promise.all([
  sb.from("demo_personas").select("user_id,affiliation,profiles(full_name)"),
  sb.from("profiles").select("id,created_at,onboarding_completed_at,role",{count:"exact"}).order("created_at",{ascending:false}).limit(1000),
  sb.from("demo_daily_notes").select("user_id,run_day,cohort,actions,outcome,note").order("run_day",{ascending:false}).limit(100),
  sb.from("beta_feedback").select("id,user_id,category,area,note,status,created_at").order("created_at",{ascending:false}).limit(100),
  sb.from("audit_events").select("actor_id,event_type,created_at").gte("created_at",since).order("created_at",{ascending:false}).limit(1000),
  sb.from("campaigns").select("slug,title,status",{count:"exact"}).limit(1000),
  sb.from("bids").select("advocate_id,status",{count:"exact"}).limit(1000),sb.rpc("beta_engagement_summary")
 ]);
 const demoIds=new Set((demo.data??[]).map(x=>x.user_id)),complete=!demo.error&&!profiles.error&&profiles.count===profiles.data?.length;
 const human=(profiles.data??[]).filter(x=>!demoIds.has(x.id));
 const recent=(human??[]).filter(x=>x.created_at>=since),onboarded=recent.filter(x=>x.onboarding_completed_at);
 const auditRetrieved=journeys.data??[],humanActors=new Set(auditRetrieved.filter(x=>x.actor_id&&!demoIds.has(x.actor_id)).map(x=>x.actor_id));
 const knownNames=new Map((demo.data??[]).map(x=>[x.user_id,(Array.isArray(x.profiles)?x.profiles[0]:x.profiles)?.full_name??"Demo persona"]));
 const cohort=(id:string)=>demo.error?"Cohort unavailable":demoIds.has(id)?"Synthetic tester":"Non-demo account";
 return <><div className="interior-intro"><Link href="/admin">Operations console</Link><h1>Executive beta dashboard</h1><p className="muted">Synthetic activity is separated from non-demo accounts. Non-demo does not establish that an account is human. Counts come from stored records, not traffic estimates.</p></div>
 <div className="grid"><div className="card"><h2>Non-demo accounts</h2><div className="metric">{complete?human.length:"Unavailable"}</div></div><div className="card"><h2>New in 7 days</h2><div className="metric">{complete?recent.length:"Unavailable"}</div></div><div className="card"><h2>New accounts onboarded</h2><div className="metric">{complete?(recent.length?Math.round(100*onboarded.length/recent.length)+"%":"No new accounts"):"Unavailable"}</div></div><div className="card"><h2>Non-demo audit actors · 7 days</h2><div className="metric">{journeys.error||demo.error?"Unavailable":humanActors.size}</div><p className="muted">Audit-visible only; not DAU/WAU. Up to 1,000 rows.</p></div><div className="card"><h2>Non-demo-labeled campaigns</h2><div className="metric">{campaigns.error||campaigns.count!==campaigns.data?.length?"Unavailable":campaigns.data?.filter(x=>!x.slug.startsWith("demo-simulation-")&&!x.title.startsWith("DEMO — ")).length}</div></div><div className="card"><h2>Non-demo bids</h2><div className="metric">{bids.error||demo.error||bids.count!==bids.data?.length?"Unavailable":bids.data?.filter(x=>!demoIds.has(x.advocate_id)).length}</div></div></div>
 <section className="card"><h2>Voter engagement · last 7 UTC days</h2><p className="muted">Counters from authenticated non-demo constituent sessions since activation. Reviews are actions, not distinct bills; returning means activity on two or more days. No stance or bill ID is collected.</p>{engagement.error?<p>Engagement metrics unavailable.</p>:<div className="grid">{[['Active accounts','active_accounts'],['Returning accounts','returning_accounts'],['Feed opens','feed_opens'],['Bill review actions','bill_reviews'],['Campaign opens','campaign_opens'],['New follow actions','campaign_follows']].map(([label,key])=><div key={key} className="card"><h3>{label}</h3><div className="metric">{Number(engagement.data?.[key]??0).toLocaleString()}</div></div>)}</div>}</section>
 <section className="card"><h2>Fictional constituent testing · 9</h2>{notes.error?<p>Daily notes unavailable.</p>:!notes.data?.some(n=>n.cohort==="constituents")?<p>No stored constituent reports yet.</p>:notes.data.filter(n=>n.cohort==="constituents").map(n=><article key={n.user_id+n.run_day}><h3>{knownNames.get(n.user_id)??"Demo constituent"} · {n.run_day}</h3><p>{n.outcome}: {n.note}</p><p className="muted">{Object.entries(n.actions??{}).map(([k,v])=>k+": "+v).join(" · ")||"No recorded mutations"}</p></article>)}</section>
 <section className="card"><h2>Fictional lobbyist testing · 1</h2>{notes.error?<p>Daily notes unavailable.</p>:!notes.data?.some(n=>n.cohort==="lobbyist")?<p>No stored lobbyist report yet.</p>:notes.data.filter(n=>n.cohort==="lobbyist").map(n=><article key={n.user_id+n.run_day}><h3>{knownNames.get(n.user_id)??"Demo lobbyist"} · {n.run_day}</h3><p>{n.outcome}: {n.note}</p><p className="muted">{Object.entries(n.actions??{}).map(([k,v])=>k+": "+v).join(" · ")||"No recorded mutations"}</p></article>)}</section>
 <section className="card"><h2>Beta feedback queue</h2>{feedback.error?<p>Feedback unavailable.</p>:!feedback.data?.length?<p>No feedback yet.</p>:feedback.data.map(n=><article key={n.id} style={{borderTop:"1px solid var(--line)",padding:"16px 0"}}><h3>{n.category} · {n.area}</h3><p className="muted">{cohort(n.user_id)} · {n.created_at.slice(0,10)}</p><p style={{whiteSpace:"pre-wrap"}}>{n.note}</p><FeedbackTriage id={n.id} status={n.status}/></article>)}</section></>;
}
