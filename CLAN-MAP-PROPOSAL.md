# Clan Map — proposal

**Status:** proposal for review · no code written yet
**Builds on:** `main` @ `c93f0b7` (constellation Family Map)

---

## 1. The idea in one line

Today the map stops at one clan's boundary. The Clan Map promotes it one level
up: a constellation whose *stars are clans* and whose *links are the real
relationships between them* — and only clans whose owners have chosen to be
visible appear on it.

---

## 2. What exists today (so the proposal is honest about the work)

| Thing | State |
|---|---|
| Multi-clan storage | **Done.** `clan_spaces` (Postgres) / `clans` in `local-db.json`; each has its own `config`, `relatives`, `passcode_hash`. |
| Clan switching | **Done.** `ClanSwitcherModal` + `POST /api/clans`; the active clan lives in a cookie (`clanroots_active_clan`). |
| Clan discovery | **Partly.** `findClansByEmailOrSlug` is **exact-match only, and requires the owner email or the exact slug**. Unlisted by default. |
| Cross-clan links | **Partly — and this is the important one.** `detectCrossClanBridges()` already infers links between clans, but it works by *string matching names* and it **compares against every clan in the database, published or not**. |
| Family Map | `FamilyMapGraph.tsx` — radial constellation, root at centre, one ring per generation. |

### Two problems the Clan Map must not inherit

**(a) Inferred links are guesses.** `detectCrossClanBridges` flags a link when
a first name plus surname (or a maiden/middle-name swap) matches within a ±2
year birth window. That is a *hint*, not a relationship. A Clan Map that draws
those as edges would be publishing guesses about families who never agreed to
appear on it.

**(b) Inference leaks existence.** Because bridge detection reads every clan,
clan A can currently see that clan B exists by finding a match against it. A
"publish or not" switch that only hides a clan from a list, while inference
still reads it, **is not a privacy control**. This must be fixed at the query
level, not the display level.

---

## 3. The three decisions I need from you

These change the design substantially, so I would rather ask than assume.

### D1 — What counts as a connection between two clans?

| | Option | What it means | Cost |
|---|---|---|---|
| **A** | **Publish the Roster only** | A published clan publishes a *stub*: clan name, surname, place, established year, and each member's **full name + birth year** (no photos, no parents, no children). Links are matched on those stubs. | Cheap, works on today's data with no new editing UI, but still inference. |
| **B** | **Publish the Roster, but the link must be confirmed at BOTH ends** | Same stub, but a detected link is only *drawn* when both clans accept it. Unconfirmed pairs show as nothing. | Modest extra work (an accept/decline inbox). Honest. |
| **C** | **Declare links explicitly** | A clan names another clan and the people involved. Nothing is inferred at all. **A public directory is then needed to know what to declare.** | Most correct, most work, and needs a discovery step. |

**My recommendation: B.** It keeps the zero-effort linkage that the existing
name data already supports, but an edge on the map means two families each said
"yes, that is our Ana" — which is the only basis on which this should be public.
C can follow later as "add a link manually" on top of B.

### D2 — What does a published clan put on the map?

A clan is one node. A node needs a thumbnail. Choose one:

- **Seal** — surname initial in the clan's own accent colour, plus member count. *(recommended: publishes nothing new)*
- **Founders' photo** — the clan's hero/progenitor portraits. *(most recognisable, publishes two images)*
- **Owner's choice** per clan, from those two.

### D3 — Scope of "drop the whole family map view from each clan"

I read this as: **individual people live in the Chart, clans live in the Clan
Map.** Concretely I propose to:

1. Remove `FamilyMapGraph` from **both** mounting points — `TreePageInteractiveClient`
   (the Chart / Family Map toggle becomes Chart only) and `HomeLineageExperience`.
2. Keep `/tree` and the per-person Chart untouched — nothing people rely on disappears.
3. Keep `FamilyMapGraph.tsx` in the repo, unmounted, and generalise its layout
   into a reusable `constellation.ts` that the Clan Map then uses. Deleting the
   file outright would throw away the radial engine we just built.
4. Leave `/tree/fullscreen` (the landscape `FlowChartTree`) alone — it is a
   different view, not the Family Map. **Tell me if you meant that too.**

---

## 4. Proposed design

### 4.1 The map

A constellation at the **clan** scale, in the same paper-and-grid language as
the Family Map so the two read as one product:

- **Each published clan is one star.** Size = member count (a 4-step scale, not
  linear — one 300-person clan must not dwarf everyone else). Colour = the
  clan's own accent.
- **Your own clan is different.** It sits at the centre, drawn as the founder
  couple medallion, and the map opens on it. Every other clan orbits outward.
- **Each confirmed link is one edge**, drawn in the bloodline red already used
  for descent. The edge is labelled with what it is — *shared member*,
  *intermarriage* — and carries the people involved, so the map is not an
  unreadable hairball of anonymous lines.
- **Only connections that involve a clan on the map are drawn.** Your own
  clan's links to a *hidden* clan do not appear at all — otherwise the map
  discloses the hidden clan by implication.
- **Zoom model is reused.** Same wheel/pan/pinch, same glide, same reveal, same
  drag. The clan layout uses the same wedge-and-ring maths with one more rule:
  linked clans are pulled toward each other so their edges are short and the
  graph stays readable.

### 4.2 The publish switch

A new **Clan Maps** section on `/edit`:

```
Clan Maps
  ○ This clan appears on the Clan Map
      Shown as      [ Seal | Founders' photo ]
      Visible name  [ The Dela Cruz Clan      ]
      Place         [ Malolos, Bulacan        ]
  ─────────────────────────────────────────────
  Pending link requests (2)
      The Santos Clan  ·  shared member  ·  "Ana Dela Cruz"   [Accept] [Decline]
```

