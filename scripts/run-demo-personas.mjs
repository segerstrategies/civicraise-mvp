// Runs ordinary authenticated demo accounts; credentials remain private.
import { appendFileSync,readFileSync } from 'node:fs';
import { runDemoPersonas } from '../lib/demo-runner.mjs';
if(process.argv[2]!=='--run'||!process.argv[3]) throw new Error('Usage: --run /absolute/private/credentials.json');
const logPath=process.env.CIVICRAISE_DEMO_ACTIVITY_LOG;
if(!logPath||!logPath.startsWith('/')) throw new Error('Set absolute private activity log path.');
const result=await runDemoPersonas({url:process.env.CIVICRAISE_DEMO_SUPABASE_URL,key:process.env.CIVICRAISE_DEMO_SUPABASE_ANON_KEY,expectedRef:process.env.CIVICRAISE_DEMO_CONFIRMED_PROJECT,creds:JSON.parse(readFileSync(process.argv[3],'utf8')),proposalsOnly:process.argv.includes('--proposals-only'),testDayIndex:process.env.CIVICRAISE_DEMO_TEST_DAY_INDEX,onAction:entry=>appendFileSync(logPath,JSON.stringify({at:new Date().toISOString(),...entry})+'\n',{mode:0o600})});
console.log(JSON.stringify(result)); if(result.failures.length||result.completed!==10) process.exitCode=1;
