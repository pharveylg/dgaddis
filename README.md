# Family Tree, Directory & Reunion Site (Option A Click-to-Edit)

A multi-generational family tree, household directory, registration portal, and reunion announcement application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **PostgreSQL**.

Every customisable piece of content on the site — family identity, founders, the expanded family tree, Generation II branches, and reunion updates — can be edited directly in the browser by clicking on it (**Option A**), with zero code edits or redeployments required.

See **[`OPTION-A-CUSTOMISATION-GUIDE.md`](./OPTION-A-CUSTOMISATION-GUIDE.md)** for the full organiser & branch elder guide.

---

## Features

- **No hidden settings tab — Click-to-Edit everywhere:**
  - Click the family name, hero eyebrow, or motto → `/edit/family`
  - Click the arched hero portrait or founder names → `/edit/founders`
  - Click any person card on the expanded tree → `/edit/tree?person=<id>` (scrolls & highlights)
  - Click any `m. 1961` or dashed `partner` pill → `/edit/tree?union=<id>` (scrolls & highlights)
  - Click the pencil or head couple on any Generation II branch card → `/edit/branches/<slug>` (`daniel`, `miriam`, `caleb`, `grace`)
  - Click any reunion badge, headline card, or coordinator name → `/edit/reunion`
  - Shortcut index of all editors at `/edit`
- **Flexible Family Tree Model:**
  - Living (`b. 1936`), deceased (`1936–2021`), or unknown years (`add years`)
  - Married couples (`m. 1961`), unmarried partners (`partner`), and single parents
  - Selectable `rootUnionId` so any ancestor couple/parent can anchor the top of the tree
- **Self-Service Household Directory & Registration:**
  - Relatives register their household on `/register` with an optional square photo
  - Relatives can update their own photo anytime on `/family` using **Add / update your photo** and their registered email
- **Client-Side Image Resizing & Server Validation:**
  - Avatars auto centre-cropped to `320×320` JPEG (~84% quality); banners scaled up to `1200px` wide
  - Rejects SVGs, scripts, path traversal, and oversized payloads; falls back to branch-coloured initials if an external image fails to load

---

## Publishing via a Public GitHub Repository

Because this repository is public, **never commit `.env` files or real `DATABASE_URL` credentials** (`.gitignore` already blocks `.env*` and local runtime data).

### 1. Push to a Public GitHub Repo

```bash
git init
git add .
git commit -m "Initial commit: Option A family tree & directory site"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-public-repo>.git
git push -u origin main
```

GitHub Actions (`.github/workflows/ci.yml`) will automatically type-check and verify the production build on every push and pull request.

### 2. Connect Hosting + PostgreSQL + Family Passcode (Vercel + Neon + Cloudflare DNS)

1. Provision a free PostgreSQL database inside **Vercel Storage -> Neon Serverless Postgres** (or Supabase).
2. Import your public GitHub repository into **Vercel**.
3. In Vercel **Project Settings -> Environment Variables**, make sure these variables are set (never commit them to your public repo):
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
   FAMILY_PASSCODE=your-secret-family-passcode
   PASSCODE_SIGNING_SECRET=any-long-random-string-for-cookie-signing
   ```
4. Deploy! Anyone with the link can browse the family tree, gallery, and reunion updates, while editing profiles, uploading/deleting gallery photos, or registering a household prompts once for `FAMILY_PASSCODE` (stored in a signed 30-day HTTP-only cookie).
5. Connect your **Cloudflare** custom domain in Vercel **Settings -> Domains** using **DNS Only (grey cloud)** records so Vercel issues SSL automatically without redirect loops.

---

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

- **With PostgreSQL:** copy `.env.example` to `.env.local` and set `DATABASE_URL`.
- **Zero-config local preview:** if `DATABASE_URL` is not set, `src/lib/db.ts` automatically persists changes to `data/local-db.json` (git-ignored) so every editor, registration, reset, and photo upload works out of the box.

---

## Key Codebase Paths (Option B Defaults)

- `src/lib/family.ts` — Built-in sample family defaults, branch colour palettes, and registration option lists
- `src/lib/seed.ts` — Initial demo households seeded on a fresh database
- `src/lib/db.ts` — PostgreSQL (`site_config` + `relatives`) & partial-section merge logic
- `public/images/` — Built-in sample demo photos (`sample_001.jpg` through `sample_006.jpg`), clearly badged as `sample_###` and wipeable via `/edit` (**Wipe Demo Data**)
- `GET /api/health` — Database connectivity & active storage driver check
