// Proposals are explicitly fictional and always enter the normal admin queue.
export function demoProposalCandidate({ index, dayIndex, bills, interests, existing }) {
  if (index < 0 || index >= 10 || index % 3 !== dayIndex % 3 || existing) return null;
  const candidates = bills.filter((bill) => bill.bill_code && bill.title &&
    Array.isArray(bill.issue_areas) && bill.issue_areas.some((area) => interests.includes(area)));
  if (!candidates.length) return null;
  const bill = candidates[(dayIndex + index) % candidates.length];
  const stance = index % 2 === 0 ? 'SUPPORT' : 'OPPOSE';
  return {
    bill: bill.bill_code,
    title: `DEMO — ${stance === 'SUPPORT' ? 'Support' : 'Oppose'} ${bill.bill_code}: ${bill.title}`.slice(0, 180),
    objective: `Fictional demo proposal: explore advocacy to ${stance.toLowerCase()} ${bill.bill_code}, ${bill.title}. This example represents simulated activity, not real constituent support.`,
    proposed_goal_cents: 100000,
    issue_areas: bill.issue_areas.filter((area) => interests.includes(area)),
    source_url: /^https:\/\//i.test(bill.source_url || '') ? bill.source_url : null,
    stance,
  };
}
