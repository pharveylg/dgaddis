import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { updateRelativePhotoByEmail } from "@/lib/db";
import { requireWritePasscode } from "@/lib/passcode";
import { validateImageUrl } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Please enter the exact email address used to register.",
        },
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

    const updated = await updateRelativePhotoByEmail(email, imgCheck.value);
    if (!updated) {
      return NextResponse.json(
        {
          ok: false,
          error: "No household was found with that email address",
        },
        { status: 404 }
      );
    }

    revalidatePath("/");
    revalidatePath("/family");
    revalidatePath("/register");

    return NextResponse.json({ ok: true, relative: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to update household photo.",
      },
      { status: 500 }
    );
  }
}
