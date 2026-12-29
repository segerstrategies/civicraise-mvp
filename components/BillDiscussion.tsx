'use client';
import Link from 'next/link';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {Flag,MessageCircle,Trash2} from 'lucide-react';
import SponsorPlacement from '@/components/SponsorPlacement';
import {createClient} from '@/lib/supabase-browser';

type Side='SUPPORT'|'OPPOSE';
type Post={id:string;author_id:string;body:string;created_at:string;hidden_at:string|null;reply_to:string|null};
type Placement={id:string;sponsor:string;headline:string;body:string;destination_url:string};
export default function BillDiscussion({billId,side,userId,position,closeHref,readOnly=false}:{billId:string;side:Side;userId:string;position:Side|null;closeHref:string;readOnly?:boolean}){
 const title=side==='SUPPORT'?'What supporters are saying':'What opponents are saying';
 const [posts,setPosts]=useState<Post[]>([]),[ads,setAds]=useState<Placement[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[adError,setAdError]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[body,setBody]=useState(''),[limit,setLimit]=useState(30),[replyTo,setReplyTo]=useState<Post|null>(null);
 const reload=useCallback(async()=>{
  const sb=createClient();if(!sb){setLoading(false);setError(true);return;}
  const now=new Date().toISOString();
  const [p,a]=await Promise.all([
   sb.from('bill_discussion_posts').select('id,author_id,body,created_at,hidden_at,reply_to').eq('bill_id',billId).eq('side',side).is('hidden_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(limit),
   sb.from('bill_sponsor_placements').select('id,sponsor,headline,body,destination_url').eq('bill_id',billId).eq('side',side).eq('is_active',true).lte('starts_at',now).gt('ends_at',now).order('starts_at',{ascending:false})
  ]);
  setError(!!p.error);setAdError(!!a.error);setPosts(p.data||[]);setAds(a.data||[]);setLoading(false);
 },[billId,side,limit]);
 useEffect(()=>{void reload();},[reload]);
 async function post(e:FormEvent){e.preventDefault();if(readOnly||busy||position!==side||!body.trim())return;setBusy(true);setNotice('');
  try{const sb=createClient();if(!sb)throw Error();const r=await sb.from('bill_discussion_posts').insert({bill_id:billId,side,author_id:userId,body:body.trim(),reply_to:replyTo?.id??null});if(r.error)throw r.error;setBody('');setReplyTo(null);setNotice('Your message was posted.');await reload();}
  catch{setNotice('Could not post. Check that your position is saved and try again.');}finally{setBusy(false);}
 }
 async function act(id:string,type:'report'|'delete'){if(readOnly||busy)return;if(type==='delete'&&!window.confirm('Delete your message from this board?'))return;setBusy(true);setNotice('');
  try{const sb=createClient();if(!sb)throw Error();const r=type==='delete'?await sb.from('bill_discussion_posts').delete().eq('id',id).eq('author_id',userId):await sb.from('bill_discussion_reports').insert({post_id:id,reporter_id:userId});if(r.error&&!(type==='report'&&r.error.code==='23505'))throw r.error;setNotice(type==='delete'?'Message deleted.':'Report sent for moderator review.');if(type==='delete')await reload();}
  catch{setNotice('Could not complete the request. Try again.');}finally{setBusy(false);}
 }
 return <section className="bill-extra-panel bill-discussion" id="bill-extra-panel" aria-label={title}>
  <div className="bill-panel-title"><h3>{title}</h3><Link href={closeHref} scroll={false}>Close</Link></div>
  <section className="bill-sponsor-area" aria-label="Sponsored placements"><h4>Sponsored placements</h4>
  {ads.map(ad=><SponsorPlacement key={ad.id} ad={ad} track={!readOnly}/>)}
  {adError&&!loading?<p className="muted" role="status">Sponsored placements could not be loaded.</p>:!loading&&!ads.length?<p className="muted">No sponsored placements for this side yet.</p>:null}
  {readOnly&&<Link className="btn" href="/admin/discussions">Manage sponsor placements</Link>}
  </section>
  <div className="bill-discussion-heading"><MessageCircle size={19}/><h4>Community messages</h4><button type="button" className="btn" onClick={()=>void reload()} disabled={busy||loading}>Refresh</button></div>
  {readOnly?<p className="bill-discussion-note">Administrator preview. Community posting is reserved for voter accounts; your private position is still available above.</p>:position===side&&!error?<form className="bill-discussion-compose" onSubmit={post}>
   {replyTo&&<p>Replying to: {replyTo.body.slice(0,100)} <button type="button" className="btn" onClick={()=>setReplyTo(null)}>Cancel reply</button></p>}<label htmlFor="discussion-message">Share your perspective</label><textarea id="discussion-message" required maxLength={2000} rows={3} value={body} onChange={e=>setBody(e.target.value)} placeholder="What do you think about this bill?"/>
   <small>Only posting shares your position with other voters. Do not include private information. Keep it respectful.</small><button className="btn primary" type="submit" disabled={busy||!body.trim()}>Post message</button>
  </form>:!error&&<p className="bill-discussion-note">Everyone can read both sides. To post here, select {side==='SUPPORT'?'Support':'Oppose'} above. Your saved position stays private unless you choose to post.</p>}
  {notice&&<p role="status">{notice}</p>}
  {loading?<p role="status">Loading community messages…</p>:error?<p role="status">Discussion is unavailable right now. Refresh to try again.</p>:posts.length===0?<p className="bill-discussion-empty">No community messages yet.</p>:<div className="bill-discussion-list">{posts.map(p=><article className="bill-discussion-message" key={p.id}>
   <header><strong>{p.author_id===userId?'You':'CivicRaise member'}</strong><time dateTime={p.created_at}>{new Date(p.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</time></header>{p.reply_to&&<small>Reply to a community message</small>}<p>{p.body}</p>{!readOnly&&position===side&&p.author_id!==userId&&<button type="button" className="bill-discussion-action" onClick={()=>{setReplyTo(p);document.getElementById('discussion-message')?.focus();}}>Reply</button>}
   {!readOnly&&<button className="bill-discussion-action" type="button" disabled={busy} onClick={()=>void act(p.id,p.author_id===userId?'delete':'report')}>{p.author_id===userId?<><Trash2 size={15}/> Delete message</>:<><Flag size={15}/> Report message</>}</button>}
  </article>)}</div>}
  {!error&&posts.length===limit&&<button className="btn" type="button" onClick={()=>setLimit(n=>n+30)}>Load more messages</button>}
 </section>;
}
