'use client';
import Link from 'next/link';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {createClient} from '@/lib/supabase-browser';
import {validBillId} from '@/lib/intelligence';

type Placement={id:string;bill_id:string;side:string;sponsor:string;headline:string;is_active:boolean;starts_at:string;ends_at:string};
type Post={id:string;bill_id:string;side:string;body:string;hidden_at:string|null};
export default function DiscussionsAdmin(){
 const [quotes,setQuotes]=useState<Record<string,number>>({}),[stats,setStats]=useState<Record<string,{impressions:number;clicks:number}>>({}),[reportError,setReportError]=useState(false);
 const [allowed,setAllowed]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[saving,setSaving]=useState(false),[ads,setAds]=useState<Placement[]>([]),[posts,setPosts]=useState<Post[]>([]),[counts,setCounts]=useState<Record<string,number>>({});
 const load=useCallback(async()=>{
  const sb=createClient();if(!sb){setLoading(false);return;}
  const {data:user}=await sb.auth.getUser();
  if(!user.user){setLoading(false);return;}
  const [admin,aal]=await Promise.all([sb.rpc('is_admin'),sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
  if(admin.error||admin.data!==true||aal.data?.currentLevel!=='aal2'){setAllowed(false);setLoading(false);return;}
  setAllowed(true);
  const [placement,reported]=await Promise.all([sb.from('bill_sponsor_placements').select('id,bill_id,side,sponsor,headline,is_active,starts_at,ends_at').order('created_at',{ascending:false}).limit(100),sb.from('bill_discussion_reports').select('post_id').order('created_at',{ascending:false}).limit(500)]);
  if(placement.error||reported.error){setMessage('Could not load the discussion administration data. The database migration may be pending.');}
  setAds(placement.data||[]);
  const [quote,metrics]=await Promise.all([sb.from('bill_sponsor_quotes').select('placement_id,price_cents').limit(1000),sb.from('bill_sponsor_daily_stats').select('placement_id,impressions,clicks').gte('day',new Date(Date.now()-29*86400000).toISOString().slice(0,10)).limit(1000)]);
  setReportError(!!(quote.error||metrics.error)||metrics.data?.length===1000);setQuotes(Object.fromEntries((quote.data||[]).map(q=>[q.placement_id,Number(q.price_cents)])));const aggregate:Record<string,{impressions:number;clicks:number}>={};for(const m of metrics.data||[]){const a=aggregate[m.placement_id]||{impressions:0,clicks:0};a.impressions+=Number(m.impressions);a.clicks+=Number(m.clicks);aggregate[m.placement_id]=a;}setStats(aggregate);
  const tally:Record<string,number>={};for(const row of reported.data||[])tally[row.post_id]=(tally[row.post_id]||0)+1;setCounts(tally);
  const ids=Object.keys(tally);
  if(ids.length){const r=await sb.from('bill_discussion_posts').select('id,bill_id,side,body,hidden_at').in('id',ids).order('created_at',{ascending:false});setPosts(r.data||[]);if(r.error)setMessage('Could not load reported messages.');}else setPosts([]);
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 async function create(e:FormEvent<HTMLFormElement>){e.preventDefault();if(saving)return;const form=e.currentTarget,values=new FormData(form);
  const billId=String(values.get('bill_id')||'').trim().toLowerCase(),side=String(values.get('side')),sponsor=String(values.get('sponsor')).trim(),headline=String(values.get('headline')).trim(),body=String(values.get('body')).trim(),destination=String(values.get('destination')).trim(),duration=Number(values.get('duration'));
  if(!validBillId(billId)||!/^https:\/\//i.test(destination)||!Number.isInteger(duration)||duration<1||duration>365){setMessage('Enter a Congress-qualified bill ID, HTTPS link and duration between 1 and 365 days.');return;}
  setSaving(true);setMessage('');
  try{const sb=createClient();if(!sb)throw Error();const starts=values.get('starts')?new Date(String(values.get('starts'))):new Date(),ends=new Date(starts.getTime()+duration*86400000);if(!Number.isFinite(starts.getTime()))throw Error();
   const r=await sb.from('bill_sponsor_placements').insert({bill_id:billId,side,sponsor,headline,body,destination_url:destination,is_active:false,starts_at:starts.toISOString(),ends_at:ends.toISOString()}).select('id').single();if(r.error)throw r.error;const price=String(values.get('price')||'').trim();if(price){const quote=await sb.from('bill_sponsor_quotes').insert({placement_id:r.data.id,price_cents:Math.round(Number(price)*100)});if(quote.error){form.reset();setMessage('Draft saved, but price quote failed. Edit its quote below.');await load();return;}}form.reset();setMessage('Placement saved as a draft. Publish only after confirming sponsor identity, agreement and disclosure.');await load();
  }catch{setMessage('Could not save placement. Verify the details and database connection.');}finally{setSaving(false);}
 }
 async function edit(e:FormEvent<HTMLFormElement>,id:string){e.preventDefault();if(saving)return;const values=new FormData(e.currentTarget);setSaving(true);setMessage('');try{const sb=createClient();if(!sb)throw Error();const price=String(values.get('price')||'').trim();if(price){const q=await sb.from('bill_sponsor_quotes').upsert({placement_id:id,price_cents:Math.round(Number(price)*100)});if(q.error)throw q.error;}const starts=String(values.get('starts')||''),ends=String(values.get('ends')||'');if(Boolean(starts)!==Boolean(ends))throw Error();if(starts&&ends){const from=new Date(starts),to=new Date(ends);if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<=from)throw Error();const p=await sb.from('bill_sponsor_placements').update({starts_at:from.toISOString(),ends_at:to.toISOString()}).eq('id',id).eq('is_active',false).select('id').single();if(p.error)throw p.error;}setMessage('Inventory saved. No payment collected.');await load();}catch{setMessage('Could not fully save inventory. Refresh to verify any partial change.');await load();}finally{setSaving(false);}}
 async function update(id:string,kind:'publish'|'pause'|'hide'|'restore'){
  if(saving)return;if(kind==='publish'&&!window.confirm('Publish this paid advertisement after verifying the sponsor and agreement?'))return;setSaving(true);setMessage('');
  try{const sb=createClient();if(!sb)throw Error();const r=kind==='publish'||kind==='pause'?await sb.from('bill_sponsor_placements').update({is_active:kind==='publish'}).eq('id',id):await sb.from('bill_discussion_posts').update({hidden_at:kind==='hide'?new Date().toISOString():null}).eq('id',id);if(r.error)throw r.error;setMessage('Saved.');await load();}
  catch{setMessage('Could not save this change.');}finally{setSaving(false);}
 }
 function exportReport(){if(reportError||!allowed)return;const cell=(v:unknown)=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,m=>"'"+m).replaceAll('"','""')+'"';const report=[['Sponsor','Bill ID','Side','Headline','Start UTC','End UTC','Proposed price USD','Views (30d UTC)','Clicks (30d UTC)','Click rate'],...ads.map(a=>{const m=stats[a.id]||{impressions:0,clicks:0};return [a.sponsor,a.bill_id,a.side,a.headline,a.starts_at,a.ends_at,quotes[a.id]===undefined?'':quotes[a.id]/100,m.impressions,m.clicks,m.impressions?(m.clicks/m.impressions*100).toFixed(2)+'%':''];})].map(row=>row.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='civicraise-sponsor-report-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(loading)return <section className="card"><h1>Bill boards &amp; sponsors</h1><p>Checking administrator access…</p></section>;
 if(!allowed)return <section className="card"><h1>Administrator access required</h1><p>Sign in with your authorized administrator account and complete any required security verification.</p><Link className="btn" href="/admin">Administration</Link></section>;
 return <div className="onboarding-form">
  <Link href="/admin">Back to administration</Link><h1>Bill boards &amp; sponsors</h1>
  <section className="card form"><h2>Create a sponsor placement</h2><p>Paid bill-specific placements appear in the matching viewpoint section for all voters. No voter profiles or private positions are used for delivery. Manage sales and sponsor verification separately; this form does not collect payments.</p>
   <form className="form" onSubmit={create}>
    <label>Bill ID (Congress/type/number)<input name="bill_id" placeholder="119/hr/123" required maxLength={40}/></label>
    <label>Viewpoint<select name="side"><option value="SUPPORT">Support</option><option value="OPPOSE">Oppose</option></select></label>
    <label>Paying organization<input name="sponsor" required minLength={2} maxLength={120}/></label>
    <label>Headline<input name="headline" required minLength={2} maxLength={160}/></label>
    <label>Advertisement text<textarea name="body" required maxLength={1000} rows={3}/></label>
    <label>Sponsor website (HTTPS)<input name="destination" type="url" required maxLength={2000}/></label>
    <label>Proposed price (USD, internal only)<input name="price" type="number" min={0} max={1000000} step="0.01" placeholder="Optional quote"/></label><label>Scheduled start (local time, optional)<input name="starts" type="datetime-local"/></label><label>Placement duration (days from scheduled start)<input name="duration" type="number" min={1} max={365} defaultValue={30} required/></label>
    <button type="submit" className="btn primary" disabled={saving}>Save draft placement</button>
   </form>
  </section>
  {message&&<p className="notice" role="status">{message}</p>}
  <section className="card"><h2>Sponsor inventory &amp; reporting</h2><button className="btn" type="button" disabled={reportError||!ads.length} onClick={exportReport}>Export aggregate CSV</button><p className="muted">30-day UTC counts of browser-reported visible views and link clicks (demo/admin excluded). Session-deduplicated, not audited unique users or billing-grade measurements. Internal quotes only; no money collected.</p>{reportError&&<p role="status">Some quote/report data is unavailable or exceeds the current reporting limit.</p>}{!ads.length?<p>No placements yet.</p>:ads.map(a=><article key={a.id} className="bill-discussion-message"><h3>{a.headline}</h3><p>{a.sponsor} · {a.bill_id} · {a.side}</p><p>{a.is_active?(new Date(a.ends_at)<=new Date()?'Expired':new Date(a.starts_at)>new Date()?'Scheduled':'Published'):'Draft or paused'} · {new Date(a.starts_at).toLocaleString()} – {new Date(a.ends_at).toLocaleString()}</p><p>Quote: {quotes[a.id]===undefined?'Not set':(quotes[a.id]/100).toLocaleString('en-US',{style:'currency',currency:'USD'})} · Views: {reportError?'—':stats[a.id]?.impressions??0} · Clicks: {reportError?'—':stats[a.id]?.clicks??0} · Click rate: {reportError||!stats[a.id]?.impressions?'—':(stats[a.id].clicks/stats[a.id].impressions*100).toFixed(1)+'%'}</p>{!a.is_active&&<details><summary>Edit draft pricing and schedule</summary><form className="form" onSubmit={e=>void edit(e,a.id)}><label>Quote (USD)<input name="price" type="number" min={0} max={1000000} step="0.01" defaultValue={quotes[a.id]===undefined?'':quotes[a.id]/100}/></label><label>New start (local time)<input name="starts" type="datetime-local"/></label><label>New end (local time)<input name="ends" type="datetime-local"/></label><small>Enter both times to change schedule. Leave both empty to keep current schedule.</small><button className="btn" type="submit" disabled={saving}>Save draft changes</button></form></details>}<button className="btn" disabled={saving||(!a.is_active&&new Date(a.ends_at)<=new Date())} onClick={()=>void update(a.id,a.is_active?'pause':'publish')}>{a.is_active?'Pause':'Publish paid placement'}</button></article>)}</section>
  <section className="card"><h2>Reported messages</h2>{!posts.length?<p>No reported messages.</p>:posts.map(p=><article key={p.id} className="bill-discussion-message"><p>{p.bill_id} · {p.side} · {counts[p.id]} report(s)</p><p>{p.body}</p><button className="btn" disabled={saving} onClick={()=>void update(p.id,p.hidden_at?'restore':'hide')}>{p.hidden_at?'Restore message':'Hide message'}</button></article>)}</section>
 </div>;
}
