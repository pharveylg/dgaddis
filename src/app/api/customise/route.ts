import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  clanSlugFromRequest,
  homeSpaceReadOnlyResponse,
  isHomeSpaceRequest,
} from "@/lib/clan-routing";
import {
  getSiteConfig,
  PartialSiteConfig,
  resetSiteConfig,
  updateSiteConfigSection,
  wipeAllClanData,
} from "@/lib/db";
import { isBranchSlug, normalizeClanSlug } from "@/lib/family";
import {
  getClanExpectedVerifier,
  requireWritePasscode,
  verifySubmittedClanPasscode,
} from "@/lib/passcode";
import { validateImageUrl, validateYearField } from "@/lib/validation";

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

export async function GET() {
  try {
    const config = await getSiteConfig();
    return NextResponse.json({ ok: true, config });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to read site configuration.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const body = (await req.json()) as PartialSiteConfig;
    const partial: PartialSiteConfig = {};

    // 1. Family identity validation
    if (body.family && typeof body.family === "object") {
      const f = body.family;
      if (f.heroPortrait !== undefined) {
        const imgCheck = validateImageUrl(f.heroPortrait, "banner");
        if (!imgCheck.ok) {
          return NextResponse.json(
            { ok: false, error: `Hero portrait: ${imgCheck.error}` },
            { status: 400 }
          );
        }
        f.heroPortrait = imgCheck.value;
      }

      const intFields = [
        "establishedYear",
        "foundersMarriageYear",
        "generationsCount",
        "grandchildrenCount",
        "greatGrandchildrenCount",
      ] as const;

      // A blank title or surname would leave the header and the browser tab
      // empty, so refuse it rather than save it.
      for (const [key, label] of [
        ["siteTitle", "Site title"],
        ["surname", "Surname"],
      ] as const) {
        const value = (f as Record<string, unknown>)[key];
        if (value !== undefined && (typeof value !== "string" || !value.trim())) {
          return NextResponse.json(
            { ok: false, error: `${label} can't be empty.` },
            { status: 400 }
          );
        }
        if (typeof value === "string") {
          (f as Record<string, unknown>)[key] = value.trim();
        }
      }

      const intLabels: Record<(typeof intFields)[number], string> = {
        establishedYear: "Established year",
        foundersMarriageYear: "Founders' marriage year",
        generationsCount: "Generations shown",
        grandchildrenCount: "Grandchildren",
        greatGrandchildrenCount: "Great-grandchildren",
      };

      for (const key of intFields) {
        if (f[key] !== undefined) {
          const num = Number(f[key]);
          if (!Number.isInteger(num) || num < 0 || num > 9999) {
            return NextResponse.json(
              {
                ok: false,
                error: `${intLabels[key]} must be a whole number between 0 and 9999.`,
              },
              { status: 400 }
            );
          }
          f[key] = num;
        }
      }
      partial.family = f;
    }

    // 2. Founders validation
    if (body.founders && typeof body.founders === "object") {
      partial.founders = {};
      for (const role of ["patriarch", "matriarch"] as const) {
        const item = body.founders[role];
        if (item && typeof item === "object") {
          if (item.birthYear !== undefined) {
            const yr = validateYearField(item.birthYear, `${role} birth year`);
            if (!yr.ok) {
              return NextResponse.json(
                { ok: false, error: yr.error },
                { status: 400 }
              );
            }
            item.birthYear = yr.value;
          }
          if (item.photoUrl !== undefined) {
            const img = validateImageUrl(item.photoUrl, "avatar");
            if (!img.ok) {
              return NextResponse.json(
                { ok: false, error: `${role} photo: ${img.error}` },
                { status: 400 }
              );
            }
            item.photoUrl = img.value;
          }
          partial.founders[role] = item;
        }
      }
    }

    // 3. Branches validation
    if (body.branches && typeof body.branches === "object") {
      partial.branches = {};
      for (const [slug, b] of Object.entries(body.branches)) {
        if (!isBranchSlug(slug)) {
          return NextResponse.json(
            { ok: false, error: `Unknown branch slug: ${slug}` },
            { status: 400 }
          );
        }
        if (b && typeof b === "object") {
          partial.branches[slug] = { ...b, slug };
        }
      }
    }

    // 4. Tree validation
    if (body.tree && typeof body.tree === "object") {
      if (!Array.isArray(body.tree.people) || !Array.isArray(body.tree.unions)) {
        return NextResponse.json(
          { ok: false, error: "Tree requires people and unions lists." },
          { status: 400 }
        );
      }

      for (const p of body.tree.people) {
        const bCheck = validateYearField(
          p.born,
          `Birth year for "${p.fullName || "person"}"`
        );
        if (!bCheck.ok) {
          return NextResponse.json(
            { ok: false, error: bCheck.error },
            { status: 400 }
          );
        }
        p.born = bCheck.value;

        const dCheck = validateYearField(
          p.died,
          `Death year for "${p.fullName || "person"}"`
        );
        if (!dCheck.ok) {
          return NextResponse.json(
            { ok: false, error: dCheck.error },
            { status: 400 }
          );
        }
        p.died = dCheck.value;

        const imgCheck = validateImageUrl(p.photoUrl, "avatar");
        if (!imgCheck.ok) {
          return NextResponse.json(
            {
              ok: false,
              error: `Photo for "${p.fullName || "person"}": ${imgCheck.error}`,
            },
            { status: 400 }
          );
        }
        p.photoUrl = imgCheck.value;
      }

      for (const u of body.tree.unions) {
        const mCheck = validateYearField(u.marriedYear, "Married year");
        if (!mCheck.ok) {
          return NextResponse.json(
            { ok: false, error: mCheck.error },
            { status: 400 }
          );
        }
        u.marriedYear = mCheck.value;
      }

      partial.tree = body.tree;
    }

    // 5. Reunion validation
    if (body.reunion && typeof body.reunion === "object") {
      const r = body.reunion;
      if (r.coverPhoto !== undefined) {
        const imgCheck = validateImageUrl(r.coverPhoto, "banner");
        if (!imgCheck.ok) {
          return NextResponse.json(
            { ok: false, error: `Reunion cover photo: ${imgCheck.error}` },
            { status: 400 }
          );
        }
        r.coverPhoto = imgCheck.value;
      }
      if (
        r.status !== undefined &&
        r.status !== "tba" &&
        r.status !== "confirmed"
      ) {
        return NextResponse.json(
          { ok: false, error: "Invalid reunion status." },
          { status: 400 }
        );
      }
      partial.reunion = r;
    }

    // 6. Gallery validation
    if (Array.isArray(body.gallery)) {
      partial.gallery = body.gallery;
    }

    const updated = await updateSiteConfigSection(partial);
    revalidateAllPages();
    return NextResponse.json({ ok: true, config: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to save site configuration.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const mode = req.nextUrl.searchParams.get("mode");
  const activeSlug = normalizeClanSlug(
    resolved
  );

  // This endpoint verifies the passcode itself instead of calling
  // requireWritePasscode (wiping demands a live re-entry even when the session
  // is already unlocked), so it does NOT inherit that function's home-space guard.
  // Without this line the sample data would be the one thing a visitor could
  // still destroy — the exact opposite of read-only.
  if (isHomeSpaceRequest(req)) return homeSpaceReadOnlyResponse();

  try {
    // Destructive Wipe/Reset ALWAYS requires explicit live passcode confirmation (even if session cookie is already unlocked)
    let submittedPasscode = "";
    try {
      const body = await req.json();
      if (body && typeof body.passcode === "string") {
        submittedPasscode = body.passcode.trim();
      }
    } catch {
      // No JSON body supplied
    }

    const expected = await getClanExpectedVerifier(activeSlug);
    if (expected.enabled) {
      if (!submittedPasscode) {
        return NextResponse.json(
          {
            ok: false,
            code: "EXPLICIT_PASSCODE_REQUIRED",
            error: "Please enter the clan passcode to confirm wiping or resetting data.",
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
            error: "Incorrect passcode. Data was not wiped.",
          },
          { status: 401 }
        );
      }
    } else {
      const denied = await requireWritePasscode(req);
      if (denied) return denied;
    }

    const config =
      mode === "wipe"
        ? await wipeAllClanData(activeSlug)
        : await resetSiteConfig(activeSlug);
    revalidateAllPages();
    return NextResponse.json({
      ok: true,
      mode: mode === "wipe" ? "wipe" : "reset",
      config,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to reset customisations.",
      },
      { status: 500 }
    );
  }
}
