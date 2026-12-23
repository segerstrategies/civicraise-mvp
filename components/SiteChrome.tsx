'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import AuthControls from '@/components/AuthControls';
import Navigation from '@/components/Navigation';
import CivicRaiseGuide from '@/components/CivicRaiseGuide';

export function SiteHeader() {
  const pathname = usePathname();
  if (pathname === '/auth') return null;
  return <header><Link href="/" className="brand">CIVICRAISE</Link><Navigation/><div className="auth-controls"><AuthControls/></div></header>;
}
export function SiteGuide() {
  const pathname = usePathname();
  return pathname === '/auth' ? null : <CivicRaiseGuide/>;
}
