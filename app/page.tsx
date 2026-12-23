import Link from 'next/link';
import Image from 'next/image';
import { ArrowDown, ArrowRight, BookOpen, ClipboardCheck, Compass, FileText, HeartHandshake, Landmark, MessageCircle, Search, Users } from 'lucide-react';
import './landing.css';

const steps = [
  { number: '01', icon: Search, title: 'Find your issue', text: 'Explore federal legislation by the issues you care about. Share whether you support or oppose a bill.' },
  { number: '02', icon: Users, title: 'Build momentum', text: 'Explore a campaign or propose a new one. Bring people together around a clear advocacy goal.' },
  { number: '03', icon: ClipboardCheck, title: 'Follow the work', text: 'See how advocates respond to campaign requests and how backers can review completed milestones.' },
];

const questions = [
  { q: 'Is this real money?', a: 'No. The current CivicRaise demo uses simulated pledges and bids. No real payments are collected or sent to advocates.' },
  { q: 'Do I have to pledge to explore legislation?', a: 'No. You can explore legislation and record a support or oppose position without making a pledge.' },
  { q: 'How does a campaign get started?', a: 'A signed-in user can submit a campaign proposal. An administrator reviews the proposal and configures the campaign before it is published.' },
  { q: 'Who does the advocacy work?', a: 'In the demo workflow, advocates can review open requests and submit test bids. Administrators verify advocates and select a bid.' },
];

