'use client';

import { useState, type FormEvent } from 'react';

const opportunities = [
  { id: 'repair', title: 'Agricultural equipment right to repair', budget: 20000, scope: 'Develop a federal advocacy strategy and brief congressional staff on farmers’ repair access.' },
  { id: 'veterans', title: 'Veterans’ access to mental health care', budget: 15000, scope: 'Research barriers to care and recommend federal policy improvements for veterans.' },
];

export default function PracticeBidOpportunities() {
  const [selected, setSelected] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [proposal, setProposal] = useState('');
  const [recorded, setRecorded] = useState<Record<string, { amount: number; proposal: string }>>({});
  const [message, setMessage] = useState('');
  const active = opportunities.find((item) => item.id === selected);
  const numericAmount = Number(amount);
  const valid = !!active && Number.isFinite(numericAmount) && numericAmount > 0 && numericAmount <= active.budget && proposal.trim().length >= 20;

  function selectOpportunity(id: string) {
    setSelected(id);
    setAmount(recorded[id] ? String(recorded[id].amount) : '');
    setProposal(recorded[id]?.proposal || '');
    setMessage('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !valid) return;
    setRecorded((current) => ({ ...current, [active.id]: { amount: numericAmount, proposal: proposal.trim() } }));
    setMessage(`Practice bid recorded for ${active.title}.`);
    setSelected(null); setAmount(''); setProposal('');
  }

  return (
    <section aria-labelledby="practice-opportunities-heading" style={{ marginTop: 22 }}>
      <h4 id="practice-opportunities-heading">Try a sample bid</h4>
      <p className="muted">These are fictional opportunities for the demo. Practice bids stay on this page and are not sent, saved to your account, or reviewed.</p>
      <div style={{ display: 'grid', gap: 14 }}>
        {opportunities.map((item) => (
          <div className="card" key={item.id}>
            <strong>{item.title}</strong>
            <p className="muted">Sample opportunity · Open for practice · Budget up to ${item.budget.toLocaleString()}</p>
            <p>{item.scope}</p>
            {recorded[item.id] && <p>Practice bid: ${recorded[item.id].amount.toLocaleString()} · Recorded for this visit</p>}
            <button type="button" className="btn" onClick={() => selectOpportunity(item.id)}>
              {recorded[item.id] ? 'Revise practice bid' : 'Place practice bid'}
            </button>
          </div>
        ))}
      </div>
      {active && (
        <form className="form" onSubmit={submit} style={{ marginTop: 16 }}>
          <h4>Practice bid: {active.title}</h4>
          <label>Bid amount in dollars
            <input type="number" min="0.01" max={active.budget} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </label>
          <label>Proposal
            <textarea rows={4} minLength={20} maxLength={5000} value={proposal} onChange={(event) => setProposal(event.target.value)} placeholder="Describe your approach and relevant experience." required />
          </label>
          <p className="muted">Use at least 20 characters. Your bid may not exceed the sample budget.</p>
          <div className="actions">
            <button type="submit" className="btn primary" disabled={!valid}>Record practice bid</button>
            <button type="button" className="btn" onClick={() => setSelected(null)}>Cancel</button>
          </div>
        </form>
      )}
      {message && <p role="status" aria-live="polite">{message}</p>}
    </section>
  );
}
