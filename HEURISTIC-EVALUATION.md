# ClanRoots — Heuristic Evaluation & UX Audit

**Site evaluated:** https://clanroots.vercel.app/ (the brief's first line named a different site, `mybatchmate.vercel.app`; its last line said to begin with clanroots, so ClanRoots was evaluated.)
**Method:** hands-on exploration in a real browser (desktop ~1024 px and a 375 × 812 mobile emulation), DOM/accessibility inspection, keyboard checks. Nothing was submitted, saved, created or deleted. No test account was available, so signed-in editing was not exercised.
**Framework:** Nielsen's 10 heuristics; severity 0–4.

Labels used below: **Verified** = observed directly. **Potential** = plausible from evidence but not proven. **Not tested** = could not or did not evaluate.

---

## A. Executive Summary

ClanRoots has a clear front door: a four-choice landing page, a plain-language privacy guide, a well-labelled clan-creation form, and a Clan Map that is genuinely engaging. Navigation labels are mostly understandable and the mobile layout does not scroll sideways.

The biggest problems are not visual taste but **trust and wayfinding**: (1) "Start a new clan" leads to the wrong form on four separate entry points; (2) inside a clan, the editor index drops the clan from its links; (3) the icon font failed to load on every page in this session, turning icon names into overlapping raw text; (4) dialogs ignore the Escape key and do not take keyboard focus; (5) leftover wording from an earlier product ("Option A", branch names `daniel`, `miriam`, `caleb`, `grace`) still appears on the 404 and editor pages. The Clan Map page also loaded slowly (about 8 s to the load event, with the server answering in 0.35 s).

Overall: a promising, understandable product with several concrete defects that would stop a first-time user from creating a clan or leave keyboard and screen-reader users stuck. **Average score 3.0 / 5.**

## B. Website Overview

- **Purpose:** private family-tree spaces ("clans") with optional publishing to a public Clan Map, where clans connect only when both agree.
- **Structure (observed):**
  - Root `/` is a home space with four cards: View my clan, Explore the public Clan Map, How ClanRoots works, Start a new clan.
  - Header: Home, Clan Map, How it works, Start; utility icons for install, switch clan, notifications, search, unlock edits. Mobile uses a bottom tab bar (Home, Clans, Guide, Start).
  - `/c/<slug>` is a clan: Branches, Family Tree, Clan Map, Gallery, Reunion, Directory; plus register household, add/update member, edit site details.
  - Pages visited: `/`, `/clan-map`, `/how-it-works`, `/register`, `/tree`, a 404, a clan home, a clan's `/edit` index, `/edit/family`.
- **Users:** family organisers (create and edit) and relatives (browse, RSVP, search).

## C. Heuristic Evaluation Table

