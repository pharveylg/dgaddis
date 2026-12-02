import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { normalizeClanSlug } from "@/lib/family";
import { requireWritePasscode } from "@/lib/passcode";
import { getPublication, setPublication } from "@/lib/clan-map";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

/** GET /api/clan-map/publication — the owner's own row, drafts included. */
export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const slug = normalizeClanSlug(resolved);
  const pub = await getPublication(slug);
  return NextResponse.json({ ok: true, publication: pub });
}

/**
 * PUT /api/clan-map/publication
 *
 * Turn publishing on or off. Owner-gated by the same passcode guard every
 * other mutating clan route uses.
 */
export async function PUT(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const slug = normalizeClanSlug(resolved);
    const body = (await req.json().catch(() => ({}))) as {
      published?: boolean;
      displayName?: string;
      place?: string;
    };

    const existing = await getPublication(slug);
    // A clan can only be published under a name the owner has actually chosen.
    const displayName =
      (body.displayName ?? existing?.displayName ?? "").trim();

    if (body.published && !displayName) {
      return NextResponse.json(
        { ok: false, error: "A clan needs a public name before it can be published." },
        { status: 400 }
      );
    }

    const saved = await setPublication({
      clanSlug: slug,
      published: Boolean(body.published),
      displayName,
      place: (body.place ?? existing?.place ?? "").trim(),
    });

    // Publishing is the one moment a clan's names become comparable with
    // others, so it is the natural moment to look for possible connections.
    // The detector only PROPOSES; nothing appears on the map until the other
    // family accepts, which is why this is safe to run on a save.
    if (saved.published) {
      try {
        const { refreshLinkProposals } = await import("@/lib/clan-map-proposals");
        await refreshLinkProposals({ forClanSlug: slug });
      } catch {
        // a proposal that cannot be filed must never block the switch
      }
    }

    revalidatePath("/clan-map");
    revalidatePath("/edit/clan-map");
    return NextResponse.json({ ok: true, publication: saved });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not save." },
      { status: 500 }
    );
  }
}
