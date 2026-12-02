import { NextRequest, NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";
import { listLinks } from "@/lib/clan-map";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

/**
 * GET /api/clan-map/notifications
 *
 * What the bell shows: how many connections are waiting on THIS clan.
 *
 * Deliberately a count and nothing more. A count cannot name a clan, and a
 * clan that is not published never files a proposal in the first place, so
 * this cannot be used to probe for hidden clans.
 *
 * "Waiting on you" excludes requests this clan raised itself — it already knows
 * about those, and only the other side can answer them.
 */
export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const slug = normalizeClanSlug(resolved);
    const links = await listLinks({ clanSlug: slug });

    const awaiting = links.filter(
      (l) => l.status === "pending" && l.proposedBy !== slug
    );
    const sent = links.filter(
      (l) => l.status === "pending" && l.proposedBy === slug
    );

    return NextResponse.json({
      ok: true,
      // the badge number
      pending: awaiting.length,
      // shown in the panel, so nobody wonders where their own requests went
      sent: sent.length,
      confirmed: links.filter((l) => l.status === "confirmed").length,
    });
  } catch {
    return NextResponse.json({ ok: true, pending: 0, sent: 0, confirmed: 0 });
  }
}
