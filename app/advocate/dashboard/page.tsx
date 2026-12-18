'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase-browser';
import PracticeBidOpportunities from '@/components/PracticeBidOpportunities';

function formatMoney(cents: number) {
  return '$' + (Number(cents || 0) / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value?: string | null) {
  if (!value) return 'No date set';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function deadlineLabel(value?: string | null) {
  if (!value) return 'No deadline announced';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return 'Deadline unavailable';
  const days = Math.ceil((time - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0) return 'Deadline passed';
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return days + ' days left';
}

function formatStatus(value?: string | null) {
  if (!value) return 'Status unavailable';
  const status = String(value).toUpperCase();
  const labels: Record<string, string> = {
    SUBMITTED: 'Awaiting decision',
    SELECTED: 'Selected',
    REJECTED: 'Not selected',
  };
  return labels[status] || status.replace(/_/g, ' ').toLowerCase();
}

function deliverableStatus(value?: string | null) {
  return String(value || '').toUpperCase() === 'SUBMITTED'
    ? 'Awaiting review'
    : formatStatus(value);
}

function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: unknown) {
  return '"' + String(value ?? '').replace(/"/g, '""') + '"';
}

function icsText(value: unknown) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export default function LobbyistDashboard() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [profileError, setProfileError] = useState(true);
  const [bids, setBids] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [deliverables, setDeliverables] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [openRfps, setOpenRfps] = useState<any[]>([]);
  const [openRfpCount, setOpenRfpCount] = useState(0);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const sb = createClient();
        if (!sb) {
          setMessage('Lobbyist data is unavailable because Supabase is not configured.');
          return;
        }

        const { data: { user: currentUser }, error: authError } = await sb.auth.getUser();
        if (cancelled) return;
        if (authError) {
          setMessage(authError.message);
          return;
        }
        setUser(currentUser);
        if (!currentUser) return;

        const [profileResult, bidsResult, contractsResult, rfpResult] = await Promise.all([
          sb.from('advocate_profiles')
            .select('firm_name,bio,verification_status,registration_status')
            .eq('id', currentUser.id)
            .maybeSingle(),
          sb.from('bids')
            .select('id,amount_cents,status,created_at,rfps(title,slug)')
            .eq('advocate_id', currentUser.id)
            .order('created_at', { ascending: false }),
          sb.from('contracts')
            .select('id,status,created_at,rfps(title,slug,campaign_id)')
            .eq('advocate_id', currentUser.id)
            .order('created_at', { ascending: false }),
          sb.from('rfps')
            .select('id,title,slug,budget_cents,deadline,campaigns!inner(status)', { count: 'exact' })
            .eq('status', 'OPEN')
            .eq('campaigns.status', 'RFP_OPEN')
            .order('deadline', { ascending: true, nullsFirst: false }),
        ]);

        if (cancelled) return;

        const firstError = profileResult.error || bidsResult.error || contractsResult.error || rfpResult.error;
        if (firstError) setMessage(firstError.message);

        setProfileError(Boolean(profileResult.error));
        setProfile(profileResult.data);
        setBids(bidsResult.data || []);
        setContracts(contractsResult.data || []);
        setOpenRfps(rfpResult.data || []);
        setOpenRfpCount(rfpResult.count || 0);

        const contractIds = (contractsResult.data || []).map((contract: any) => contract.id);
        if (contractIds.length) {
          const { data, error } = await sb.from('deliverables')
            .select('id,status,submitted_at,contract_id,milestone_id')
            .in('contract_id', contractIds)
            .order('submitted_at', { ascending: false });
          if (cancelled) return;
          if (error) setMessage(error.message);
          else setDeliverables(data || []);
        }

        const activeCampaignIds = Array.from(new Set(
          (contractsResult.data || [])
            .filter((contract: any) => ['ACTIVE', 'IN_PROGRESS'].includes(String(contract.status).toUpperCase()))
            .map((contract: any) => contract.rfps?.campaign_id)
            .filter(Boolean)
        ));
        if (activeCampaignIds.length) {
          const { data: milestoneRows, error } = await sb.from('campaign_milestones')
            .select('*')
            .in('campaign_id', activeCampaignIds)
            .order('sequence', { ascending: true });
          if (cancelled) return;
          if (error) setMessage(error.message);
          else {
            setMilestones((milestoneRows || [])
              .filter((item: any) => Boolean(item.due_at))
              .sort((a: any, b: any) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime()));
          }
        } else {
          setMilestones([]);
        }
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : 'Could not load the lobbyist dashboard.');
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

  if (!loading && !user) {
    return (
      <>
        <div className="interior-intro"><div className="eyebrow">ADVOCATE WORKSPACE</div>
        <h1>Lobbyist dashboard</h1></div>
        <div className="card">
          <p className="muted">{message || 'Sign in to view your bids, contracts, and deliverables.'}</p>
          <Link href="/auth" className="btn primary">Sign in</Link>
        </div>
      </>
    );
  }

  const activeContracts = contracts.filter((contract) =>
    ['ACTIVE', 'IN_PROGRESS'].includes(String(contract.status).toUpperCase())
  );
  const pendingDeliverables = deliverables.filter((item) =>
    String(item.status).toUpperCase() === 'SUBMITTED'
  );
  const scheduledMilestones = milestones.map((milestone) => {
    const contract = activeContracts.find((row) => row.rfps?.campaign_id === milestone.campaign_id);
    const deliverable = deliverables.find((row) =>
      row.contract_id === contract?.id && row.milestone_id === milestone.id
    );
    return { milestone, contract, deliverable };
  }).filter((item) => Boolean(item.contract));

  function exportBids() {
    const rows = [
      ['RFP', 'Bid amount', 'Status', 'Submitted'],
      ...bids.map((bid) => [bid.rfps?.title || 'RFP', (Number(bid.amount_cents || 0) / 100).toFixed(2), formatStatus(bid.status), bid.created_at || '']),
    ];
    downloadFile('civicraise-bids.csv', rows.map((row) => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  }

  function exportRfpCalendar() {
    const deadlines = openRfps.filter((rfp) => rfp.deadline && !Number.isNaN(new Date(rfp.deadline).getTime()));
    if (!deadlines.length) {
      setMessage('There are no dated open RFP deadlines to add to your calendar.');
      return;
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const events = deadlines.map((rfp) => {
      const due = new Date(rfp.deadline).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      return ['BEGIN:VEVENT', 'UID:' + rfp.id + '@civicraise', 'DTSTAMP:' + stamp, 'DTSTART:' + due,
        'SUMMARY:' + icsText('CivicRaise RFP deadline: ' + rfp.title), 'DESCRIPTION:' + icsText('Budget: ' + formatMoney(rfp.budget_cents)), 'END:VEVENT'].join('\r\n');
    });
    downloadFile('civicraise-rfp-deadlines.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CivicRaise//RFP deadlines//EN', ...events, 'END:VCALENDAR'].join('\r\n'), 'text/calendar;charset=utf-8');
  }

  return (
    <>
      <div className="interior-intro"><div className="eyebrow">ADVOCATE WORKSPACE</div>
      <h1>Lobbyist dashboard</h1>
      <p className="muted">
        {profile?.firm_name || user?.email || 'Your firm'}
        {' · '}Verification: {loading ? 'loading…' : profileError ? 'unavailable' : profile?.verification_status || 'profile not started'}
      </p>
      </div>
      {message && <div className="notice">{message}</div>}
      {!loading && !profileError && String(profile?.verification_status || 'pending').toLowerCase() !== 'verified' && (
        <section className="notice" aria-labelledby="profile-verification-heading">
          <h2 id="profile-verification-heading">
            Advocate profile: {String(profile?.verification_status || 'not started').replace(/_/g, ' ')}
          </h2>
          <p>
            An admin must verify your advocate profile before a bid can be awarded.
            Check that your firm name, registration details, and bio are up to date.
          </p>
          <Link href="/advocate" className="btn">Review advocate profile</Link>
        </section>
      )}
      <div className="actions">
        <Link href="/advocate/rfps" className="btn primary">Browse open RFPs</Link>
        <Link href="/advocate/contracts" className="btn">All contracts</Link>
        <Link href="/advocate" className="btn">Edit profile</Link>
        <button type="button" className="btn" onClick={exportBids} disabled={!bids.length}>Export bids CSV</button>
        <button type="button" className="btn" onClick={exportRfpCalendar} disabled={!openRfps.some((rfp) => rfp.deadline)}>Add deadlines to calendar</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 18, marginTop: 18 }}>
        <div className="card">
          <div className="metric">{loading ? '—' : openRfpCount}</div>
          <p className="muted">Open RFPs</p>
        </div>
        <div className="card">
          <div className="metric">{loading ? '—' : bids.length}</div>
          <p className="muted">Your bids</p>
        </div>
        <div className="card">
          <div className="metric">{loading ? '—' : activeContracts.length}</div>
          <p className="muted">Active contracts</p>
        </div>
        <div className="card">
          <div className="metric">{loading ? '—' : pendingDeliverables.length}</div>
          <p className="muted">Deliverables awaiting review</p>
        </div>
      </div>

      <section className="card" style={{ marginTop: 18 }}>
        <h2>Action center</h2>
        <p className="muted">RFP deadlines, bid decisions, and deliverable follow-up.</p>
        <div className="grid two">
          <div>
            <h3>Open RFP deadlines</h3>
            {loading ? <p className="muted">Loading deadlines…</p> : openRfps.length === 0 ? (
              <p className="muted">No open RFPs right now.</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {openRfps.slice(0, 5).map((rfp) => (
                  <div key={rfp.id}>
                    <strong><Link href={'/advocate/rfps/' + rfp.slug}>{rfp.title}</Link></strong>
                    <p className="muted">
                      Deadline: {formatDate(rfp.deadline)} · {deadlineLabel(rfp.deadline)}
                    </p>
                    <p className="muted">Budget: {formatMoney(rfp.budget_cents)}</p>
                  </div>
                ))}
                {openRfpCount > 5 && (
                  <Link href="/advocate/rfps">View all {openRfpCount} open RFPs</Link>
                )}
              </div>
            )}
          </div>

          <div>
            <h3>Recent bids and decisions</h3>
            {loading ? <p className="muted">Loading bids…</p> : bids.length === 0 ? (
              <p className="muted">No bids yet. Browse an open RFP to submit one.</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {bids.slice(0, 5).map((bid) => (
                  <div key={bid.id}>
                    <strong>
                      {bid.rfps?.slug
                        ? <Link href={'/advocate/rfps/' + bid.rfps.slug}>{bid.rfps?.title || 'RFP'}</Link>
                        : (bid.rfps?.title || 'RFP')}
                    </strong>
                    <p className="muted">
                      {formatStatus(bid.status)} · {formatMoney(bid.amount_cents)}
                    </p>
                    <p className="muted">Submitted {formatDate(bid.created_at)}</p>
                  </div>
                ))}
              </div>
            )}
            {!loading && <PracticeBidOpportunities />}
          </div>

          <div>
            <h3>Contract milestone deadlines</h3>
            {loading ? <p className="muted">Loading milestone deadlines…</p> : scheduledMilestones.length === 0 ? (
              <p className="muted">No milestone due dates scheduled. An admin can add them in the operations console.</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {scheduledMilestones.slice(0, 5).map(({ milestone, contract, deliverable }) => (
                  <div key={milestone.id}>
                    <strong>{contract.rfps?.title || 'Advocacy contract'}</strong>
                    <p className="muted">{milestone.sequence}. {milestone.name}</p>
                    <p className="muted">Due {formatDate(milestone.due_at)} · {deadlineLabel(milestone.due_at)}</p>
                    <p className="muted">
                      {deliverable
                        ? 'Deliverable: ' + deliverableStatus(deliverable.status)
                        : 'No deliverable submitted yet'}
                    </p>
                    <Link href={'/advocate/deliverables/' + contract.id}>
                      {deliverable ? 'View contract' : 'Submit deliverable'}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3>Deliverable status</h3>
            {loading ? <p className="muted">Loading deliverables…</p> : deliverables.length === 0 ? (
              <p className="muted">No deliverables submitted yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {deliverables.slice(0, 5).map((item) => {
                  const contract = contracts.find((row) => row.id === item.contract_id);
                  return (
                    <div key={item.id}>
                      <strong>{contract?.rfps?.title || 'Advocacy deliverable'}</strong>
                      <p className="muted">
                        {deliverableStatus(item.status)}
                        {item.submitted_at ? ' · submitted ' + formatDate(item.submitted_at) : ''}
                        {milestones.find((milestone) => milestone.id === item.milestone_id)?.due_at
                          ? ' · due ' + formatDate(milestones.find((milestone) => milestone.id === item.milestone_id)?.due_at)
                          : ''}
                      </p>
                      <Link href={'/advocate/deliverables/' + item.contract_id}>Open contract</Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2>Active contracts</h2>
          <Link href="/advocate/contracts">View all</Link>
        </div>
        {loading ? <p className="muted">Loading contracts…</p> : activeContracts.length === 0 ? (
          <p className="muted">No active contracts yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {activeContracts.slice(0, 5).map((contract) => (
              <div key={contract.id}>
                <strong>{contract.rfps?.title || 'Advocacy contract'}</strong>
                <p className="muted">Status: {formatStatus(contract.status)}</p>
                <Link href={'/advocate/deliverables/' + contract.id}>Manage deliverables</Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