export default function Home() {
  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby="home-title">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span /> A NEW WAY TO TAKE ACTION</div>
          <h1 id="home-title">Fund the change <em>you want to see.</em></h1>
          <p>Turn the issues you care about into collective action. CivicRaise connects people with advocates working on federal policy.</p>
          <div className="landing-actions">
            <Link className="landing-button landing-button-dark" href="/demo">Explore the demo <ArrowRight size={17} aria-hidden="true" /></Link>
            <a className="landing-button landing-button-light" href="#how-it-works">See how it works <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <div className="landing-demo-note"><span /> DEMO ENVIRONMENT <span className="landing-note-divider">/</span> TEST MONEY ONLY</div>
        </div>
        <div className="landing-hero-art">
          <Image src="/images/civicraise-community.jpg" alt="Illustration of people building a civic forum together" width={1200} height={900} priority sizes="(max-width: 800px) 100vw, 50vw" />
          <div className="landing-art-caption"><span>PEOPLE + PURPOSE</span><span>COLLECTIVE ACTION ↗</span></div>
        </div>
      </section>

      <div className="landing-anchor-nav" aria-label="On this page"><span>EXPLORE CIVICRAISE</span><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#about">About</a><a href="#faq">FAQ</a></div>

      <section className="landing-section" id="how-it-works">
        <div className="landing-heading"><div><div className="landing-eyebrow">THE BIG IDEA</div><h2>A clearer path from<br /><em>interest to action.</em></h2></div><p>Public policy affects all of us. CivicRaise is designed to help people find common ground and organize around the issues that matter to them.</p></div>
        <div className="landing-steps">{steps.map(({ number, icon: Icon, title, text }) => <article className="landing-step" key={number}><div className="landing-step-top"><span>{number} /</span><Icon size={27} strokeWidth={1.4} aria-hidden="true" /></div><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="landing-feature-section" id="features">
        <div className="landing-feature-intro"><div className="landing-eyebrow">MADE FOR PARTICIPATION</div><h2>Every step has<br /><em>a place.</em></h2><p>From your first look at a bill to the review of an advocate’s work, the demo brings the journey into one place.</p><Link className="landing-text-link" href="/demo">Take the product tour <ArrowRight size={16} aria-hidden="true" /></Link></div>
        <div className="landing-features"><article><div className="landing-feature-icon"><BookOpen size={23} aria-hidden="true" /></div><div><h3>Legislation, by issue</h3><p>Discover a curated selection of federal bills and share your position without making a pledge.</p><Link href="/legislation">Explore legislation <ArrowRight size={15} aria-hidden="true" /></Link></div></article><article><div className="landing-feature-icon"><Compass size={23} aria-hidden="true" /></div><div><h3>Campaigns with a purpose</h3><p>See campaign goals and progress, or propose an idea for administrative review.</p><Link href="/campaigns">Explore campaigns <ArrowRight size={15} aria-hidden="true" /></Link></div></article><article><div className="landing-feature-icon"><HeartHandshake size={23} aria-hidden="true" /></div><div><h3>An advocate workspace</h3><p>Advocates can discover requests, submit test bids, and share milestone deliverables.</p><Link href="/advocate/dashboard">For advocates <ArrowRight size={15} aria-hidden="true" /></Link></div></article><article><div className="landing-feature-icon"><FileText size={23} aria-hidden="true" /></div><div><h3>Backer review</h3><p>See how campaign backers can review submitted work and participate in ratification.</p><Link href="/ratification?demo=ratification">Try a sample review <ArrowRight size={15} aria-hidden="true" /></Link></div></article></div>
      </section>

      <section className="landing-pricing landing-section" id="pricing">
        <div><div className="landing-eyebrow">PRICING</div><h2>Start with the issue.<br /><em>Explore for free.</em></h2><p>Find legislation and share a position without a pledge. CivicRaise is currently a demo, so pricing for live campaigns and advocacy services has not been announced.</p><Link className="landing-button landing-button-dark" href="/legislation">Explore legislation <ArrowRight size={17} aria-hidden="true" /></Link></div>
        <aside className="landing-pricing-card"><div className="landing-pricing-top"><span>THE CURRENT EXPERIENCE</span><span>01 / DEMO</span></div><h3>Explore CivicRaise</h3><p>See how the platform connects people, campaigns, and advocates.</p><ul><li>Browse legislation by issue</li><li>Explore campaigns and sample reviews</li><li>Try simulated pledges and bids</li></ul><div className="landing-pricing-note">No real payments are processed in the demo.</div></aside>
      </section>

      <section className="landing-about" id="about"><div className="landing-about-mark"><Landmark size={54} strokeWidth={1.1} aria-hidden="true" /><span>CIVICRAISE / OUR PURPOSE</span></div><div><div className="landing-eyebrow">ABOUT CIVICRAISE</div><h2>More people.<br /><em>More possibility.</em></h2><p>CivicRaise is an emerging platform built around a simple idea: people should have a clearer way to organize around federal issues and follow the advocacy work they support.</p><p>Our demo brings that vision to life, from discovering legislation to reviewing a completed milestone.</p><Link className="landing-text-link" href="/demo">See the vision in action <ArrowRight size={16} aria-hidden="true" /></Link></div></section>

      <section className="landing-faq landing-section" id="faq"><div><div className="landing-eyebrow">GOOD TO KNOW</div><h2>A few things<br /><em>to know.</em></h2><p>Questions about the current experience? Start here.</p></div><div className="landing-faq-list">{questions.map(({ q, a }) => <details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div></section>
      <section className="landing-cta"><div><div className="landing-eyebrow">READY TO EXPLORE?</div><h2>Change starts<br /><em>with an idea.</em></h2><p>Discover the issues that matter to you and see what CivicRaise can do.</p></div><div className="landing-cta-actions"><Link className="landing-button landing-button-cream" href="/demo">Explore the demo <ArrowRight size={17} aria-hidden="true" /></Link><Link className="landing-cta-link" href="/campaigns/propose">Propose a campaign <ArrowRight size={17} aria-hidden="true" /></Link></div></section>
      <footer className="landing-footer"><strong>CIVICRAISE</strong><span>Fund the change you want to see.</span><div><Link href="/demo">Demo</Link><Link href="/legislation">Legislation</Link><a href="#faq">FAQ</a></div><span><MessageCircle size={15} aria-hidden="true" /> Questions? Open the CivicRaise Guide.</span></footer>
    </div>
  );
}