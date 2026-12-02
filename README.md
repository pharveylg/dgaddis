# ClanRoots

A multi-clan family tree, household directory, gallery and reunion site built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS** and **PostgreSQL**.

Each family ("clan") gets its own space with a tree, directory, gallery and reunion page. Clans can optionally publish themselves to a shared **Clan Map** that shows how clans are connected.

- Product guide for users: `/how-it-works` in the running app
- Organiser / branch elder editing guide: [`OPTION-A-CUSTOMISATION-GUIDE.md`](./OPTION-A-CUSTOMISATION-GUIDE.md)
- Clan Map design and privacy model: [`CLAN-MAP-PROPOSAL.md`](./CLAN-MAP-PROPOSAL.md)
- Project state and next steps: [`HANDOFF.md`](./HANDOFF.md)

---

## Features

- **Multi-clan spaces.** `/` is the product home. Each clan lives at `/c/<slug>/...` (a middleware rewrite serves it from the same routes). The active clan is held in a cookie.
- **Family tree.** People, marriages, unmarried partners and single parents. Charts in a branches view, an expanded card tree with fold/unfold, and a fullscreen tree.
- **Add Relative flow.** Smart relative modal with searchable people lists, a duplicate-name prompt before saving, and a guard that refuses a link which would make someone their own ancestor.
- **Directory and registration.** Households register at `/register`; long dropdowns are searchable.
- **Gallery.** Uploaded photos plus person avatars shown as read-only portrait cards.
- **Click-to-edit.** Content is edited in the browser at `/edit/...`, no redeploy needed.
- **Clan Map.** Opt-in publishing, cross-clan shared-member detection, and links that only appear once both clans confirm. See the proposal doc for what is and is not public.
- **Access control.** Anyone with a clan link can browse; edits prompt for the clan passcode (signed, HTTP-only cookie).

---

## Running locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

- **With PostgreSQL:** copy `.env.example` to `.env.local` and set `DATABASE_URL`.
- **Zero-config:** without `DATABASE_URL`, `src/lib/db.ts` persists to `data/local-db.json` and Clan Map records to `data/clan-map.json` (both git-ignored runtime state).

Other commands: `npm run build`, `npm run start`, `npm run lint`, and `npx tsc --noEmit` for a typecheck. CI (`.github/workflows/ci.yml`) typechecks and builds on every push and pull request.

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Unset means local JSON storage. |
| `FAMILY_PASSCODE` | Shared passcode for the primary clan's edits. No default in production: if unset, editing is locked. |
| `PASSCODE_SIGNING_SECRET` | Required in production. Signs the unlock cookie. Changing it signs everyone out. |
| `RESTORE_POINT_ADMIN_EMAIL` | Optional. Extra operator email allowed to run restore-point actions (the clan owner's email always is). |

Never commit `.env*` files or real credentials.

---

## Deploying (Vercel + Postgres)

1. Create a PostgreSQL database (Neon, Supabase or similar) and import the repository into Vercel.
2. Set the three environment variables above in the Vercel project settings.
3. Deploy. `GET /api/health` reports database connectivity and the active storage driver.
4. For a custom domain behind Cloudflare, use DNS-only (grey cloud) records so Vercel can issue SSL.

---

## Codebase map

- `src/app/` — routes and API handlers (`/api/tree/*`, `/api/clan-map/*`, `/api/clans`, `/api/relatives`, `/api/gallery`, `/api/restore-points`, `/api/export`, `/api/health`)
- `src/lib/relative-types.ts` — directory household record type
- `src/lib/db.ts` — storage (Postgres or local JSON), clan spaces, site config merge logic
- `src/lib/family.ts` — types, tree helpers, branch palettes, registration option lists
- `src/lib/clan-map.ts`, `clan-map-links.ts`, `clan-map-proposals.ts` — publishing, shared-member graph, link proposals
- `src/lib/person-match.ts` — duplicate and cross-clan person matching
- `src/lib/tree-guard.ts` — ancestry-loop detection
- `src/components/` — UI (`FamilyTreeExplorer`, `SmartRelativeModal`, `SearchSelect`, `GalleryClient`, `SiteChrome`, `ClanMap*`)
- `db/schema.sql` — database schema
- `scripts/` — standalone checks that run against a live server (`clan-map-check.mjs`, `addressing-check.mjs`, `household-pairing-check.mjs`)
