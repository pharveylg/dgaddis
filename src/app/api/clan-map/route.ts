import { NextRequest, NextResponse } from "next/server";
import { ACTIVE_CLAN_COOKIE } from "@/lib/db";
import { normalizeClanSlug } from "@/lib/family";
import { getClanMapPayload } from "@/lib/clan-map";

export const dynamic = "force-dynamic";

/**
 * GET /api/clan-map
 *
 * The public map. Answers the same shape for every caller: your own clan is
 * told apart by slug in the client, never by a different payload, so this
 * cannot be probed to learn whether a given clan is published.
 */
export async function GET(req: NextRequest) {
  try {
    const viewerSlug = normalizeClanSlug(
      req.cookies.get(ACTIVE_CLAN_COOKIE)?.value
    );
    const payload = await getClanMapPayload({ viewerSlug });
    return NextResponse.json({ ok: true, ...payload });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Clan map unavailable." },
      { status: 500 }
    );
  }
}
