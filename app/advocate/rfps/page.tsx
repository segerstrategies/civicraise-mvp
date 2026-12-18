import { createClient } from '@/lib/supabase-server';
import { rfps as demo } from '@/lib/mock-data';
import RfpBrowser from '@/components/RfpBrowser';

export default async function Rfps() {
  const supabase = await createClient();
  let rfps: any[] = demo;
  let loadError = false;

  if (supabase) {
    const { data, error } = await supabase
      .from('rfps')
      .select('*,campaigns!inner(status)')
      .eq('status', 'OPEN')
      .eq('campaigns.status', 'RFP_OPEN')
      .order('created_at', { ascending: false });

    rfps = data || [];
    loadError = Boolean(error);
  }

  return (
    <>
      <div className="eyebrow">ADVOCATE MARKETPLACE</div>
      <h1>Open RFPs</h1>
      <p className="muted">Test marketplace. Production contracts and payment rails are not active.</p>
      {loadError ? <div className="notice" role="alert">RFPs could not be loaded. Please try again.</div> : <RfpBrowser rfps={rfps} />}
    </>
  );
}
