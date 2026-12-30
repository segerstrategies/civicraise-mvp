'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {Bell,Layers3,CircleHelp} from 'lucide-react';
import Navigation from '@/components/Navigation';
import CivicRaiseGuide from '@/components/CivicRaiseGuide';
export function SiteHeader(){
 const pathname=usePathname();
 if(pathname==='/auth'||pathname.startsWith('/bill-preview/'))return null;
 return <header className="workspace-header"><Link href="/dashboard" className="brand" aria-label="CivicRaise home"><span className="brand-mark" aria-hidden="true"><Layers3 size={21} strokeWidth={2.4}/></span><span className="brand-wordmark">Civic<span>Raise</span></span></Link><Navigation/><div className="workspace-header-utilities"><Link href="/tutorial" className="btn" aria-label="Tutorial" title="Tutorial"><CircleHelp size={20} aria-hidden="true"/></Link><Link href="/notifications" className="btn" aria-label="Notifications" title="Notifications"><Bell size={20} aria-hidden="true"/></Link><span className="workspace-test-mode">Test money only</span></div></header>;
}
export function SiteGuide(){
 const pathname=usePathname();
 return pathname==='/feedback'||pathname==='/demo'||pathname==='/tutorial'?<CivicRaiseGuide/>:null;
}
