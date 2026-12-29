# Workspace UI preview

This is a reviewable UI-only redesign, not a new production release. It preserves the existing routes, database policies, money boundaries, and workflow operations.

- Constituents: Overview, Legislation, Campaigns, Messages. Lobbyists: Overview, Opportunities, Contracts, Messages. More contains account and secondary actions, with Administration shown only for an authenticated profile with that role. The display check is not authorization; existing database/middleware authorization remains in force.
- Desktop compact navigation; fixed mobile bottom navigation with four destinations and More. Clear test-money status. Secondary links no longer inhabit the main header.
- All legislation, curated For you, In committee, Watchlist, and committee/member resources share one tab strip. Search scope and official-source limitations remain explicit.
- Compact dashboard uses task links first, then existing balances/review/activity. Admin section links jump to task groups; only the currently applicable workflow action is shown. Help/guide remains available on Help & feedback and the product guide.
- Add disposable authenticated UI checks and screenshots at 375, 390 and 1280 px. Existing full-platform tests continue. Verify real devices separately.
- Preview environment may lack production-only Congress.gov credentials or current live data. Do not treat the preview/source outage as production absence. No live changes are authorized until Bill reviews the direction.
