import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { normalizeClanSlug } from "@/lib/family";
import { requireWritePasscode } from "@/lib/passcode";
import { answerLink, listLinks } from "@/lib/clan-map";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

/** GET /api/clan-map/links — pending + confirmed links involving this clan. */
export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const slug = normalizeClanSlug(resolved);
  const links = await listLinks({ clanSlug: slug });
  return NextResponse.json({ ok: true, links });
}

/**
 * POST /api/clan-map/links  { id, accept }
 *
 * Only the clan that did NOT raise a proposal may answer it, so a guess can
 * never be confirmed by the family that guessed.
 */
export async function POST(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const slug = normalizeClanSlug(resolved);
    const body = (await req.json().catch(() => ({}))) as {
      id?: string;
      accept?: boolean;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "Missing link id." }, { status: 400 });
    }
    const link = await answerLink({
      id: body.id,
      clanSlug: slug,
      accept: Boolean(body.accept),
    });
    if (!link) {
      return NextResponse.json({ ok: false, error: "Link not found." }, { status: 404 });
    }
    revalidatePath("/clan-map");
    revalidatePath("/edit/clan-map");
    return NextResponse.json({ ok: true, link });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not answer." },
      { status: 400 }
    );
  }
}
