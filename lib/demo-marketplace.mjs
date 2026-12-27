import { beforeDeadline } from './submissions.mjs';
export const DEMO_CAMPAIGN_SLUGS = ['demo-simulation-repair-access','demo-simulation-community-health','demo-simulation-technology-access','demo-simulation-advocacy-rfp'];
const permitted = (campaigns, state) => new Set(campaigns.filter(c=>DEMO_CAMPAIGN_SLUGS.includes(c.slug)&&c.title?.startsWith('DEMO — ')&&c.status===state).map(c=>c.id));
export function selectDemoRfps(campaigns, rfps, prior, now=Date.now()) {
  const ids=permitted(campaigns,'RFP_OPEN');
  const seen=new Set(prior.map(b=>b.rfp_id));
  return rfps.filter(r=>ids.has(r.campaign_id)&&r.status==='OPEN'&&r.title?.startsWith('DEMO — ')&&Number.isSafeInteger(Number(r.budget_cents))&&Number(r.budget_cents)>=100&&beforeDeadline(r.deadline,now)&&!seen.has(r.id)).slice(0,2);
}
export function selectDemoBallots(campaigns, ballots, pledges, votes) {
  const ids=permitted(campaigns,'BACKER_REVIEW');
  const funded=new Set(pledges.filter(p=>p.provider_reference?.startsWith('DEMO-PERSONA-V1-')).map(p=>p.campaign_id));
  const seen=new Set(votes.map(v=>v.ballot_id));
  return ballots.filter(b=>ids.has(b.campaign_id)&&funded.has(b.campaign_id)&&b.status==='OPEN'&&b.deliverable_id&&!seen.has(b.id)).slice(0,2);
}
