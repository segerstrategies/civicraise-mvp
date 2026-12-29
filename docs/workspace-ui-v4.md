# Swipe-first constituent legislative review
- Touch/pen/mouse: drag the bill card right to support, left to oppose. Horizontal intent and an adaptive distance threshold are required. Vertical scrolling, short/diagonal movement, cancellation, and gestures starting on controls do not record a position.
- Equivalent accessible buttons (Oppose, No opinion, Support) are present on both mobile and desktop. No opinion clears an explicit previous stance. After a successful private stance write, the next bill loads if available; an exact lookup or the end of results stays on the same bill. Previous bill can be used to revisit and change an opinion. On a failed write the current bill remains visible.
- No actual legislative vote, campaign creation, pledge, public message, or political outreach is triggered.
- Learn more/news links remain outside the swipe surface. Lobbyists retain bill tracking and opportunity browsing, and administrators retain oversight, neither gets position swipe controls.
- No database/schema/permission changes. QA covers gesture thresholds, diagonal/vertical/short/cancelled swipes, actual Chromium touch input in disposable local accounts, persistence, advance, role separation, and responsive checks.
- Review preview only. Do not merge or deploy to production without Bill's approval.
