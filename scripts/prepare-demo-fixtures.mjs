// Prepare (but do not run) a fixture transaction. Never check its output into git.
// Requires htpasswd with bcrypt support. No password is passed via command arguments.
import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outputDir = process.argv[2];
if (!outputDir || !outputDir.startsWith('/')) throw new Error('Provide a private absolute output directory.');
mkdirSync(outputDir, { recursive: true, mode: 0o700 });
const personas = JSON.parse(readFileSync(new URL('../supabase/seed/demo_personas.json', import.meta.url), 'utf8'));
if (personas.length !== 10) throw new Error('Exactly 10 demo personas are required.');
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const json = (value) => `${quote(JSON.stringify(value))}::jsonb`;
const emails = personas.map((_, index) => `demo-civicraise-${String(index + 1).padStart(2, '0')}@civicraise-test.invalid`);
const slugs = ['demo-simulation-repair-access', 'demo-simulation-community-health', 'demo-simulation-technology-access', 'demo-simulation-advocacy-rfp'];
const credentials = [];
const statements = [
  'begin;',
  `do $$ begin if exists(select 1 from auth.users where email in (${emails.map(quote).join(',')})) or exists(select 1 from public.campaigns where slug in (${slugs.map(quote).join(',')})) then raise exception 'Demo fixture already exists; no data was changed.'; end if; end $$;`,
];
for (let i = 0; i < personas.length; i++) {
  const persona = personas[i];
  const id = randomUUID();
  const password = randomBytes(32).toString('base64url');
  const hash = spawnSync('htpasswd', ['-niBC', '10', 'fixture'], { input: password + '\n', encoding: 'utf8' });
  if (hash.status !== 0) throw new Error('Could not generate a bcrypt password hash; install htpasswd.');
  const bcrypt = hash.stdout.trim().split(':')[1];
  if (!bcrypt?.startsWith('$2')) throw new Error('Unexpected password hash format.');
  credentials.push({ email: emails[i], password });
  const metadata = { full_name: `DEMO — ${persona.name}`, simulated: true };
  statements.push(`insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new) values (${quote(id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(emails[i])},${quote(bcrypt)},now(),${json({provider:'email',providers:['email']})},${json(metadata)},now(),now(),'','','','');`);
  statements.push(`insert into auth.identities (user_id,provider_id,identity_data,provider,created_at,updated_at) values (${quote(id)},${quote(id)},${json({sub:id,email:emails[i],email_verified:true})},'email',now(),now());`);
  statements.push(`update public.profiles set city=${quote(persona.city)},state=${quote(persona.state)},interest_areas=array[${persona.interests.map(quote).join(',')}]::text[],onboarding_completed_at=now() where id=${quote(id)};`);
  statements.push(`insert into public.demo_personas(user_id,affiliation,background) values (${quote(id)},${quote(persona.affiliation)},${quote(persona.background)});`);
  if (persona.firm) statements.push(`insert into public.advocate_profiles(id,firm_name,bio,registration_status,verification_status) values (${quote(id)},${quote(persona.firm)},${quote(persona.background)},${quote(persona.registration)},'pending');`);
}
statements.push(`insert into public.campaigns (id,slug,title,description,goal_cents,raised_cents,status,issue_areas) values
  (gen_random_uuid(),${quote(slugs[0])},'DEMO — Rural repair access','Fictional campaign for simulated test activity.',100000,0,'PUBLISHED',array['Agriculture & food systems']),
  (gen_random_uuid(),${quote(slugs[1])},'DEMO — Community health access','Fictional campaign for simulated test activity.',100000,0,'PUBLISHED',array['Health care']),
  (gen_random_uuid(),${quote(slugs[2])},'DEMO — Community technology access','Fictional campaign for simulated test activity.',100000,0,'PUBLISHED',array['Technology & privacy']),
  (gen_random_uuid(),${quote(slugs[3])},'DEMO — Advocacy request','Fictional opportunity for simulated test bidding.',100000,0,'RFP_OPEN',array['Agriculture & food systems']);`);
statements.push(`insert into public.rfps (campaign_id,slug,title,budget_cents,status) select id,'demo-simulation-advocacy-rfp','DEMO — Advocacy proposal',10000,'OPEN' from public.campaigns where slug=${quote(slugs[3])};`);
statements.push('commit;');
writeFileSync(join(outputDir, 'demo-persona-credentials.json'), JSON.stringify(credentials, null, 2), { flag: 'wx', mode: 0o600 });
writeFileSync(join(outputDir, 'demo-persona-seed.sql'), statements.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
console.log('Prepared private credentials and seed transaction. Nothing was applied.');
