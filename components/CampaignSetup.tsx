'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase-browser';

export default function CampaignSetup({ campaign, rfp, milestones, onUpdate }: {
  campaign: any; rfp: any; milestones: any[]; onUpdate: () => Promise<void>;
}) {
  const [rfpTitle, setRfpTitle] = useState('');
  const [budget, setBudget] = useState('');
  const [milestoneName, setMilestoneName] = useState('');
  const [milestoneAmount, setMilestoneAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const goal = Number(campaign.goal_cents || 0);
  const allocated = milestones.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0);

  async function addRfp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || rfp) return;
    const cents = Math.round(Number(budget) * 100);
    if (!rfpTitle.trim() || !Number.isFinite(cents) || cents < 1 || cents > goal) {
      setMessage('Enter an RFP title and a budget between $0.01 and the campaign goal.'); return;
    }
    const sb = createClient();
    if (!sb) { setMessage('The account service is unavailable.'); return; }
    setSaving(true); setMessage('');
    try {
      const { error } = await sb.from('rfps').insert({ campaign_id: campaign.id, slug: `rfp-${campaign.id}`, title: rfpTitle.trim(), budget_cents: cents, status: 'OPEN' });
      if (error) { setMessage(error.message); return; }
      setRfpTitle(''); setBudget(''); await onUpdate(); setMessage('RFP saved. It becomes available for bids when the campaign opens its RFP.');
    } catch { setMessage('Could not save the RFP. Check your connection and try again.'); }
    finally { setSaving(false); }
  }

  async function addMilestone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const cents = Math.round(Number(milestoneAmount) * 100);
    if (!milestoneName.trim() || !Number.isFinite(cents) || cents < 1 || allocated + cents > goal) {
      setMessage('Enter a milestone name and an amount that fits within the remaining campaign goal.'); return;
    }
    const sb = createClient();
    if (!sb) { setMessage('The account service is unavailable.'); return; }
    setSaving(true); setMessage('');
    try {
      const sequence = Math.max(0, ...milestones.map((item) => Number(item.sequence) || 0)) + 1;
      const { error } = await sb.from('campaign_milestones').insert({ campaign_id: campaign.id, name: milestoneName.trim(), amount_cents: cents, sequence });
      if (error) { setMessage(error.message); return; }
      setMilestoneName(''); setMilestoneAmount(''); await onUpdate(); setMessage('Milestone added.');
    } catch { setMessage('Could not save the milestone. Check your connection and try again.'); }
    finally { setSaving(false); }
  }

  return <section className="card" style={{ marginTop: 18 }}>
    <h2>Set up the draft campaign</h2>
    <p className="muted">Add an RFP and at least one milestone before sending the draft for review. This does not publish the campaign.</p>
    {!rfp && <form className="form" onSubmit={addRfp}>
      <h3>Create an RFP</h3>
      <label>RFP title<input value={rfpTitle} onChange={(e) => setRfpTitle(e.target.value)} maxLength={180} required /></label>
      <label>RFP budget in dollars<input type="number" min="0.01" max={goal / 100} step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} required /></label>
      <button className="btn" disabled={saving} type="submit">Save RFP</button>
    </form>}
    {rfp && <p>RFP saved: <strong>{rfp.title}</strong></p>}
    <form className="form" onSubmit={addMilestone}>
      <h3>Add a milestone</h3>
      <p className="muted">Allocated ${(allocated / 100).toFixed(2)} of ${(goal / 100).toFixed(2)}.</p>
      <label>Milestone name<input value={milestoneName} onChange={(e) => setMilestoneName(e.target.value)} maxLength={180} required /></label>
      <label>Milestone amount in dollars<input type="number" min="0.01" max={Math.max(0, goal - allocated) / 100} step="0.01" value={milestoneAmount} onChange={(e) => setMilestoneAmount(e.target.value)} required /></label>
      <button className="btn" disabled={saving || allocated >= goal} type="submit">Add milestone</button>
    </form>
    {message && <p role="status">{message}</p>}
  </section>;
}
