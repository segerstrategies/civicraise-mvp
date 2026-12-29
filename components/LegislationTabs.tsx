'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Bookmark, CalendarDays, ChevronDown, FileText, Landmark, Sparkles, Users} from 'lucide-react';
const links=[
 {href:'/legislation/discover',text:'All bills',icon:FileText},
 {href:'/legislation',text:'For you',icon:Sparkles},
 {href:'/legislation/committee',text:'In committee',icon:Landmark},
 {href:'/legislation/watchlist',text:'Watchlist',icon:Bookmark}
];
export default function LegislationTabs(){
 const path=usePathname();
 return <nav className="legislation-tabs" aria-label="Legislation sections">{links.map(({href,text,icon:Icon})=><Link href={href} key={href} aria-current={path===href||(href==='/legislation/discover'&&path.startsWith('/legislation/record/'))?'page':undefined}><Icon size={17} strokeWidth={1.7} aria-hidden="true"/>{text}</Link>)}<details className="legislation-more" key={path}><summary><ChevronDown size={17} aria-hidden="true"/>More</summary><div><Link href="/legislation/meetings"><CalendarDays size={17} aria-hidden="true"/>Committee calendar</Link><Link href="/legislation/members"><Users size={17} aria-hidden="true"/>Members & votes</Link></div></details></nav>;
}
