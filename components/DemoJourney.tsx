'use client';

import { useState } from 'react';
import Link from 'next/link';

const labels = ['Discover', 'Fund', 'Hire', 'Review', 'Result'];

export default function DemoJourney() {
  const [step, setStep] = useState(0);
  const [stance, setStance] = useState<'support' | 'oppose' | null>(null);
  const [review, setReview] = useState<'approve' | 'challenge' | null>(null);

  function reset() { setStep(0); setStance(null); setReview(null); }

  return <section className="card" aria-labelledby="sample-journey-heading" style={{ marginBottom: 24 }}>
    <div className="eyebrow">INTERACTIVE EXAMPLE · ABOUT 2 MINUTES</div>
    <h2 id="sample-journey-heading">Follow one campaign from idea to review</h2>
    <p className="muted">A fictional right-to-repair example shows how the parts connect. Your choices stay on this page; no campaign, pledge, bid, vote, or payment is created.</p>
    <p className="muted">Step {step + 1} of {labels.length}: <strong>{labels[step]}</strong></p>
    <div aria-live="polite">
      {step === 0 && <div>
        <h3>1. Discover an issue</h3>
        <p>Farmers want more options to repair their equipment. Imagine a proposal to improve access to repair information.</p>
        <p>How would you respond to this sample proposal?</p>
        <div className="actions"><button type="button" className={stance === 'support' ? 'btn primary' : 'btn'} aria-pressed={stance === 'support'} onClick={() => setStance('support')}>Support</button><button type="button" className={stance === 'oppose' ? 'btn primary' : 'btn'} aria-pressed={stance === 'oppose'} onClick={() => setStance('oppose')}>Oppose</button></div>
        <p className="muted">Either choice is free and does not create a pledge.</p>
      </div>}
      {step === 1 && <div>
        <h3>2. Fund a campaign</h3>
        <p>A supporter proposes an advocacy campaign. After admin review, people can make test pledges toward its funding goal.</p>
        <p><strong>Example:</strong> 100 people pledge a simulated $100 each toward a $10,000 goal. No real money changes hands.</p>
      </div>}
      {step === 2 && <div>
        <h3>3. Invite an advocate</h3>
        <p>Once funded, the campaign opens an RFP describing the work and budget. Advocates submit proposals, and an admin reviews bids and selects a verified advocate.</p>
        <p><strong>Example:</strong> An advocate proposes a policy analysis and congressional outreach within the campaign budget.</p>
      </div>}
      {step === 3 && <div>
        <h3>4. Review completed work</h3>
        <p>The advocate submits a policy analysis for the first milestone. Eligible backers review the work against the campaign objective.</p>
        <p>For this example, what would you choose?</p>
        <div className="actions"><button type="button" className={review === 'approve' ? 'btn primary' : 'btn'} aria-pressed={review === 'approve'} onClick={() => setReview('approve')}>Approve</button><button type="button" className={review === 'challenge' ? 'btn primary' : 'btn'} aria-pressed={review === 'challenge'} onClick={() => setReview('challenge')}>Challenge</button></div>
        <p className="muted">A real ballot considers eligible backers together and uses pledge-weighted thresholds. This sample is not a real vote.</p>
      </div>}
      {step === 4 && <div>
        <h3>5. See what happens next</h3>
        <p>You chose to <strong>{review === 'approve' ? 'approve' : 'challenge'}</strong> the sample work. One choice alone does not determine the outcome of an actual ballot.</p>
        <p>If a milestone is ratified, the campaign can move to the next milestone; after the final milestone, it can move to simulated disbursement pending. Rejected work may require a cure.</p>
        <div className="actions"><Link className="btn" href="/ratification?demo=ratification">Try the sample ballot</Link><Link className="btn" href="/legislation">Explore legislation</Link></div>
      </div>}
    </div>
    <div className="actions" style={{ marginTop: 18 }}>
      {step > 0 && <button type="button" className="btn" onClick={() => setStep((current) => current - 1)}>Back</button>}
      {step < 4 && <button type="button" className="btn primary" disabled={(step === 0 && !stance) || (step === 3 && !review)} onClick={() => setStep((current) => current + 1)}>Continue</button>}
      {step === 4 && <button type="button" className="btn" onClick={reset}>Start example again</button>}
    </div>
  </section>;
}
