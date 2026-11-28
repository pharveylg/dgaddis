import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSiteConfig, updateSiteConfigSection } from "@/lib/db";
import { autoPropagateTreeBranches } from "@/lib/family";
import { requireWritePasscode } from "@/lib/passcode";
import { validateImageUrl, validateYearField } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const personId = String(body.personId || "").trim();
    if (!personId) {
      return NextResponse.json(
        { ok: false, error: "personId is required." },
        { status: 400 }
      );
    }

    const config = await getSiteConfig();
    const tree = config.tree;
    const idx = tree.people.findIndex((p) => p.id === personId);
    if (idx === -1) {
      return NextResponse.json(
        { ok: false, error: "Family member not found on tree." },
        { status: 404 }
      );
    }

    const current = { ...tree.people[idx] };

    if (body.fullName !== undefined) {
      const name = String(body.fullName).trim();
      if (!name) {
        return NextResponse.json(
          { ok: false, error: "Full name cannot be empty." },
          { status: 400 }
        );
      }
      current.fullName = name;
    }

    if (body.nickname !== undefined) {
      current.nickname = String(body.nickname || "").trim();
    }

    if (body.born !== undefined) {
      const yr = validateYearField(body.born, "Birth year");
      if (!yr.ok) {
        return NextResponse.json(
          { ok: false, error: yr.error },
          { status: 400 }
        );
      }
      current.born = yr.value;
    }

    if (body.died !== undefined) {
      const yr = validateYearField(body.died, "Death year");
      if (!yr.ok) {
        return NextResponse.json(
          { ok: false, error: yr.error },
          { status: 400 }
        );
      }
      current.died = yr.value;
    }

    if (body.photoUrl !== undefined) {
      const img = validateImageUrl(body.photoUrl, "avatar");
      if (!img.ok) {
        return NextResponse.json(
          { ok: false, error: img.error },
          { status: 400 }
        );
      }
      current.photoUrl = img.value;
    }

    if (body.roleOrOccupation !== undefined) {
      current.roleOrOccupation = String(body.roleOrOccupation || "").trim();
    }

    if (body.location !== undefined) {
      current.location = String(body.location || "").trim();
    }

    if (body.socialHandle !== undefined) {
      current.socialHandle = String(body.socialHandle || "").trim();
    }

    if (body.socialLinks !== undefined && typeof body.socialLinks === "object") {
      current.socialLinks = {
        facebook: String(body.socialLinks?.facebook || "").trim() || undefined,
        instagram:
          String(body.socialLinks?.instagram || "").trim() || undefined,
        linkedin: String(body.socialLinks?.linkedin || "").trim() || undefined,
        other: String(body.socialLinks?.other || "").trim() || undefined,
      };
    }

    if (body.notes !== undefined) {
      current.notes = String(body.notes || "").trim();
    }

    const updatedPeople = [...tree.people];
    updatedPeople[idx] = current;

    const sortedAndPropagatedTree = autoPropagateTreeBranches({
      ...tree,
      people: updatedPeople,
    });

    const updatedConfig = await updateSiteConfigSection({
      tree: sortedAndPropagatedTree,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/edit/tree");

    const savedPerson = updatedConfig.tree.people.find(
      (p) => p.id === personId
    );
    return NextResponse.json({
      ok: true,
      person: savedPerson,
      tree: updatedConfig.tree,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to update family member profile.",
      },
      { status: 500 }
    );
  }
}