- Default is **off**. Publishing is opt-in, always.
- Turning it off is immediate and total: the clan leaves every Clan Map, its
  pending links stop being drawn, and its stub stops being queryable.
- A one-screen preview: *"what other clans will see"* — the stub, rendered.

### 4.3 The data model

Keep the stub **out of `config`** on purpose — the config is the private tree,
and mixing a public projection into it is how private fields leak on the next
feature. Two new tables (both mirrored in the local JSON store, like everything
else in `db.ts`):

```sql
CREATE TABLE clan_publication (
  clan_slug    TEXT PRIMARY KEY REFERENCES clan_spaces(slug) ON DELETE CASCADE,
  published    BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT NOT NULL,
  place        TEXT NOT NULL DEFAULT '',
  emblem       TEXT NOT NULL DEFAULT 'seal',   -- 'seal' | 'founders'
  published_at TIMESTAMPTZ
);

CREATE TABLE clan_link (
  id            TEXT PRIMARY KEY,
  clan_a        TEXT NOT NULL,
  clan_b        TEXT NOT NULL,
  kind          TEXT NOT NULL,          -- 'shared_member' | 'intermarriage'
  evidence      JSONB NOT NULL,         -- [{ aPersonId, bPersonId, label }]
  status        TEXT NOT NULL,          -- 'pending' | 'confirmed' | 'declined'
  proposed_by   TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (clan_a, clan_b, kind)
);
```

**The public projection is a separate, server-only read.** A new
`getPublishedClanIndex()` selects *only* from `clan_publication` joined to a
minimal stub builder. Nothing that serves the Clan Map ever calls
`getAllClanConfigsForBridges()`. That is the fix for problem (b).

### 4.4 The API surface

| Endpoint | Auth | Does |
|---|---|---|
| `GET /api/clan-map` | public | The published index + confirmed links. **Never** touches unpublished clans. |
| `GET /api/clan-map/stub/:slug` | public | One published clan's public stub. 404 if not published. |
| `PUT /api/clan-map/publication` | owner passcode | Turn publishing on/off, set emblem, display name, place. |
| `GET /api/clan-map/links` | owner passcode | Pending + confirmed links involving this clan. |
| `POST /api/clan-map/links/:id/confirm` | owner passcode | Accept or decline. Only the *other* clan's owner may confirm. |

`GET /api/clan-map` answers the same shape for every caller — *your own* clan is
told apart by slug, never by a different payload. That keeps it cacheable and
keeps the "is this clan published" question unanswerable by probing.

### 4.5 Where it lives in the UI

- **Clan Map tab**, next to the Chart, on `/tree` — and as its own route
  `/clan-map` for a direct link.
- Registered in `SiteChrome` as a nav item once there is more than one clan
  in play, matching the "reachable as a menu option" precedent from earlier.
- The old FYI note is preserved: **connected clans are reachable as a menu
  option**, so this does not regress that behaviour.

### 4.6 Migration & rollout

1. Ship the tables + publication toggle, **with the Clan Map route gated off**
   (`CLAN_MAP_ENABLED`). Owners can start publishing and confirm links while
   nobody is looking at the map yet.
2. Ship `getPublishedClanIndex()` and fix `detectCrossClanBridges()` to stop
   reading unpublished clans. **This is the privacy fix and it must land before
   the map is public.**
3. Flip the map on.
4. Second phase: remove `FamilyMapGraph` from the two mounting points and delete
   the toggle.

Steps 1–2 are shippable without any user-visible change, which makes them a
good first PR.

---

## 5. Cost, sliced into PRs

| PR | Contents | Rough size |
|---|---|---|
| **C1** | `clan_publication` + `clan_link` tables (PG + local store), `getPublishedClanIndex()`, privacy fix in `detectCrossClanBridges`, tests | ~400 lines |
| **C2** | `PUT /api/clan-map/publication`, `GET /api/clan-map/links`, confirm/decline, the `/edit/clan-map` section with "what others will see" preview | ~500 lines |
| **C3** | `GET /api/clan-map`, `/clan-map` route, `ClanMapGraph` (reuses `constellation.ts`), link labels, own-clan emphasis | ~700 lines |
| **C4** | Drop `FamilyMapGraph` from `TreePageInteractiveClient` and `HomeLineageExperience`; Chart-only toggle | ~120 lines |

C1 and C2 are safe to land early. C3 is the visible feature. C4 is the cleanup
you asked for last, once the Clan Map is proven.

---

## 6. Things I am explicitly NOT proposing

- **No automatic publication of anything.** A clan that has never opened the
  setting appears nowhere.
- **No inferred edge drawn as fact.** Every drawn link is confirmed at both ends
  (under recommendation B).
- **No photos of living people on the public map** beyond what the owner
  chooses as their emblem.
- **No "browse all clans" search.** The map shows what is published; the
  existing exact-match switcher stays exact-match.
- **No touching the per-person Chart.** It is the thing people actually use.

---

## 7. Open questions

1. **D1, D2, D3 above** — the three decisions.
2. Does the Clan Map need to work **without** a published roster (i.e. show
   clan nodes and no edges at all until links are confirmed)? I think yes, and
   it should say so plainly rather than look broken.
3. Should a clan be able to publish **as an unnamed node** ("a clan in
   Bulacan") so it appears on the map without disclosing its name? Cheap to
   support in the stub model; worth having?
4. When a link is **declined**, should the requesting clan be told *"declined"*
   or just see nothing? (I lean toward "declined" — silence is worse.)
