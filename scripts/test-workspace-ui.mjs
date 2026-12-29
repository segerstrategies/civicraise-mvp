import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import {chromium} from 'playwright';
const BASE='http://127.0.0.1:3000',API=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(process.env.CIVICRAISE_LOCAL_QA!=='1'||API!=='http://127.0.0.1:54321'||!process.env.CIVICRAISE_LOCAL_QA_SERVICE_KEY)throw Error('Disposable local workspace QA only.');
const service=createClient(API,process.env.CIVICRAISE_LOCAL_QA_SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
mkdirSync('qa-results/workspace-ui',{recursive:true});
const browser=await chromium.launch({headless:true});
const viewportCheck=async page=>{const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}));assert(widths.document<=widths.viewport+1,JSON.stringify(widths));};
async function fixture(role){
 const email='qa-ui-'+role+'-'+randomBytes(4).toString('hex')+'@example.invalid',password=randomBytes(24).toString('base64url');
 const created=await service.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:'QA Workspace '+role}});assert.ifError(created.error);
 const id=created.data.user.id;
 const update=await service.from('profiles').update({role,onboarding_completed_at:new Date().toISOString()}).eq('id',id);assert.ifError(update.error);
 if(role==='advocate'){const r=await service.from('advocate_profiles').insert({id,firm_name:'QA Lobbyist Firm',verification_status:'pending'});assert.ifError(r.error);}
 return {email,password};
}
async function signIn(account,route,width){
 const context=await browser.newContext({viewport:{width,height:900},isMobile:width<768,hasTouch:width<768,deviceScaleFactor:1});
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname.startsWith('/_vercel/insights/'))return route.fulfill({status:200,contentType:'application/javascript',body:''});if([BASE,API].includes(u.origin)||['data:','blob:'].includes(u.protocol))return route.continue();return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 await page.goto(BASE+'/auth?next='+encodeURIComponent(route));
 await page.getByLabel('Email address').fill(account.email);await page.getByPlaceholder('Enter your password').fill(account.password);
 await page.getByRole('button',{name:'Sign in to CivicRaise'}).click();await page.waitForURL(BASE+route);
 return {context,page};
}
async function navCheck(page,expected){
 const nav=page.getByRole('navigation',{name:'Main navigation'});
 await nav.getByRole('link',{name:expected[1],exact:true}).waitFor();
 assert.deepEqual((await nav.getByRole('link').allTextContents()).map(x=>x.trim()),expected);
 await viewportCheck(page);
 return nav;
}
try{
 const citizen=await fixture('citizen');
 for(const width of [375,1280]){
  const {context,page}=await signIn(citizen,'/dashboard',width);
  const nav=await navCheck(page,['Overview','Legislation','Campaigns','Messages']);
  await page.getByRole('link',{name:/Find bills/}).waitFor();
  await page.screenshot({path:'qa-results/workspace-ui/constituent-'+width+'.png'});
  await nav.getByRole('link',{name:'Legislation',exact:true}).click();
  const tabs=page.getByRole('navigation',{name:'Legislation sections'});
  await tabs.getByRole('link',{name:'For you',exact:true}).click();
  await page.getByRole('heading',{name:'Legislation that matters to you'}).waitFor();
  await viewportCheck(page);
  await page.screenshot({path:'qa-results/workspace-ui/legislation-'+width+'.png'});
  await nav.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('link',{name:'My profile',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Administration',exact:true}).count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await nav.getByRole('button',{name:'More'}).getAttribute('aria-expanded'),'false');
  await context.close();
 }
 const advocate=await fixture('advocate');
 const a=await signIn(advocate,'/advocate/dashboard',390);
 await navCheck(a.page,['Overview','Opportunities','Contracts','Messages']);
 await a.page.getByRole('heading',{name:'Lobbyist dashboard',exact:true}).waitFor();
 await a.page.screenshot({path:'qa-results/workspace-ui/lobbyist-390.png'});
 await a.context.close();
 const admin=await fixture('admin');
 const b=await signIn(admin,'/admin',1280);
 const nav=await navCheck(b.page,['Overview','Legislation','Campaigns','Messages']);
 await b.page.getByRole('navigation',{name:'Administration sections'}).waitFor();
 await nav.getByRole('button',{name:'More',exact:true}).click();
 await b.page.getByRole('link',{name:'Administration',exact:true}).waitFor();
 await b.page.keyboard.press('Escape');
 await b.page.screenshot({path:'qa-results/workspace-ui/admin-1280.png'});
 await b.context.close();
 console.log('Workspace QA passed: role-specific four-link navigation, legislation tabs, menu keyboard closure, admin isolation, mobile width checks and screenshots.');
}finally{await browser.close();}
