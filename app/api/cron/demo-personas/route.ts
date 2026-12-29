import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { runDemoPersonas } from '@/lib/demo-runner.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request) {
  const secret=process.env.CRON_SECRET;
  const actual=Buffer.from(request.headers.get('authorization')||'');
  const expected=Buffer.from('Bearer '+(secret||''));
  if(!secret||secret.length<32||actual.length!==expected.length||!timingSafeEqual(actual,expected)) return NextResponse.json({message:'Unauthorized'},{status:401,headers});
  try {
    if(process.env.VERCEL_ENV!=='production'||process.env.CIVICRAISE_DEMO_CONFIRMED_PROJECT!=='jfzibywgvuehnjkeeojh') return NextResponse.json({message:'Managed demo runner is disabled outside confirmed production.'},{status:503,headers});
    const result=await runDemoPersonas({url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,expectedRef:process.env.CIVICRAISE_DEMO_CONFIRMED_PROJECT,creds:JSON.parse(process.env.CIVICRAISE_DEMO_CREDENTIALS||'[]'),persistNotes:true});
    console.info('CIVICRAISE_DEMO_RUN',JSON.stringify(result));
    return NextResponse.json(result,{status:result.completed===10&&!result.failures.length?200:502,headers});
  }catch{
    console.error('CIVICRAISE_DEMO_RUN_FAILED');
    return NextResponse.json({message:'Demo runner configuration or execution failed.'},{status:503,headers});
  }
}
