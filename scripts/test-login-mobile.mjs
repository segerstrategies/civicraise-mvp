import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:3000';
for (let i = 0; i < 30; i++) {
  try { const r=await fetch(base+'/auth'); if (r.ok) break; } catch {}
  if(i===29)throw new Error('App did not start');
  await new Promise(resolve=>setTimeout(resolve,1000));
}
// The demo notice must be available before account creation; it must not expose private data.
const notice = await fetch(base + '/auth/demo-notice', { redirect: 'manual' });
assert.equal(notice.status, 200);
assert.match(await notice.text(), /Test money only/);
for (const [key, value] of [['x-content-type-options','nosniff'],['x-frame-options','DENY'],['referrer-policy','no-referrer']]) assert.equal(notice.headers.get(key), value);
// Exercise protected pages and API routes without a session or external credentials.
for (const path of ['/dashboard','/admin','/advocate/dashboard','/campaigns','/ratification']) {
  const response = await fetch(base + path, { redirect: 'manual' });
  assert.equal(response.status, 303, path);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  const target = new URL(response.headers.get('location'), base);
  assert.equal(target.pathname, '/auth');
  assert.equal(target.searchParams.get('next'), path);
}
for (const path of ['/api/test-pledge','/api/test-bid','/api/admin/select-bid']) {
  const response = await fetch(base + path, { method: 'POST', redirect: 'manual', body: '{}' });
  assert.equal(response.status, 401, path);
  assert.match(response.headers.get('cache-control') || '', /no-store/);
}
const mockSettings = async (page, enabled = true) => {
  // Mock the PUBLIC provider settings only; no external signup or credentials in CI.
  await page.route('**/auth/v1/settings', route => route.fulfill({
    status: route.request().method() === 'OPTIONS' ? 204 : 200,
    headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept','access-control-allow-methods':'GET,OPTIONS'},
    contentType:'application/json',
    body: route.request().method() === 'OPTIONS' ? undefined : JSON.stringify({external:{google:enabled,linkedin_oidc:enabled}}),
  }));
};
const browser=await chromium.launch({headless:true});
try {
 for (const width of [320,375,390,430,768,1280]) {
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,deviceScaleFactor:1});
  // Vercel Analytics is hosted by Vercel, not by the local Next.js test server.
  // Stub only that script; all application requests and browser errors remain checked.
  await page.route('**/_vercel/insights/script.js*', route=>route.fulfill({status:200,contentType:'application/javascript',body:'/* Vercel-hosted analytics omitted in local browser tests */'}));
  await mockSettings(page);
  const errors=[];page.on('pageerror',e=>errors.push(e.stack||e.message));
  await page.goto(base+'/demo');
  await page.waitForURL('**/auth?next=%2Fdemo');
  await page.getByRole('heading',{name:'Welcome back'}).waitFor();
  await page.getByRole('button',{name:'Continue with Google'}).waitFor();
  assert(await page.getByRole('button',{name:'Continue with Google'}).isDisabled());
  assert(await page.getByRole('button',{name:'Continue with LinkedIn'}).isDisabled());
  async function checkLayout() {
    const sizes=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,form:document.querySelector('.login-form').getBoundingClientRect().width,submit:document.querySelector('.login-submit').getBoundingClientRect().height,visible:[...document.querySelectorAll('.login-form input,.login-form button,.login-tabs button,.login-provider,.login-consent input')].filter(e=>e.getBoundingClientRect().width).every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;})}));
    assert(sizes.scroll<=sizes.width+1,'horizontal overflow '+JSON.stringify(sizes));
    assert(sizes.form>0 && sizes.submit>=44 && sizes.visible,'clipped or undersized controls '+JSON.stringify(sizes));
  }
  await checkLayout();
  await page.getByRole('button',{name:'Create account',exact:true}).first().click();
  await page.getByRole('heading',{name:'Create your account'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'demo and data-use notice',exact:true}).first().getAttribute('href'), '/auth/demo-notice');
  await page.getByRole('checkbox',{name:/I understand/}).check();
  assert(await page.getByRole('button',{name:'Continue with Google'}).isEnabled());
  assert(await page.getByRole('button',{name:'Continue with LinkedIn'}).isEnabled());await checkLayout();
  await page.getByRole('button',{name:'Forgot password?'}).click();
  await page.getByRole('heading',{name:'Reset your password'}).waitFor();
  assert.equal(await page.locator('input[type=password]').count(),0);
  assert.equal(await page.getByRole('button',{name:'Continue with Google'}).count(),0);await checkLayout();
  await page.getByRole('button',{name:'Resend confirmation',exact:true}).click();
  await page.getByRole('heading',{name:'Resend confirmation'}).waitFor();await checkLayout();
  assert.deepEqual(errors,[]);
  console.log('Login, registration, recovery and confirmation layout passed at '+width+'px');
  await page.close();
 }
 // Active provider click starts the real Supabase SDK PKCE redirect, intercepted before leaving the test browser.
 for (const [label, provider] of [['Google','google'],['LinkedIn','linkedin_oidc']]) {
   const page=await browser.newPage();
   await mockSettings(page);
   await page.route('**/_vercel/insights/script.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:'/* local fixture */'}));
   let authorize;
   await page.route('**/auth/v1/authorize?**',route=>{
     authorize=new URL(route.request().url());
     return route.fulfill({status:200,contentType:'text/html',body:'<h1>Mock provider redirect</h1>'});
   });
   await page.goto(base+'/auth?next=%2Fcampaigns');
   const button=page.getByRole('button',{name:'Continue with '+label});
   await button.waitFor();
   assert(await button.isDisabled());
   await page.getByRole('checkbox',{name:/I understand/}).check();
   await button.click();
   await page.getByRole('heading',{name:'Mock provider redirect'}).waitFor();
   assert.equal(authorize.searchParams.get('provider'),provider);
   assert.ok(authorize.searchParams.get('code_challenge'),'PKCE challenge missing');
   const redirect=new URL(authorize.searchParams.get('redirect_to'));
   assert.equal(redirect.origin,base);assert.equal(redirect.pathname,'/auth/callback/oauth');
   assert.equal(redirect.search,'');
   const cookies=await page.context().cookies(base+'/auth/callback/oauth');
   assert.equal(decodeURIComponent(cookies.find(c=>c.name==='civicraise_oauth_next')?.value??''),'/campaigns');
   await page.close();
 }
 const unavailable=await browser.newPage();
 await mockSettings(unavailable,false);
 await unavailable.route('**/_vercel/insights/script.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:'/* local fixture */'}));
 await Promise.all([unavailable.waitForResponse('**/auth/v1/settings'),unavailable.goto(base+'/auth')]); 
 assert.equal(await unavailable.getByRole('button',{name:'Continue with Google'}).count(),0);
 assert.equal(await unavailable.getByRole('button',{name:'Continue with LinkedIn'}).count(),0);
 assert.equal(await unavailable.getByRole('button',{name:'Sign in to CivicRaise'}).count(),1);
 await unavailable.close();
 const denied=await fetch(base+'/auth/callback/oauth?error=access_denied&error_description=private-provider-error&next=%2F%2Fevil.example',{redirect:'manual'});
 assert.equal(new URL(denied.headers.get('location'),base).searchParams.get('error'),'oauth_denied');
 assert(!denied.headers.get('location').includes('private-provider-error'));
 assert(!denied.headers.get('location').includes('evil.example'));
 console.log('Google and LinkedIn mock PKCE redirects, missing-provider fallback and canceled callback passed.');

} finally { await browser.close(); }
