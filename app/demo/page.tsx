import Link from 'next/link';
import DemoJourney from '@/components/DemoJourney';

const steps = [
  { number: '01', title: 'Discover an issue', text: 'Browse legislation by issue area and record a support or oppose position for free.', href: '/legislation', action: 'Explore legislation' },
  { number: '02', title: 'Turn interest into action', text: 'Explore campaigns or propose a new campaign for review. Pledges in this MVP are test-only; no real payment is processed.', href: '/campaigns', action: 'Explore campaigns' },
  { number: '03', title: 'See the advocate experience', text: 'The advocate workspace brings together opportunities, bids, contracts and work updates. Availability depends on your account and demo data.', href: '/advocate/dashboard', action: 'Open advocate workspace' },
  { number: '04', title: 'Review the work', text: 'Try the illustrative ratification walkthrough to see how backers review completed work. Sample votes stay in this browser and do not change live records.', href: '/ratification?demo=ratification', action: 'Try the sample review' },
];

export default function DemoWalkthrough() {
  return (
    <>
      <div className="interior-intro">
      <div className="eyebrow">CIVICRAISE · DEMO WALKTHROUGH</div>
      <h1>From an issue to action</h1>
      <p className="muted">Follow the journey from discovering legislation to reviewing advocacy work. Some actions require sign-in; the sample review is available without changing campaign data.</p>
      </div>
      <DemoJourney />
      <h2>Explore the platform</h2>
      <div className="grid demo-steps">
        {steps.map((step) => (
          <section className="card" key={step.number}>
            <div className="eyebrow">STEP {step.number}</div>
            <h2>{step.title}</h2>
            <p className="muted">{step.text}</p>
            <Link className="btn" href={step.href}>{step.action}</Link>
          </section>
        ))}
      </div>
      <p className="muted">The Guide can answer common questions and collect notes. Email delivery depends on service configuration.</p>
    </>
  );
}