| Heuristic | Finding | Severity | Affected page | Recommendation |
|---|---|---|---|---|
| 1 Visibility of system status | Clan lookup shows "Searching…" but takes several seconds with no progress cue; a "Loading clan space…" screen appears between pages; the clan list in the switcher loads late and shifts the layout. Error text is not announced (no `role=alert`). | 2 | Clan Switcher, `/register` transition | Reserve space for the list, add skeletons, announce results with `aria-live`. |
| 2 Match real world | Mostly plain language. Exceptions: "Option A · Click-to-Edit Index", "Branch editor slugs are daniel, miriam, caleb and grace" on the 404. | 2 | 404, `/edit` | Replace with current wording; remove slug names. |
| 3 User control & freedom | Escape does not close the clan switcher or the clan welcome dialog. `/tree` on the root silently redirects to the home page. | 3 | Switcher, clan welcome dialog, `/tree` | Close on Escape, trap and restore focus, explain the redirect. |
| 4 Consistency & standards | "Start a new clan" goes to a household-registration form, while real creation is in the switcher's "+ Create Clan". Title "Indo Gaga" vs label "Ayudtud – Labis Clan". Nav says "Directory" in one bar and "Records" in another; "Clan Map" vs "Clans". | 3 | `/`, `/how-it-works`, header, clan pages | One destination per action; one name per thing. |
| 5 Error prevention | Create-clan form marks required fields and shows format hints. Passcode minimum is 4 characters. Edit index links lose the clan. | 2 | Create Clan tab, `/edit` | Stronger passcode guidance; fix links. |
| 6 Recognition vs recall | Icon-only header buttons depend on tooltips; the icon font failure removed icons entirely. Visited clans are remembered on the device. | 2 | Header, mobile | Visible labels for the main utility actions; font fallback. |
| 7 Flexibility & efficiency | Member search, Clan Map "Find member", zoom/reset/expand controls exist. No skip link; six Tab presses to reach "Switch clan" on mobile. | 2 | All pages | Add skip link; shorter focus path. |
| 8 Aesthetic & minimalist | Calm, cohesive palette and clear card hierarchy on the landing page. Install banner overlaps content on every page. Clan home opens with a modal over a dense page. | 2 | `/`, clan home | Show the install prompt once, lower priority; no auto-modal. |
| 9 Error recovery | "No clan found with that exact clan code / slug." is clear and red. 404 returns a real 404 but offers the wrong help (branch slugs, "Edit site details"). | 2 | Switcher, 404 | Suggest search or the clan list on the 404. |
| 10 Help & documentation | `/how-it-works` is clear, honest about privacy, and linked from the root, register page and footer. No contextual help inside forms. | 1 | `/how-it-works` | Keep; add in-form hints for passcode and slug. |

## D. Detailed Usability Findings

**UX-01 — Icon font fails; icon names render as overlapping text** · *Verified in this session, environment-dependent* · Heuristics 4, 6, 8 · **Severity 3**
- Evidence: on `/clan-map`, `/register`, `/how-it-works` and `/c/indogaga`, the header shows words such as "download", "swap_horiz", "notifications", "add_circle", "open_in_full" on top of each other; console shows `net::ERR_FAILED`; no web fonts were loaded (`document.fonts` empty); the stylesheet comes from `fonts.googleapis.com`. The landing page rendered icons correctly on the first load only.
- Impact: unreadable header and broken buttons for anyone whose network blocks or delays Google Fonts. Screen readers also read "homeHome", because the icon text is not hidden from them.
- Fix: self-host the icon font, set `font-display: swap`, hide icon text with `aria-hidden`, and give icons a sensible text fallback.
- Caveat: this could be specific to the browser used here; the missing fallback is the defect either way.

**UX-02 — "Start a new clan" goes to the wrong form** · *Verified* · Heuristic 4 · **Severity 3**
- Evidence: home card 4, the guide's "Start a new clan" button, the bottom-nav "Start" and the "Nothing to edit here" button all open `/register`, headed "Join the ClanRoots Family Register" ("Who is in your household?", RSVP, reunion). Clan creation is a separate form in the switcher's "+ Create Clan" tab ("Start a Dedicated Family Clan Space").
- Impact: a new organiser expecting to create a clan faces a household/RSVP form and may give up or enter the wrong data.
- Fix: point those entry points at the clan-creation form (a route or `?action=create-clan`).

**UX-03 — Inside a clan, "Open editor" links drop the clan** · *Verified* · Heuristic 4 · **Severity 3**
- Evidence: on `/c/indogaga/edit` the cards link to `/edit/family`, `/edit/founders`, etc. Clicking one landed on `/edit/family`, a form titled for "ClanRoots" (site title and surname both "ClanRoots") with a Save button. A fresh load of the same URL correctly shows "Nothing to edit here".
- Impact: the organiser edits what looks like their clan but is on the home space; saves would be refused (save behaviour was **not tested**). Confusing and a risk of lost work.
- Fix: build editor links with the clan prefix; make the layout re-check the clan on client navigation.

