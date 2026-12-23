import './globals.css';
import Link from 'next/link';
import AuthControls from '@/components/AuthControls';
import Navigation from '@/components/Navigation';
import CivicRaiseGuide from '@/components/CivicRaiseGuide';
import SiteAnalytics from '@/components/SiteAnalytics';

export const metadata = {
  title: 'CivicRaise MVP',
  description: 'Federal advocacy marketplace',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-navigation" href="#main-content">Skip to main content</a>
        <header>
          <Link href="/" className="brand">CIVICRAISE</Link>
          <Navigation />
          <div className="auth-controls"><AuthControls /></div>
        </header>
        <main id="main-content" tabIndex={-1}>{children}</main>
        <CivicRaiseGuide />
        <SiteAnalytics />
      </body>
    </html>
  );
}
