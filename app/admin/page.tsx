
'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase-browser';
import CampaignSetup from '@/components/CampaignSetup';

function toLocalDateTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function Admin() {
  const [user, setUser] = useState<any>(null);
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [campaign, setCampaign] = useState<any>(null);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [rfp, setRfp] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [ballot, setBallot] = useState<any>(null);
  const [deliverables, setDeliverables] = useState<any[]>([]);
  const [advocates, setAdvocates] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [ledgerError, setLedgerError] = useState('');
  const [campaignProposals, setCampaignProposals] = useState<any[]>([]);
  const [reviewingProposalId, setReviewingProposalId] = useState('');
  const [milestones, setMilestones] = useState<any[]>([]);
  const [dueDateDrafts, setDueDateDrafts] = useState<Record<string, string>>({});
  const [savingMilestoneId, setSavingMilestoneId] = useState('');
  const [milestoneMessage, setMilestoneMessage] = useState('');
  const [msg, setMsg] = useState('');

  const selection = useRef('');
  const requestNumber = useRef(0);
  const [campaignLoading, setCampaignLoading] = useState(false);
  const [campaignError, setCampaignError] = useState('');

  async function loadCampaign(campaignId: string) {
    const seq = ++requestNumber.current;
    selection.current = campaignId;
    setSelectedCampaignId(campaignId);
    setCampaignError('');
    setCampaignLoading(Boolean(campaignId));
    setCampaign(null);
    setRfp(null);
    setBids([]);
    setContracts([]);
    setBallot(null);
    setDeliverables([]);
    setMilestones([]);
    setDueDateDrafts({});
    setMilestoneMessage('');
    if (!campaignId) return;

    try {
      const sb = createClient();
      if (!sb) throw new Error();
      const [c, m, r, ballotResult, work] = await Promise.all([
        sb.from('campaigns').select('*').eq('id', campaignId).single(),
        sb.from('campaign_milestones').select('*').eq('campaign_id', campaignId).order('sequence'),
        sb.from('rfps').select('*').eq('campaign_id', campaignId).maybeSingle(),
        sb.from('ratification_ballots').select('*').eq('campaign_id', campaignId)
          .order('opened_at', { ascending: false }).limit(1).maybeSingle(),
        sb.from('deliverables').select('*,campaign_milestones(name),contracts!inner(advocate_id,rfps!inner(campaign_id))')
          .eq('contracts.rfps.campaign_id', campaignId).order('submitted_at', { ascending: false }),
      ]);
      if (seq !== requestNumber.current) return;
      if (!c.data || c.error || m.error || r.error || ballotResult.error || work.error) throw new Error();
      if (r.data) {
        const [bidRows, contractRows] = await Promise.all([
          sb.from('bids').select('*').eq('rfp_id', r.data.id).order('created_at'),
          sb.from('contracts').select('*').eq('rfp_id', r.data.id),
        ]);
        if (seq !== requestNumber.current) return;
        if (bidRows.error || contractRows.error) throw new Error();
        setBids(bidRows.data || []);
        setContracts(contractRows.data || []);
      }
      setCampaign(c.data);
      setRfp(r.data);
      setMilestones(m.data || []);
      setDueDateDrafts(Object.fromEntries((m.data || []).map((item: any) => [
        item.id, toLocalDateTime(item.due_at),
      ])));
      setBallot(ballotResult.data);
      setDeliverables(work.data || []);
    } catch {
      if (seq === requestNumber.current) setCampaignError('Could not load all campaign details. Actions are unavailable.');
    } finally {
      if (seq === requestNumber.current) setCampaignLoading(false);
    }
  }

  async function load() {
    const sb = createClient();
    if (!sb) return;

    const { data: auth } = await sb.auth.getUser();
    const currentUser = auth.user;

    setUser(currentUser);

    if (!currentUser) return;

    const { data: p } = await sb
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle();

    setProfile(p);
    if (p?.role !== 'admin') {
      setLedgerEntries([]);
      return;
    }

    const { data: cs } = await sb
      .from('campaigns')
      .select('*')
      .order('created_at', { ascending: false });

    const availableCampaigns = cs || [];
    setCampaigns(availableCampaigns);

    const { data: av } = await sb
      .from('advocate_profiles')
      .select('*')
      .order('created_at', { ascending: false });

    setAdvocates(av || []);

    if (p?.role === 'admin') {
      const [{ data: events }, { data: proposals }, { data: ledger, error: ledgerLoadError }] = await Promise.all([
        sb.from('audit_events')
          .select('id,event_type,entity_type,entity_id,payload,created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        sb.from('campaign_proposals')
          .select('id,submitted_by,bill,title,objective,proposed_goal_cents,issue_areas,source_url,created_at')
          .eq('status', 'SUBMITTED')
          .order('created_at', { ascending: true }),
        sb.from('ledger_entries')
          .select('id,campaign_id,entry_type,amount_cents,reference_type,reference_id,created_at,campaigns(title)')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);
      setLedgerEntries(ledger || []);
      setLedgerError(ledgerLoadError ? 'Could not load test-money ledger. Retry after checking database access.' : '');
      setAuditEvents(events || []);
      setCampaignProposals(proposals || []);
    } else {
      setAuditEvents([]);
      setCampaignProposals([]);
    }

    if (availableCampaigns.length) {
      const existingSelection = availableCampaigns.find(
        (item) => item.id === selection.current
      );

      const preferredCampaign =
        availableCampaigns.find((item) => item.slug === 'hr-5602-demo') ||
        availableCampaigns[0];

      await loadCampaign(
        existingSelection?.id || preferredCampaign.id
      );
    } else {
      await loadCampaign('');
    }
  }

  useEffect(() => {
    void load().finally(() => setLoadingAdmin(false));
  }, []);

  async function selectBid(id: string) {
    const r = await fetch('/api/admin/select-bid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bidId: id }),
    });

    const j = await r.json();
    setMsg(j.message || 'Bid selection request completed.');
    await load();
  }

  async function advance(status: string) {
    if (!campaign) return;

    const r = await fetch('/api/admin/advance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignId: campaign.id, status }),
    });

    const j = await r.json();
    setMsg(j.message || 'Campaign update request completed.');
    await load();
  }

  async function verifyAdvocate(id: string, status: string) {
    const r = await fetch('/api/admin/advocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ advocateId: id, status }),
    });

    const j = await r.json();
    setMsg(j.message || 'Advocate verification request completed.');
    await load();
  }

  async function reviewCampaignProposal(id: string, decision: 'APPROVED' | 'DECLINED') {
    const sb = createClient();
    if (!sb || reviewingProposalId) return;
    setReviewingProposalId(id);
    const { data, error } = await sb.rpc('admin_review_campaign_proposal', {
      p_proposal_id: id,
      p_decision: decision,
      p_note: null,
    });
    setReviewingProposalId('');
    if (error) {
      setMsg('Could not review the proposal. Apply the campaign intake migration first. ' + error.message);
      return;
    }
    setMsg(data?.message || 'Campaign proposal review completed.');
    await load();
  }

  async function saveMilestoneDueDate(milestoneId: string) {
    const sb = createClient();
    if (!sb) return;

    const value = dueDateDrafts[milestoneId] || '';
    const dueAt = value ? new Date(value).toISOString() : null;
    setSavingMilestoneId(milestoneId);
    setMilestoneMessage('');

    const { data, error } = await sb.rpc('admin_set_milestone_due_at', {
      p_milestone_id: milestoneId,
      p_due_at: dueAt,
    });

    setSavingMilestoneId('');
    if (error) {
      setMilestoneMessage('Could not save the deadline. Apply the milestone deadline migration first. ' + error.message);
      return;
    }
    if (data?.ok === false) {
      setMilestoneMessage(data.message || 'The deadline was not saved.');
      return;
    }

    setMilestones((rows) => rows.map((item) =>
      item.id === milestoneId ? { ...item, due_at: dueAt } : item
    ));
    setMilestoneMessage(data?.message || 'Milestone deadline saved.');
  }

  async function finalize() {
    if (!ballot) return;

    const r = await fetch('/api/ratification/finalize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ballotId: ballot.id }),
    });

    const j = await r.json();
    setMsg(j.message || 'Ballot finalization request completed.');
    await load();
  }

  if (loadingAdmin) {
    return <><div className="eyebrow">ADMIN · MVP</div><h1>Operations console</h1><p className="muted">Loading your account…</p></>;
  }

  if (!user) {
    return (
      <>
        <div className="interior-intro"><div className="eyebrow">ADMIN · MVP</div>
        <h1>Operations console</h1></div>
        <p className="muted">Sign in with your test admin account.</p>
        <Link href="/auth" className="btn primary">Sign in</Link>
      </>
    );
  }

  if (profile?.role !== 'admin') {
    return (
      <>
        <div className="interior-intro"><div className="eyebrow">ADMIN · MVP</div>
        <h1>Operations console</h1></div>
        <div className="notice">
          This page requires administrator access.
        </div>
      </>
    );
  }

  return (
    <>
      <div className="interior-intro"><div className="eyebrow">ADMIN · MVP</div>
      <h1>Operations console</h1></div>

      <div className="admin-quicklinks"><Link href="/admin/insights" className="btn primary">Beta insights & feedback</Link><Link href="/admin/demo-personas" className="btn">Demo testers</Link><Link href="/admin/invitations" className="btn">Beta invitations</Link><Link href="/admin/disputes" className="btn">Dispute queue</Link><Link href="/admin/discussions" className="btn">Bill boards &amp; sponsors</Link></div><nav className="admin-section-nav" aria-label="Administration sections"><a href="#proposals">Proposals</a><a href="#campaign">Campaign setup</a><a href="#bids">Bids</a><a href="#lobbyists">Lobbyists</a><a href="#delivery">Delivery & review</a><a href="#ledger">Ledger</a><a href="#audit">Audit</a></nav>

      {msg && <div className="notice">{msg}</div>}

      <section id="proposals" className="card admin-section-target" style={{ marginBottom: 18 }}>
        <h2>Campaign proposals</h2>
        <p className="muted">Approve creates a DRAFT campaign for admin setup; it does not publish the campaign or open pledges.</p>
        {campaignProposals.length === 0 ? <p className="muted">No proposals awaiting review.</p> : (
          <div className="proposal-list">
            {campaignProposals.map((proposal) => (
              <article key={proposal.id}>
                <div className="eyebrow">{proposal.bill || 'Bill not specified'} · Submitted {new Date(proposal.created_at).toLocaleDateString()}</div>
                <h3>{proposal.title}</h3>
                <p>{proposal.objective}</p>
                <p className="muted">Proposed target: ${(Number(proposal.proposed_goal_cents || 0) / 100).toLocaleString()}</p>
                <p className="muted">Issue areas: {(proposal.issue_areas || []).join(', ') || 'Not specified'}</p>
                {proposal.source_url && <p><a href={proposal.source_url} target="_blank" rel="noreferrer">Open public source</a></p>}
                <div className="actions">
                  {Number(proposal.proposed_goal_cents)<500000&&<p className="muted">Below the new $5,000 minimum. Decline and ask the submitter to resubmit with an updated goal.</p>}
                  <button className="btn primary" disabled={Boolean(reviewingProposalId)||Number(proposal.proposed_goal_cents)<500000} onClick={() => void reviewCampaignProposal(proposal.id, 'APPROVED')}>{reviewingProposalId === proposal.id ? 'Reviewing…' : 'Approve and create draft'}</button>
                  <button className="btn" disabled={Boolean(reviewingProposalId)} onClick={() => void reviewCampaignProposal(proposal.id, 'DECLINED')}>Decline</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div id="campaign" className="card admin-section-target" style={{ marginBottom: 18 }}>
        <label htmlFor="campaign-select">
          <strong>Active campaign</strong>
        </label>
        <select
          id="campaign-select"
          className="input"
          value={selectedCampaignId}
          onChange={(e) => loadCampaign(e.target.value)}
          style={{ display: 'block', width: '100%', marginTop: 8 }}
        >
          {campaigns.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} · {item.status}
            </option>
          ))}
        </select>
        {campaignLoading && <p role="status">Loading campaign details…</p>}
        {campaignError && <p role="alert">{campaignError} <button className="btn" onClick={() => loadCampaign(selectedCampaignId)}>Retry</button></p>}
        <p className="muted">
          Actions below apply to the selected campaign and its associated RFP.
        </p>
      </div>

      <div className="grid admin-stage-grid">
        <div className="card">
          <div className="eyebrow">CAMPAIGN</div>
          <h2>{campaign?.title || 'No campaign selected'}</h2>
          <p>Status: <strong>{campaign?.status || 'N/A'}</strong></p>
          <div className="actions">
            {campaign?.status === 'DRAFT' && <button className="btn primary" onClick={() => advance('UNDER_REVIEW')} disabled={!rfp || milestones.length === 0 || milestones.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0) !== Number(campaign.goal_cents || 0)}>Send for review</button>}
            {campaign?.status === 'UNDER_REVIEW' && <button className="btn primary" onClick={() => advance('PUBLISHED')}>Publish campaign</button>}
            {campaign?.status === 'FUNDING' && <button className="btn primary" onClick={() => advance('FUNDED')}>Mark funded</button>}
            {campaign?.status === 'FUNDED' && <button className="btn primary" onClick={() => advance('RFP_OPEN')}>Open RFP</button>}
            {campaign?.status === 'RFP_OPEN' && <button className="btn primary" onClick={() => advance('BID_REVIEW')}>Start bid review</button>}
          </div>
          <p className="muted">
            {campaign?.status === 'DRAFT'
              ? 'Add an RFP and milestones totaling the campaign goal, then send it for review.'
              : campaign?.status === 'UNDER_REVIEW'
                ? 'Publish this campaign when it is ready for test pledges.'
              : campaign?.status === 'FUNDING'
              ? 'Mark the campaign funded to open its RFP.'
              : campaign?.status === 'FUNDED'
                ? 'Open the RFP to accept bids.'
                : campaign?.status === 'RFP_OPEN'
                  ? 'Start bid review before selecting a bid.'
                  : campaign?.status === 'BID_REVIEW'
                    ? 'Review submitted bids and select one below.'
                    : 'Workflow actions are enabled only when valid for the campaign status.'}
          </p>
        </div>

        <div className="card">
          <div className="eyebrow">RFP</div>
          <h2>{rfp?.title || 'No RFP for this campaign'}</h2>
          <p>{bids.length} bid(s) submitted</p>
        </div>
      </div>

      {campaign?.status === 'DRAFT' && <CampaignSetup key={campaign.id} campaign={campaign} rfp={rfp} milestones={milestones} onUpdate={load} />}

      <div className="card" style={{ marginTop: 18 }}>
        <h2>Milestone schedule</h2>
        <p className="muted">Set or clear a due date for each campaign milestone. Changes are recorded in the audit log.</p>
        {milestoneMessage && <p className="muted">{milestoneMessage}</p>}
        {milestones.length === 0 ? (
          <p className="muted">No milestones configured for this campaign yet.</p>
        ) : (
          <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
            <thead>
              <tr><th>Milestone</th><th>Amount</th><th>Due date and time</th><th></th></tr>
            </thead>
            <tbody>
              {milestones.map((item) => (
                <tr key={item.id}>
                  <td>{item.sequence}. {item.name}</td>
                  <td>${(item.amount_cents / 100).toLocaleString()}</td>
                  <td>
                    <input
                      aria-label={'Due date for ' + item.name}
                      type="datetime-local"
                      value={dueDateDrafts[item.id] ?? toLocalDateTime(item.due_at)}
                      onChange={(event) => setDueDateDrafts((drafts) => ({
                        ...drafts,
                        [item.id]: event.target.value,
                      }))}
                    />
                  </td>
                  <td>
                    <button
                      className="btn"
                      onClick={() => saveMilestoneDueDate(item.id)}
                      disabled={savingMilestoneId === item.id}
                    >
                      {savingMilestoneId === item.id ? 'Saving…' : 'Save deadline'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></>
        )}
      </div>

      <div id="bids" className="card admin-section-target" style={{ marginTop: 18 }}>
        <h2>Bid review</h2>
        {bids.length === 0 ? (
          <p className="muted">No bids for this campaign.</p>
        ) : (
          <div className="admin-bid-list">
            {bids.map((bid) => {
              const advocate = advocates.find((item) => item.id === bid.advocate_id);
              const name = advocate?.firm_name?.trim() || `Advocate ${bid.advocate_id}`;
              return (
                <article className="admin-bid" key={bid.id}>
                  <h3>{name}</h3>
                  <p><strong>Bid:</strong> ${(bid.amount_cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · <strong>Status:</strong> {bid.status}</p>
                  <p><strong>Proposal</strong></p>
                  <p className="admin-bid-proposal">{bid.proposal?.trim() || 'No proposal provided.'}</p>
                  {bid.status === 'SUBMITTED' && (
                    <button className="btn primary" onClick={() => selectBid(bid.id)} disabled={campaign?.status !== 'BID_REVIEW' || rfp?.status !== 'OPEN'} aria-label={`Select bid from ${name}`}>
                      Select bid
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div id="lobbyists" className="card admin-section-target" style={{ marginTop: 18 }}>
        <h2>Advocate verification</h2>
        {advocates.length === 0 ? (
          <p className="muted">No advocate profiles yet.</p>
        ) : (
          <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
            <thead>
              <tr><th>Firm</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {advocates.map((a) => (
                <tr key={a.id}>
                  <td>{a.firm_name}</td>
                  <td>{a.verification_status}</td>
                  <td>
                    {a.verification_status !== 'verified' && (
                      <button
                        className="btn primary"
                        onClick={() => verifyAdvocate(a.id, 'verified')}
                      >
                        Verify
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></>
        )}
      </div>

      <div id="delivery" className="card admin-section-target" style={{ marginTop: 18 }}>
        <h2>Contracts</h2>
        {contracts.length === 0 ? (
          <p className="muted">No contract yet. Select a bid to create one.</p>
        ) : (
          contracts.map((item) => (
            <p key={item.id}>
              <strong>{item.id}</strong> · {item.status} · Advocate {item.advocate_id}
            </p>
          ))
        )}
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <h2>Deliverables</h2>
        {deliverables.length === 0 ? (
          <p className="muted">No deliverables submitted for this campaign.</p>
        ) : (
          <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
            <thead>
              <tr><th>Milestone</th><th>Status</th><th>Submitted</th></tr>
            </thead>
            <tbody>
              {deliverables.map((d) => (
                <tr key={d.id}>
                  <td>{d.campaign_milestones?.name || d.milestone_id}</td>
                  <td>{d.status}</td>
                  <td>{d.submitted_at ? new Date(d.submitted_at).toLocaleString() : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table></>
        )}
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <h2>Ratification</h2>
        <p className="muted">Thresholds: 60% quorum, 85% affirmative approval.</p>
        {ballot ? (
          <>
            <p>Ballot: {ballot.status}</p>
            <button className="btn primary" onClick={finalize} disabled={ballot.status !== 'OPEN' || campaign?.status !== 'BACKER_REVIEW'}>Finalize ballot</button>
          </>
        ) : (
          <p>No ballot found for this campaign.</p>
        )}
      </div>

      <section id="ledger" className="card admin-section-target" style={{ marginTop: 18 }}>
        <h2>Test-money ledger</h2>
        <p className="muted">Latest 100 entries across campaigns. All transactions are simulated; no real funds are collected or disbursed.</p>
        {ledgerError ? <p role="alert">{ledgerError}</p> : ledgerEntries.length === 0 ? (
          <p className="muted">No test-money entries recorded.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
              <thead><tr><th>Campaign</th><th>Type</th><th>Test amount</th><th>Reference</th><th>Time</th></tr></thead>
              <tbody>{ledgerEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.campaigns?.title || entry.campaign_id || 'Unassigned'}</td>
                  <td>{String(entry.entry_type).replace(/_/g, ' ')}</td>
                  <td>{(Number(entry.amount_cents) / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</td>
                  <td>{entry.reference_type || '—'}{entry.reference_id && <small> · {entry.reference_id}</small>}</td>
                  <td>{new Date(entry.created_at).toLocaleString()}</td>
                </tr>
              ))}</tbody>
            </table></>
          </div>
        )}
      </section>

      <div id="audit" className="card admin-section-target" style={{ marginTop: 18 }}>
        <h2>Audit log</h2>
        {auditEvents.length === 0 ? (
          <p className="muted">No audit events recorded.</p>
        ) : (
          <><p className="mobile-table-hint">Swipe left to see more columns.</p>
          <table tabIndex={0}>
            <thead>
              <tr><th>Event</th><th>Entity</th><th>Details</th><th>Time</th></tr>
            </thead>
            <tbody>
              {auditEvents.map((event) => (
                <tr key={event.id}>
                  <td>{event.event_type}</td>
                  <td>{event.entity_type}{event.entity_id && <small> · {event.entity_id}</small>}</td>
                  <td><code>{JSON.stringify(event.payload || {})}</code></td>
                  <td>{event.created_at ? new Date(event.created_at).toLocaleString() : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table></>
        )}
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <h2>Disputes</h2>
        <p className="muted">Review and resolve deliverable disputes before release.</p>
        <Link href="/admin/disputes" className="btn">Open dispute queue</Link>
      </div>
    </>
  );
}
