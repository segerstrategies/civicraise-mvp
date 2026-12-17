import Link from 'next/link';

const steps = [
  { number: '01', title: 'Find your cause', text: 'Explore legislation by issue, share your position, and discover campaigns that matter to you.' },
  { number: '02', title: 'Power a campaign', text: 'Bring people together around a shared goal and fund defined advocacy work.' },
  { number: '03', title: 'Follow the work', text: 'See how advocates deliver on campaign milestones and review completed work.' },
];

export default function Home() {
  return <div className="home-page">
    <section className="home-hero">
      <div className="home-hero-copy">
        <div className="home-kicker"><span /> A NEW WAY TO TAKE ACTION</div>
        <h1>Fund the change<br /><em>you want to see.</em></h1>
        <p>Turn the issues you care about into collective action. CivicRaise connects people with qualified advocates to move federal policy forward.</p>
        <div className="home-actions">
          <Link className="btn primary" href="/demo">See how it works <span aria-hidden="true">↗</span></Link>
          <Link className="btn home-secondary" href="/campaigns">Explore campaigns <span aria-hidden="true">→</span></Link>
        </div>
        <p className="home-demo-note">Demo environment · Uses test money, not real payments</p>
      </div>
      <aside className="home-visual" aria-label="How CivicRaise connects people and advocacy">
        <div className="visual-top"><span>THE CIVICRAISE APPROACH</span><span>✳</span></div>
        <div className="visual-orbit" aria-hidden="true"><div className="visual-orbit-inner"><span>IDEAS</span><strong>→</strong><span>ACTION</span></div></div>
        <div className="visual-bottom"><span>Built for collective progress</span><span>01 — 03</span></div>
      </aside>
    </section>
    <section className="home-how">
      <div className="home-section-heading"><div><div className="eyebrow">FROM INTEREST TO IMPACT</div><h2>Change starts here.</h2></div><p>A clearer path from the issues you care about to meaningful advocacy.</p></div>
      <div className="home-steps">{steps.map(step => <article className="home-step" key={step.number}><span className="step-number">{step.number} /</span><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
    </section>
    <section className="home-explore"><div><div className="eyebrow">YOUR NEXT STEP</div><h2>Find the issues that move you.</h2><p>Explore legislation, start a campaign, or see your activity in one place.</p></div><div className="home-explore-links"><Link href="/legislation">Explore legislation <span>↗</span></Link><Link href="/dashboard">Open your dashboard <span>↗</span></Link><Link href="/advocate/dashboard">For advocates <span>↗</span></Link></div></section>
  </div>;
}
