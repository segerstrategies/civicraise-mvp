import { createClient } from '@supabase/supabase-js';
import { selectDemoRfps, selectDemoBallots, DEMO_CAMPAIGN_SLUGS } from './demo-marketplace.mjs';
import { demoProposalCandidate } from './demo-proposals.mjs';
export const DEMO_RUNNER_VERSION='managed-v4-individual-notes';
export function validateDemoConfig({url,key,expectedRef,creds}) {
  if (!url || !key || !expectedRef || new URL(url).protocol !== 'https:' || new URL(url).hostname !== expectedRef+'.supabase.co' || !['ydnznicjouoknfgxziws','jfzibywgvuehnjkeeojh'].includes(expectedRef)) throw new Error('Confirmed demo project required.');
  if (!Array.isArray(creds) || creds.length!==10 || creds.some((c,i)=>c.email!==`demo-civicraise-${String(i+1).padStart(2,'0')}@civicraise-test.invalid` || typeof c.password!=='string' || c.password.length<12)) throw new Error('Expected ten ordered fictional accounts.');
}
/** Resolve the labeled simulation cohort and fail closed if ordered demo membership changes. */
export function resolveDemoCohort(index, affiliation) {
  if (!Number.isInteger(index) || index < 0 || index >= 10) throw new Error('Invalid demo persona.');
  if (index === 9 && affiliation === 'Lobbyist') return 'lobbyist';
  if (index < 9 && ['Republican', 'Democrat', 'Independent'].includes(affiliation)) return 'constituents';
  throw new Error('Demo cohort mismatch; refusing to run.');
}

async function runLobbyistActivity(sb, userId, record) {
  // Read public legislative records and reserved simulated campaign/RFP data only.
  const { data: bills, error: billError } = await sb.from('legislation_items')
    .select('bill_code,title,source_url').eq('published', true).order('bill_code').limit(100);
  if (billError || !Array.isArray(bills)) throw billError || new Error('Legislation review unavailable.');
  record({ action: 'lobbyist_legislative_review', bills_reviewed: bills.length });
  const demoCampaigns = await sb.from('campaigns').select('id,slug,title,status').in('slug', DEMO_CAMPAIGN_SLUGS);
  if (demoCampaigns.error || !Array.isArray(demoCampaigns.data)) throw demoCampaigns.error || new Error('Demo campaign review unavailable.');
  const eligible = demoCampaigns.data.filter(c => DEMO_CAMPAIGN_SLUGS.includes(c.slug) && c.title.startsWith('DEMO — '));
  record({ action:'lobbyist_campaign_review', campaigns_reviewed:eligible.length });
  const ids = eligible.map(c => c.id);
  if (!ids.length) return;
  const [rfps, prior] = await Promise.all([
    sb.from('rfps').select('id,campaign_id,title,budget_cents,status,deadline').in('campaign_id', ids).order('id'),
    sb.from('bids').select('rfp_id').eq('advocate_id',userId),
  ]);
  if (rfps.error || prior.error) throw rfps.error || prior.error;
  for (const rfp of selectDemoRfps(eligible, rfps.data ?? [], prior.data ?? [])) {
    const amount = Math.min(8000, Number(rfp.budget_cents));
    const bid = await sb.from('bids').insert({ rfp_id:rfp.id, advocate_id:userId, amount_cents:amount, proposal:'Fictional DEMO-only lobbyist proposal: research, briefing and reviewable deliverable; no external services or outreach.' });
    if (bid.error) throw bid.error;
    record({ action:'lobbyist_demo_bid', rfp_id:rfp.id, amount_cents:amount });
  }
}

