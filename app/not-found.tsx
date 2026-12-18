import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="narrow">
      <div className="eyebrow">PAGE NOT FOUND</div>
      <h1>We couldn&apos;t find that page</h1>
      <p className="muted">The link may be incorrect or the page may have moved. Explore CivicRaise to find what you need.</p>
      <div className="actions">
        <Link className="btn primary" href="/campaigns">Explore campaigns</Link>
        <Link className="btn" href="/legislation">Explore legislation</Link>
        <Link className="btn" href="/">Go to homepage</Link>
      </div>
    </div>
  );
}
