'use client';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Check,ThumbsDown,ThumbsUp} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import WatchButton from '@/components/WatchButton';
import MarkBillSeen from '@/components/MarkBillSeen';
import type {Story} from '@/lib/briefing';
type Stance='SUPPORT'|'OPPOSE';
export default function FeedStoryActions({story,userId,saved,position,canAct,lobbyist,watchAvailable,positionsAvailable=true,refreshWatch=false}:{story:Story;userId:string;saved:boolean;position:Stance|null;canAct:boolean;lobbyist:boolean;watchAvailable:boolean;positionsAvailable?:boolean;refreshWatch?:boolean}){
 const [current,setCurrent]=useState(position),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const proposal='/campaigns/propose?'+new URLSearchParams({bill:story.curatedCode||story.code,title:story.title,source:story.source,issue_areas:(story.areas.length?story.areas:story.matches||[]).join('|')});
 async function choose(value:Stance){
  if(!story.curatedCode||busy||!canAct)return;setBusy(true);setMessage('');
  const next=current===value?null:value;
  try{const sb=createClient();if(!sb)throw Error();
   const bill=story.curatedCode.trim().toUpperCase();
   const result=next?await sb.from('legislation_stances').upsert({user_id:userId,bill_code:bill,stance:next,updated_at:new Date().toISOString()},{onConflict:'user_id,bill_code'}):await sb.from('legislation_stances').delete().eq('user_id',userId).eq('bill_code',bill);
   if(result.error)throw result.error;setCurrent(next);setMessage(next?'Private position saved.':'Private position removed.');
  }catch{setMessage('Could not save position. Try again.');}finally{setBusy(false);}
 }
 return <div className="feed-story-actions">
  {canAct&&positionsAvailable&&story.curatedCode&&<div className="feed-positions" aria-label="Private position"><button className={current==='SUPPORT'?'feed-action-selected':''} type="button" aria-pressed={current==='SUPPORT'} disabled={busy} onClick={()=>choose('SUPPORT')}><ThumbsUp size={15} aria-hidden="true"/>Support</button><button className={current==='OPPOSE'?'feed-action-selected':''} type="button" aria-pressed={current==='OPPOSE'} disabled={busy} onClick={()=>choose('OPPOSE')}><ThumbsDown size={15} aria-hidden="true"/>Oppose</button></div>}
  <div className="feed-story-links">{watchAvailable&&<WatchButton key={story.id} bill={story} initial={saved} userId={userId} refreshOnChange={refreshWatch} compact/>}{story.changed&&<MarkBillSeen bill={story} userId={userId}/>}
   {canAct&&<Link className="feed-start-campaign" href={proposal}>Start campaign <ArrowUpRight size={14} aria-hidden="true"/></Link>}
   {lobbyist&&<Link className="feed-start-campaign" href="/advocate/rfps">Explore opportunities <ArrowUpRight size={14} aria-hidden="true"/></Link>}
   <a href={story.source} target="_blank" rel="noreferrer" className="feed-official">Official record <ArrowUpRight size={13} aria-hidden="true"/></a>
  </div>
  {message&&<p className="feed-action-status" role="status">{current&&<Check size={14} aria-hidden="true"/>}{message}</p>}
 </div>;
}
