'use client';
import {useState} from 'react';
import {Check,Minus,ThumbsDown,ThumbsUp} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {positionKey,type Story} from '@/lib/briefing';
type Stance='SUPPORT'|'OPPOSE';
export default function FeedStoryActions({story,userId,position,positionsAvailable=true}:{story:Story;userId:string;position:Stance|null;positionsAvailable?:boolean}){
 const [current,setCurrent]=useState(position),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function choose(value:Stance|null){
  if(busy||!positionsAvailable)return;
  setBusy(true);setMessage('');
  try{
   const sb=createClient();if(!sb)throw Error();
   const bill=positionKey(story);
   const result=value?await sb.from('legislation_stances').upsert({user_id:userId,bill_code:bill,stance:value,updated_at:new Date().toISOString()},{onConflict:'user_id,bill_code'}).select('stance').single():await sb.from('legislation_stances').delete().eq('user_id',userId).eq('bill_code',bill);
   if(result.error)throw result.error;
   setCurrent(value);setMessage(value?'Private position saved.':'No opinion selected. Your previous position was cleared.');
  }catch{setMessage('Could not save position. Try again.');}finally{setBusy(false);}
 }
 return <section className="bill-choice-group" aria-label="Your private position">
  <div className="bill-choice-heading"><h3>Your position</h3><span>Private</span></div>
  <div className="bill-position-buttons" role="group" aria-label="Choose your position">
   <button className="bill-choice-support" type="button" aria-pressed={current==='SUPPORT'} disabled={busy||!positionsAvailable} onClick={()=>choose('SUPPORT')}><ThumbsUp size={22} aria-hidden="true"/><strong>Support</strong></button>
   <button className="bill-choice-oppose" type="button" aria-pressed={current==='OPPOSE'} disabled={busy||!positionsAvailable} onClick={()=>choose('OPPOSE')}><ThumbsDown size={22} aria-hidden="true"/><strong>Oppose</strong></button>
   <button className="bill-choice-neutral" type="button" aria-pressed={current===null} disabled={busy||!positionsAvailable} onClick={()=>choose(null)}><Minus size={23} aria-hidden="true"/><strong>No opinion</strong></button>
  </div>
  {message&&<p className="bill-choice-feedback" role="status">{!message.startsWith('Could not')&&<Check size={15} aria-hidden="true"/>}{message}</p>}
  {!positionsAvailable&&<p role="status">Positions are unavailable. Refresh to retry.</p>}
 </section>;
}
