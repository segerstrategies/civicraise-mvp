'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

function stripQueryParameters(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const url = new URL(event.url, window.location.origin);
    url.search = '';
    url.hash = '';
    return { ...event, url: url.toString() };
  } catch {
    return null;
  }
}

export default function SiteAnalytics() {
  return <Analytics beforeSend={stripQueryParameters} />;
}
