import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  getSiteConfig,
  updateSiteConfigSection,
} from "@/lib/db";
import {
  autoPropagateTreeBranches,
  composeFullName,
  normalizeClanSlug,
  parseStructuredName,
} from "@/lib/family";
import {
  getClanExpectedVerifier,
  requireWritePasscode,
  verifySubmittedClanPasscode,
} from "@/lib/passcode";
import { validateImageUrl, validateYearField } from "@/lib/validation";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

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

    if (
      body.firstName !== undefined ||
      body.middleName !== undefined ||
      body.lastName !== undefined ||
      body.suffix !== undefined ||
      body.fullName !== undefined
    ) {
      const prevParts = parseStructuredName(current);
      const onlyFullNameGiven =
        body.fullName !== undefined &&
        body.firstName === undefined &&
        body.middleName === undefined &&
        body.lastName === undefined &&
        body.suffix === undefined;
      const fromFull = onlyFullNameGiven
        ? parseStructuredName({ fullName: String(body.fullName) })
        : null;

      const nextFirst =
        body.firstName !== undefined
          ? String(body.firstName).trim()
          : fromFull
          ? fromFull.firstName
          : prevParts.firstName;
      const nextMiddle =
        body.middleName !== undefined
          ? String(body.middleName).trim()
          : fromFull
          ? fromFull.middleName
          : prevParts.middleName;
      const nextLast =
        body.lastName !== undefined
          ? String(body.lastName).trim()
          : fromFull
          ? fromFull.lastName
          : prevParts.lastName;
      const nextSuffix =
        body.suffix !== undefined
          ? String(body.suffix).trim()
          : fromFull
          ? fromFull.suffix
          : prevParts.suffix;

      const composed = composeFullName({
        firstName: nextFirst,
        middleName: nextMiddle,
        lastName: nextLast,
        suffix: nextSuffix,
        fallbackFullName:
          body.fullName !== undefined
            ? String(body.fullName).trim()
            : current.fullName,
      });

      if (!composed) {
        return NextResponse.json(
          { ok: false, error: "Name cannot be empty." },
          { status: 400 }
        );
      }

      current.firstName = nextFirst;
      current.middleName = nextMiddle;
      current.lastName = nextLast;
      current.suffix = nextSuffix;
      current.fullName = composed;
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

export async function DELETE(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const activeSlug = normalizeClanSlug(
    resolved
  );

  try {
    const body = await req.json();
    const personId = String(body?.personId || "").trim();
    const submittedPasscode = String(body?.passcode || "").trim();

    if (!personId) {
      return NextResponse.json(
        { ok: false, error: "personId is required." },
        { status: 400 }
      );
    }

    const expected = await getClanExpectedVerifier(activeSlug);
    if (expected.enabled) {
      if (!submittedPasscode) {
        return NextResponse.json(
          {
            ok: false,
            code: "PASSCODE_REQUIRED",
            error: "Please enter the clan passcode to remove a family member.",
          },
          { status: 401 }
        );
      }

      const check = await verifySubmittedClanPasscode(
        activeSlug,
        submittedPasscode
      );
      if (!check.ok) {
        return NextResponse.json(
          {
            ok: false,
            code: "INVALID_PASSCODE",
            error: "Incorrect passcode. Member was not removed.",
          },
          { status: 401 }
        );
      }
    }

    const config = await getSiteConfig(activeSlug);
    const tree = config.tree;
    const target = tree.people.find((p) => p.id === personId);
    if (!target) {
      return NextResponse.json(
        { ok: false, error: "Family member not found on tree." },
        { status: 404 }
      );
    }

    if (tree.people.length <= 1) {
      return NextResponse.json(
        {
          ok: false,
          error: "At least one member must remain on the tree.",
        },
        { status: 400 }
      );
    }

    const remainingPeople = tree.people.filter((p) => p.id !== personId);
    const cleanedUnions = tree.unions
      .map((u) => {
        let pA = u.personAId;
        let pB = u.personBId;
        if (pA === personId && pB) {
          pA = pB;
          pB = "";
        } else if (pA === personId) {
          pA = "";
        } else if (pB === personId) {
          pB = "";
        }
        return {
          ...u,
          personAId: pA,
          personBId: pB,
          childrenIds: u.childrenIds.filter((cid) => cid !== personId),
        };
      })
      .filter((u) => Boolean(u.personAId));

    const nextRoot = cleanedUnions.some((u) => u.id === tree.rootUnionId)
      ? tree.rootUnionId
      : cleanedUnions[0]?.id || "";

    const nextTree = autoPropagateTreeBranches({
      rootUnionId: nextRoot,
      people: remainingPeople,
      unions: cleanedUnions,
    });

    const updatedConfig = await updateSiteConfigSection(
      { tree: nextTree },
      activeSlug
    );

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/tree");
    revalidatePath("/edit");
    revalidatePath("/edit/tree");

    return NextResponse.json({
      ok: true,
      removedId: personId,
      removedName: target.fullName,
      tree: updatedConfig.tree,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to remove family member.",
      },
      { status: 500 }
    );
  }
}
