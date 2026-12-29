'use client';
import Link from 'next/link';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {createClient} from '@/lib/supabase-browser';
import {validBillId} from '@/lib/intelligence';

type Placement={id:string;bill_id:string;side:string;sponsor:string;headline:string;is_active:boolean;starts_at:string;ends_at:string};
type Post={id:string;bill_id:string;side:string;body:string;hidden_at:string|null};
export default function DiscussionsAdmin(){
 const [allowed,setAllowed]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[saving,setSaving]=useState(false),[ads,setAds]=useState<Placement[]>([]),[posts,setPosts]=useState<Post[]>([]),[counts,setCounts]=useState<Record<string,number>>({});
 const load=useCallback(async()=>{
  const sb=createClient();if(!sb){setLoading(false);return;}
  const {data:user}=await sb.auth.getUser();
  if(!user.user){setLoading(false);return;}
  const admin=await sb.rpc('is_admin');
  if(admin.error||admin.data!==true){setAllowed(false);setLoading(false);return;}
  setAllowed(true);
  const [placement,reported]=await Promise.all([sb.from('bill_sponsor_placements').select('id,bill_id,side,sponsor,headline,is_active,starts_at,ends_at').order('created_at',{ascending:false}).limit(100),sb.from('bill_discussion_reports').select('post_id').order('created_at',{ascending:false}).limit(500)]);
  if(placement.error||reported.error){setMessage('Could not load the discussion administration data. The database migration may be pending.');}
  setAds(placement.data||[]);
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
  try{const sb=createClient();if(!sb)throw Error();const starts=new Date(),ends=new Date(starts.getTime()+duration*86400000);
   const r=await sb.from('bill_sponsor_placements').insert({bill_id:billId,side,sponsor,headline,body,destination_url:destination,is_active:false,starts_at:starts.toISOString(),ends_at:ends.toISOString()});if(r.error)throw r.error;form.reset();setMessage('Placement saved as a draft. Publish only after confirming sponsor identity, agreement and disclosure.');await load();
  }catch{setMessage('Could not save placement. Verify the details and database connection.');}finally{setSaving(false);}
 }
 async function update(id:string,kind:'publish'|'pause'|'hide'|'restore'){
  if(saving)return;if(kind==='publish'&&!window.confirm('Publish this paid advertisement after verifying the sponsor and agreement?'))return;setSaving(true);setMessage('');
  try{const sb=createClient();if(!sb)throw Error();const r=kind==='publish'||kind==='pause'?await sb.from('bill_sponsor_placements').update({is_active:kind==='publish'}).eq('id',id):await sb.from('bill_discussion_posts').update({hidden_at:kind==='hide'?new Date().toISOString():null}).eq('id',id);if(r.error)throw r.error;setMessage('Saved.');await load();}
  catch{setMessage('Could not save this change.');}finally{setSaving(false);}
 }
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
    <label>Placement duration (days from draft creation)<input name="duration" type="number" min={1} max={365} defaultValue={30} required/></label>
    <button type="submit" className="btn primary" disabled={saving}>Save draft placement</button>
   </form>
  </section>
  {message&&<p className="notice" role="status">{message}</p>}
  <section className="card"><h2>Sponsor placements</h2>{!ads.length?<p>No placements yet.</p>:ads.map(a=><article key={a.id} className="bill-discussion-message"><h3>{a.headline}</h3><p>{a.sponsor} · {a.bill_id} · {a.side}</p><p>{a.is_active?(new Date(a.ends_at)<=new Date()?'Expired':'Published'):'Draft or paused'} · Ends {new Date(a.ends_at).toLocaleDateString()}</p><button className="btn" disabled={saving||(!a.is_active&&new Date(a.ends_at)<=new Date())} onClick={()=>void update(a.id,a.is_active?'pause':'publish')}>{a.is_active?'Pause':'Publish paid placement'}</button></article>)}</section>
  <section className="card"><h2>Reported messages</h2>{!posts.length?<p>No reported messages.</p>:posts.map(p=><article key={p.id} className="bill-discussion-message"><p>{p.bill_id} · {p.side} · {counts[p.id]} report(s)</p><p>{p.body}</p><button className="btn" disabled={saving} onClick={()=>void update(p.id,p.hidden_at?'restore':'hide')}>{p.hidden_at?'Restore message':'Hide message'}</button></article>)}</section>
 </div>;
}
