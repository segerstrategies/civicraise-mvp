'use client';
import {useEffect,useRef,useState,useTransition,type PointerEvent,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft,ArrowRight,Check,Minus,ThumbsDown,ThumbsUp} from 'lucide-react';
import {recordBetaActivity} from '@/lib/beta-activity';
import {createClient} from '@/lib/supabase-browser';
import {positionKey,type Story} from '@/lib/briefing';
import {classifyAxis,resolveSwipe,swipeOffset,type SwipeAxis,type SwipePosition} from '@/lib/swipe';

type Stance=SwipePosition;
type Gesture={id:number;x:number;y:number;width:number;axis:SwipeAxis;dx:number;dy:number};

export default function FeedStoryActions({story,userId,position,positionsAvailable=true,nextHref,refreshOnSave=false,children}:{story:Story;userId:string;position:Stance|null;positionsAvailable?:boolean;nextHref:string|null;refreshOnSave?:boolean;children:ReactNode}){
 const router=useRouter();
 const [current,setCurrent]=useState(position),[neutralChosen,setNeutralChosen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [pending,startTransition]=useTransition();
 const [offset,setOffset]=useState(0),[dragging,setDragging]=useState(false),[committing,setCommitting]=useState<Stance|null>(null);
 const gesture=useRef<Gesture|null>(null),saving=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const disabled=busy||pending||!positionsAvailable;
 const direction=committing||(offset>12?'SUPPORT':offset<-12?'OPPOSE':null);
 async function choose(value:Stance|null){
  if(saving.current||pending||!positionsAvailable)return;
  saving.current=true;setBusy(true);setMessage('');setCommitting(value);
  try{
   const sb=createClient();if(!sb)throw Error();
   const bill=positionKey(story);
   const result=value?await sb.from('legislation_stances').upsert({user_id:userId,bill_code:bill,stance:value,updated_at:new Date().toISOString()},{onConflict:'user_id,bill_code'}).select('stance').single():await sb.from('legislation_stances').delete().eq('user_id',userId).eq('bill_code',bill);
   if(result.error)throw result.error;
   recordBetaActivity('review');
   if(!mounted.current)return;
   setCurrent(value);setNeutralChosen(value===null);setOffset(0);setMessage(value==='SUPPORT'?'Support saved.':value==='OPPOSE'?'Opposition saved.':'No opinion selected. Your previous position was cleared.');
   // Advance only after the database confirms the private position; exact lookups
   // and the end of the queue stay on the current bill.
   if(nextHref)startTransition(()=>router.push(nextHref));
   else if(refreshOnSave)router.refresh();
  }catch{if(mounted.current){setOffset(0);setMessage('Could not save position. You’re still on this bill. Try again.');}}
  finally{saving.current=false;if(mounted.current){setBusy(false);setCommitting(null);}}
 }
 function reset(){gesture.current=null;setDragging(false);setOffset(0);}
 function onDown(e:PointerEvent<HTMLDivElement>){
  // Touch, pen and mouse drags share the same threshold. Modifier-assisted
  // selections and interactive elements never trigger a swipe.
  if(disabled||saving.current||!e.isPrimary||e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||gesture.current)return;
  if((e.target as HTMLElement).closest('a,button,input,textarea,select,label,[contenteditable="true"],[role="button"]'))return;
  gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,width:e.currentTarget.getBoundingClientRect().width,axis:'pending',dx:0,dy:0};
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{/* Pointer can still cancel normally. */}
 }
 function onMove(e:PointerEvent<HTMLDivElement>){
  const g=gesture.current;if(!g||g.id!==e.pointerId)return;
  g.dx=e.clientX-g.x;g.dy=e.clientY-g.y;
  if(g.axis==='pending')g.axis=classifyAxis(g.dx,g.dy);
  if(g.axis==='vertical'){setOffset(0);setDragging(false);return;}
  if(g.axis==='horizontal'){
   if(e.pointerType==='mouse'){e.preventDefault();const selection=window.getSelection();if(selection&&!selection.isCollapsed)selection.removeAllRanges();}
   setDragging(true);setOffset(swipeOffset(g.dx,g.width));
  }
 }
 function onUp(e:PointerEvent<HTMLDivElement>){
  const g=gesture.current;if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  const result=resolveSwipe(dx,dy,g.width,g.axis);
  gesture.current=null;setDragging(false);
  try{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}catch{/* Already released. */}
  if(result&&!disabled&&!saving.current){setOffset(swipeOffset(dx,g.width));void choose(result);}else setOffset(0);
 }
 function onCancel(e:PointerEvent<HTMLDivElement>){if(gesture.current?.id===e.pointerId)reset();}
 return <div className="bill-swipe-review" data-bill-swipe="true">
  <div className="bill-swipe-hints" aria-hidden="true"><span><ArrowLeft size={16}/> <span className="bill-swipe-touch-word">Swipe</span><span className="bill-swipe-drag-word">Drag</span> left to oppose</span><span><span className="bill-swipe-touch-word">Swipe</span><span className="bill-swipe-drag-word">Drag</span> right to support <ArrowRight size={16}/></span></div>
  <div className="bill-swipe-stage" data-swipe-direction={direction||''} data-swipe-dragging={dragging?'true':'false'}>
   <div className="bill-swipe-affordance" aria-hidden="true">{direction==='SUPPORT'?<><ThumbsUp size={28}/><strong>Support</strong></>:direction==='OPPOSE'?<><ThumbsDown size={28}/><strong>Oppose</strong></>:null}</div>
   <div className="bill-swipe-surface" data-testid="bill-swipe-surface" style={{transform:offset?'translate3d('+offset+'px,0,0) rotate('+offset/80+'deg)':undefined}} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} onLostPointerCapture={onCancel}>
    {children}
   </div>
  </div>
  <section className="bill-choice-group bill-swipe-choices" aria-label="Your private position" aria-busy={busy||pending}>
   <div className="bill-choice-heading"><h3>What’s your position?</h3><span className="bill-private-label">Private</span></div>
   <div className="bill-position-buttons" role="group" aria-label="Choose your position">
    <button className="bill-choice-oppose" type="button" aria-pressed={current==='OPPOSE'} disabled={disabled} onClick={()=>void choose('OPPOSE')}><ThumbsDown size={24} aria-hidden="true"/><strong>Oppose</strong></button>
    <button className="bill-choice-neutral" type="button" aria-pressed={current===null&&neutralChosen} disabled={disabled} onClick={()=>void choose(null)}><Minus size={24} aria-hidden="true"/><strong>No opinion</strong></button>
    <button className="bill-choice-support" type="button" aria-pressed={current==='SUPPORT'} disabled={disabled} onClick={()=>void choose('SUPPORT')}><ThumbsUp size={24} aria-hidden="true"/><strong>Support</strong></button>
   </div>
   {(busy||pending)&&<p className="bill-choice-feedback" role="status">{busy?'Saving your private position…':'Loading next bill…'}</p>}
   {!busy&&!pending&&message&&<p className="bill-choice-feedback" role="status">{!message.startsWith('Could not')&&<Check size={15} aria-hidden="true"/>}{message}</p>}
   {!positionsAvailable&&<p role="status">Positions are unavailable. Refresh to retry.</p>}
  </section>
 </div>;
}
