import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';

const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!uuid(body?.ballotId) || typeof body?.approve !== 'boolean')
    return NextResponse.json({ message: 'Ballot and vote are required.' }, { status: 400 });
  const sb = await createClient();
  if (!sb) return NextResponse.json({ message: 'Supabase is not configured.' }, { status: 503 });
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError || !user) return NextResponse.json({ message: 'Sign in required.' }, { status: 401 });
  const { data, error } = await sb.rpc('cast_vote', { p_ballot_id: body.ballotId, p_approve: body.approve });
  if (error) {
    const status = error.code === '42501' ? 403 : error.code === 'P0002' ? 404
      : error.code === '23514' || error.code === '23505' ? 409 : error.code === '22023' ? 400 : 500;
    return NextResponse.json({ message: status === 500 ? 'Operation failed; no changes were saved.' : error.message }, { status });
  }
  return NextResponse.json(data);
}
