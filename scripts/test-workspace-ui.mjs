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
async function touchSwipe(page,dx,dy,{cancel=false}={}){
 const target=page.getByTestId('bill-swipe-surface');
 await target.scrollIntoViewIfNeeded();
 const bounds=await target.boundingBox();assert(bounds);
 const viewport=page.viewportSize();assert(viewport);
 const minX=Math.max(4,bounds.x+8),maxX=Math.min(viewport.width-4,bounds.x+bounds.width-8);
 const x=dx>0?Math.max(minX,Math.min(maxX-dx,(minX+maxX)/2)):Math.min(maxX,Math.max(minX-dx,(minX+maxX)/2));
 const top=Math.max(bounds.y+12,80),bottom=Math.min(bounds.y+bounds.height-12,viewport.height-80);
 const y=dy>0?Math.min(top+20,bottom-dy):Math.max(top-dy,Math.min(top+20,bottom));
 assert(x>=minX&&x<=maxX&&x+dx>=4&&x+dx<=viewport.width-4);
 assert(y>=0&&y+dy>=0&&y+dy<=viewport.height);
 const client=await page.context().newCDPSession(page);
 try{
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});await page.waitForTimeout(16);}
  await client.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
 }finally{await client.detach();}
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
 const swipeFixtures=['9999996','9999997'].map((number,i)=>({bill_code:'H.R. '+number,title:'QA Swipe Pair '+(i?'B':'A'),summary:'Disposable touch gesture test record.',issue_areas:['Education'],source_url:'https://www.congress.gov/bill/'+congress+suffix+'-congress/house-bill/'+number,bill_status:'Introduced',latest_action:new Date().toISOString().slice(0,10)+': Referred to committee.',verified_at:new Date().toISOString().slice(0,10),published:true}));
 const swipeSeed=await service.from('legislation_items').insert(swipeFixtures);assert.ifError(swipeSeed.error);
 const sponsor=await service.from('bill_sponsor_placements').insert({bill_id:fixtureId,side:'SUPPORT',sponsor:'Synthetic QA Organization',headline:'Synthetic paid placement',body:'Disposable QA advertisement only.',destination_url:'https://example.invalid',is_active:true,starts_at:new Date(Date.now()-60000).toISOString(),ends_at:new Date(Date.now()+86400000).toISOString()});assert.ifError(sponsor.error);
 const citizen=await fixture('citizen');
 for(const width of [375,1280]){
  const cleared=await service.from('legislation_stances').delete().eq('user_id',citizen.id).eq('bill_code',fixtureCode);assert.ifError(cleared.error);
  const {context,page}=await signIn(citizen,'/dashboard',width);
  const nav=await navCheck(page,['Feed','Campaigns','Watchlist','Messages']);
  await page.getByRole('link',{name:'My Congress',exact:true}).first().click();
  await page.getByRole('heading',{name:'My Congress',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Your congressional district',exact:true}).waitFor();
  await viewportCheck(page);
  await nav.getByRole('link',{name:'Feed',exact:true}).click();
  await page.getByRole('heading',{name:'Your legislative feed',exact:true}).waitFor();
  await page.getByRole('link',{name:'Notifications',exact:true}).first().click();await page.getByRole('heading',{name:'Notifications',exact:true}).waitFor();await page.getByRole('heading',{name:'Followed bills',exact:true}).waitFor();await page.getByRole('heading',{name:'Discussion replies',exact:true}).waitFor();await viewportCheck(page);await page.getByRole('link',{name:'Back to feed',exact:true}).click();await page.getByRole('heading',{name:'Your legislative feed',exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Search legislation'}).waitFor();
  const tabs=page.getByRole('navigation',{name:'Feed sections'});
  assert.deepEqual((await tabs.getByRole('link').allTextContents()).map(v=>v.trim()),['For you','Latest','In committee','Following']);
  assert.equal(await page.locator('.bill-review-story').count(),1);
  // Exercise a known disposable bill by exact number.
  await page.getByRole('textbox',{name:'Search legislation'}).fill(fixtureCode);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  const story=page.locator('.bill-review-story').filter({has:page.getByRole('heading',{name:'QA Feed Workspace Bill',exact:true})});
  await story.waitFor();
  assert.equal(await story.getByRole('button',{name:'No opinion',exact:true}).getAttribute('aria-pressed'),'false');
  const positionTargets=await story.getByRole('group',{name:'Choose your position'}).getByRole('button').evaluateAll(buttons=>buttons.map(b=>({height:b.getBoundingClientRect().height,width:b.getBoundingClientRect().width})));
  assert(positionTargets.every(b=>b.height>=44&&b.width>=44),JSON.stringify(positionTargets));
  if(width===375){await page.setViewportSize({width:320,height:750});await viewportCheck(page);await page.screenshot({path:'qa-results/workspace-ui/recipient-320.png'});await page.setViewportSize({width,height:900});}
  await story.getByRole('region',{name:'Sponsored placements'}).getByText('Synthetic paid placement',{exact:true}).waitFor();
  await story.getByRole('button',{name:'Support',exact:true}).click();
  await story.getByRole('button',{name:'Support',exact:true,pressed:true}).waitFor();
  const stance=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',fixtureCode).single();assert.ifError(stance.error);assert.equal(stance.data.stance,'SUPPORT');
  await story.getByRole('link',{name:/What supporters are saying/}).click();
  const supporterBoard=story.getByRole('region',{name:'What supporters are saying'});await supporterBoard.waitFor();
  await supporterBoard.getByText(/Paid advertisement · Paid for by Synthetic QA Organization/).waitFor();
  await supporterBoard.getByLabel('Share your perspective').fill('Synthetic QA community message only.');
  await supporterBoard.getByRole('button',{name:'Post message',exact:true}).click();
  await supporterBoard.getByText('Your message was posted.',{exact:true}).waitFor();
  await supporterBoard.locator('article.bill-discussion-message').getByText('Synthetic QA community message only.',{exact:true}).waitFor();
  const published=await service.from('bill_discussion_posts').select('bill_id,side,author_id').eq('bill_id',fixtureId).eq('author_id',citizen.id).single();assert.ifError(published.error);assert.equal(published.data.side,'SUPPORT');
  page.once('dialog',d=>d.accept());await supporterBoard.getByRole('button',{name:'Delete message'}).click();await supporterBoard.getByText('No community messages yet.').waitFor();
  await story.getByRole('link',{name:/What opponents are saying/}).click();
  const oppositionBoard=story.getByRole('region',{name:'What opponents are saying'});await oppositionBoard.waitFor();
  await oppositionBoard.getByText('No sponsored placements for this side yet.').waitFor();
  await oppositionBoard.getByText('No community messages yet.').waitFor();assert.equal(await oppositionBoard.getByRole('button',{name:'Post message'}).count(),0);assert.equal(await oppositionBoard.getByText('Synthetic paid placement',{exact:true}).count(),0);
  await viewportCheck(page);await page.screenshot({path:'qa-results/workspace-ui/discussion-'+width+'.png'});
  await oppositionBoard.getByRole('link',{name:'Close',exact:true}).click();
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
  assert.equal(await page.getByLabel(/Proposed fundraising target/).getAttribute('min'),'5000');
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
  if(width===375){
   // Real Chromium touchscreen input, not a direct call to the handler.
   await page.goto(BASE+'/dashboard?view=latest&q=QA%20Swipe%20Pair');
   const first=page.getByRole('heading',{name:'QA Swipe Pair A',exact:true});await first.waitFor();
   await touchSwipe(page,25,0);
   assert.equal(await first.count(),1);
   await touchSwipe(page,0,75);
   await first.waitFor();
   await touchSwipe(page,130,0,{cancel:true});
   await first.waitFor();
   const untouched=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',swipeFixtures[0].bill_code);assert.ifError(untouched.error);assert.equal(untouched.data.length,0);
   await touchSwipe(page,135,0);
   await page.getByRole('heading',{name:'QA Swipe Pair B',exact:true}).waitFor();
   const right=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',swipeFixtures[0].bill_code).single();assert.ifError(right.error);assert.equal(right.data.stance,'SUPPORT');
   await touchSwipe(page,-135,0);
   await page.getByRole('button',{name:'Oppose',exact:true,pressed:true}).waitFor();
   const left=await service.from('legislation_stances').select('stance').eq('user_id',citizen.id).eq('bill_code',swipeFixtures[1].bill_code).single();assert.ifError(left.error);assert.equal(left.data.stance,'OPPOSE');
   await viewportCheck(page);
   await page.screenshot({path:'qa-results/workspace-ui/swipe-mobile.png'});
   await page.getByRole('link',{name:'Previous bill',exact:true}).click();
   await first.waitFor();
   await page.getByRole('button',{name:'Support',exact:true,pressed:true}).waitFor();
  }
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
 assert.equal(await a.page.getByRole('link',{name:'My Congress',exact:true}).count(),0);
 assert.equal(await a.page.getByRole('link',{name:'Start a campaign',exact:true}).count(),0);
 assert.equal(await a.page.getByRole('button',{name:'No opinion',exact:true}).count(),0);
 assert.equal(await a.page.getByTestId('bill-swipe-surface').count(),0);
 assert.equal(await a.page.getByRole('link',{name:/What supporters are saying|What opponents are saying/}).count(),0);
 await a.page.getByRole('button',{name:'More',exact:true}).click();
 await a.page.getByRole('link',{name:'Lobbyist dashboard',exact:true}).waitFor();
 assert.equal(await a.page.getByRole('link',{name:'Campaign reviews',exact:true}).count(),0);
 await a.page.keyboard.press('Escape');
 await a.page.screenshot({path:'qa-results/workspace-ui/lobbyist-390.png'});
 await a.context.close();
 const admin=await fixture('admin');
 const adminAdvocate=await service.from('advocate_profiles').insert({id:admin.id,firm_name:'QA Admin dual profile',verification_status:'pending'});assert.ifError(adminAdvocate.error);
 const b=await signIn(admin,'/admin',1280);
 const nav=await navCheck(b.page,['Feed','Campaigns','Watchlist','Messages']);
 await b.page.getByRole('navigation',{name:'Administration sections'}).waitFor();
 await nav.getByRole('button',{name:'More',exact:true}).click();
 await b.page.getByRole('link',{name:'Administration',exact:true}).waitFor();
 await b.page.keyboard.press('Escape');
 await b.page.screenshot({path:'qa-results/workspace-ui/admin-1280.png'});
 await b.page.goto(BASE+'/dashboard?view=latest&q='+encodeURIComponent(fixtureCode));
 const adminStory=b.page.locator('.bill-review-story').filter({has:b.page.getByRole('heading',{name:'QA Feed Workspace Bill',exact:true})});
 await adminStory.getByRole('button',{name:'Support',exact:true}).click();
 await adminStory.getByRole('button',{name:'Support',exact:true,pressed:true}).waitFor();
 const adminStance=await service.from('legislation_stances').select('stance').eq('user_id',admin.id).eq('bill_code',fixtureCode).single();assert.ifError(adminStance.error);assert.equal(adminStance.data.stance,'SUPPORT');
 await adminStory.getByRole('region',{name:'Sponsored placements'}).waitFor();
 await adminStory.getByRole('link',{name:'Manage sponsor placements',exact:true}).waitFor();
 await adminStory.getByRole('link',{name:/What supporters are saying/}).click();
 const adminBoard=adminStory.getByRole('region',{name:'What supporters are saying'});await adminBoard.waitFor();
 await adminBoard.getByText('Administrator preview.',{exact:false}).waitFor();
 assert.equal(await adminBoard.getByRole('button',{name:'Post message'}).count(),0);
 await adminBoard.getByRole('link',{name:'Close',exact:true}).click();
 await adminStory.getByRole('button',{name:'Oppose',exact:true}).click();
 await adminStory.getByRole('button',{name:'Oppose',exact:true,pressed:true}).waitFor();
 const adminOppose=await service.from('legislation_stances').select('stance').eq('user_id',admin.id).eq('bill_code',fixtureCode).single();assert.ifError(adminOppose.error);assert.equal(adminOppose.data.stance,'OPPOSE');
 await viewportCheck(b.page);
 await b.context.close();
 console.log('Voter-first responsive layout and role separation verified. Workspace QA passed: one-bill review, touchscreen swipe right/left, accidental/cancelled swipe prevention, automatic next-bill navigation, support/oppose/no opinion buttons, details/news panels, direct follow, prefilled proposal, role-specific navigation, lobbyist-only links, and responsive width checks.');
}finally{await browser.close();}

