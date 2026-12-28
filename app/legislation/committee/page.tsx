import Link from 'next/link';
import { fetchCommitteePage } from '@/lib/congress';

export default async function CommitteeLegislationPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const params = await searchParams;
  const result = await fetchCommitteePage(process.env.CONGRESS_API_KEY, params.page);
  return <>
    <div className="interior-intro">
      <div className="eyebrow">LEGISLATION · COMMITTEE WATCH</div>
      <h1>Outstanding legislation in committee</h1>
      <p className="muted">Browse current-Congress bills and resolutions whose latest recorded action indicates a referral, hearing, markup or decision to report. Browse later source pages for additional matches, including older referrals.</p>
      <div className="actions"><Link className="btn" href="/legislation">Back to curated legislation</Link></div>
    </div>
    <div className="notice">
      <strong>Scope: Congress {result.congress}.</strong> This is a source-based discovery view, not a complete inventory of pending referrals. The latest action may not capture every committee assignment or subsequent development; check the official action history. Bills ordered reported are shown separately from referrals. No bills are automatically added to the curated advocacy catalog.
    </div>
    {result.unavailable ? <div className="card">
      <h2>Current committee data unavailable</h2>
      <p className="muted">The live source could not be verified. This does not mean there are no pending bills.</p>
      <a className="btn" href="https://www.congress.gov/" target="_blank" rel="noreferrer">Browse Congress.gov</a>
    </div> : <>
      <p className="muted">Source page {result.page}: {result.scanned} measures checked; {result.matches.length} committee-action matches on this page. Matches are ordered oldest action first within the page. Results may change between refreshes.</p>
      {!result.matches.length && <div className="card"><h2>No matching latest actions on this source page</h2><p className="muted">Other pages or the full action histories may contain pending legislation.</p></div>}
      <div className="grid two">
        {result.matches.map((item) => <article key={item.id} className="card legislation-card">
          <div className="eyebrow">{item.code} · {item.stage}</div>
          <h2>{item.title}</h2>
          <p className="muted"><strong>Latest recorded action ({item.actionDate}):</strong> {item.latestAction}</p>
          {item.daysSinceReferral !== null && <p className="muted"><strong>{item.daysSinceReferral} days since this recorded referral.</strong></p>}
          <div className="actions"><a className="btn" href={item.source} target="_blank" rel="noreferrer">Official bill actions</a></div>
        </article>)}
      </div>
      <nav className="actions" aria-label="Congress.gov source pages">
        {result.page > 1 && <Link className="btn" prefetch={false} href={'/legislation/committee?page=' + (result.page - 1)}>Previous 100 measures</Link>}
        {result.hasNext && <Link className="btn primary" prefetch={false} href={'/legislation/committee?page=' + (result.page + 1)}>Next 100 measures</Link>}
      </nav>
    </>}
  </>;
}
