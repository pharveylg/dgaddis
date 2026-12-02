import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  addRelative,
  DuplicateEmailError,
  getSiteConfig,
  listRelatives,
} from "@/lib/db";
import { isBranchSlug } from "@/lib/family";
import { requireReadPasscode, requireWritePasscode } from "@/lib/passcode";
import { clanSlugFromRequest } from "@/lib/clan-routing";
import { validateImageUrl } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Full household records (email, phone, dietary notes) are family-only.
  const denied = await requireReadPasscode(req);
  if (denied) return denied;

  try {
    const relatives = await listRelatives(clanSlugFromRequest(req));
    return NextResponse.json({ ok: true, relatives });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to load directory.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const body = await req.json();

    const householdName = String(body.householdName || "").trim();
    const contactName = String(body.contactName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const city = String(body.city || "").trim();
    const branchRaw = String(body.branch || "").trim();
    const connection = String(body.connection || "").trim();
    const attendanceRaw = String(body.attendance || "attending").trim();
    const partySize = Math.max(1, Math.min(30, Number(body.partySize || 1)));
    const lodgingPreference = String(body.lodgingPreference || "").trim();
    const dietaryNotes = String(body.dietaryNotes || "").trim();
    const message = String(body.message || "").trim();

    if (!householdName || !contactName) {
      return NextResponse.json(
        {
          ok: false,
          error: "Please provide both your household name and primary contact name.",
        },
        { status: 400 }
      );
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!isBranchSlug(branchRaw)) {
      return NextResponse.json(
        { ok: false, error: "Please select one of the four family branches." },
        { status: 400 }
      );
    }

    const imgCheck = validateImageUrl(body.avatarUrl, "registration-avatar");
    if (!imgCheck.ok) {
      return NextResponse.json(
        { ok: false, error: imgCheck.error },
        { status: 400 }
      );
    }

    const attendance =
      attendanceRaw === "maybe" || attendanceRaw === "unable"
        ? attendanceRaw
        : "attending";

    try {
      const created = await addRelative(
        {
        householdName,
        contactName,
        email,
        phone,
        city,
        branch: branchRaw,
        connection,
        attendance,
        partySize: Number.isFinite(partySize) ? Math.round(partySize) : 1,
        lodgingPreference,
        dietaryNotes,
        message,
        avatarUrl: imgCheck.value,
        },
        clanSlugFromRequest(req)
      );

      revalidatePath("/");
      revalidatePath("/family");
      revalidatePath("/register");

      return NextResponse.json({ ok: true, relative: created }, { status: 201 });
    } catch (err: unknown) {
      if (err instanceof DuplicateEmailError) {
        const config = await getSiteConfig(clanSlugFromRequest(req));
        const coordEmail =
          config.reunion.coordinatorEmail || config.reunion.reunionEmail;
        return NextResponse.json(
          {
            ok: false,
            error: `This email is already on the family register. Use "Add / update your photo" in the directory, or contact ${config.reunion.coordinatorName} (${coordEmail}) if you need to update your details.`,
          },
          { status: 409 }
        );
      }
      throw err;
    }
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not complete registration.",
      },
      { status: 500 }
    );
  }
}