**UX-04 — Dialogs ignore Escape and do not take focus** · *Verified* · Heuristic 3; WCAG 2.1.2 / 2.4.3 · **Severity 3**
- Evidence: after opening the clan switcher and the clan welcome dialog, `Escape` left them open; `document.activeElement` stayed on `BODY`; the switcher input has no associated label (placeholder only); the tab buttons have no `role=tab`.
- Fix: move focus into the dialog, trap it, close on Escape, return focus to the trigger, label the input.

**UX-05 — Clan home opens with a modal for anonymous visitors** · *Verified* · Heuristics 7, 8 · **Severity 2**
- Evidence: loading `/c/indogaga` shows "What would you like to do?" over the page, offering "Add / Update Member" and "Create a New Clan" to a visitor who has not unlocked editing. There are two headings with that text on the page.
- Fix: show it only to unlocked editors, or replace it with a dismissible banner.

**UX-06 — Leftover wording on the 404 and editor index** · *Verified* · Heuristic 2 · **Severity 2**
- Evidence: the 404 says "Branch editor slugs are daniel, miriam, caleb and grace… open the Option A editor index" and links to "Edit site details"; `/edit` is headed "Option A · Click-to-Edit Index".
- Fix: rewrite the 404 with search and the clan list; drop internal names.

**UX-07 — Clan Map loads slowly** · *Verified measurement; cause Potential* · Heuristic 1 · **Severity 3**
- Evidence: load event ≈ 8.0–8.9 s on two loads; server time-to-first-byte 0.35 s; `/api/auth/passcode` ≈ 2.0 s and `/api/clan-map/notifications` ≈ 1.9 s during load; the page's styles include a render-blocking external font stylesheet that failed (see UX-01). The how-it-works page loaded in ≈ 3.4 s and a clan home in ≈ 4.6 s.
- Impact: blank or half-styled page for several seconds.
- Fix: self-host fonts, defer the passcode and notification calls, stream the graph.

**UX-08 — Form fields lack programmatic labels** · *Verified (`/register`)* · WCAG 1.3.1 / 3.3.2 · **Severity 3**
- Evidence: 17 of 18 inputs on `/register` have no associated `<label>` or `aria-label`; they rely on placeholders and nearby text. The create-clan form in the switcher does use real labels.
- Fix: associate every label with its field; keep placeholders as examples only.

**UX-09 — Structure and semantics** · *Verified* · WCAG 1.3.1 / 2.4.1 · **Severity 2**
- Evidence: two nested `<main>` elements on root, guide and register pages; no skip link; icon links read as "homeHome", "publicClan Map".
- Fix: single `<main>`, skip link, `aria-hidden` on icon glyphs.

**UX-10 — Inconsistent names** · *Verified* · Heuristic 4 · **Severity 2**
- Evidence: clan title "Indo Gaga" vs "Ayudtud – Labis Clan" (switcher, dialog); "Directory" vs "Records"; "Clan Map" vs "Clans"; "Branches" and "Clan Bridges" share the same icon.
- Fix: one display name per clan and per section.

**UX-11 — Root `/tree` redirects silently** · *Verified* · Heuristic 3 · **Severity 2**
- Evidence: opening `/tree` shows the home page at `/` with no message.
- Fix: a short "Pick a clan to see its tree" notice.

**UX-12 — Small touch targets and an intrusive install banner (mobile)** · *Verified* · WCAG 2.5.8 (target size minimum met at 24 px) · **Severity 2**
- Evidence at 375 px: header icon buttons are 32 × 32 px; the install banner sits over the first card on every page; the header subtitle is truncated ("CONNECTED BY RO…"). No horizontal scroll was found.
- Fix: 44 px targets, show the banner once and collapse it after dismissal.

**UX-13 — Small text** · *Verified* · **Severity 1** — card descriptions are 12 px (colour `rgb(107, 90, 78)`); legible but small. Contrast was sampled once, not measured across the site.

## E. Positive Findings

