import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  applyRestorePoint,
  createRestorePoint,
  deleteRestorePoint,
  getClanSecurityRecord,
  listRestorePoints,
} from "@/lib/db";
import { normalizeClanSlug } from "@/lib/family";
import {
  getClanExpectedVerifier,
  timingSafeMatch,
  verifySubmittedClanPasscode,
} from "@/lib/passcode";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";


function revalidateAllPages() {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/tree");
  revalidatePath("/gallery");
  revalidatePath("/family");
  revalidatePath("/register");
  revalidatePath("/reunion");
  revalidatePath("/edit");
  revalidatePath("/edit/family");
  revalidatePath("/edit/founders");
  revalidatePath("/edit/tree");
  revalidatePath("/edit/reunion");
  revalidatePath("/edit/branches/[slug]", "page");
}

async function verifyAdminEmailAndPasscode(
  activeSlug: string,
  submittedEmail: string,
  submittedPasscode: string
): Promise<NextResponse | null> {
  const normalizedEmail = submittedEmail.trim().toLowerCase();
  // Authorised: the clan's owner email, or an operator address set in the
  // environment. Nothing is hard-coded.
  const record = await getClanSecurityRecord(activeSlug).catch(() => null);
  const allowed = [
    record?.ownerEmail || "",
    process.env.RESTORE_POINT_ADMIN_EMAIL || "",
  ]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (
    !normalizedEmail ||
    !allowed.some((e) => timingSafeMatch(normalizedEmail, e))
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "AUTHORIZED_EMAIL_REQUIRED",
        error:
          "Authorized administrator email and family passcode are required for restore point actions.",
      },
      { status: 403 }
    );
  }

  const expected = await getClanExpectedVerifier(activeSlug);
  if (expected.enabled) {
    if (!submittedPasscode.trim()) {
      return NextResponse.json(
        {
          ok: false,
          code: "PASSCODE_REQUIRED",
          error: "Please enter the family passcode together with the authorized email.",
        },
        { status: 401 }
      );
    }

    const pwCheck = await verifySubmittedClanPasscode(
      activeSlug,
      submittedPasscode
    );
    if (!pwCheck.ok) {
      return NextResponse.json(
        {
          ok: false,
          code: "INVALID_PASSCODE",
          error: "Incorrect family passcode.",
        },
        { status: 401 }
      );
    }
  }

  return null;
}

export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const restorePoints = await listRestorePoints(activeSlug);
    return NextResponse.json({
      ok: true,
      clanSlug: activeSlug,
      restorePoints,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load restore points.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const body = await req.json();
    const action =
      body?.action === "restore" ? "restore" : ("create" as const);
    const email = String(body?.email || "");
    const passcode = String(body?.passcode || "");

    const denied = await verifyAdminEmailAndPasscode(
      activeSlug,
      email,
      passcode
    );
    if (denied) return denied;

    if (action === "create") {
      const label = String(body?.label || "").trim();
      const created = await createRestorePoint({
        clanSlug: activeSlug,
        label,
        trigger: "manual",
      });
      const restorePoints = await listRestorePoints(activeSlug);
      return NextResponse.json({
        ok: true,
        action: "create",
        created,
        restorePoints,
      });
    }

    // action === "restore"
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Restore point ID is required." },
        { status: 400 }
      );
    }

    const { restoredMeta, config } = await applyRestorePoint({
      id,
      clanSlug: activeSlug,
    });
    revalidateAllPages();
    const restorePoints = await listRestorePoints(activeSlug);
    return NextResponse.json({
      ok: true,
      action: "restore",
      restored: restoredMeta,
      config,
      restorePoints,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Restore point operation failed.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const body = await req.json();
    const id = String(body?.id || "").trim();
    const email = String(body?.email || "");
    const passcode = String(body?.passcode || "");

    const denied = await verifyAdminEmailAndPasscode(
      activeSlug,
      email,
      passcode
    );
    if (denied) return denied;

    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Restore point ID is required." },
        { status: 400 }
      );
    }

    await deleteRestorePoint({ id, clanSlug: activeSlug });
    const restorePoints = await listRestorePoints(activeSlug);
    return NextResponse.json({
      ok: true,
      restorePoints,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete restore point.",
      },
      { status: 500 }
    );
  }
}
