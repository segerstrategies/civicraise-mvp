import Link from 'next/link';
import {createClient} from '@/lib/supabase-server';
import {latestBill,validBillId} from '@/lib/intelligence';
type Notice={id:string;title:string;detail:string;href:string;date:string};
const link=(id:string,panel:string)=>'/dashboard?'+new URLSearchParams({view:'latest',q:id,panel}).toString();
export default async function Notifications(){
 const sb=await createClient(),user=(await sb?.auth.getUser())?.data.user;
 if(!sb||!user)return <section className="card"><h1>Notifications</h1><Link href="/auth?next=%2Fnotifications">Sign in</Link></section>;
 const [profile,advocate,watch]=await Promise.all([sb.from('profiles').select('role').eq('id',user.id).maybeSingle(),sb.from('advocate_profiles').select('id').eq('id',user.id).maybeSingle(),sb.from('legislative_watchlist').select('bill_id,title,last_seen_date,last_seen_action',{count:'exact'}).eq('user_id',user.id).order('created_at',{ascending:false}).limit(20)]);
 const voter=!profile.error&&!advocate.error&&profile.data?.role==='citizen'&&!advocate.data;
 const billResults=await Promise.all((watch.data??[]).filter(w=>validBillId(w.bill_id)).map(async w=>({w,live:await latestBill(process.env.CONGRESS_API_KEY,w.bill_id)})));
 const bills:Notice[]=billResults.flatMap(({w,live})=>live?.date&&live.action&&(live.date!==w.last_seen_date||live.action!==w.last_seen_action)?[{id:w.bill_id,title:live.title,detail:live.action,href:link(w.bill_id,'learn'),date:live.date}]:[]);
 let updates:Notice[]=[],replies:Notice[]=[];let campaignError=false,replyError=false;
 if(voter){
  const [follows,reads,own]=await Promise.all([sb.from('campaign_follows').select('campaign_id,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100),sb.from('campaign_update_reads').select('campaign_id,last_read_at').eq('user_id',user.id).limit(1000),sb.from('bill_discussion_posts').select('id').eq('author_id',user.id).is('hidden_at',null).order('created_at',{ascending:false}).limit(100)]);
  campaignError=!!(follows.error||reads.error);replyError=!!own.error;
  const ids=(follows.data??[]).map(f=>f.campaign_id);
  if(ids.length&&!campaignError){
   const [entries,campaigns]=await Promise.all([sb.from('campaign_updates').select('id,campaign_id,title,update_type,published_at').in('campaign_id',ids).lte('published_at',new Date().toISOString()).order('published_at',{ascending:false}).limit(100),sb.from('campaigns').select('id,title,slug').in('id',ids)]);
   campaignError=!!(entries.error||campaigns.error);
   updates=(entries.data??[]).flatMap(u=>{const f=follows.data?.find(x=>x.campaign_id===u.campaign_id),r=reads.data?.find(x=>x.campaign_id===u.campaign_id),c=campaigns.data?.find(x=>x.id===u.campaign_id);if(!f||!c||!u.published_at||u.published_at<=(r?.last_read_at||f.created_at))return [];return [{id:u.id,title:u.title,detail:c.title+' · '+u.update_type,href:'/campaigns/'+(c.slug||c.id)+'/updates',date:u.published_at}];});
  }
  if(own.data?.length){
   const result=await sb.from('bill_discussion_posts').select('id,bill_id,side,created_at').in('reply_to',own.data.map(p=>p.id)).neq('author_id',user.id).is('hidden_at',null).gte('created_at',new Date(Date.now()-30*86400000).toISOString()).order('created_at',{ascending:false}).limit(50);
   replyError=!!result.error;replies=(result.data??[]).filter(p=>validBillId(p.bill_id)).map(p=>({id:p.id,title:'A member replied to your message',detail:'Bill '+p.bill_id+' · '+(p.side==='SUPPORT'?'Supporters':'Opponents'),href:link(p.bill_id,p.side==='SUPPORT'?'supporters':'opponents'),date:p.created_at}));
  }
 }
 const list=(items:Notice[],empty:string,error=false)=><>{error?<p role="status">Some notifications could not be checked. Refresh to retry.</p>:null}{!items.length&&!error?<p className="muted">{empty}</p>:items.sort((a,b)=>b.date.localeCompare(a.date)).map(n=><article className="bill-discussion-message" key={n.id}><time dateTime={n.date}>{n.date.slice(0,10)}</time><h3><Link href={n.href}>{n.title}</Link></h3><p>{n.detail}</p><Link href={n.href}>Open update</Link></article>)}</>;
 return <div className="onboarding-form"><div className="interior-intro"><Link href="/dashboard">Back to feed</Link><h1>Notifications</h1><p className="muted">Your private inbox. Updates appear here when you open the app; no email or push notifications are sent.</p></div>
 <section className="card"><h2>Followed bills</h2>{list(bills,'No new verified actions on recently followed bills.',!!watch.error||billResults.some(x=>!x.live))}<p className="muted">Checks up to 20 most recently followed bills. Open and mark the action reviewed to clear it. <Link href="/dashboard?view=following">All followed bills</Link></p></section>
 {voter&&<><section className="card"><h2>Campaign updates &amp; milestones</h2>{list(updates,'No new updates on campaigns you follow.',campaignError)}<p className="muted">Latest 100 updates for up to 100 recently followed campaigns.</p></section><section className="card"><h2>Discussion replies</h2>{list(replies,'No new replies in the last 30 days.',replyError)}<p className="muted">Recent replies to your latest 100 visible messages; this list is not an unread count.</p></section></>}
 </div>;
}
