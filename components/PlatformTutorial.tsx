'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

export type TutorialLesson = {
  id:string; title:string; description:string; steps:string[];
  action:{label:string;href:string}; links?:{label:string;href:string}[]; practice?:boolean;
};
type Progress = {current:string;completed:string[]};

function PracticeBill(){
 const [choice,setChoice]=useState<'support'|'oppose'|'no opinion'|null>(null);
 const start=useRef<{x:number;y:number;id:number}|null>(null);
 function down(e:PointerEvent<HTMLDivElement>){if(!e.isPrimary||e.button!==0)return;start.current={x:e.clientX,y:e.clientY,id:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);}
 function up(e:PointerEvent<HTMLDivElement>){const begin=start.current;start.current=null;if(!begin||begin.id!==e.pointerId)return;const dx=e.clientX-begin.x,dy=e.clientY-begin.y;if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.5)setChoice(dx>0?'support':'oppose');}
 return <section className="tutorial-practice" aria-label="Practice bill">
  <div className="tutorial-practice-card" data-testid="tutorial-swipe-surface" onPointerDown={down} onPointerUp={up} onPointerCancel={()=>{start.current=null;}} onLostPointerCapture={()=>{start.current=null;}}>
   <div className="tutorial-swipe-labels"><span><ArrowLeft size={17} aria-hidden="true"/> Oppose</span><span>Support <ArrowRight size={17} aria-hidden="true"/></span></div>
   <p className="muted">Fictional example · Practice only</p><h3>Library access proposal</h3><p>Imagine a bill to expand evening and weekend public library hours. Swipe left or right to practice.</p>
  </div>
  <div className="tutorial-practice-choices" role="group" aria-label="Choose a practice position">{(['oppose','no opinion','support'] as const).map(value=><button key={value} type="button" className={'btn tutorial-choice '+(choice===value?'selected':'')} aria-pressed={choice===value} onClick={()=>setChoice(value)}>Practice {value}</button>)}</div>
  <p role="status" className="tutorial-practice-status">{choice?'Practice only: '+choice+'. No position saved.':'Try a swipe or tap a button. No position will be saved.'}</p>
 </section>;
}

export default function PlatformTutorial({lessons,role,accountKey}:{lessons:TutorialLesson[];role:'citizen'|'lobbyist'|'admin';accountKey:string}){
 const [progress,setProgress]=useState<Progress>({current:lessons[0].id,completed:[]});
 const [loaded,setLoaded]=useState(false);
 const key='civicraise-tutorial-v1:'+accountKey+':'+role;
 const heading=useRef<HTMLHeadingElement>(null);
 const index=Math.max(0,lessons.findIndex(l=>l.id===progress.current)),lesson=lessons[index];
 const completed=progress.completed.length;
 useEffect(()=>{try{const parsed:unknown=JSON.parse(localStorage.getItem(key)||'null');if(parsed&&typeof parsed==='object'&&'current' in parsed&&'completed' in parsed){const current=typeof parsed.current==='string'&&lessons.some(l=>l.id===parsed.current)?parsed.current:lessons[0].id;const entries=parsed.completed;const done=Array.isArray(entries)?lessons.filter(l=>entries.includes(l.id)).map(l=>l.id):[];setProgress({current,completed:done});}}catch{/* progress is optional */}finally{setLoaded(true);}},[key,lessons]);
 useEffect(()=>{if(loaded){try{localStorage.setItem(key,JSON.stringify(progress));}catch{/* tutorial works without storage */}}},[key,loaded,progress]);
 function jump(id:string){if(!lessons.some(l=>l.id===id))return;setProgress(p=>({...p,current:id}));heading.current?.focus();}
 function complete(){setProgress(p=>({current:lessons[Math.min(index+1,lessons.length-1)].id,completed:p.completed.includes(lesson.id)?p.completed:[...p.completed,lesson.id]}));heading.current?.focus();}
 function reset(){setProgress({current:lessons[0].id,completed:[]});heading.current?.focus();}
 return <section className="tutorial-workspace" aria-label="Tutorial lessons">
  <aside className="card tutorial-index">
   <div className="tutorial-progress"><strong>{completed} of {lessons.length} lessons complete</strong><progress max={lessons.length} value={completed} aria-label="Tutorial completion"/></div>
   <label htmlFor="tutorial-jump">Jump to lesson</label><select id="tutorial-jump" value={lesson.id} onChange={e=>jump(e.target.value)}>{lessons.map((l,i)=><option key={l.id} value={l.id}>{progress.completed.includes(l.id)?'✓ ':''}{i+1}. {l.title}</option>)}</select>
   <nav className="tutorial-lesson-list" aria-label="All tutorial lessons">{lessons.map((l,i)=><button type="button" className={l.id===lesson.id?'selected':''} aria-current={l.id===lesson.id?'step':undefined} key={l.id} onClick={()=>jump(l.id)}><span>{i+1}. {l.title}</span>{progress.completed.includes(l.id)&&<Check size={17} aria-label="Complete"/>}</button>)}</nav>
   <button type="button" className="tutorial-reset" onClick={reset}><RotateCcw size={15} aria-hidden="true"/> Restart tutorial</button>
  </aside>
  <article className="card tutorial-lesson" aria-labelledby="tutorial-lesson-heading">
   <div className="tutorial-lesson-meta"><span>Lesson {index+1} of {lessons.length}</span>{progress.completed.includes(lesson.id)&&<span className="tutorial-done"><Check size={16} aria-hidden="true"/> Complete</span>}</div>
   <h2 id="tutorial-lesson-heading" ref={heading} tabIndex={-1}>{lesson.title}</h2><p className="tutorial-description">{lesson.description}</p>
   <ol className="tutorial-steps">{lesson.steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
   {lesson.practice&&<PracticeBill key={lesson.id}/>}
   <div className="tutorial-try"><Link className="btn" href={lesson.action.href}>{lesson.action.label} <ArrowRight size={17} aria-hidden="true"/></Link>{lesson.links?.map(link=><Link key={link.href} className="tutorial-extra-link" href={link.href}>{link.label}</Link>)}</div>
   <div className="tutorial-controls"><button className="btn" type="button" disabled={index===0} onClick={()=>jump(lessons[index-1].id)}><ChevronLeft size={18} aria-hidden="true"/> Back</button><button type="button" className="btn primary" onClick={complete}>{index===lessons.length-1?'Mark lesson complete':'Mark complete & continue'}{index<lessons.length-1&&<ChevronRight size={18} aria-hidden="true"/>}</button></div>
   {completed===lessons.length&&<p className="tutorial-success" role="status"><Check size={18} aria-hidden="true"/> Tutorial complete. Revisit any lesson anytime.</p>}
  </article>
 </section>;
}
