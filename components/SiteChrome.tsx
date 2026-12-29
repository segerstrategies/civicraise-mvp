'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import CivicRaiseGuide from '@/components/CivicRaiseGuide';
export function SiteHeader(){
 const pathname=usePathname();
 if(pathname==='/auth')return null;
 return <header className="workspace-header"><Link href="/dashboard" className="brand">CIVIC<span>RAISE</span></Link><Navigation/><span className="workspace-test-mode">Test money only</span></header>;
}
export function SiteGuide(){
 const pathname=usePathname();
 return pathname==='/feedback'||pathname==='/demo'?<CivicRaiseGuide/>:null;
}
