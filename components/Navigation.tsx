'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Bell, Bookmark, BriefcaseBusiness, ClipboardList, House, Menu, MessageSquare, Users, X, type LucideIcon } from 'lucide-react';
import { createClient } from '@/lib/supabase-browser';
import AuthControls from '@/components/AuthControls';

type Destination = { href:string; label:string; icon:LucideIcon; matches?:string };
const constituent:Destination[]=[
  {href:'/dashboard',label:'Feed',icon:House},
  {href:'/campaigns',label:'Campaigns',icon:Users,matches:'/campaigns'},
  {href:'/dashboard?view=following',label:'Watchlist',icon:Bookmark},
  {href:'/messages',label:'Messages',icon:MessageSquare},
];
const lobbyist:Destination[]=[
  {href:'/dashboard',label:'Feed',icon:House},
  {href:'/advocate/rfps',label:'Opportunities',icon:BriefcaseBusiness,matches:'/advocate/rfps'},
  {href:'/advocate/contracts',label:'Contracts',icon:ClipboardList,matches:'/advocate/contracts'},
  {href:'/messages',label:'Messages',icon:MessageSquare},
];
function active(path:string,link:Destination){
 return path===link.href||Boolean(link.matches&&(path===link.matches||path.startsWith(link.matches+'/')))||(link.href==='/advocate/contracts'&&path.startsWith('/advocate/deliverables/'));
}

export default function Navigation(){return <Suspense fallback={null}><WorkspaceNavigation/></Suspense>;}
function WorkspaceNavigation(){
 const pathname=usePathname();
 const query=useSearchParams();
 const watching=pathname==='/dashboard'&&query.get('view')==='following';
 const [workspace,setWorkspace]=useState<'constituent'|'lobbyist'>('constituent');
 const [admin,setAdmin]=useState(false);
 const [ready,setReady]=useState(false);
 const [open,setOpen]=useState(false);
 const toggle=useRef<HTMLButtonElement>(null),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{setOpen(false);},[pathname]);
 useEffect(()=>{
   let cancelled=false;
   async function load(){
     const sb=createClient();if(!sb){if(!cancelled)setReady(true);return;}
     try{
       const {data:{user},error}=await sb.auth.getUser();
       if(error||!user)throw Error('No verified session');
       const [profile,advocate]=await Promise.all([
         sb.from('profiles').select('role').eq('id',user.id).maybeSingle(),
         sb.from('advocate_profiles').select('id').eq('id',user.id).maybeSingle()
       ]);
       if(cancelled)return;
       setAdmin(!profile.error&&profile.data?.role==='admin');
       setWorkspace(!profile.error&&profile.data?.role==='admin'?'constituent':(!profile.error&&profile.data?.role==='advocate')||(!advocate.error&&!!advocate.data)?'lobbyist':'constituent');
     }catch{if(!cancelled){setAdmin(false);setWorkspace('constituent');}}
     finally{if(!cancelled)setReady(true);}
   }
   void load();return()=>{cancelled=true;};
 },[pathname]);
 useEffect(()=>{
   if(!open)return;
   function escape(event:KeyboardEvent){if(event.key==='Escape'){setOpen(false);toggle.current?.focus();}}
   function outside(event:PointerEvent){if(root.current&&!root.current.contains(event.target as Node))setOpen(false);}
   document.addEventListener('keydown',escape);document.addEventListener('pointerdown',outside);
   return()=>{document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outside);};
 },[open]);
 const links=workspace==='lobbyist'?lobbyist:constituent;
 const moreActive=pathname==='/tutorial'||pathname==='/demo'||pathname==='/my-congress'||pathname==='/notifications'||pathname==='/dashboard/activity'||pathname==='/advocate/dashboard'||pathname==='/profile'||pathname==='/feedback'||pathname==='/ratification'||pathname.startsWith('/auth/')||pathname.startsWith('/admin')||pathname==='/advocate'||(workspace==='lobbyist'&&(pathname.startsWith('/legislation')||pathname.startsWith('/campaigns')));
 return <div className="workspace-navigation" ref={root}>
   <nav className="workspace-primary" aria-label="Main navigation">
     {links.map(link=>{const Icon=link.icon;const selected=link.href==='/dashboard?view=following'?watching||pathname==='/legislation/watchlist':link.href==='/dashboard'?pathname==='/dashboard'&&(!watching||workspace==='lobbyist'):active(pathname,link);return <Link key={link.href} href={link.href} className={selected?'workspace-nav-link selected':'workspace-nav-link'} aria-current={selected?'page':undefined} onClick={()=>setOpen(false)}><Icon size={20} strokeWidth={1.8} aria-hidden="true"/><span>{link.label}</span></Link>;})}
     <button type="button" ref={toggle} aria-controls="workspace-more" aria-expanded={open} className={'workspace-nav-link workspace-more-toggle'+(moreActive?' selected':'')} onClick={()=>setOpen(v=>!v)}>{open?<X size={20} aria-hidden="true"/>:<Menu size={20} aria-hidden="true"/>}<span>More</span></button>
   </nav>
   <div id="workspace-more" className="workspace-more" hidden={!open}>
     <div className="workspace-menu-section">
       <div className="workspace-menu-heading">{workspace==='lobbyist'?'Your workspace':'Your activity'}</div>
       {ready&&workspace==='lobbyist'&&<><Link href="/advocate/dashboard">Lobbyist dashboard</Link><Link href="/advocate">Lobbyist profile</Link></>}
       {workspace==='lobbyist'?<Link href="/dashboard?view=following" onClick={()=>setOpen(false)}>Saved bills &amp; briefing</Link>:<Link href="/dashboard/activity">My activity</Link>}
       {ready&&workspace==='constituent'&&!admin&&<Link href="/my-congress">My Congress</Link>}
       <Link href="/notifications"><Bell size={16} aria-hidden="true"/> Notifications</Link>
       <Link href="/legislation/meetings">Committee calendar</Link>
       <Link href="/legislation/members">Members &amp; votes</Link>
       <Link href="/dashboard?view=latest" onClick={()=>setOpen(false)}>All legislation</Link>
       <Link href="/onboarding">Issue preferences</Link>
       {ready&&workspace==='constituent'&&<Link href="/ratification">Campaign reviews</Link>}
       {admin&&<Link href="/admin">Administration</Link>}
     </div>
     <div className="workspace-menu-section">
       <div className="workspace-menu-heading">Account</div>
       <Link href="/profile">My profile</Link>
       <Link href="/feedback">Help & feedback</Link>
       <Link href="/tutorial">Tutorial &amp; help</Link>
       <div className="workspace-account"><AuthControls/></div>
     </div>
   </div>
 </div>;
}
