import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSiteConfig, updateSiteConfigSection } from "@/lib/db";
import {
  BRANCH_SLUGS,
  GalleryCategory,
  GalleryPhoto,
  PersonBranch,
} from "@/lib/family";
import { requireWritePasscode } from "@/lib/passcode";
import { clanSlugFromRequest } from "@/lib/clan-routing";
import { validateImageUrl, validateYearField } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const config = await getSiteConfig(clanSlugFromRequest(req));
    return NextResponse.json({ ok: true, gallery: config.gallery });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to load photo gallery.",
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
    const title = String(body.title || "").trim();
    const caption = String(body.caption || "").trim();
    const uploadedBy = String(body.uploadedBy || "").trim() || "Clan Member";
    const branchRaw = String(body.branch || "all").trim();
    const categoryRaw = String(body.category || "gathering").trim();
    const assignToPersonId = String(body.assignToPersonId || "").trim();

    if (!title) {
      return NextResponse.json(
        { ok: false, error: "Please enter a short title for the photo." },
        { status: 400 }
      );
    }

    const imgCheck = validateImageUrl(body.imageUrl, "banner");
    if (!imgCheck.ok || !imgCheck.value) {
      return NextResponse.json(
        {
          ok: false,
          error: imgCheck.ok
            ? "Please upload a photo or paste an image URL."
            : imgCheck.error,
        },
        { status: 400 }
      );
    }

    const yrCheck = validateYearField(body.yearTaken, "Photo year");
    if (!yrCheck.ok) {
      return NextResponse.json(
        { ok: false, error: yrCheck.error },
        { status: 400 }
      );
    }

    const validBranches: (PersonBranch | "all")[] = [
      "all",
      "root",
      ...BRANCH_SLUGS,
    ];
    const branch: PersonBranch | "all" = validBranches.includes(
      branchRaw as PersonBranch | "all"
    )
      ? (branchRaw as PersonBranch | "all")
      : "all";

    const validCategories: GalleryCategory[] = [
      "portrait",
      "heirloom",
      "gathering",
      "homestead",
    ];
    const category: GalleryCategory = validCategories.includes(
      categoryRaw as GalleryCategory
    )
      ? (categoryRaw as GalleryCategory)
      : "gathering";

    const config = await getSiteConfig(clanSlugFromRequest(req));
    const newPhoto: GalleryPhoto = {
      id: `gal-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 5)}`,
      title,
      caption,
      imageUrl: imgCheck.value,
      yearTaken: yrCheck.value,
      branch,
      category,
      uploadedBy,
      createdAt: new Date().toISOString(),
    };

    const nextGallery = [newPhoto, ...config.gallery];

    // Optionally also assign this uploaded photo directly as a tree member's avatar!
    let nextTree = undefined;
    if (assignToPersonId) {
      const pIdx = config.tree.people.findIndex(
        (p) => p.id === assignToPersonId
      );
      if (pIdx !== -1) {
        const updatedPeople = [...config.tree.people];
        updatedPeople[pIdx] = {
          ...updatedPeople[pIdx],
          photoUrl: imgCheck.value,
        };
        nextTree = {
          ...config.tree,
          people: updatedPeople,
        };
      }
    }

    const updated = await updateSiteConfigSection(
      {
        gallery: nextGallery,
        ...(nextTree ? { tree: nextTree } : {}),
      },
      clanSlugFromRequest(req)
    );

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/tree");
    revalidatePath("/gallery");
    revalidatePath("/edit/tree");

    return NextResponse.json(
      {
        ok: true,
        photo: newPhoto,
        gallery: updated.gallery,
        tree: updated.tree,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to upload gallery photo.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Photo id is required." },
        { status: 400 }
      );
    }

    const config = await getSiteConfig(clanSlugFromRequest(req));
    const nextGallery = config.gallery.filter((item) => item.id !== id);
    const updated = await updateSiteConfigSection(
      { gallery: nextGallery },
      clanSlugFromRequest(req)
    );

    revalidatePath("/", "layout");
    revalidatePath("/gallery");

    return NextResponse.json({ ok: true, gallery: updated.gallery });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to delete photo.",
      },
      { status: 500 }
    );
  }
}
