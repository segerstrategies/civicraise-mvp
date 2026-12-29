import {createClient} from '@/lib/supabase-browser';
export function recordBetaActivity(kind:'feed'|'campaign'|'review'|'follow'){
 try{const sb=createClient();if(sb)void sb.rpc('record_beta_activity',{p_kind:kind}).then(()=>{});}catch{/* Optional, never block an action. */}
}
