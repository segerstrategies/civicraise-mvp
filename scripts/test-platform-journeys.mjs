import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

// Full-stack acceptance journeys. The only allowed target is a disposable local
// Supabase instance and local Next.js server. Never use live credentials.
const BASE = 'http://127.0.0.1:3000';
const API = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.CIVICRAISE_LOCAL_QA_SERVICE_KEY;
if (process.env.CIVICRAISE_LOCAL_QA !== '1' || API !== 'http://127.0.0.1:54321' || !ANON || !SERVICE) {
  throw new Error('Full-stack QA requires a freshly started, disposable local Supabase and explicit local-only guard.');
}
const ROLES = ['Citizen', 'Advocate', 'Admin', 'Security', 'Auditor'];
const root = 'qa-results';
mkdirSync(root, { recursive: true });
const stamp = new Date().toISOString();
const title = 'QA — End-to-end test campaign';
const proposal = 'Fictional QA proposal for a test campaign; no policy advocacy or external outreach is performed.';
const work = 'Fictional QA deliverable: researched the scenario and prepared a reviewable briefing.';
const reason = 'Fictional QA dispute: please clarify the source of the briefing evidence.';
const results = [];
const observations = [];
const pageMetrics = [];
const secondTitle = 'QA — Competing marketplace campaign';
const secondReason = 'Fictional QA dispute: the second briefing needs a revised scope.';
let secondCampaign, secondRfp, secondContract, secondDeliverable, secondDispute;
let browser;
const users = {};
const pages = {};
let campaign;
let rfp;
let contract;
let deliverable;
let ballot;
let dispute;
let pledge;
let firstBid;
const service = createClient(API, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const clean = value => String(value ?? '').replace(/[\r\n|]+/g, ' ').slice(0, 500);
const note = (role, route, message) => {
  observations.push({ role, route, message: clean(message) });
  console.log('QA NOTE ' + role + ' ' + route + ': ' + clean(message));
};
const data = async (query, label) => {
  const result = await query;
  assert.ifError(result.error);
  assert.notEqual(result.data, null, label);
  return result.data;
};
const row = (table, column, value, fields = '*') =>
  data(service.from(table).select(fields).eq(column, value).single(), table);
const rows = (table, column, value, fields = '*') =>
  data(service.from(table).select(fields).eq(column, value), table);

async function step(id, role, action, needs, exercise) {
  const unavailable = needs.filter(n => results.find(r => r.id === n)?.result !== 'PASS');
  const start = Date.now();
  const record = { id, role, action, result: 'BLOCKED', note: '', elapsedMs: 0 };
  if (unavailable.length) record.note = 'Prerequisite did not pass: ' + unavailable.join(', ');
  else {
    try {
      record.note = clean(await exercise());
      record.result = 'PASS';
    } catch (err) {
      record.result = 'FAIL';
      record.note = clean(err?.message || err);
    }
  }
  record.elapsedMs = Date.now() - start;
  results.push(record);
  console.log('QA JOURNEY ' + JSON.stringify(record));
  if (record.result === 'FAIL') console.log('::error::' + role + ' ' + id + ': ' + record.note);
  return record.result === 'PASS';
}
function writeReport() {
  const expected={ Citizen: ['registration','citizen-login','stance','propose','pledge','second-propose','second-pledge','second-dispute','dispute','vote','beta-feedback','legislation-watch','campaign-message'], Advocate:['advocate-login','bid','second-bid','second-deliver','deliver','reply-message'], Admin:['admin-login','approve','open-rfp','second-publish','second-open','second-award','award','cure','second-uphold','resolved','ratify','beta-admin'], Security:['setup','guest','outsider-login','nonbacker','mfa','message-isolation'], Auditor:['audit-pledge','marketplace-audit','audit'] };
  const roleResults = ROLES.map(role => {
    const checks = results.filter(r => r.role === role);
    const result = checks.some(c => c.result === 'FAIL') ? 'FAIL'
      : checks.length !== expected[role].length || checks.some(c => c.result !== 'PASS') ? 'BLOCKED' : 'PASS';
    return { role, result, passed: checks.filter(c => c.result === 'PASS').length, total: expected[role].length };
  });
  const lines = [
    '## CivicRaise authenticated full-platform QA — isolated test money only', '',
    'Run: ' + stamp + ' | Commit: ' + (process.env.GITHUB_SHA || 'local'), '',
    '| Tester | Result | Journeys passed |', '|---|---|---|',
    ...roleResults.map(r => '| ' + r.role + ' | ' + r.result + ' | ' + r.passed + '/' + r.total + ' |'),
    '', '### Action journal and verified changes', '',
    '| Tester | Action | Outcome | Observation / change | Duration |', '|---|---|---|---|---|',
    ...results.map(r => '| ' + [r.role, clean(r.action), r.result, clean(r.note), r.elapsedMs + ' ms'].join(' | ') + ' |'),
    '', '### Observed UX and runtime notes', '',
    ...(observations.length ? observations.map(n => '- ' + n.role + ' (' + clean(n.route) + '): ' + n.message)
      : ['- No additional layout/runtime observations captured; not a subjective UX review.']),
    '', '### Navigation and usability measurements', '',
    '| Role | Route | Width | Ready time | Small controls (<24px) | Unlabeled controls |', '|---|---|---:|---:|---:|---:|',
    ...pageMetrics.map(m => '| ' + [m.role, clean(m.path), m.width, m.readyMs+' ms', m.smallControls, m.unlabeled].join(' | ') + ' |'),
    '', 'Recommendations: reproduce overflow at the recorded width; enlarge undersized touch controls; label unnamed controls; investigate pages taking over 3 seconds to become ready. Measurements are automated heuristics, not a human usability or accessibility certification.',
    '', 'All mutations are against disposable local records. The auditor independently reads the fixture data; there is no app-level auditor or security-admin role. No production data, money, messages or deployment changes.',
    'Actual external email delivery, physical devices and unimplemented features are not certified by this report.', ''
  ];
  const markdown = lines.join('\n');
  writeFileSync(root + '/journeys.md', markdown);
  writeFileSync(root + '/journeys.json', JSON.stringify({ stamp, commit: process.env.GITHUB_SHA || null, roleResults, results, observations, pageMetrics }, null, 2));
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (roleResults.some(r => r.result !== 'PASS') || observations.some(n => n.message.startsWith('Runtime error:'))) process.exitCode = 1;
}

async function newPage(name, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 },
    isMobile: width < 768, hasTouch: width < 768, deviceScaleFactor: 1 });
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/_vercel/insights/')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if ([BASE, API].includes(u.origin) || ['data:', 'blob:'].includes(u.protocol)) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => note(name, new URL(page.url()).pathname, 'Runtime error: ' + error.message));
  return page;
}
async function visit(name, path, ready) {
  const started = Date.now();
  const page = pages[name];
  const response = await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  assert(response?.ok(), 'Navigation failed: ' + path + ' HTTP ' + response?.status());
  try { await ready(page).waitFor({ state: 'visible' }); } catch (err) {
    const alerts=await page.getByRole('alert').allTextContents().catch(()=>[]);
    throw new Error(clean(err.message)+' | Visible alerts: '+clean(alerts.join('; ')||'none'));
  }
  assert.equal(new URL(page.url()).pathname, path.split('?')[0], 'Unexpected page redirect');
  const metrics = await page.evaluate(() => {
    const visible = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')].filter(el => {
      const r=el.getBoundingClientRect(); return r.width>0 && r.height>0 && getComputedStyle(el).visibility!=='hidden';
    });
    const unlabeled=visible.filter(el => !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.getAttribute('title') && !el.textContent?.trim() && !el.labels?.length && !el.value && !el.querySelector('img[alt]'));
    const small=visible.filter(el=>{const r=el.getBoundingClientRect();return r.width<24 || r.height<24;});
    return { viewport:innerWidth, document:document.documentElement.scrollWidth, smallControls:small.length, unlabeled:unlabeled.length };
  });
  const role = name==='Competitor'?'Advocate':name==='Outsider'?'Security':name;
  const readyMs=Date.now()-started;
  pageMetrics.push({role,path,width:metrics.viewport,readyMs,smallControls:metrics.smallControls,unlabeled:metrics.unlabeled});
  if(metrics.viewport<768 && metrics.smallControls) note(role,path,'Usability heuristic: '+metrics.smallControls+' visible controls below 24px at '+metrics.viewport+'px; review touch target size.');
  if(metrics.unlabeled) note(role,path,'Accessibility heuristic: '+metrics.unlabeled+' visible controls may lack accessible names; verify labels.');
  if(readyMs>3000) note(role,path,'Navigation readiness took '+readyMs+'ms in CI; investigate if repeated.');
  if (metrics.document > metrics.viewport + 1) {
    note(name, path, 'Horizontal overflow: ' + metrics.document + 'px on ' + metrics.viewport + 'px viewport.');
  }
  return page;
}
const heading = name => p => p.getByRole('heading', { name, exact: true });
async function signIn(name, path = '/dashboard', width = 1280) {
  const page = await newPage(name, width);
  pages[name] = page;
  await page.goto(BASE + '/auth?next=' + encodeURIComponent(path));
  await page.getByLabel('Email address').fill(users[name].email);
  await page.getByPlaceholder('Enter your password').fill(users[name].password);
  await page.getByRole('button', { name: 'Sign in to CivicRaise' }).click();
  await page.waitForURL(BASE + path);
  return page;
}
async function clickPost(page, button, pathname, status = 200) {
  const pending = page.waitForResponse(r => new URL(r.url()).pathname === pathname && r.request().method() === 'POST');
  await button.click();
  const response = await pending;
  const payload = await response.json().catch(() => ({}));
  assert.equal(response.status(), status, pathname + ' returned HTTP ' + response.status() + ': ' + clean(payload.message));
  return payload;
}
async function deny(page, pathname, payload, expected) {
  const response = await page.request.post(BASE + pathname, { data: payload, maxRedirects: 0 });
  assert.equal(response.status(), expected, pathname + ' should be denied, received ' + response.status());
}
async function adminCampaign(target=campaign) {
  const p = await visit('Admin', '/admin', heading('Operations console'));
  await p.locator('#campaign-select').selectOption(target.id);
  await p.getByRole('heading', { name: target.title, exact: true }).waitFor();
  return p;
}
function totp(secret) {
  let bits = '';
  for (const ch of secret.toUpperCase().replace(/=+$/, '')) {
    const index = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch);
    assert(index >= 0, 'Invalid local authenticator key');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes = Buffer.from((bits.match(/.{8}/g) || []).map(b => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', bytes).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

try {
  // The service key provisions confirmed fixture accounts and independently
  // verifies their results. All workflow actions use ordinary authenticated UI.
  const ready = await step('setup', 'Security', 'Provision fresh local role accounts; start Chromium', [], async () => {
    const health = await fetch(BASE + '/api/health');
    assert.equal(health.status, 200, 'Local health endpoint');
    assert.equal((await health.json()).environment, 'test-money-only');
    for (const [name, role] of [['Citizen','citizen'], ['Advocate','advocate'], ['Competitor','advocate'], ['Admin','admin'], ['Outsider','citizen']]) {
      const email = 'qa-' + name.toLowerCase() + '-' + randomBytes(4).toString('hex') + '@example.invalid';
      const password = randomBytes(24).toString('base64url');
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'QA ' + name } });
      assert.ifError(created.error);
      const id = created.data.user.id;
      users[name] = { id, email, password };
      // Only fixture provisioning uses privilege; every subsequent change uses
      // a browser session with database RLS and live auth middleware.
      await data(service.from('profiles').update({ role }).eq('id', id).select('id').single(), 'fixture profile');
      if (role === 'advocate') await data(service.from('advocate_profiles').insert({ id, firm_name: 'QA ' + name + ' Firm', verification_status: 'pending' }).select('id').single(), 'fixture advocate');
      assert.equal((await row('profiles', 'id', id, 'role')).role, role);
    }
    browser = await chromium.launch({ headless: true });
    return 'Five synthetic confirmed accounts provisioned (including competing advocate and non-backer); local API health connected; no external emails.';
  });
  if (!ready) throw new Error('Local setup failed; remaining journeys unavailable.');

  await step('guest', 'Security', 'Guest access enforcement', ['setup'], async () => {
    const guest = await newPage('Security', 390);
    for (const path of ['/dashboard','/campaigns','/admin','/advocate/dashboard','/ratification','/profile']) {
      const response = await guest.request.get(BASE + path, { maxRedirects: 0 });
      assert.equal(response.status(), 303, path);
      assert.equal(new URL(response.headers().location, BASE).pathname, '/auth');
    }
    assert.equal((await guest.request.get(BASE+'/api/cron/demo-personas',{maxRedirects:0})).status(),401,'Cron endpoint denied without secret');
    await deny(guest, '/api/test-pledge', {}, 401);
    await deny(guest, '/api/admin/select-bid', {}, 401);
    await guest.context().close();
    return 'Protected pages redirected to sign-in; guest mutation requests rejected.';
  });

  await step('registration','Citizen','Register a brand-new fictional account through the UI', ['setup'], async () => {
    const p=await newPage('Citizen',375);
    await p.goto(BASE+'/auth');
    const email='qa-registration-'+randomBytes(4).toString('hex')+'@example.invalid';
    await p.getByRole('button',{name:'Create account',exact:true}).first().click();
    await p.getByLabel('Email address').fill(email);
    await p.getByPlaceholder('At least 12 characters').fill(randomBytes(24).toString('base64url'));
    await p.getByRole('checkbox',{name:/I understand/}).check();
    await p.locator('form').getByRole('button',{name:'Create account',exact:true}).click();
    // The local stack may auto-confirm or use its local mail catcher.
    // Verify the account exists independently, without claiming email delivery.
    let created=false;
    for(let n=0;n<20;n++){
      const listed=await service.auth.admin.listUsers({page:1,perPage:100});
      assert.ifError(listed.error);
      if(listed.data.users.some(u=>u.email===email)){created=true;break;}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert(created,'UI registration did not create a local account.');
    await p.context().close();
    return 'A new fictional account was registered through the UI in local Auth; external email delivery was not tested.';
  });
  await step('citizen-login', 'Citizen', 'Sign in and complete onboarding/profile at 390px', ['setup'], async () => {
    await signIn('Citizen', '/onboarding', 390);
    const p = await visit('Citizen', '/onboarding', heading('Make CivicRaise yours'));
    await p.getByLabel(/Full name/).fill('QA Citizen Updated');
    await p.getByLabel('City', { exact: true }).fill('Washington');
    await p.getByLabel('State or territory').selectOption('DC');
    await p.getByRole('checkbox').first().check();
    await p.locator('form').getByRole('button', { name: /save|continue|finish/i }).click();
    await p.waitForURL(BASE + '/dashboard');
    await visit('Citizen', '/dashboard', heading('Your CivicRaise activity'));
    const profile = await row('profiles','id',users.Citizen.id);
    assert.equal(profile.full_name, 'QA Citizen Updated');
    assert(profile.onboarding_completed_at && profile.interest_areas.length);
    return 'Authenticated; name, location and issue interests persisted; dashboard loaded.';
  });

  await step('stance', 'Citizen', 'Record and update a private legislation stance', ['citizen-login'], async () => {
    const p = await visit('Citizen','/legislation', q => q.getByRole('button',{name:'Support',exact:true}).first());
    await p.getByRole('button',{name:'Support',exact:true}).first().click();
    await p.getByRole('button',{name:'Clear response',exact:true}).first().waitFor();
    const changes = await rows('legislation_stances','user_id',users.Citizen.id);
    assert.equal(changes.length,1); assert.equal(changes[0].stance,'SUPPORT');
    await p.getByRole('button',{name:'Oppose',exact:true}).first().click();
    await p.getByRole('button',{name:'Oppose',exact:true}).first().waitFor();
    // Wait for the UI to reflect the saved opposite position.
    await p.getByRole('button',{name:'Oppose',exact:true,pressed:true}).waitFor();
    assert.equal((await row('legislation_stances','user_id',users.Citizen.id)).stance,'OPPOSE');
    return 'Recorded a simulated position, then changed it; database contains one private stance.';
  });

  await step('propose', 'Citizen', 'Submit a fictional campaign proposal', ['citizen-login'], async () => {
    const p = await visit('Citizen','/campaigns/propose',q => q.getByLabel('Campaign title'));
    await p.getByLabel('Campaign title').fill(title);
    await p.getByLabel('Public objective').fill(proposal);
    await p.getByLabel(/Proposed fundraising target/).fill('100');
    await p.getByRole('checkbox').first().check();
    await p.getByRole('button',{name:'Submit proposal'}).click();
    await p.getByText(title,{exact:true}).waitFor();
    const rowData = await row('campaign_proposals','submitted_by',users.Citizen.id);
    assert.equal(rowData.title,title); assert.equal(rowData.status,'SUBMITTED');
    return 'Submitted $100 fictional campaign intake; awaiting admin review.';
  });

  await step('admin-login','Admin','Sign in to operations console', ['setup'], async () => {
    await signIn('Admin','/admin',1280);
    await visit('Admin','/admin',heading('Campaign proposals'));
    return 'Separate admin account authenticated; operations console available.';
  });
  await step('outsider-login','Security','Authenticate ordinary non-backer; reject admin and role escalation', ['setup'], async () => {
    await signIn('Outsider','/dashboard',768);
    const p = await visit('Outsider','/dashboard',heading('Your CivicRaise activity'));
    await deny(p,'/api/admin/select-bid',{bidId:'00000000-0000-4000-8000-000000000001'},403);
    await deny(p,'/api/admin/advocate',{advocateId:users.Advocate.id,status:'verified'},403);
    const sb = createClient(API, ANON, { auth: {persistSession:false,autoRefreshToken:false} });
    const auth = await sb.auth.signInWithPassword({email:users.Outsider.email,password:users.Outsider.password});
    assert.ifError(auth.error);
    const attempt=await sb.from('profiles').update({role:'admin'}).eq('id',users.Outsider.id).select('role');
    assert(attempt.error || !attempt.data?.some(r=>r.role==='admin'),'Role escalation succeeded');
    assert.equal((await row('profiles','id',users.Outsider.id)).role,'citizen');
    return 'Unauthorized admin API requests denied; profile cannot promote itself.';
  });

  await step('approve','Admin','Approve proposal; configure draft RFP and milestone, publish', ['admin-login','propose'], async () => {
    const p = await visit('Admin','/admin',heading('Campaign proposals'));
    const card = p.locator('article').filter({has:p.getByRole('heading',{name:title,exact:true})});
    await card.getByRole('button',{name:'Approve and create draft'}).click();
    await p.locator('#campaign-select').locator('option').filter({hasText:title}).waitFor({state:'attached'});
    campaign=await row('campaigns','title',title);
    assert.equal(campaign.status,'DRAFT');
    await p.locator('#campaign-select').selectOption(campaign.id);
    await p.getByLabel('RFP title').fill('QA — Advocacy RFP');
    await p.getByLabel('RFP budget in dollars').fill('100');
    await p.getByRole('button',{name:'Save RFP',exact:true}).click();
    await p.getByText('RFP saved:',{exact:false}).waitFor();
    await p.getByLabel('Milestone name').fill('QA policy briefing');
    await p.getByLabel('Milestone amount in dollars').fill('100');
    await p.getByRole('button',{name:'Add milestone',exact:true}).click();
    await p.getByRole('button',{name:'Send for review'}).waitFor();
    await clickPost(p,p.getByRole('button',{name:'Send for review'}),'/api/admin/advance');
    await clickPost(p,p.getByRole('button',{name:'Publish campaign'}),'/api/admin/advance');
    assert.equal((await row('campaigns','id',campaign.id)).status,'PUBLISHED');
    rfp=await row('rfps','campaign_id',campaign.id);
    assert.equal(Number(rfp.budget_cents),10000);
    assert.equal((await rows('campaign_milestones','campaign_id',campaign.id)).length,1);
    return 'Draft created via approval, $100 RFP and matching milestone saved, campaign published.';
  });

  await step('pledge','Citizen','Discover published campaign, save it, and pledge $100 mock funds', ['citizen-login','approve'], async () => {
    const p = await visit('Citizen','/campaigns',q=>q.getByText(title,{exact:true}).first());
    await p.locator('article').filter({has:p.getByRole('heading',{name:title,exact:true})}).getByRole('link',{name:'View campaign'}).click();
    await p.getByRole('heading',{name:title,exact:true}).waitFor();
    await p.getByRole('button',{name:'Save campaign',exact:true}).click();
    await p.getByRole('button',{name:'Saved campaign',exact:true}).waitFor();
    await p.getByLabel('Suggested pledge').selectOption('100');
    await clickPost(p,p.getByRole('button',{name:'Test pledge $100.00',exact:true}),'/api/test-pledge');
    pledge=await row('pledges','campaign_id',campaign.id);
    assert.equal(pledge.provider,'mock'); assert.equal(Number(pledge.amount_cents),10000);
    const c=await row('campaigns','id',campaign.id);
    assert.equal(c.status,'FUNDED'); assert.equal(Number(c.raised_cents),10000);
    await visit('Citizen','/dashboard',q=>q.getByText(title,{exact:false}).first());
    return 'Saved campaign locally; one mock $100 pledge recorded; campaign FUNDED; dashboard reflects activity.';
  });
  await step('advocate-login','Advocate','Sign in and update advocate profiles', ['setup'], async () => {
    for (const [name,width] of [['Advocate',1280],['Competitor',430]]) {
      await signIn(name,'/advocate',width);
      const p=await visit(name,'/advocate',q=>q.getByLabel('Firm / name'));
      await p.getByLabel('Bio',{exact:true}).fill('Fictional QA firm and test workspace; no real services or lobbying.');
      await p.getByLabel('Federal registration status').fill('Fictional QA; no real registration');
      await p.getByRole('button',{name:'Save profile'}).click();
      await p.getByRole('status').filter({hasText:/saved/i}).waitFor();
      assert.equal((await row('advocate_profiles','id',users[name].id)).registration_status,'Fictional QA; no real registration');
    }
    return 'Two synthetic advocates updated profile and registration descriptions; pending verification preserved.';
  });
  await step('audit-pledge','Auditor','Independently reconcile campaign funding and pledge ledger immediately', ['pledge'], async () => {
    const c=await row('campaigns','id',campaign.id);
    const ledger=await rows('ledger_entries','campaign_id',campaign.id);
    const credit=ledger.filter(x=>x.entry_type==='TEST_PLEDGE');
    assert.equal(credit.length,1);
    assert.equal(credit[0].reference_id,pledge.id);
    assert.equal(Number(credit[0].amount_cents),Number(c.raised_cents));
    assert.equal(pledge.provider,'mock');
    return 'Observed one $100 mock pledge, one matching linked ledger entry, and $100 raised.';
  });
  await step('open-rfp','Admin','Open funded RFP and verify both advocates', ['approve','pledge','admin-login','advocate-login'], async () => {
    const p=await adminCampaign();
    for (const name of ['Advocate','Competitor']) {
      const rowUI=p.getByRole('row').filter({hasText:'QA '+name+' Firm'});
      await clickPost(p,rowUI.getByRole('button',{name:'Verify',exact:true}),'/api/admin/advocate');
      assert.equal((await row('advocate_profiles','id',users[name].id)).verification_status,'verified');
    }
    await clickPost(p,p.getByRole('button',{name:'Open RFP',exact:true}),'/api/admin/advance');
    assert.equal((await row('campaigns','id',campaign.id)).status,'RFP_OPEN');
    return 'Both fixture advocates verified; RFP opened after mock funding goal met.';
  });
  await step('bid','Advocate','Real advocate and competitor sign in, browse and bid', ['setup','open-rfp'], async () => {
    for (const [name,amount] of [['Advocate','90'],['Competitor','95']]) {
      await visit(name,'/advocate/rfps',q=>q.getByText(rfp.title,{exact:true}).first());
      const p=await visit(name,'/advocate/rfps/'+rfp.slug,heading(rfp.title));
      await p.getByLabel('Bid amount').fill(amount);
      await p.getByLabel('Proposal',{exact:true}).fill('Fictional QA bid: prepare a research briefing and reviewable deliverable.');
      await clickPost(p,p.locator('form').getByRole('button',{name:/submit/i}),'/api/test-bid');
      await p.getByRole('link',{name:'Track your bid'}).waitFor();
      await visit(name,'/advocate/dashboard',q=>q.getByText(rfp.title,{exact:false}).first());
    }
    const bids=await rows('bids','rfp_id',rfp.id);
    assert.equal(bids.length,2);
    firstBid=bids.find(b=>b.advocate_id===users.Advocate.id);
    assert.equal(Number(firstBid.amount_cents),9000);
    return 'Two competing test bids ($90 and $95); dashboard shows submitted work.';
  });

  // A second real UI workflow runs while the first campaign is accepting bids.
  await step('second-propose','Citizen','Propose a second competing campaign', ['open-rfp'], async () => {
    const p=await visit('Citizen','/campaigns/propose',q=>q.getByLabel('Campaign title'));
    await p.getByLabel('Campaign title').fill(secondTitle);
    await p.getByLabel('Public objective').fill('Fictional second QA campaign to exercise independent competing RFPs.');
    await p.getByLabel(/Proposed fundraising target/).fill('100');
    await p.getByRole('checkbox').first().check();
    await p.getByRole('button',{name:'Submit proposal'}).click();
    await p.getByText(secondTitle,{exact:true}).waitFor();
    const prop=await row('campaign_proposals','title',secondTitle);
    assert.equal(prop.status,'SUBMITTED');
    return 'Second fictional proposal submitted while the first campaign is RFP_OPEN.';
  });
  await step('second-publish','Admin','Publish second campaign with its own RFP and milestone', ['second-propose','admin-login'], async () => {
    const p=await visit('Admin','/admin',heading('Campaign proposals'));
    await p.locator('article').filter({has:p.getByRole('heading',{name:secondTitle,exact:true})}).getByRole('button',{name:'Approve and create draft'}).click();
    await p.locator('#campaign-select').locator('option').filter({hasText:secondTitle}).waitFor({state:'attached'});
    secondCampaign=await row('campaigns','title',secondTitle);
    await p.locator('#campaign-select').selectOption(secondCampaign.id);
    await p.getByRole('heading',{name:secondTitle,exact:true}).waitFor();
    await p.getByLabel('RFP title').fill('QA — Competing advocacy RFP');
    await p.getByLabel('RFP budget in dollars').fill('100');
    await p.getByRole('button',{name:'Save RFP',exact:true}).click();
    await p.getByText('RFP saved:',{exact:false}).waitFor();
    await p.getByLabel('Milestone name').fill('QA competing briefing');
    await p.getByLabel('Milestone amount in dollars').fill('100');
    await p.getByRole('button',{name:'Add milestone',exact:true}).click();
    await p.getByRole('button',{name:'Send for review'}).waitFor();
    await clickPost(p,p.getByRole('button',{name:'Send for review'}),'/api/admin/advance');
    await clickPost(p,p.getByRole('button',{name:'Publish campaign'}),'/api/admin/advance');
    secondRfp=await row('rfps','campaign_id',secondCampaign.id);
    assert.notEqual(secondRfp.id,rfp.id);
    assert.equal((await row('campaigns','id',secondCampaign.id)).status,'PUBLISHED');
    assert.equal((await row('campaigns','id',campaign.id)).status,'RFP_OPEN');
    return 'Independent RFP and milestone were published; first campaign remained open.';
  });
  await step('second-pledge','Citizen','Find and fund the second campaign independently', ['second-publish'], async () => {
    const p=await visit('Citizen','/campaigns',q=>q.getByText(secondTitle,{exact:true}).first());
    await p.locator('article').filter({has:p.getByRole('heading',{name:secondTitle,exact:true})}).getByRole('link',{name:'View campaign'}).click();
    await p.getByRole('heading',{name:secondTitle,exact:true}).waitFor();
    await p.getByLabel('Suggested pledge').selectOption('100');
    await clickPost(p,p.getByRole('button',{name:'Test pledge $100.00',exact:true}),'/api/test-pledge');
    assert.equal((await row('campaigns','id',secondCampaign.id)).status,'FUNDED');
    assert.equal(Number((await row('campaigns','id',campaign.id)).raised_cents),10000);
    return 'Second $100 mock pledge funded a separate campaign; first funding unchanged.';
  });
  await step('second-open','Admin','Open a second funded RFP in the same marketplace', ['second-pledge'], async () => {
    const p=await adminCampaign(secondCampaign);
    await clickPost(p,p.getByRole('button',{name:'Open RFP',exact:true}),'/api/admin/advance');
    for(const c of [campaign,secondCampaign]) assert.equal((await row('campaigns','id',c.id)).status,'RFP_OPEN');
    return 'Both separate campaigns simultaneously accept bids.';
  });
  await step('second-bid','Advocate','Two advocates bid on the second opportunity', ['second-open','bid'], async () => {
    for(const [name,amount] of [['Advocate','95'],['Competitor','85']]){
      const list=await visit(name,'/advocate/rfps',q=>q.getByText(secondRfp.title,{exact:true}).first());
      await list.getByText(rfp.title,{exact:true}).first().waitFor();
      const p=await visit(name,'/advocate/rfps/'+secondRfp.slug,heading(secondRfp.title));
      await p.getByLabel('Bid amount').fill(amount);
      await p.getByLabel('Proposal',{exact:true}).fill('Fictional QA bid for the separate competing campaign.');
      await clickPost(p,p.locator('form').getByRole('button',{name:/submit/i}),'/api/test-bid');
      await p.getByRole('link',{name:'Track your bid'}).waitFor();
    }
    for(const r of [rfp,secondRfp]) assert.equal((await rows('bids','rfp_id',r.id)).length,2);
    return 'Four bids across two simultaneous RFPs; second offers $95 and $85.';
  });
  await step('second-award','Admin','Award second campaign to the competing advocate', ['second-bid'], async () => {
    const p=await adminCampaign(secondCampaign);
    await clickPost(p,p.getByRole('button',{name:'Start bid review'}),'/api/admin/advance');
    await clickPost(p,p.getByRole('button',{name:'Select bid from QA Competitor Firm'}),'/api/admin/select-bid');
    secondContract=await row('contracts','rfp_id',secondRfp.id);
    assert.equal(secondContract.advocate_id,users.Competitor.id);
    assert.equal((await rows('contracts','rfp_id',rfp.id)).length,0);
    return 'Second contract awarded independently; primary RFP still unawarded.';
  });
  await step('second-deliver','Advocate','Competing advocate submits second deliverable', ['second-award'], async () => {
    const p=await visit('Competitor','/advocate/deliverables/'+secondContract.id,heading('Submit deliverable'));
    await p.getByLabel('Deliverable description').fill('Fictional QA second briefing needs review.');
    await clickPost(p,p.getByRole('button',{name:'Submit for review'}),'/api/deliverables');
    secondDeliverable=await row('deliverables','contract_id',secondContract.id);
    assert.equal((await row('ratification_ballots','deliverable_id',secondDeliverable.id)).status,'OPEN');
    return 'Second contract has an independent deliverable and open ballot.';
  });
  await step('second-dispute','Citizen','Dispute second deliverable separately', ['second-deliver','second-pledge'], async () => {
    const p=await visit('Citizen','/campaigns/'+secondCampaign.slug+'/review',q=>q.getByText('Fictional QA second briefing needs review.',{exact:true}));
    await p.getByLabel('Reason').fill(secondReason);
    await clickPost(p,p.getByRole('button',{name:'Raise dispute'}),'/api/disputes');
    secondDispute=await row('disputes','deliverable_id',secondDeliverable.id);
    assert.equal(secondDispute.status,'OPEN');
    return 'Second campaign disputed independently.';
  });

  await step('award','Admin','Review competing bids and award selected advocate', ['bid','admin-login'], async () => {
    const p=await adminCampaign();
    await clickPost(p,p.getByRole('button',{name:'Start bid review'}),'/api/admin/advance');
    await clickPost(p,p.getByRole('button',{name:'Select bid from QA Advocate Firm'}),'/api/admin/select-bid');
    contract=await row('contracts','rfp_id',rfp.id);
    assert.equal(contract.advocate_id,users.Advocate.id); assert.equal(contract.status,'ACTIVE');
    const bids=await rows('bids','rfp_id',rfp.id);
    assert.equal(bids.find(b=>b.id===firstBid.id).status,'SELECTED');
    assert.equal(bids.find(b=>b.advocate_id===users.Competitor.id).status,'REJECTED');
    return 'Awarded one $90 test bid; competitor rejected; exactly one active contract.';
  });
  await step('deliver','Advocate','Open awarded contract and submit milestone deliverable', ['award'], async () => {
    await visit('Advocate','/advocate/contracts',q=>q.getByText(rfp.title,{exact:false}).first());
    const p=await visit('Advocate','/advocate/deliverables/'+contract.id,heading('Submit deliverable'));
    await p.getByLabel('Deliverable description').fill(work);
    await clickPost(p,p.getByRole('button',{name:'Submit for review'}),'/api/deliverables');
    deliverable=await row('deliverables','contract_id',contract.id);
    ballot=await row('ratification_ballots','deliverable_id',deliverable.id);
    assert.equal(deliverable.description,work); assert.equal(ballot.status,'OPEN');
    return 'Advocate submitted fictional milestone work; one live test ballot opened.';
  });
  await step('nonbacker','Security','Non-backer cannot vote, competitor cannot submit to selected contract', ['deliver','outsider-login'], async () => {
    const outside=pages.Outsider;
    await deny(outside,'/api/ratification/vote',{ballotId:ballot.id,approve:true},403);
    await deny(pages.Competitor,'/api/deliverables',{contractId:contract.id,milestoneId:deliverable.milestone_id,description:work},403);
    assert.equal((await rows('deliverables','contract_id',contract.id)).length,1);
    return 'Cross-account vote and deliverable mutation denied; no extra deliverable.';
  });
  await step('dispute','Citizen','Read deliverable and raise formal dispute', ['deliver','pledge'], async () => {
    const p=await visit('Citizen','/campaigns/'+campaign.slug+'/review',q=>q.getByText(work,{exact:true}));
    await p.getByLabel('Reason').fill(reason);
    await clickPost(p,p.getByRole('button',{name:'Raise dispute'}),'/api/disputes');
    dispute=await row('disputes','deliverable_id',deliverable.id);
    assert.equal(dispute.status,'OPEN');
    assert.equal((await row('campaigns','id',campaign.id)).status,'DISPUTED');
    return 'Fictional dispute recorded; campaign correctly moved to DISPUTED.';
  });
  await step('cure','Admin','Review dispute and accept deliverable after review', ['dispute','admin-login'], async () => {
    const p=await visit('Admin','/admin/disputes',q=>q.getByRole('row').filter({hasText:reason}));
    const r=p.getByRole('row').filter({hasText:reason});
    await r.getByText('QA Citizen Updated',{exact:true}).waitFor();
    if(secondDispute) await p.getByRole('row').filter({hasText:secondReason}).waitFor();
    await clickPost(p,r.getByRole('button',{name:'Accept deliverable'}),'/api/admin/dispute');
    assert.equal((await row('disputes','id',dispute.id)).status,'CURED');
    assert.equal((await row('campaigns','id',campaign.id)).status,'BACKER_REVIEW');
    return 'Admin resolved the test dispute as CURED; backer review reopened.';
  });
  // A broken dispute UI must not suppress downstream API or financial coverage.
  // The fallback uses the same admin's authenticated browser request and the
  // existing public route; the original UI failure stays FAIL in the journal.
  await step('resolved','Admin','Verify dispute resolved; use authenticated API only if the UI failed', ['dispute','admin-login'], async () => {
    if (results.find(x=>x.id==='cure')?.result==='PASS') {
      return 'Dispute resolved through UI; API fallback not necessary.';
    }
    const diagnostic=await service.from('disputes').select('*,profiles(full_name),deliverables(id,description)').eq('id',dispute.id);
    if (diagnostic.error) note('Admin','/admin/disputes','Observed PostgREST query error '+diagnostic.error.code+': '+diagnostic.error.message);
    const before=await row('disputes','id',dispute.id);
    if(before.status==='OPEN'){
      const response=await pages.Admin.request.post(BASE+'/api/admin/dispute',{data:{disputeId:dispute.id,resolution:'CURED'}});
      const payload=await response.json().catch(()=>({}));
      assert.equal(response.status(),200,'Authenticated fallback HTTP '+response.status()+': '+clean(payload.message));
    }
    assert.equal((await row('disputes','id',dispute.id)).status,'CURED');
    assert.equal((await row('campaigns','id',campaign.id)).status,'BACKER_REVIEW');
    return before.status==='OPEN' ? 'Authenticated admin API resolved fixture dispute after UI failure; backer review restored. UI defect remains FAIL.' : 'Fixture dispute already resolved despite failed UI assertion; backer review confirmed. UI failure remains FAIL.';
  });

  await step('second-uphold','Admin','Require a cure on the second dispute from the same queue', ['second-dispute','cure'], async () => {
    const p=await visit('Admin','/admin/disputes',q=>q.getByRole('row').filter({hasText:secondReason}));
    const r=p.getByRole('row').filter({hasText:secondReason});
    await r.getByText('QA Citizen Updated',{exact:true}).waitFor();
    await clickPost(p,r.getByRole('button',{name:'Require a cure'}),'/api/admin/dispute');
    assert.equal((await row('disputes','id',secondDispute.id)).status,'UPHELD');
    assert.equal((await row('campaigns','id',secondCampaign.id)).status,'CURE_REQUIRED');
    assert.equal((await row('ratification_ballots','deliverable_id',secondDeliverable.id)).status,'REJECTED');
    assert.equal((await row('disputes','id',dispute.id)).status,'CURED');
    return 'Second dispute upheld; its ballot rejected and cure required; first resolution unchanged.';
  });
  await step('marketplace-audit','Auditor','Reconcile independent marketplace records', ['second-uphold','resolved','award'], async () => {
    assert.notEqual(contract.id,secondContract.id);
    for(const [c,r,expectedAdvocate] of [[campaign,rfp,users.Advocate.id],[secondCampaign,secondRfp,users.Competitor.id]]){
      const ps=await rows('pledges','campaign_id',c.id);
      const bs=await rows('bids','rfp_id',r.id);
      const cs=await rows('contracts','rfp_id',r.id);
      assert.equal(ps.length,1); assert.equal(ps[0].provider,'mock'); assert.equal(Number(ps[0].amount_cents),10000);
      assert.equal(bs.length,2); assert.equal(cs.length,1); assert.equal(cs[0].advocate_id,expectedAdvocate);
      assert.equal(bs.filter(b=>b.status==='SELECTED').length,1);
    }
    return 'Two campaigns, two mock pledges ($200 total), four competing bids, two separate contracts and independent dispute outcomes.';
  });

  await step('vote','Citizen','Cast and revise dollar-weighted ballot', ['resolved','pledge'], async () => {
    const p=await visit('Citizen','/ratification',q=>q.getByRole('heading',{name:title,exact:true}));
    const section=p.locator('section').filter({has:p.getByRole('heading',{name:title,exact:true})});
    await clickPost(p,section.getByRole('button',{name:'Reject / challenge',exact:true}),'/api/ratification/vote');
    await clickPost(p,section.getByRole('button',{name:'Approve deliverable',exact:true}),'/api/ratification/vote');
    const vote=await row('ratification_votes','ballot_id',ballot.id);
    assert.equal(vote.approve,true); assert.equal(Number(vote.pledged_cents),10000);
    return 'Changed reject to approve; exactly one vote, weighted at $100 test money.';
  });
  await step('ratify','Admin','Finalize ratification without payment', ['vote','admin-login'], async () => {
    const p=await adminCampaign();
    await clickPost(p,p.getByRole('button',{name:'Finalize ballot'}),'/api/ratification/finalize');
    assert.equal((await row('ratification_ballots','id',ballot.id)).status,'RATIFIED');
    assert.equal((await row('campaigns','id',campaign.id)).status,'DISBURSEMENT_PENDING');
    return 'Ballot ratified; reached simulated DISBURSEMENT_PENDING; no money transferred.';
  });
  await step('audit','Auditor','Reconcile campaign, pledge, vote, ledger references and audit trail', ['ratify','pledge'], async () => {
    const p=await adminCampaign();
    await p.getByRole('heading',{name:'Test-money ledger',exact:true}).waitFor();
    await p.getByRole('heading',{name:'Audit log',exact:true}).waitFor();
    const ledger=await rows('ledger_entries','campaign_id',campaign.id);
    const pledges=await rows('pledges','campaign_id',campaign.id);
    const c=await row('campaigns','id',campaign.id);
    assert(pledges.every(x=>x.provider==='mock'));
    assert.equal(pledges.reduce((sum,x)=>sum+Number(x.amount_cents),0),Number(c.raised_cents));
    const credit=ledger.filter(x=>x.entry_type==='TEST_PLEDGE');
    assert.equal(credit.length,1); assert.equal(credit[0].reference_id,pledge.id);
    assert.equal(Number(credit[0].amount_cents),10000);
    const approval=ledger.find(x=>x.entry_type==='RATIFICATION_APPROVED');
    assert(approval && approval.reference_id===ballot.id && Number(approval.amount_cents)===0);
    const events=await rows('audit_events','entity_id',ballot.id);
    assert(events.some(e=>e.event_type==='RATIFICATION_FINALIZED'));
    assert(!ledger.some(x=>/DISBURSED|PAYMENT|PAYOUT/.test(x.entry_type)));
    return 'Independent fixture read reconciles $100 mock pledge, zero-value approval, finalization audit and no payout.';
  });

  await step('mfa','Security','Enroll authenticator and enforce new-session MFA', ['admin-login'], async () => {
    const p=await visit('Admin','/auth/security',heading('Two-factor authentication'));
    await p.getByRole('button',{name:'Set up authenticator',exact:true}).click();
    const key=p.locator('p').filter({hasText:'Setup key:'}).locator('code');
    try { await key.waitFor(); } catch { throw new Error('Authenticator setup did not display its local key: '+clean(await p.getByRole('status').last().textContent().catch(()=> 'No status returned'))); }
    const secret=(await key.innerText()).trim();
    await p.getByLabel('Six-digit code').fill(totp(secret));
    await p.getByRole('button',{name:'Verify authenticator',exact:true}).click();
    await p.waitForURL(BASE+'/dashboard');
    // New browser context has no prior cookies, so password-only login must
    // trigger MFA before the app or any mutations can be reached.
    const other=await newPage('Security',375);
    await other.goto(BASE+'/auth?next=%2Fadmin');
    await other.getByLabel('Email address').fill(users.Admin.email);
    await other.getByPlaceholder('Enter your password').fill(users.Admin.password);
    await other.getByRole('button',{name:'Sign in to CivicRaise'}).click();
    await other.waitForURL('**/auth/security?next=%2Fadmin');
    await deny(other,'/api/admin/select-bid',{bidId:'00000000-0000-4000-8000-000000000001'},403);
    // Wait for a fresh code to avoid replaying the one just used.
    await new Promise(resolve=>setTimeout(resolve,31000));
    await other.getByLabel('Six-digit code').fill(totp(secret));
    await other.getByRole('button',{name:'Verify authenticator',exact:true}).click();
    await other.waitForURL(BASE+'/admin');
    await other.getByRole('heading',{name:'Campaign proposals'}).waitFor();
    await other.context().close();
    return 'Real local TOTP enrollment and AAL1 denial; verified AAL2 restores admin access.';
  });

  await step('legislation-watch','Citizen','Verify official-source fallback and private watchlist', ['citizen-login'], async()=>{
    let p=await visit('Citizen','/legislation/discover',heading('Congressional intelligence'));
    await p.getByText('Official source unavailable.',{exact:false}).waitFor();
    const sb=createClient(API,ANON,{auth:{persistSession:false,autoRefreshToken:false}});
    const login=await sb.auth.signInWithPassword({email:users.Citizen.email,password:users.Citizen.password});assert.ifError(login.error);
    const saved=await sb.from('legislative_watchlist').insert({user_id:users.Citizen.id,bill_id:'119/hr/42',title:'QA watched bill',last_seen_date:'2026-12-01',last_seen_action:'Fixture referral'});assert.ifError(saved.error);
    p=await visit('Citizen','/legislation/watchlist',heading('My legislative briefing'));
    await p.getByRole('heading',{name:'QA watched bill',exact:true}).waitFor();
    await p.getByText('SOURCE UNAVAILABLE',{exact:true}).waitFor();
    await p.getByRole('button',{name:'Remove from watchlist'}).click();
    await p.getByText('Removed.',{exact:true}).waitFor();
    assert.equal((await rows('legislative_watchlist','user_id',users.Citizen.id)).length,0);
    await sb.auth.signOut();
    return 'Official source unavailable was labeled; private watchlist fixture created and removed. Real congressional ingestion not tested.';
  });
  await step('beta-feedback','Citizen','Submit private beta feedback in mobile UI', ['citizen-login'], async()=>{
    const p=await visit('Citizen','/feedback',heading('Beta feedback'));
    await p.getByLabel('Observation').fill('QA fixture: legislative discovery should label source coverage.');
    await p.getByRole('button',{name:'Submit feedback'}).click();
    await p.getByText('Feedback received. Thank you.',{exact:true}).waitFor();
    const f=await rows('beta_feedback','user_id',users.Citizen.id);
    assert.equal(f.length,1);assert.equal(f[0].status,'new');
    return 'Private fictional feedback saved; no external notification.';
  });
  await step('campaign-message','Citizen','Send a private message to the selected campaign lobbyist', ['award','pledge'], async()=>{
    const p=await visit('Citizen','/messages',heading('Campaign messages'));
    await p.getByLabel('Campaign and contact').selectOption(campaign.id+':'+users.Advocate.id);
    await p.getByLabel('Message',{exact:true}).fill('QA-only campaign question.');
    await p.getByRole('button',{name:'Send in CivicRaise'}).click();
    await p.getByText('Message sent in CivicRaise.',{exact:true}).waitFor();
    const sent=await rows('campaign_messages','campaign_id',campaign.id);
    assert.equal(sent.length,1);assert.equal(sent[0].recipient_id,users.Advocate.id);
    return 'One in-app fixture message created, scoped to matching campaign and advocate.';
  });
  await step('reply-message','Advocate','Read and reply to the campaign contributor', ['campaign-message','advocate-login'], async()=>{
    const p=await visit('Advocate','/messages',heading('Campaign messages'));
    await p.getByText('QA-only campaign question.',{exact:true}).waitFor();
    await p.getByLabel('Campaign and contact').selectOption(campaign.id+':'+users.Citizen.id);
    await p.getByLabel('Message',{exact:true}).fill('QA-only lobbyist reply.');
    await p.getByRole('button',{name:'Send in CivicRaise'}).click();
    await p.getByText('Message sent in CivicRaise.',{exact:true}).waitFor();
    const messages=await rows('campaign_messages','campaign_id',campaign.id);
    assert.equal(messages.length,2);
    return 'Selected advocate replied; two fixture messages, no external outreach.';
  });
  await step('message-isolation','Security','Unrelated account cannot read or send campaign messages', ['reply-message','outsider-login'], async()=>{
    const p=await visit('Outsider','/messages',heading('Campaign messages'));
    await p.getByText('No eligible participants.',{exact:false}).waitFor();
    await p.getByText('No messages yet.',{exact:true}).waitFor();
    const sb=createClient(API,ANON,{auth:{persistSession:false,autoRefreshToken:false}});
    const login=await sb.auth.signInWithPassword({email:users.Outsider.email,password:users.Outsider.password});assert.ifError(login.error);
    const read=await sb.from('campaign_messages').select('id').eq('campaign_id',campaign.id);assert.ifError(read.error);assert.equal(read.data.length,0);
    const denied=await sb.from('campaign_messages').insert({campaign_id:campaign.id,sender_id:users.Outsider.id,recipient_id:users.Advocate.id,body:'Denied fixture message'});
    assert(denied.error,'Outsider insert must be denied');await sb.auth.signOut();
    return 'Unrelated registered account sees zero messages and cannot send to the campaign lobbyist.';
  });
  await step('beta-admin','Admin','MFA-verified feedback queue and invitation management', ['mfa','beta-feedback'], async()=>{
    let p=await visit('Admin','/admin/insights',heading('Executive beta dashboard'));
    const feedback=p.locator('article').filter({hasText:'QA fixture: legislative discovery should label source coverage.'});
    await feedback.getByLabel('Review status').selectOption('reviewing');
    await feedback.getByText('Saved.',{exact:true}).waitFor();
    assert.equal((await rows('beta_feedback','user_id',users.Citizen.id))[0].status,'reviewing');
    p=await visit('Admin','/admin/invitations',heading('Beta invitations'));
    await p.getByRole('heading',{name:'Open registration (existing behavior)',exact:true}).waitFor();
    await p.getByLabel('Invited email').fill('qa-invite@example.invalid');
    await p.getByRole('button',{name:'Add to allowlist'}).click();
    await p.getByText('Saved to allowlist. No email sent.',{exact:true}).waitFor();
    assert.equal((await rows('beta_invites','email','qa-invite@example.invalid')).length,1);
    assert.equal((await row('beta_registration_settings','singleton',true)).invite_only,false);
    return 'Admin reviewed feedback and saved a fictional invitation; invitation mode remained off.';
  });
} catch (err) {
  note('Security','setup', 'Harness halted: ' + clean(err?.message || err));
  process.exitCode=1;
} finally {
  if (campaign) {
    try {
      const c=await row('campaigns','id',campaign.id);
      const groups=await Promise.all([rows('pledges','campaign_id',campaign.id),rows('rfps','campaign_id',campaign.id),rows('campaign_milestones','campaign_id',campaign.id),rows('ratification_ballots','campaign_id',campaign.id),rows('ledger_entries','campaign_id',campaign.id)]);
      note('Auditor','final fixture snapshot','Observed even if a journey failed: campaign '+c.status+', raised '+c.raised_cents+' cents; pledges '+groups[0].length+', RFPs '+groups[1].length+', milestones '+groups[2].length+', ballots '+groups[3].length+', ledger entries '+groups[4].length+'.');
      if (rfp) {
        const bids=await rows('bids','rfp_id',rfp.id);
        const contracts=await rows('contracts','rfp_id',rfp.id);
        note('Auditor','final fixture snapshot','Test bids: '+bids.map(b=>b.status+' '+b.amount_cents+' cents').join(', ')+'; contracts '+contracts.length+'.');
        if(contract) {
          const deliverables=await rows('deliverables','contract_id',contract.id);
          note('Auditor','final fixture snapshot','Deliverables: '+deliverables.map(d=>d.status).join(', ')+'; ballots: '+groups[3].map(b=>b.status).join(', ')+'.');
        }
      }
    } catch { note('Auditor','final fixture snapshot','Unable to independently read the final fixture state.'); }
  }
  if (browser) await browser.close();
  writeReport();
}