export async function runDemoPersonas({url,key,expectedRef,creds,proposalsOnly=false,testDayIndex, onAction=()=>{}, persistNotes=false, clientFactory=createClient}) {
validateDemoConfig({url,key,expectedRef,creds});
let completed=0; const failures=[]; const reports=[];
const cohorts={constituents:{expected:9,completed:0,counts:{},failures:[]},lobbyist:{expected:1,completed:0,counts:{},failures:[]}};
const fail=(cohort,entry)=>{const failure={...entry,cohort};failures.push(failure);cohorts[cohort].failures.push(failure);};
const complete=cohort=>{completed++;cohorts[cohort].completed++;};
const slugList = DEMO_CAMPAIGN_SLUGS.slice(0,3);
const day = new Date().toISOString().slice(0, 10);
let dayIndex = Math.floor(Date.now() / 86400000);
if (testDayIndex) {
  if (expectedRef !== 'ydnznicjouoknfgxziws' || !proposalsOnly || !/^\d+$/.test(testDayIndex)) throw new Error('Test-day overrides are restricted to staging proposal tests.');
  dayIndex = Number(testDayIndex);
}

const marker = 'DEMO-PERSONA-V1';
for (const [index, credential] of creds.entries()) {
  const expectedCohort=index===9?'lobbyist':'constituents';
  const individual={}; let verifiedPersona=false, outcome='blocked';
  const record=entry=>{
    const counts=cohorts[expectedCohort].counts;
    counts[entry.action]=(counts[entry.action]??0)+1;
    individual[entry.action]=(individual[entry.action]??0)+1;
    onAction({...entry,persona:index+1,cohort:expectedCohort});
  };
  const sb = clientFactory(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: signInError } = await sb.auth.signInWithPassword(credential);
  if (signInError || !auth.user) { fail(expectedCohort,{persona:index+1,stage:'sign-in'}); reports.push({persona:index+1,cohort:expectedCohort,actions:{},outcome:'blocked',note:'Sign-in failed; no platform access or changes.'}); continue; }
  try {
    const profileCheck = await sb.from('profiles').select('full_name').eq('id',auth.user.id).single();
    if (profileCheck.error || !profileCheck.data?.full_name?.startsWith('DEMO — ')) throw new Error('Account is not a labeled demo profile.');
    const { data: persona, error: personaError } = await sb.from('demo_personas').select('budget_cents,affiliation').eq('user_id', auth.user.id).maybeSingle();
    if (personaError || persona?.budget_cents !== 10000) throw new Error('Demo budget is missing; refusing to run.');
    const cohort=resolveDemoCohort(index,persona.affiliation); verifiedPersona=true;
    if (cohort === 'lobbyist') {
      // Never perform constituent proposals, positions, pledges or ballots.
      if (!proposalsOnly) await runLobbyistActivity(sb,auth.user.id,record);
      outcome='completed'; complete(cohort);
      continue;
    }
    if (index < 9 && index % 3 === dayIndex % 3) {
      const [profile, published, previousProposals] = await Promise.all([
        sb.from('profiles').select('interest_areas').eq('id', auth.user.id).single(),
        sb.from('legislation_items').select('bill_code,title,issue_areas,source_url').eq('published', true).order('bill_code').limit(100),
        sb.from('campaign_proposals').select('id').eq('submitted_by', auth.user.id).like('title', 'DEMO — %').limit(1),
      ]);
      if (profile.error || published.error || previousProposals.error) throw new Error('Could not check demo proposal eligibility.');
      const proposal = demoProposalCandidate({ index, dayIndex, bills: published.data ?? [], interests: profile.data?.interest_areas ?? [], existing: Boolean(previousProposals.data?.length) });
      if (proposal) {
        const { stance, ...fields } = proposal;
        const position = await sb.from('legislation_stances').upsert({ user_id: auth.user.id, bill_code: fields.bill, stance }, { onConflict: 'user_id,bill_code' });
        if (position.error) throw position.error;
        const submitted = await sb.from('campaign_proposals').insert({ submitted_by: auth.user.id, ...fields }).select('id').single();
        if (submitted.error) throw submitted.error;
        record({ persona: index + 1, action: 'campaign_proposal', bill: fields.bill, stance, proposal_id: submitted.data.id });
      }
    }
    if (proposalsOnly) { outcome='completed'; complete(cohort); continue; }
    const { data: campaigns, error: campaignError } = await sb.from('campaigns').select('id,slug,title,status').in('slug', slugList);
    if (campaignError || campaigns?.length !== slugList.length || campaigns.some(c => !c.title.startsWith('DEMO — '))) throw new Error('The three labeled demo campaigns are missing.');
    const { data: pledges, error: pledgeError } = await sb.from('pledges').select('amount_cents').eq('user_id', auth.user.id).eq('provider', 'mock');
    if (pledgeError) throw pledgeError;
    let remaining = 10000 - (pledges ?? []).reduce((sum, row) => sum + Number(row.amount_cents), 0);
    for (let offset = 0; offset < 2; offset++) {
      const slug = slugList[(dayIndex + index + offset) % slugList.length];
      const campaign = campaigns.find((item) => item.slug === slug);
      if (!campaign || !['PUBLISHED', 'FUNDING'].includes(campaign.status) || remaining < 250) continue;
      const reference = `${marker}-${day}-${slug}`;
      const existing = await sb.from('pledges').select('id').eq('user_id', auth.user.id).eq('provider_reference', reference).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) continue;
      const result = await sb.rpc('record_test_pledge', { p_campaign_id: campaign.id, p_user_id: auth.user.id, p_amount_cents: 250, p_reference: reference });
      if (result.error) throw result.error;
      remaining -= 250;
      record({ persona: index + 1, action: 'test_pledge', campaign: slug, amount_cents: 250 });
    }
    const { data: bills, error: billError } = await sb.from('legislation_items').select('bill_code').eq('published', true).order('bill_code').limit(100);
    if (billError) throw billError;
    if (bills?.length) {
      const choice = bills[(index + dayIndex) % bills.length];
      const stance = index % 2 === 0 ? 'SUPPORT' : 'OPPOSE';
      const previous = await sb.from('legislation_stances').select('stance').eq('user_id', auth.user.id).eq('bill_code', choice.bill_code).maybeSingle();
      if (previous.error) throw previous.error;
      if (previous.data?.stance !== stance) {
        const result = await sb.from('legislation_stances').upsert({ user_id: auth.user.id, bill_code: choice.bill_code, stance }, { onConflict: 'user_id,bill_code' });
        if (result.error) throw result.error;
        record({ persona: index + 1, action: 'bill_position', bill: choice.bill_code, stance });
      }
    }
    // Only exact reserved, visibly labeled demo campaigns are eligible.
    // Never open campaigns, grant roles, award bids, finalize ballots or pay money.
    const demoCampaigns = await sb.from('campaigns').select('id,slug,title,status').in('slug', DEMO_CAMPAIGN_SLUGS);
    if (demoCampaigns.error) throw demoCampaigns.error;
    const eligible = (demoCampaigns.data ?? []).filter(c => c.title.startsWith('DEMO — '));
    const ids = eligible.map(c => c.id);
    if (ids.length && index < 9) {
      const [ballots, funded, votes] = await Promise.all([
        sb.from('ratification_ballots').select('id,campaign_id,deliverable_id,status').in('campaign_id',ids).order('id'),
        sb.from('pledges').select('campaign_id,provider_reference').eq('user_id',auth.user.id).eq('provider','mock').in('campaign_id',ids),
        sb.from('ratification_votes').select('ballot_id').eq('user_id',auth.user.id),
      ]);
      if (ballots.error || funded.error || votes.error) throw ballots.error || funded.error || votes.error;
      for (const ballot of selectDemoBallots(eligible,ballots.data ?? [],funded.data ?? [],votes.data ?? [])) {
        const approve = (index + dayIndex) % 3 !== 0;
        const result = await sb.rpc('cast_vote',{p_ballot_id:ballot.id,p_approve:approve});
        if (result.error) {
          // A concurrent admin action may have closed the ballot. Log this, do not bypass it.
          if (['23514','42501'].includes(result.error.code)) {
            record({persona:index+1,action:'demo_vote_blocked',ballot_id:ballot.id,code:result.error.code});
            continue;
          }
          throw result.error;
        }
        record({persona:index+1,action:'demo_vote',ballot_id:ballot.id,approve});
      }
    }
    outcome='completed'; complete(cohort);
  } catch (err) {
    fail(expectedCohort,{persona:index+1,stage:'activity',code:typeof err?.code==='string' ? err.code : 'RUN_FAILED'});
  } finally {
    const note=outcome==='completed'?(Object.keys(individual).length?'Completed eligible simulated activities: '+Object.entries(individual).map(([a,n])=>a+' '+n).join('; ')+'. Review user-facing workflow separately.':'No eligible new simulated action was recorded; inspect campaign availability and daily limits.'):'Activity blocked; inspect run failure stage and retest. No bypass attempted.';
    reports.push({persona:index+1,cohort:expectedCohort,actions:individual,outcome,note});
    if(persistNotes&&verifiedPersona&&!proposalsOnly){try{const result=await sb.from('demo_daily_notes').upsert({user_id:auth.user.id,run_day:day,cohort:expectedCohort,actions:individual,outcome,note},{onConflict:'user_id,run_day'});if(result.error)throw result.error;}catch{fail(expectedCohort,{persona:index+1,stage:'notes',code:'NOTES_SAVE_FAILED'});}}
    await sb.auth.signOut().catch(()=>{});
  }
}

return {version:DEMO_RUNNER_VERSION,utcDay:day,completed,failures,cohorts,reports};
}