- Landing page: four numbered, plainly worded choices with clear destinations (one wrong; see UX-02).
- `/how-it-works` is concise (about 730 words), honest about what publishing exposes, and links to the privacy section.
- Clan lookup gives a plain, specific error in red; it also lists clans on the map so users are never stuck on a blank field.
- Create-clan form: real labels, helpful hints, optional fields marked, "can be edited anytime" reassurance.
- Clan Map: two views (member network and clan overview), find-member search, zoom/reset/expand, legend, "shared member" label on the link between clans.
- Visible keyboard focus ring (browser default, 1 px amber) was present on the element reached by Tab.
- Real 404 status; images have alt text; no horizontal scrolling at 375 px; bottom tab bar has text labels.

## F. Priority Recommendations

**High:** UX-02 (wrong "Start a new clan" destination), UX-03 (editor links drop the clan), UX-04 (dialog keyboard handling), UX-01 (icon font fallback), UX-07 (Clan Map load time), UX-08 (field labels).
**Medium:** UX-05 (auto-opening clan modal), UX-06 (stale wording), UX-09 (semantics, skip link), UX-10 (naming), UX-11 (silent redirect), UX-12 (mobile targets and banner).
**Low:** UX-13 (small text), consistent icons.

## G. Suggested UI/UX Improvements

- **Layout:** one `<main>`; reserve space for the clan list in the switcher; clan home without an auto-modal.
- **Navigation:** "Start a new clan" always opens the creation form; the same label and icon for the same destination everywhere; add a skip link.
- **Buttons:** visible text next to the four most-used header icons on desktop; 44 px targets on mobile; hide icon names from assistive tech.
- **Forms:** associate every label with its field; keep placeholders as examples; passcode helper text with a strength hint.
- **Feedback:** progress skeleton for clan lookup and Clan Map; announce results and errors with `aria-live`.
- **Error states:** a 404 that offers search, the clan list and a link home, with no internal names.
- **Mobile:** show the install prompt once as a small bar above the tab bar and remember dismissal; allow the header subtitle to wrap or drop it.

## H. Overall Usability Score

| Heuristic | Score (1–5) | Basis |
|---|---|---|
| 1 Visibility of system status | 3 | Observed |
| 2 Match with the real world | 3 | Observed |
| 3 User control and freedom | 2 | Observed |
| 4 Consistency and standards | 2 | Observed |
| 5 Error prevention | 3 | Observed (partly provisional: no submission tested) |
| 6 Recognition rather than recall | 3 | Observed |
| 7 Flexibility and efficiency | 3 | Observed (provisional: signed-in shortcuts not tested) |
| 8 Aesthetic and minimalist design | 4 | Observed |
| 9 Help recognise and recover from errors | 3 | Observed (only one error state triggered) |
| 10 Help and documentation | 4 | Observed |
| **Average** | **3.0** | |

Provisional because of access limits: heuristics 5, 7 and 9 (no passcode, no saving or submitting, one error state only).

## I. Final Conclusion

- **Biggest problems:** wrong "Start a new clan" destination, clan-less editor links, dialogs that cannot be closed from the keyboard, the fragile icon font, and a slow Clan Map.
- **Strongest aspects:** a clear landing page, an honest guide, a good create-clan form, and an engaging Clan Map.
- **Five improvements to make first:** (1) fix the "Start a new clan" route; (2) add the clan prefix to editor links; (3) make dialogs keyboard-friendly; (4) self-host the icon font and add fallbacks; (5) reduce Clan Map load time.
- **Verdict:** a good concept with a mostly clear experience for browsing and learning; creating and editing a clan is where users are most likely to get lost.

### Not evaluated
Passcode unlock; saving any form; submitting registration or clan creation; a clan's Tree, Gallery, Reunion and Directory pages; notifications; the install flow; screen reader (NVDA/VoiceOver) behaviour; systematic contrast measurement; browsers other than the built-in one.
