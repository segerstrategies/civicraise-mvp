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
const browser=await chromium.launch({headless:true});
try {
 for (const width of [320,375,390,430,768,1280]) {
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,deviceScaleFactor:1});
  // Vercel Analytics is hosted by Vercel, not by the local Next.js test server.
  // Stub only that script; all application requests and browser errors remain checked.
  await page.route('**/_vercel/insights/script.js*', route=>route.fulfill({status:200,contentType:'application/javascript',body:'/* Vercel-hosted analytics omitted in local browser tests */'}));
  const errors=[];page.on('pageerror',e=>errors.push(e.stack||e.message));
  await page.goto(base+'/demo');
  await page.waitForURL('**/auth?next=%2Fdemo');
  await page.getByRole('heading',{name:'Welcome back'}).waitFor();
  async function checkLayout() {
    const sizes=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,form:document.querySelector('.login-form').getBoundingClientRect().width,submit:document.querySelector('.login-submit').getBoundingClientRect().height,visible:[...document.querySelectorAll('.login-form input,.login-form button,.login-tabs button')].filter(e=>e.getBoundingClientRect().width).every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;})}));
    assert(sizes.scroll<=sizes.width+1,'horizontal overflow '+JSON.stringify(sizes));
    assert(sizes.form>0 && sizes.submit>=44 && sizes.visible,'clipped or undersized controls '+JSON.stringify(sizes));
  }
  await checkLayout();
  await page.getByRole('button',{name:'Create account',exact:true}).first().click();
  await page.getByRole('heading',{name:'Create your account'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'demo and data-use notice',exact:true}).first().getAttribute('href'), '/auth/demo-notice');
  await page.getByRole('checkbox',{name:/I understand/}).check();await checkLayout();
  await page.getByRole('button',{name:'Forgot password?'}).click();
  await page.getByRole('heading',{name:'Reset your password'}).waitFor();
  assert.equal(await page.locator('input[type=password]').count(),0);await checkLayout();
  await page.getByRole('button',{name:'Resend confirmation',exact:true}).click();
  await page.getByRole('heading',{name:'Resend confirmation'}).waitFor();await checkLayout();
  assert.deepEqual(errors,[]);
  console.log('Login, registration, recovery and confirmation layout passed at '+width+'px');
  await page.close();
 }
} finally { await browser.close(); }
