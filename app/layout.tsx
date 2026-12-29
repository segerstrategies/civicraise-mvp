import './globals.css';
import './workspace.css';
import './modern.css';
import { SiteHeader, SiteGuide } from '@/components/SiteChrome';
import BetaActivity from '@/components/BetaActivity';
import SiteAnalytics from '@/components/SiteAnalytics';

export const metadata = {
  title: 'CivicRaise',
  description: 'Follow federal legislation, read the facts, and save private positions.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-navigation" href="#main-content">Skip to main content</a>
        <SiteHeader />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <SiteGuide />
        <SiteAnalytics />
        <BetaActivity />
      </body>
    </html>
  );
}
