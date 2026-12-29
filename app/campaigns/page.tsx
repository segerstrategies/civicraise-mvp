import Link from 'next/link';
import { createClient } from '@/lib/supabase-server';
import { campaigns as demo } from '@/lib/mock-data';
import CampaignBrowser from '@/components/CampaignBrowser';

export default async function Campaigns() {
  const supabase = await createClient();
  let campaigns: any[] = demo;
  let loadError = false;
  let allowPropose = false;

  if (supabase) {
    const {data:auth}=await supabase.auth.getUser();
    if(auth.user){const [profile,advocate]=await Promise.all([supabase.from('profiles').select('role').eq('id',auth.user.id).maybeSingle(),supabase.from('advocate_profiles').select('id').eq('id',auth.user.id).maybeSingle()]);allowPropose=!profile.error&&!advocate.error&&profile.data?.role==='citizen'&&!advocate.data;}
    const { data, error } = await supabase
      .from('campaigns')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      campaigns = [];
      loadError = true;
    } else {
      campaigns = data || [];
    }
  }

  return (
    <>
      <div className="interior-intro">
      <h1>Campaigns</h1>
      <p className="muted">
        {supabase
          ? 'Explore campaigns and how they are progressing. All pledges are simulated.'
          : 'Showing sample campaigns because the account service is not configured. Sample pledges are for demo purposes only.'}
      </p>
      </div>
      {loadError ? (
        <div className="card" role="alert">
          <h2>Campaigns could not be loaded</h2>
          <p className="muted">Refresh the page to try again. Legislation remains available.</p>
          <div className="actions">
            <Link className="btn" href="/legislation">Explore legislation</Link>
            {allowPropose&&<Link className="btn" href="/campaigns/propose">Propose a campaign</Link>}
          </div>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="card">
          <h2>No campaigns are available right now</h2>
          <p className="muted">Explore federal legislation while you wait for campaigns to become available.</p>
          <div className="actions">
            <Link className="btn" href="/legislation">Explore legislation</Link>
            {allowPropose&&<Link className="btn primary" href="/campaigns/propose">Propose a campaign</Link>}
          </div>
        </div>
      ) : (
        <CampaignBrowser campaigns={campaigns} allowPropose={allowPropose}/>
      )}
    </>
  );
}
