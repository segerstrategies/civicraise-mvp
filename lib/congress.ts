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

/** Conservative candidates based on the official latest action, not a complete referral history. */
export type CommitteeStage = 'Referred' | 'Ordered reported' | 'Hearing held' | 'Markup held';
export function committeeStage(text: string): CommitteeStage | null {
  const action = text.trim();
  if (!action || /\b(?:discharged|withdrawn|laid on the table|became (?:public |private )?law|signed by president|vetoed|reported (?:to|by|in) (?:the )?(?:house|senate)|placed on (?:the )?(?:house|senate|union|calendar))\b/i.test(action)) return null;
  if (/\b(?:referred|re-referred|rereferred)\s+to\s+(?:(?:the|a|an|house|senate|select|joint|special)\s+)*(?:subcommittee|committee)\b/i.test(action)) return 'Referred';
  if (/\bordered\s+(?:to be\s+)?reported\b/i.test(action)) return 'Ordered reported';
  if (/\b(?:sub)?committee\b.*\b(?:hearings? held|hearing was held)\b/i.test(action)) return 'Hearing held';
  if (/\b(?:sub)?committee\b.*\bmark[ -]?up\b.*\bheld\b/i.test(action)) return 'Markup held';
  return null;
}

/** A new Congress starts on January 3 at noon Eastern in odd-numbered years. */
export function currentCongress(now = new Date()): number {
  const year = now.getUTCFullYear();
  let startYear = year % 2 ? year : year - 1;
  if (now.getTime() < Date.UTC(startYear, 0, 3, 17)) startYear -= 2;
  return 119 + (startYear - 2025) / 2;
}

const committeePageSize = 100;
export const maxCommitteePage = 1000;
const billLabels: Record<string, string> = {
  hr: 'H.R.', s: 'S.', hjres: 'H.J.Res.', sjres: 'S.J.Res.',
  hconres: 'H.Con.Res.', sconres: 'S.Con.Res.', hres: 'H.Res.', sres: 'S.Res.',
};

type CommitteeBill = {
  id: string; code: string; title: string; source: string;
  stage: CommitteeStage; latestAction: string; actionDate: string;
  daysSinceReferral: number | null;
};
type CommitteePage = {
  congress: number; page: number; scanned: number; matches: CommitteeBill[];
  hasNext: boolean; unavailable: boolean; reason: 'missing-key' | 'upstream' | null;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}
function cleanDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}
export function parseCommitteePage(value: unknown): number {
  if (typeof value !== 'string' || !/^[1-9]\d{0,3}$/.test(value)) return 1;
  const n = Number(value);
  return n <= maxCommitteePage ? n : 1;
}

/** Browse the current Congress in bounded pages. Never claim matches exhaust all pending referrals. */
export async function fetchCommitteePage(key: string | undefined, pageValue: unknown, now = new Date()): Promise<CommitteePage> {
  const congress = currentCongress(now);
  const page = parseCommitteePage(pageValue);
  const empty = { congress, page, scanned: 0, matches: [], hasNext: false };
  if (!key) return { ...empty, unavailable: true, reason: 'missing-key' };
  try {
    const offset = (page - 1) * committeePageSize;
    const response = await fetch('https://api.congress.gov/v3/bill/' + congress + '?format=json&limit=' + committeePageSize + '&offset=' + offset, {
      headers: { 'X-Api-Key': key }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Congress.gov unavailable');
    const body = asRecord(await response.json());
    if (!Array.isArray(body.bills)) throw new Error('Bill list unavailable');
    const matches: CommitteeBill[] = [];
    const seen = new Set<string>();
    const asOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const part = (type: string) => asOf.find((p) => p.type === type)?.value ?? '';
    const asOfTime = Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')));
    for (const row of body.bills.slice(0, committeePageSize)) {
      const bill = asRecord(row);
      const type = typeof bill.type === 'string' ? bill.type.toLowerCase() : '';
      const path = Object.entries(billTypes).find(([, code]) => code === type)?.[0];
      const number = String(bill.number ?? '');
      const title = typeof bill.title === 'string' ? bill.title.trim() : '';
      if (Number(bill.congress) !== congress || !path || !/^[1-9]\d{0,6}$/.test(number) || !title) continue;
      const action = asRecord(bill.latestAction);
      const text = typeof action.text === 'string' ? action.text.trim() : '';
      const stage = committeeStage(text);
      const date = cleanDate(action.actionDate);
      if (!stage || !date || Date.parse(date + 'T00:00:00Z') > asOfTime) continue;
      const id = congress + '/' + type + '/' + number;
      if (seen.has(id)) continue;
      seen.add(id);
      const end = congress % 100;
      const suffix = end >= 11 && end <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'} as Record<number, string>)[congress % 10] ?? 'th';
      matches.push({
        id, code: billLabels[type] + ' ' + number, title,
        source: 'https://www.congress.gov/bill/' + congress + suffix + '-congress/' + path + '/' + number + '/actions',
        stage, latestAction: text, actionDate: date,
        daysSinceReferral: stage === 'Referred' ? Math.floor((asOfTime - Date.parse(date + 'T00:00:00Z')) / 86400000) : null,
      });
    }
    matches.sort((a, b) => a.actionDate.localeCompare(b.actionDate) || a.code.localeCompare(b.code));
    const pagination = asRecord(body.pagination);
    return {
      congress, page, scanned: Math.min(body.bills.length, committeePageSize), matches,
      hasNext: page < maxCommitteePage && typeof pagination.next === 'string' && !!pagination.next,
      unavailable: false, reason: null,
    };
  } catch {
    return { ...empty, unavailable: true, reason: 'upstream' };
  }
}
