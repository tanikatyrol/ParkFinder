# ParkFinder audit, 22 December 2026

Audited commit `c1f2635` (the one live in production). No app code was changed.

## How it was checked

- Read all source, the database script, service worker and configuration.
- `npm run check` (lint, typecheck, 41 tests, build): passes. `npm audit`: 0 vulnerabilities.
- 55 end-to-end browser checks: all pass. They did not cover the bugs below.
- Six screen sizes from 360×740 to 1440×900, plus an axe-core accessibility scan.
- Scripts to reproduce each suspected bug.
- **Not checked:** a real iPhone or Android phone, Safari, a browser run against the live URL
  (a local production build of the same commit was used), or a real Supabase project.

## The main gap against the brief

The app remembers where **you** parked. It has no car park data, so it cannot show nearby
parking, rates, opening hours or availability, and there is nothing for community reports or
price comparison to attach to.

| Source | What it offers | Catch |
| --- | --- | --- |
| [OpenStreetMap](https://taginfo.geofabrik.de/asia:malaysia-singapore-brunei/tags/amenity=parking) | 16,223 car parks in Malaysia, Singapore and Brunei; open licence, no key | Name 9%, free/paid 13%, type 45%, price and hours under 1%, no availability |
| Google Places | Richer names and hours | Key and billing; [terms forbid showing it on a non-Google map](https://cloud.google.com/maps-platform/terms/maps-service-terms) |
| [parking.com.my](https://parking.com.my/) | Rates for about 549 KL car parks | Commercial site; no open licence or API found, so not to be copied without permission |
| [KLCC operator feed](https://github.com/Stratum-Technologies/malaysia-open-data-project/pull/6) | Live spaces for KLCC-area car parks | No reuse terms; my request returned HTTP 500, so unverified |

Public OpenStreetMap query servers are [too limited for live app use](https://overspan.dev/blog/overpass-public-vs-self-hosted-vs-paid),
so discovery would ship a data file that is refreshed periodically.

## P1: bugs (all reproduced)

| # | Problem | Evidence | Fix |
| --- | --- | --- | --- |
| 1 | Saving while GPS is still searching drops the location, with no warning. Search starts automatically and can take 10 s. | Saved with no coordinates | Show the first fix at once and refine it; on Save, wait briefly or ask |
| 2 | Saving while photos are still processing drops them | 2 chosen, 0 saved | Hold Save until processing ends |
| 3 | Enter/Done in the bay field saves immediately | Jumped to Find My Car | Make Done close the keyboard only |
| 4 | 10-photo limit can be exceeded | 17 attached | Count photos still processing |
| 5 | Back-dating a save says it becomes the current spot; it does not, and the next screen shows a different record | "OLD7" not shown after saving | Correct the message and open the saved record |

## P2: experience and design

- Settings shows end users developer text: "once Supabase is connected — the README explains how".
- Map: while online, a failure to load map pictures or map code leaves a blank box with no message (the code error is swallowed); phones cannot drag it with one finger; no "you are here" or distance to the car.
- Directions offer Google and Apple Maps only (no Waze), and the Google button is labelled just "Walk there".
- Save screen: the bay field starts 786 px down an 844 px screen, behind the Save button.
- Home: "Find My Car" and the "Current parking" card do the same thing.
- Tablet and desktop show a phone-width column; on landscape phones the Save button covers much of the form.
- Accessibility: two low-contrast labels (white at 90% on blue); the map is a focusable control inside an "image"; touch targets under 44 px (reminder buttons 40, remove photo 32, zone chips 41–43, "See all" 36).
- Search covers saved history only, and appears only after four records.

## P3: performance, security, tidiness

- History loads full-size photos for 72 px thumbnails. With 300 records and the CPU slowed 4×: 201 full images, about 4.5 s to finish, search lag of about 200 ms per letter.
- First visit downloads 363 kB; 73 kB is Supabase code that is unused while accounts are off.
- No secrets in tracked files. Database rules limit each user to their own data (tested against a local stand-in only).
- No full Content-Security-Policy. Nothing caps how much one account can upload once accounts are on.
- Accounts, sync and cloud photo backup are built but off: there is no ParkFinder Supabase project and Vercel has no environment variables.
- One unused function: `geolocationPermission` in `src/lib/geo.ts`.

## Requested features

| Feature | Verdict |
| --- | --- |
| A. Favourites | Fits now |
| B. History | Exists; add "park here again" and directions |
| C. Price comparison | Only from prices users record; no open price data |
| D. Community reports | Needs car park data, Supabase, sign-in and moderation |
| E. Navigation | Exists for the saved spot; extend to any car park and add Waze |

## Proposed order

1. P1 bugs, each with a test.
2. Interface and navigation, including map, tablet/desktop and accessibility.
3. Features, according to the product direction you choose.
4. Performance and security.
5. Full test pass and final report. Nothing goes to production without your approval.
