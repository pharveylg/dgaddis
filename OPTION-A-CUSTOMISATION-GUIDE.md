# Option A — Customising the Family Site Without Code

**Audience:** family organisers and branch elders who want to change names, dates, photos, people and reunion information directly on the website.

**Model:** the site has no settings tab. Every piece of content that can be customised is a link. Click the element itself (a name, a photo, a branch card, a `m. 1961` badge, a reunion update) and you are taken to the editor for that element, with the exact field highlighted where possible. Save once and the change appears across the tree, the directory, the registration form and the reunion page.

All content changes are stored in PostgreSQL. No redeployment, file edits or technical skills are needed.

---

## Contents

1. [The ground rules](#1-the-ground-rules)
2. [Click-to-edit map](#2-click-to-edit-map)
3. [Family identity — site title, motto and hero portrait](#3-family-identity--site-title-motto-and-hero-portrait)
4. [Patriarch and matriarch — Generation I](#4-patriarch-and-matriarch--generation-i)
5. [The full family tree — people, years, photos and couples](#5-the-full-family-tree--people-years-photos-and-couples)
6. [Branches — Generation II](#6-branches--generation-ii)
7. [The reunion announcement (details TBA)](#7-the-reunion-announcement-details-tba)
8. [Relatives editing their own photo](#8-relatives-editing-their-own-photo)
9. [Photos and image URLs](#9-photos-and-image-urls)
10. [What is stored where](#10-what-is-stored-where)
11. [Common recipes](#11-common-recipes)
12. [Troubleshooting](#12-troubleshooting)
13. [What Option A cannot change](#13-what-option-a-cannot-change)

---

## 1. The ground rules

- **Nothing is hidden behind a tab.** Look for the small `Edit` pencil chip, an underlined name, or a hover pencil on a card. Clicking it opens the relevant editor.
- **Each editor owns one section.** Saving in one editor never wipes changes made in another. This is handled by merging your input with the saved configuration on the server.
- **The save bar is sticky at the bottom** of every editor:
  - **Save changes** — writes that section to the database. A green confirmation appears and all pages refresh.
  - **Back to page** — returns to the page you came from without saving.
  - **Reset all site defaults** — available in every editor; clears *all* customisations at once and restores the built-in sample family. Use with care.
- **The tree is the primary focus.** The reunion is deliberately secondary, marked *Details to be announced* until you change its status to *Details confirmed*.
- **No payments are handled here.** Registering a household adds them to the tree and directory; no fee is collected until reunion plans are confirmed.
- If you prefer a single index of every edit screen, visit **`/edit`** (`Edit site details` in the footer). It is a shortcut, not a separate settings area.

---

## 2. Click-to-edit map

| What you click on the site | Editor it opens | What you can change there |
| --- | --- | --- |
| Family name in the hero eyebrow or footer; family motto in the footer | `/edit/family` | Site title, surname, origin, established year, founders' marriage year, generations count, grandchildren/great-grandchildren counts, motto, hero portrait |
| Hero portrait, its `Edit photo` chip, the founders card, or either founder's name in the Generation I root card | `/edit/founders` | Each founder's full name, short name, birth year, birthplace, biography and individual photo |
| Any person card on the expanded tree (name, photo, year line) | `/edit/tree?person=<id>` | That person's name, birth year, death year, photo, branch and their couple/children. The editor scrolls to and highlights them. |
| Any `m. 1961` badge, or the dashed `partner` badge | `/edit/tree?union=<id>` | The two people in that union, its marriage year and its children. The editor jumps to that couple. |
| `Correct or add a name →`, `+ Add a person`, or the tree hint line | `/edit/tree` | All people and all unions; add, edit, delete, choose tree root |
| Pencil or branch-head name on a Generation II branch card | `/edit/branches/<slug>` | Branch name, head couple, role, home city, established label, story, elder name and email |
| Reunion status badge, announcement text, a `When / Where / Programme / Cost` card, or coordinator name | `/edit/reunion` | Status, announcement, headline answers, planned items, dates, venue, address, host, coordinator contact, cover photo |
| `Add / update your photo` in the family directory | modal on `/family` | Your own household's avatar or photo (no organiser access needed) |

Branch slugs: `daniel`, `miriam`, `caleb`, `grace`.

---

## 3. Family identity — site title, motto and hero portrait

**Reach it:** click the family name in the hero eyebrow (`The Adebayo Family · 4 generations`) or in the footer, or click the motto text in the footer. Direct route: `/edit/family`.

**Fields:**

| Field | Where it appears |
| --- | --- |
| Site title | Header, footer, page titles, confirmation emails copy |
| Surname | Hero eyebrow, tree captions, registration copy |
| Origin / hometown | Hero, founder card, footer |
| Established year | Header micro-label, stats strip, footer |
| Founders' marriage year | Hero portrait caption and Generation I root card |
| Generations shown | Hero eyebrow and stats strip |
| Grandchildren / great-grandchildren counts | Hero description, Generation I summary line |
| Family motto | Footer and closing invitations |
| Hero portrait | Large arched image at the top of the home page |

**Steps**

1. Click the family name or motto.
2. Edit the fields. Numbers must be plain integers.
3. To change the arched portrait, use the **Photo or avatar** picker in *Hero portrait*: upload an image from your device or paste a URL. Click **Remove** to return to the default portrait.
4. Click **Save changes** in the sticky bar. Confirm the green message, then click **Back to page**.

---

## 4. Patriarch and matriarch — Generation I

**Reach it:** click either founder's name in the Generation I card, the `Edit` chip in that card's header, or the hero portrait. Direct route: `/edit/founders`.

There are two independent panels: **Patriarch** and **Matriarch**. For each you can edit:

- **Full name** — e.g. *Papa Josiah Adebayo* (shown on the tree root card).
- **Short name** — used in the hero caption (*Josiah & Comfort*) and as the avatar fallback.
- **Birth year** — four digits; shown as `b. 1936`.
- **Birthplace** and **Short biography** — stored for the record; the bio is available to future page layouts.
- **Photo** — appears as a round avatar inside the Generation I root card instead of initials.

The founder card also displays *Married {year}* — that year comes from `/edit/family` (**Founders' marriage year**), not from this screen.

**Tip:** if a founder has died, click their card on the expanded tree (`/edit/tree`) and fill the **Died** field there. The tree supports birth–death ranges such as `1910–1978` for any person, including the founders, while the Generation I card itself only holds birth years.

---

## 5. The full family tree — people, years, photos and couples

**Reach it:** click any name/photo/year badge on the expanded tree on the home page, a marriage badge, `Correct or add a name →` or `+ Add a person`. Direct route: `/edit/tree`.

This is the main editor. It has three parts.

### 5.1 Reading the tree

- A person card shows **photo or initials**, **name**, and **years**.
  - Living person with a birth year: `b. 1936`
  - Deceased person: `1910–1978` (birth–death)
  - No years yet: a muted *add years* prompt
- Between partners:
  - **Married:** gold `m. 1961` pill.
  - **Unmarried partners with children:** dashed italic `partner` pill — deliberately subtle, no date.
  - **Single parent with children:** one person card, no partner badge.
- Children hang beneath their union with connector lines. Nothing has to fit the "two married parents" shape.

### 5.2 The People list

For each person you can change:

| Column | Meaning |
| --- | --- |
| Photo button (camera) | Upload a square photo; auto centre-cropped and resized to 320×320 |
| Full name | Exact text displayed on the tree and in search |
| Born | Birth year, 2–4 digits, e.g. `1936`; leave empty if unknown |
| Died | Death year, 2–4 digits; leave empty if living. With *Born* this renders `1936–2019` |
| Branch | Colour group: `Root / founders`, or one of the four family branches |
| Photo URL | Paste an `https://` image URL instead of uploading |
| ✕ | Remove the person (also removes them from any couple/children lists) |

Use **+ Add person** to create a new card, then fill in the fields. Names default to *New family member* until you rename them.

### 5.3 Couples and parents list

Each entry is a household/union:

| Field | Meaning |
| --- | --- |
| **Tree root** radio | Marks this union as the very top of the expanded tree. Move it to your earliest known ancestors. |
| **Person A \*** | Required parent/partner. Choose from the people list. |
| **Person B** | Optional. Leave as *— single parent —* for a single-parent household. |
| **Married year** | Leave **blank** for unmarried partners or single parents; the tree shows the subtle `partner` label. Enter a year (e.g. `1961`) to show the gold `m. 1961` badge. |
| **Children** | Tick any people to attach them as children of this union. Untick to detach. |
| Line at bottom | Live summary: names, `m. year` or *no marriage date*. |

Use **+ Add couple / single parent** to create another union. Unions can contain the same person more than once across different entries if family history requires it; use the children checkboxes to build each generation.

### 5.4 Deep links

When you click a specific person on the tree, the URL becomes `/edit/tree?person=<id>` and the editor highlights and focuses that row. Clicking a marriage badge gives `/edit/tree?union=<id>` and focuses that couple. You can bookmark these links.

### 5.5 Saving

Click **Save changes**. Years are validated (2–4 digits only), image URLs are checked, and invalid references are cleaned up. A green confirmation appears. Use **Back to page** to return to the tree.

---

## 6. Branches — Generation II

**Reach it:** click the pencil icon on a branch card on the home page, or the branch head's name on that card. Direct routes:

- `/edit/branches/daniel`
- `/edit/branches/miriam`
- `/edit/branches/caleb`
- `/edit/branches/grace`

**Fields:** branch name, head/couple name, role/line (e.g. *First son · married 1986*), home city, established label, elder's name, elder's email and the branch story/blurb. A preview box at the top shows the card's colours and new text as you type.

These details flow into:

- The clickable branch cards on the home page tree explorer
- The branch groupings in the family directory
- The branch choices on the household registration form
- Branch elder contact details shown when a branch is selected
- The confirmation email instructions sent to new households

Batch colours are preset; changing them is an Option B (code) task.

---

## 7. The reunion announcement (details TBA)

**Reach it:** click the status badge, announcement text, any of the four headline cards, or the coordinator name on `/reunion`. Direct route: `/edit/reunion`.

The reunion is intentionally secondary to the tree. Default status is **Details to be announced (TBA)**; no date, venue or price is invented.

### 7.1 Announcement panel

- **Status** — choose `Details to be announced (TBA)` or `Details confirmed`. This changes the badge on `/reunion` and the strip on the home page.
- **Edition / label** — short label such as `next` or `2027`.
- **Announcement line** — the main paragraph shown on the home page and reunion hero.
- **Theme** — optional phrase, e.g. *Rooted in Love, Branching Forward*.

### 7.2 The four headline answers

Four cards — **When**, **Where**, **Programme**, **Cost** — each with an editable **Label**, **Value** and **Note**. While plans are open, leave values as *To be announced*, *In planning*, etc. When confirmed, change the values and the status together. Every page reads these fields.

### 7.3 What we are planning

A numbered list of the intended weekend activities. These are plans, not promises. Add/remove lines by editing the text fields (the list length is fixed to the built-in number of rows; to add a brand-new row use Option B).

### 7.4 Venue, contact and photo

- **Dates**, **Registration note**, **Venue name**, **Venue city / region**, **Street address**
- **Host label**
- **Reunion email** and the **coordinator's name, role, email and phone**
- **Reunion cover photo** — upload or paste a URL; used behind the reunion hero and the home page reunion strip.

**Recommended rollout**

1. Keep status **TBA** while comparing dates/venues.
2. Update the four headline answers as each decision is made.
3. When all key details are final, change status to **Details confirmed**, fill in dates, venue and address, and save once.
4. Point relatives to `/reunion` — it will now read as confirmed everywhere.

---

## 8. Relatives editing their own photo

No organiser involvement needed:

1. Go to **Directory** (`/family`).
2. Click **Add / update your photo**.
3. Enter the **exact email address used to register** the household.
4. Upload a photo, paste an image URL, or leave the field blank.
5. Click **Save photo**. The directory, home page note cards and registration confirmation refresh with the new avatar.

Errors: an unknown email gives *No household was found with that email address*; an invalid image gives a validation message. If a relative has lost their email, an organiser can re-register them with a corrected email or ask them to register a new household.

Registration itself (`/register`) also has a photo picker in Step 1, so new households can add an avatar immediately.

---

## 9. Photos and image URLs

Three ways to set an image:

1. **Upload from device** — choose *Upload photo* / camera icon. The browser resizes the image locally:
   - avatars: centre-cropped to **320 × 320**, saved as JPEG (~84% quality)
   - banners/cover photos: scaled to a maximum width of **1200 px**, saved as JPEG
   The compact data URL is stored in the database, so there is no separate file upload or hosting to manage.
2. **Paste an image URL** — click *Paste image URL* and enter an `https://` (or `http://`) address. Works with public photo hosting.
3. **Use an existing `/images/...` path** — for the bundled portrait `"/images/patriarch-matriarch.jpg"` and cover `"/images/reunion-lodge.jpg"`.

**Validation rules**

- Accepted uploads: JPG, JPEG, PNG, WebP, GIF. SVG data or scripts are rejected.
- Data URLs must be base64 JPEG/PNG/WebP/GIF and within size limits (roughly 500 KB of encoded text for registration avatars, up to ~600 KB for tree/founder avatars and ~1.5 MB for banners).
- Paths must stay under `/images/` with no `..` traversal.
- If an external image fails to load, the UI falls back to branch-coloured initials rather than a broken image.

**Tips**

- Use square, face-forward crops for avatars; the uploader centres automatically.
- Avoid very large originals — resizing happens in the browser, but huge files can still be slow on a phone.
- If you remove an image, the original default is restored (hero portrait and reunion cover) or initials are shown (people, founders, relatives).

---

## 10. What is stored where

| Store | Contents |
| --- | --- |
| `site_config` table (JSONB, row `id = 1`) | Family identity, founders, four branches, complete tree (`people` + `unions` + `rootUnionId`), reunion announcement and status |
| `relatives` table | Registered households: names, email, phone, city, branch, connection, attendance, party size, lodging preference, dietary/access notes, message, `avatar_url`, registration date |

API routes used by the editors (you never need to call them directly):

- `GET /api/customise` — read current site configuration
- `PUT /api/customise` — save a partial section (merged with the rest server-side)
- `DELETE /api/customise` — reset all customisations
- `GET/POST /api/relatives` — list and add households
- `POST /api/relatives/photo` — update a household photo by registered email
- `GET /api/health` — database health check

Emails are unique per household; a duplicate registration returns a friendly message asking you to contact the reunion coordinator.

---

## 11. Common recipes

### Add a deceased ancestor to the tree

1. Click **+ Add person** in `/edit/tree`. Fill in name and birth year (e.g. `1910`).
2. Fill the **Died** field (e.g. `1978`). The tree will show `1910–1978`.
3. Create a union with their spouse, set the **Married year** (e.g. `1935`), and tick their children.
4. If they are the earliest known generation, set that union as **Tree root**.
5. Save.

### Record unmarried parents with a child

1. Create both people in the People list.
2. **+ Add couple / single parent**: choose Person A and Person B.
3. **Leave Married year empty** — the tree shows the subtle `partner` badge.
4. Tick the child in **Children**. Save.

### Record a single parent

Same as above but leave **Person B** as *— single parent —*. No partner badge appears; the child still hangs beneath them.

### Correct someone's birth year

Click their card on the home page tree → the editor focuses their row → change **Born** (or **Died**) → **Save changes** → **Back to page**.

### Replace the hero portrait

Click the portrait or its `Edit photo` chip → `/edit/founders` for individual founder photos or `/edit/family` for the large joint portrait → upload or paste a URL → save.

### Change a branch elder's email

Click the pencil on the branch card → edit **Branch elder email** → save. New registrations under that branch now show the updated contact.

### Announce the reunion date

Go to `/edit/reunion` → set **Status** to *Details confirmed* → update **When**, **Where**, **Dates**, **Venue**, **Street address**, **Cost** and the announcement line → save. Verify on `/reunion` and on the home page strip.

### Add a household to the tree

Go to `/register` → fill details → choose the branch → add an optional photo and message → submit. The household appears immediately in the directory and in the branch counts; no organiser step is required.

---

## 12. Troubleshooting

| Symptom | What to do |
| --- | --- |
| A page still shows old text after saving | Click **Back to page** (it forces a refresh) or reload the browser. Pages are server-rendered on every request. |
| "This email is already on the family register" | That household already exists. Use **Add / update your photo** in the directory, or email the coordinator to change the registered email. |
| Image rejected on save | Use JPG/PNG/WebP/GIF from a device upload, or a public `https://` URL. SVG, script URLs and oversized data URLs are blocked. |
| A person card shows initials instead of a photo | The image failed to load or was removed. Re-upload from the tree editor, or check the URL is public. |
| Missing year on the tree | Click the card and fill **Born** / **Died**. Blank years display as a muted *add years* prompt. |
| A union shows `partner` but should show a marriage year | Click the dashed badge → type the year in **Married year** → save. |
| Unknown branch page (`404`) | Branch slugs are only `daniel`, `miriam`, `caleb`, `grace`. Use the links on the home page. |
| Want to undo everything | Use **Reset all site defaults** in any editor. This clears every customisation, not just the current section. |
| Reunion still reads "TBA" | Change **Status** in `/edit/reunion` to *Details confirmed* and save. |
| Accidentally deleted a person | There is no undo; add them again from `/edit/tree` and reattach their union/children. Consider noting tree changes before large edits. |

---

## 13. What Option A cannot change

These remain **Option B — code defaults** (edit `src/lib/family.ts` and redeploy):

- The built-in defaults themselves (useful when resetting the site)
- Reunion **fees**, **included items**, the detailed day-by-day **schedule**, **logistics** text and **FAQ answers** — currently empty/TBA by design; the focused editor manages the announcement fields listed in section 7
- The registration **option lists**: connection types, lodging choices and shirt sizes
- The demo households in `src/lib/seed.ts` used on a fresh database
- Branch **colours**, fonts, page layout and design tokens in `src/app/globals.css`
- The bundled images in `public/images/`

Everything described in sections 3–9 is fully editable through Option A on the live site with no code changes.

---

*Companion guide: Option B — editing `src/lib/family.ts`, `src/lib/seed.ts` and `public/images/` directly in the codebase.*
