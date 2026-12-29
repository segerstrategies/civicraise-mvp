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
 const update=await service.from('profiles').update({role,interest_areas:['Education'],onboarding_completed_at:new Date().toISOString()}).eq('id',id);assert.ifError(update.error);
 if(role==='advocate'){const r=await service.from('advocate_profiles').insert({id,firm_name:'QA Lobbyist Firm',verification_status:'pending'});assert.ifError(r.error);}
 return {email,password,id};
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
 // Fictional record in the disposable local database only.
 const year=new Date().getUTCFullYear();let start=year%2?year:year-1;if(Date.now()<Date.UTC(start,0,3,17))start-=2;
 const congress=119+(start-2025)/2,fixtureId=congress+'/hr/9999999',fixtureCode='H.R. 9999999';
 const suffix=congress%100>=11&&congress%100<=13?'th':({1:'st',2:'nd',3:'rd'}[congress%10]||'th');
 const seed=await service.from('legislation_items').insert({bill_code:fixtureCode,title:'QA Feed Workspace Bill',summary:'Disposable local legislative feed test record.',issue_areas:['Education'],source_url:'https://www.congress.gov/bill/'+congress+suffix+'-congress/house-bill/9999999',bill_status:'Introduced',latest_action:new Date().toISOString().slice(0,10)+': Referred to committee.',verified_at:new Date().toISOString().slice(0,10),published:true});assert.ifError(seed.error);
 const citizen=await fixture('citizen');
 for(const width of [375,1280]){
  const cleared=await service.from('legislation_stances').delete().eq('user_id',citizen.id).eq('bill_code',fixtureCode);assert.ifError(cleared.error);
  const {context,page}=await signIn(citizen,'/dashboard',width);
  const nav=await navCheck(page,['Feed','Campaigns','Watchlist','Messages']);
  await page.getByRole('heading',{name:'Your legislative feed',exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Search legislation'}).waitFor();
  const tabs=page.getByRole('navigation',{name:'Feed sections'});
  assert.deepEqual((await tabs.getByRole('link').allTextContents()).map(v=>v.trim()),['For you','Latest','In committee','Following']);
  assert.equal(await page.locator('.bill-review-story').count(),1);
  // Exercise a known disposable bill by exact number.
  await page.getByRole('textbox',{name:'Search legislation'}).fill(fixtureCode);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  const story=page.locator('.bill-review-story').filter({has:page.getByRole('heading',{name:'QA Feed Workspace Bill',exact:true})});
  await story.waitFor();
  await story.getByRole('button',{name:'Support',exact:true}).click();
  await story.getByRole('button',{name:'Support',exact:true,pressed:true}).waitFor();
  const stance=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',fixtureCode).single();assert.ifError(stance.error);assert.equal(stance.data.stance,'SUPPORT');
  await story.getByRole('button',{name:'Oppose',exact:true}).click();
  await story.getByRole('button',{name:'Oppose',exact:true,pressed:true}).waitFor();
  const opposed=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',fixtureCode).single();assert.ifError(opposed.error);assert.equal(opposed.data.stance,'OPPOSE');
  await story.getByRole('button',{name:'No opinion',exact:true}).click();
  await story.getByRole('button',{name:'No opinion',exact:true,pressed:true}).waitFor();
  const neutral=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',fixtureCode);assert.ifError(neutral.error);assert.equal(neutral.data.length,0);
  await story.getByRole('link',{name:/Learn more/}).click();
  await story.getByRole('region',{name:'Bill details'}).waitFor();
  await story.getByRole('button',{name:'Follow bill',exact:true}).click();
  await story.getByRole('button',{name:'Following',exact:true,pressed:true}).waitFor();
  const saved=await service.from('legislative_watchlist').select('bill_id').eq('user_id',citizen.id).eq('bill_id',fixtureId).single();assert.ifError(saved.error);
  await story.getByRole('link',{name:/What the news is saying/}).click();
  const news=story.getByRole('region',{name:'Related news'});
  await news.waitFor();
  await news.getByRole('link',{name:'Search more news'}).waitFor();
  await viewportCheck(page);
  await page.screenshot({path:'qa-results/workspace-ui/news-'+width+'.png'});
  await story.getByRole('link',{name:'Close',exact:true}).click();
  await news.waitFor({state:'detached'});
  await viewportCheck(page);
  await page.screenshot({path:'qa-results/workspace-ui/constituent-'+width+'.png'});
  await story.getByRole('link',{name:/Learn more/}).click();
  await story.getByRole('link',{name:'Start a campaign',exact:true}).click();
  await page.getByLabel('Bill number').waitFor();
  assert.equal(await page.getByLabel('Bill number').inputValue(),fixtureCode);
  assert.equal(await page.getByLabel('Public objective').inputValue(),'');
  await nav.getByRole('link',{name:'Watchlist',exact:true}).click();
  await tabs.getByRole('link',{name:'Following',exact:true}).waitFor();
  const followed=page.locator('.bill-review-story').filter({has:page.getByRole('heading',{name:'QA Feed Workspace Bill',exact:true})});
  await followed.waitFor();
  await followed.getByRole('link',{name:/Learn more/}).click();
  await followed.getByRole('button',{name:'Following',exact:true}).click();
  await followed.waitFor({state:'detached'});
  await tabs.getByRole('link',{name:'In committee',exact:true}).click();
  await page.getByText(/Official committee records are unavailable|Latest-action candidates/).first().waitFor();
  await viewportCheck(page);
  await page.screenshot({path:'qa-results/workspace-ui/legislation-'+width+'.png'});
  await nav.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('link',{name:'My profile',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Administration',exact:true}).count(),0);
  assert.equal(await page.getByRole('link',{name:/Lobbyist dashboard|Lobbyist registration|Lobbyist workspace|Lobbyist profile/}).count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await nav.getByRole('button',{name:'More'}).getAttribute('aria-expanded'),'false');
  await context.close();
 }
 const advocate=await fixture('advocate');
 const a=await signIn(advocate,'/dashboard',390);
 await navCheck(a.page,['Feed','Opportunities','Contracts','Messages']);
 await a.page.getByRole('heading',{name:'Your legislative feed',exact:true}).waitFor();
 await a.page.getByRole('textbox',{name:'Search legislation'}).fill(fixtureCode);
 await a.page.getByRole('button',{name:'Search',exact:true}).click();
 const lobbyistBill=a.page.locator('.bill-review-story').filter({has:a.page.getByRole('heading',{name:'QA Feed Workspace Bill',exact:true})});
 await lobbyistBill.getByRole('button',{name:'Follow bill',exact:true}).waitFor();
 await lobbyistBill.getByRole('link',{name:/Learn more/}).click();
 await lobbyistBill.getByRole('link',{name:'Explore opportunities'}).waitFor();
 assert.equal(await a.page.getByRole('button',{name:'Support',exact:true}).count(),0);
 assert.equal(await a.page.getByRole('link',{name:'Start a campaign',exact:true}).count(),0);
 assert.equal(await a.page.getByRole('button',{name:'No opinion',exact:true}).count(),0);
 await a.page.getByRole('button',{name:'More',exact:true}).click();
 await a.page.getByRole('link',{name:'Lobbyist dashboard',exact:true}).waitFor();
 assert.equal(await a.page.getByRole('link',{name:'Campaign reviews',exact:true}).count(),0);
 await a.page.keyboard.press('Escape');
 await a.page.screenshot({path:'qa-results/workspace-ui/lobbyist-390.png'});
 await a.context.close();
 const admin=await fixture('admin');
 const b=await signIn(admin,'/admin',1280);
 const nav=await navCheck(b.page,['Feed','Campaigns','Watchlist','Messages']);
 await b.page.getByRole('navigation',{name:'Administration sections'}).waitFor();
 await nav.getByRole('button',{name:'More',exact:true}).click();
 await b.page.getByRole('link',{name:'Administration',exact:true}).waitFor();
 await b.page.keyboard.press('Escape');
 await b.page.screenshot({path:'qa-results/workspace-ui/admin-1280.png'});
 await b.context.close();
 console.log('Workspace QA passed: one-bill review, support/oppose/no opinion, details/news panels, direct follow, prefilled proposal, role-specific navigation, lobbyist-only links, and responsive width checks.');
}finally{await browser.close();}
