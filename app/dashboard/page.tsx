'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase-browser';

export default function Dashboard() {
  const [activityLoaded, setActivityLoaded] = useState(false);
  const [pledges, setPledges] = useState<any[]>([]);
  const [interestAreas, setInterestAreas] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [pendingReviews, setPendingReviews] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [demoBudget, setDemoBudget] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const supabase = createClient();
        if (!supabase) {
          setMessage('Supabase is not configured.');
          return;
        }

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (cancelled) return;
        if (authError) {
          setMessage(authError.message);
          return;
        }
        if (!user) {
          setMessage('Sign in to see your personal activity.');
          return;
        }

        setSignedIn(true);

        const [{ data: pledgeRows, error: pledgeError }, { data: profile }, { data: demo }] = await Promise.all([
          supabase
            .from('pledges')
            .select('id,amount_cents,created_at,campaign_id,campaigns(title,bill,slug)')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('profiles')
            .select('interest_areas')
            .eq('id', user.id)
            .maybeSingle(),
          supabase.from('demo_personas').select('budget_cents').eq('user_id', user.id).maybeSingle(),
        ]);

        if (cancelled) return;
        setDemoBudget(demo ? Number(demo.budget_cents) : null);
        setInterestAreas(
          Array.isArray(profile?.interest_areas)
            ? profile.interest_areas.filter((area: unknown): area is string => typeof area === 'string')
            : []
        );
        if (pledgeError) {
          setMessage('Your pledge history is unavailable. Refresh to retry.');
          return;
        }

        const rows = pledgeRows ?? [];
        setPledges(rows);
        setActivityLoaded(true);
        const campaignIds = Array.from(new Set(
          rows.map((pledge: any) => pledge.campaign_id).filter(Boolean)
        ));

        if (campaignIds.length === 0) {
          setPendingReviews(0);
          return;
        }

        const { data: ballots, error: ballotError } = await supabase
          .from('ratification_ballots')
          .select('id')
          .in('campaign_id', campaignIds)
          .eq('status', 'OPEN');

        if (cancelled) return;
        if (ballotError) {
          setMessage('Could not check pending votes. You can still open the review page.');
          return;
        }

        const ballotIds = (ballots ?? []).map((ballot: any) => ballot.id);
        if (ballotIds.length === 0) {
          setPendingReviews(0);
          return;
        }

        const { data: votes, error: voteError } = await supabase
          .from('ratification_votes')
          .select('ballot_id')
          .eq('user_id', user.id)
          .in('ballot_id', ballotIds);

        if (cancelled) return;
        if (voteError) {
          setMessage('Could not check pending votes. You can still open the review page.');
          return;
        }

        const votedBallotIds = new Set((votes ?? []).map((vote: any) => vote.ballot_id));
        setPendingReviews(ballotIds.filter((id: string) => !votedBallotIds.has(id)).length);
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : 'Could not load your activity.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <>
        <div className="interior-intro"><div className="eyebrow">CITIZEN DASHBOARD</div>
        <h1>Your CivicRaise activity</h1></div>
        <div className="card"><p className="muted">Loading your pledges and reviews…</p></div>
      </>
    );
  }

  if (!signedIn) {
    return (
      <>
        <div className="interior-intro"><div className="eyebrow">CITIZEN DASHBOARD</div>
        <h1>Your CivicRaise activity</h1></div>
        <div className="card">
          <p className="muted">{message || 'Sign in to see your personal activity.'}</p>
          <Link href="/auth" className="btn primary">Sign in</Link>
        </div>
      </>
    );
  }

  if (!activityLoaded) return (
    <section className="card">
      <h1>Your CivicRaise activity</h1>
      <p role="alert">Could not load your pledge history.</p>
      <button className="btn" onClick={() => window.location.reload()}>Retry</button>
    </section>
  );

  const total = pledges.reduce((sum, pledge) => sum + Number(pledge.amount_cents || 0), 0) / 100;

  return (
    <>
      <div className="interior-intro"><h1>Your CivicRaise activity</h1><p>Stay informed, find campaigns and review the work you support.</p></div>
      {message && <div className="notice" role="alert">{message}</div>}
      {demoBudget !== null && <div className="notice"><strong>Fictional demo account.</strong> Test budget: ${(demoBudget / 100).toFixed(2)}. {message ? 'Remaining balance unavailable.' : `Remaining: $${Math.max(0, demoBudget / 100 - total).toFixed(2)}.`} No real funds are used.</div>}

      <div className="overview-shortcuts"><Link href="/legislation/discover" className="overview-feature"><span>Explore legislation</span><strong>Find bills →</strong><small>Official federal records and committee activity</small></Link><Link href="/campaigns" className="overview-feature"><span>Take action</span><strong>Find campaigns →</strong><small>Explore advocacy goals and campaign progress</small></Link><Link href="/legislation/watchlist" className="overview-feature"><span>Stay informed</span><strong>My watchlist →</strong><small>See updates to the legislation you follow</small></Link></div>
      <div className="grid overview-metrics">
        <div className="card">
          <div className="metric">{'$'}{total.toFixed(2)}</div>
          <p className="muted">Test pledges</p>
        </div>
        <div className="card">
          <div className="metric">{pledges.length}</div>
          <p className="muted">Pledges</p>
        </div>
        <div className="card">
          <div className="metric">{pendingReviews === null ? '—' : pendingReviews}</div>
          <p className="muted">Pending reviews</p>
          {pendingReviews !== 0 ? (
            <Link href="/ratification" className="btn primary">Review open ballots</Link>
          ) : (
            <p className="muted">No reviews waiting.</p>
          )}
        </div>
      </div>

      <section className="card overview-interests" style={{ marginTop: 18 }}>
        <h2>Your issue interests</h2>
        {interestAreas.length ? (
          <div className="issue-tags" aria-label="Your selected issue interests">
            {interestAreas.map((area) => <span key={area}>{area}</span>)}
          </div>
        ) : (
          <p className="muted">Choose issue areas to personalize your legislation feed and campaign recommendations.</p>
        )}
        <div className="actions">
          <Link href="/onboarding" className="btn">{interestAreas.length ? 'Update interests' : 'Choose interests'}</Link>
          
        </div>
      </section>

      <div className="card overview-activity" style={{ marginTop: 18 }}>
        <h2>Recent activity</h2>
        {pledges.length === 0 ? (
          <p className="muted">No pledges yet. <Link href="/campaigns">Explore campaigns.</Link></p>
        ) : (
          <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
            <thead><tr><th>Campaign</th><th>Amount</th><th>Date</th></tr></thead>
            <tbody>
              {pledges.map((pledge) => (
                <tr key={pledge.id}>
                  <td>{pledge.campaigns ? (
                    <Link href={'/campaigns/' + encodeURIComponent(pledge.campaigns.slug || pledge.campaign_id)}>
                      {[pledge.campaigns.bill, pledge.campaigns.title].filter(Boolean).join(' · ') || 'View campaign'}
                    </Link>
                  ) : 'Campaign unavailable'}</td>
                  <td>{'$'}{(pledge.amount_cents / 100).toFixed(2)}</td>
                  <td>{new Date(pledge.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table></>
        )}
      </div>
    </>
  );
}
