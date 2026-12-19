/** Refresh the latest action for curated bills without changing stored records. */
export type CuratedBill = {
  source_url: string;
  latest_action: string | null;
  [key: string]: unknown;
};

const billTypes: Record<string, string> = {
  'house-bill': 'hr', 'senate-bill': 's',
  'house-joint-resolution': 'hjres', 'senate-joint-resolution': 'sjres',
  'house-concurrent-resolution': 'hconres', 'senate-concurrent-resolution': 'sconres',
  'house-resolution': 'hres', 'senate-resolution': 'sres',
};

export function congressBillPath(source: string): string | null {
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || !['congress.gov', 'www.congress.gov'].includes(url.hostname)) return null;
    const match = url.pathname.match(/^\/bill\/(\d+)(?:st|nd|rd|th)-congress\/([a-z-]+)\/(\d+)(?:\/|$)/i);
    const type = match && billTypes[match[2].toLowerCase()];
    return match && type ? `${Number(match[1])}/${type}/${Number(match[3])}` : null;
  } catch { return null; }
}

export async function refreshBillActions<T extends CuratedBill>(bills: T[], key: string | undefined): Promise<Array<T & { congress_live: boolean }>> {
  if (!key) return bills.map((bill) => ({ ...bill, congress_live: false }));
  return Promise.all(bills.map(async (bill) => {
    const path = congressBillPath(bill.source_url);
    if (!path) return { ...bill, congress_live: false };
    try {
      const response = await fetch(`https://api.congress.gov/v3/bill/${path}?format=json`, {
        headers: { 'X-Api-Key': key }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Congress.gov unavailable');
      const body = await response.json();
      const action = body?.bill?.latestAction;
      if (typeof action?.text !== 'string' || !action.text.trim()) throw new Error('Latest action unavailable');
      const date = typeof action.actionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(action.actionDate) ? action.actionDate : null;
      const title = typeof body?.bill?.title === 'string' && body.bill.title.trim() ? body.bill.title.trim() : bill.title;
      return { ...bill, title, latest_action: date ? `${date}: ${action.text}` : action.text, congress_live: true };
    } catch { return { ...bill, congress_live: false }; }
  }));
}
