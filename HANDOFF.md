# ClanRoots — Handoff

Snapshot of the project for whoever picks it up next. See `README.md` for setup and `CLAN-MAP-PROPOSAL.md` for the Clan Map design.

## Stack and layout

Next.js 15 App Router, React 19, TypeScript, Tailwind, PostgreSQL (`pg`). Without `DATABASE_URL` the app falls back to `data/local-db.json` and `data/clan-map.json`.

- Root `/` is the product space; clans are served at `/c/<slug>/...` via a middleware rewrite. New routes need no routing change.
- Storage, clan spaces and site config: `src/lib/db.ts`.
- Tree model and helpers: `src/lib/family.ts`. Tree is a set of people and unions (a union is a marriage/partnership with two partners, or a one-parent union) with children.
- Clan Map: `src/lib/clan-map*.ts`.

## How the tree behaves (decisions already made)

- A child linked to one parent stays linked to that parent only. It is **not** auto-moved to that parent's later marriage. (An auto-link request was explicitly cancelled for this reason.)
- Duplicate people are detected by `src/lib/person-match.ts`: strong match = same full name and birth year within 1; weak = birth year missing; Jr/Sr are distinct; honorifics are stripped.
- The Add Relative save refuses a link that would make someone their own ancestor (`src/lib/tree-guard.ts`, used in `src/app/api/tree/member/route.ts`). It only rejects loops the save would newly create, so an already-bad tree can still be edited.
- The expanded tree draws each person card once, folds descendants by default, and has Expand all / Collapse all.

## Clan Map and privacy

Publishing is opt-in per clan. What the public map exposes: clan name, place, member count, founders' names and photos, first name or nickname of every member, and parent/child edges. Photos only for founders and shared (bridge) members. Surnames, dates, notes, contact details and the gallery are not shown. Links between clans appear only after both clans confirm. `/how-it-works#privacy` states this to users; keep that text and the publish panel (`ClanMapPublishPanel.tsx`) in sync with any change to what is published.

The link sweep (`refreshLinkProposals`) now runs after the response and only files pending proposals. Clan stubs and trees load in parallel.

## Things to do before or during migration

1. **Restore-point authorisation.** The hard-coded personal email is gone. Restore point actions now require the clan's owner email, or an operator address set in `RESTORE_POINT_ADMIN_EMAIL`, plus the clan passcode. Set the variable in the new environment if operators (not just clan owners) need access.
2. **Secrets.** Set `DATABASE_URL`, `FAMILY_PASSCODE`, `PASSCODE_SIGNING_SECRET` in the new environment. Nothing secret is in the repository. The local-only dev passcode in `src/lib/passcode.ts` is never honoured in production.
3. **No sample data.** The built-in sample family, sample households, sample photos, the "Wipe Demo Data" panel, the one-off `migrate-primary-clan` route and the demo read-only check script have been removed. `DEFAULT_SITE_CONFIG` is now a blank template and a fresh database starts with no households.
4. **Home space naming.** The root `/` space is the read-only ClanRoots home (no family of its own). Its routing helpers are in `src/lib/clan-routing.ts` (`HOME_SPACE_SLUG`, `isHomeSpaceSlug`, `isHomeSpaceRequest`, `homeSpaceReadOnlyResponse`); write endpoints return code `HOME_SPACE_READ_ONLY`. Two historical values are deliberately unchanged because they are persisted or part of URLs: the reserved slug string `"demo"` (so `/c/demo` still falls back to the home space) and the `demoWiped` flag stored in saved configs.
5. **Existing data.** Data in the current Postgres database does not move automatically. Export per clan (`/api/export`) or migrate the database; decide per clan whether to keep published state.
6. **Live check script.** `scripts/addressing-check.mjs` now needs `TEST_CLAN`, `TEST_CLAN_PASSCODE` and `FAMILY_PASSCODE` set; it no longer carries default passcodes.

## Known gaps

- Loop guard covers the Add Relative path only. `/api/tree`, `/api/tree/person` and the tree editor are not guarded.
- Not verified in a real browser or on a phone: folding chips on stacked couples, `SearchSelect` on small screens, the duplicate-member dialog, the guide page and the bottom-nav grid.
- The guide's statement about viewing a clan by link versus passcode is uncertain and should be checked against real behaviour.
- Mistyped `/c/<slug>` has no friendly "clan not found" message.
- Clan Map render speed was improved but not measured. If it is still slow, look at client-side graph size next.
- No automated test runner; `scripts/*.mjs` are live-server checks.

## Possible next work

Chart minimap or poster export, a deployment health check, the clan-not-found page, extending the loop guard to the other save paths.

## Conventions

- Windows dev environment: CRLF warnings from git are harmless.
- Typecheck with `npx tsc --noEmit` before committing.
- Commit messages end with the project's co-author line; commits are made only on request.
