"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase-browser";
import type {Bill} from "@/lib/intelligence";
import {useRouter} from "next/navigation";
export default function MarkBillSeen({bill,userId}:{bill:Bill;userId:string}){
 const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function mark(){setBusy(true);try{const sb=createClient();if(!sb)throw Error();const r=await sb.from("legislative_watchlist").update({last_seen_date:bill.date,last_seen_action:bill.action,title:bill.title}).eq("user_id",userId).eq("bill_id",bill.id);if(r.error)throw r.error;setMessage("Marked reviewed.");router.refresh();}catch{setMessage("Unable to mark reviewed.");}finally{setBusy(false);}}
 return <span><button type="button" className="btn primary" disabled={busy} onClick={mark}>Mark reviewed</button> <span role="status">{message}</span></span>;
}
