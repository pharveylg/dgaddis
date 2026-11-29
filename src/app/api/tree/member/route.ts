import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSiteConfig, updateSiteConfigSection } from "@/lib/db";
import {
  autoPropagateTreeBranches,
  composeFullName,
  parseStructuredName,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { requireWritePasscode } from "@/lib/passcode";
import { validateImageUrl, validateYearField } from "@/lib/validation";

export const dynamic = "force-dynamic";

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/**
 * POST /api/tree/member
 * Smart, connection-driven create-or-update endpoint for adding/linking a relative:
 * - Creates a new person OR updates an existing `personId` (avoiding duplicates!)
 * - Links Parents:
 *    - Either attaches to an existing `parentUnionId` (e.g. `u-root` Progenitors -> automatically creates a 1st Gen Branch!),
 *    - Or creates/finds a parent union from `parentPersonAId` (+ optional `parentPersonBId`),
 *    - Or leaves Parents as `"none"` (Not yet linked -> person lands in Unlinked Relatives tray until connected).
 * - Links Spouse / Partner:
 *    - Either links to an existing `spousePersonId`, or creates a new spouse from `newSpouseName` (+ `newSpouseBorn`),
 *    - Or creates a single-parent union if `childrenIds` are selected with no spouse.
 * - Links Children:
 *    - Attaches any existing `childrenIds` and/or newly typed `newChildrenNames` to this person's union.
 * - Runs `autoPropagateTreeBranches()` so branch colors & 1st Gen lineages update automatically!
 */
export async function POST(req: NextRequest) {
  const denied = await requireWritePasscode(req);
  if (denied) return denied;

  try {
    const body = await req.json();

    const existingPersonId = String(body.personId || "").trim();
    const rawFirstName =
      body.firstName !== undefined ? String(body.firstName).trim() : undefined;
    const rawMiddleName =
      body.middleName !== undefined ? String(body.middleName).trim() : undefined;
    const rawLastName =
      body.lastName !== undefined ? String(body.lastName).trim() : undefined;
    const rawSuffix =
      body.suffix !== undefined ? String(body.suffix).trim() : undefined;
    const rawFullName = String(body.fullName || "").trim();

    const parsedParts = parseStructuredName({
      firstName: rawFirstName,
      middleName: rawMiddleName,
      lastName: rawLastName,
      suffix: rawSuffix,
      fullName: rawFullName,
    });

    const fullName = composeFullName({
      firstName: parsedParts.firstName,
      middleName: parsedParts.middleName,
      lastName: parsedParts.lastName,
      suffix: parsedParts.suffix,
      fallbackFullName: rawFullName,
    });

    if (!fullName) {
      return NextResponse.json(
        { ok: false, error: "First & last name (or full name) is required." },
        { status: 400 }
      );
    }

    const bCheck = validateYearField(body.born, "Birth year");
    if (!bCheck.ok) {
      return NextResponse.json({ ok: false, error: bCheck.error }, { status: 400 });
    }
    const dCheck = validateYearField(body.died, "Death year");
    if (!dCheck.ok) {
      return NextResponse.json({ ok: false, error: dCheck.error }, { status: 400 });
    }
    const mCheck = validateYearField(body.marriedYear, "Marriage year");
    if (!mCheck.ok) {
      return NextResponse.json({ ok: false, error: mCheck.error }, { status: 400 });
    }
    const imgCheck = validateImageUrl(body.photoUrl, "avatar");
    if (!imgCheck.ok) {
      return NextResponse.json(
        { ok: false, error: imgCheck.error },
        { status: 400 }
      );
    }

    const config = await getSiteConfig();
    const people: TreePerson[] = [...config.tree.people];
    const unions: TreeUnion[] = config.tree.unions.map((u) => ({
      ...u,
      childrenIds: [...u.childrenIds],
    }));

    // 1. Upsert the primary person
    let targetPerson: TreePerson;
    const existingIdx = existingPersonId
      ? people.findIndex((p) => p.id === existingPersonId)
      : -1;

    if (existingIdx >= 0) {
      const prev = people[existingIdx];
      targetPerson = {
        ...prev,
        firstName: parsedParts.firstName || prev.firstName,
        middleName:
          rawMiddleName !== undefined
            ? rawMiddleName
            : parsedParts.middleName || prev.middleName,
        lastName: parsedParts.lastName || prev.lastName,
        suffix:
          rawSuffix !== undefined
            ? rawSuffix
            : parsedParts.suffix || prev.suffix,
        fullName,
        nickname:
          body.nickname !== undefined
            ? String(body.nickname).trim()
            : prev.nickname,
        born: bCheck.value || prev.born,
        died: body.died !== undefined ? dCheck.value : prev.died,
        photoUrl: imgCheck.value || prev.photoUrl,
        roleOrOccupation:
          body.roleOrOccupation !== undefined
            ? String(body.roleOrOccupation).trim()
            : prev.roleOrOccupation,
        location:
          body.location !== undefined
            ? String(body.location).trim()
            : prev.location,
        socialHandle:
          body.socialHandle !== undefined
            ? String(body.socialHandle).trim()
            : prev.socialHandle,
        notes:
          body.notes !== undefined ? String(body.notes).trim() : prev.notes,
      };
      people[existingIdx] = targetPerson;
    } else {
      targetPerson = {
        id: makeId("p"),
        firstName: parsedParts.firstName,
        middleName: parsedParts.middleName,
        lastName: parsedParts.lastName,
        suffix: parsedParts.suffix,
        fullName,
        nickname: String(body.nickname || "").trim(),
        born: bCheck.value,
        died: dCheck.value,
        branch: "daniel", // autoPropagateTreeBranches will compute exact branch if connected
        photoUrl: imgCheck.value,
        roleOrOccupation: String(body.roleOrOccupation || "").trim(),
        location: String(body.location || "").trim(),
        socialHandle: String(body.socialHandle || "").trim(),
        notes: String(body.notes || "").trim(),
      };
      people.push(targetPerson);
    }

    // 2. Link Parents (optional — if "none" or omitted when creating, stays unlinked until later!)
    const parentMode = String(body.parentMode || "keep").trim();
    // parentMode: "keep" | "none" | "union" | "single_or_pair"
    if (parentMode === "none") {
      for (const u of unions) {
        u.childrenIds = u.childrenIds.filter((cid) => cid !== targetPerson.id);
      }
    } else if (parentMode === "union") {
      const parentUnionId = String(body.parentUnionId || "").trim();
      if (parentUnionId) {
        // Remove from any other parent union first so a person doesn't have duplicate parent links
        for (const u of unions) {
          if (u.id !== parentUnionId) {
            u.childrenIds = u.childrenIds.filter(
              (cid) => cid !== targetPerson.id
            );
          }
        }
        const pUnion = unions.find((u) => u.id === parentUnionId);
        if (pUnion && !pUnion.childrenIds.includes(targetPerson.id)) {
          pUnion.childrenIds.push(targetPerson.id);
        }
      }
    } else if (parentMode === "single_or_pair") {
      const pAId = String(body.parentPersonAId || "").trim();
      const pBId = String(body.parentPersonBId || "").trim();
      if (pAId && pAId !== targetPerson.id) {
        for (const u of unions) {
          u.childrenIds = u.childrenIds.filter(
            (cid) => cid !== targetPerson.id
          );
        }
        // Which existing union should adopt this child?
        //
        // 1. The exact pair, if both parents were named.
        let matchingUnion = unions.find(
          (u) =>
            (u.personAId === pAId && u.personBId === pBId) ||
            (pBId && u.personAId === pBId && u.personBId === pAId)
        );

        // 2. Otherwise — and this is the common case — the parent already has
        //    a union and we should attach to THAT rather than invent a second
        //    one. Without this, a child added from the profile of a married
        //    person landed on a brand-new single-parent union beside their
        //    existing marriage: the same split household this branch is
        //    fixing, arrived at through the other door.
        if (!matchingUnion) {
          const ownOfParent = unions.filter(
            (u) =>
              u.personAId === pAId ||
              u.personBId === pAId ||
              (pBId && (u.personAId === pBId || u.personBId === pBId))
          );
          if (ownOfParent.length > 0) {
            // Prefer a union that has a partner (a real marriage) over a
            // single-parent one, then the one that already has children.
            matchingUnion =
              ownOfParent.find((u) => u.personBId) ||
              ownOfParent.find((u) => u.childrenIds.length > 0) ||
              ownOfParent[0];
          }
        }

        if (!matchingUnion) {
          matchingUnion = {
            id: makeId("u"),
            personAId: pAId,
            personBId: pBId && pBId !== targetPerson.id ? pBId : "",
            marriedYear: "",
            childrenIds: [],
          };
          unions.push(matchingUnion);
        }
        if (!matchingUnion.childrenIds.includes(targetPerson.id)) {
          matchingUnion.childrenIds.push(targetPerson.id);
        }
      }
    }

    // 3. Link Spouse / Partner & Children
    let spouseId = String(body.spousePersonId || "").trim();
    const newSpouseParts = parseStructuredName({
      firstName:
        body.newSpouseFirstName !== undefined
          ? String(body.newSpouseFirstName).trim()
          : undefined,
      middleName:
        body.newSpouseMiddleName !== undefined
          ? String(body.newSpouseMiddleName).trim()
          : undefined,
      lastName:
        body.newSpouseLastName !== undefined
          ? String(body.newSpouseLastName).trim()
          : undefined,
      suffix:
        body.newSpouseSuffix !== undefined
          ? String(body.newSpouseSuffix).trim()
          : undefined,
      fullName: String(body.newSpouseName || "").trim(),
    });
    const newSpouseName = composeFullName({
      ...newSpouseParts,
      fallbackFullName: String(body.newSpouseName || "").trim(),
    });
    if (!spouseId && newSpouseName) {
      const spBornCheck = validateYearField(
        body.newSpouseBorn,
        "Spouse birth year"
      );
      const createdSpouse: TreePerson = {
        id: makeId("p"),
        firstName: newSpouseParts.firstName,
        middleName: newSpouseParts.middleName,
        lastName: newSpouseParts.lastName,
        suffix: newSpouseParts.suffix,
        fullName: newSpouseName,
        nickname: String(body.newSpouseNickname || "").trim(),
        born: spBornCheck.ok ? spBornCheck.value : "",
        died: "",
        branch: targetPerson.branch,
        photoUrl: "",
      };
      people.push(createdSpouse);
      spouseId = createdSpouse.id;
    }

    const selectedChildIds: string[] = Array.isArray(body.childrenIds)
      ? body.childrenIds
          .map((x: unknown) => String(x || "").trim())
          .filter((id: string) => id && id !== targetPerson.id && id !== spouseId)
      : [];

    const newChildrenRaw: Array<{
      firstName?: string;
      middleName?: string;
      lastName?: string;
      suffix?: string;
      fullName?: string;
      nickname?: string;
      born?: string;
    }> = Array.isArray(body.newChildren) ? body.newChildren : [];

    for (const nc of newChildrenRaw) {
      const cParts = parseStructuredName({
        firstName: nc?.firstName,
        middleName: nc?.middleName,
        lastName: nc?.lastName,
        suffix: nc?.suffix,
        fullName: nc?.fullName,
      });
      const cName = composeFullName({
        ...cParts,
        fallbackFullName: String(nc?.fullName || "").trim(),
      });
      if (!cName) continue;
      const cBornCheck = validateYearField(nc?.born, "Child birth year");
      const childPerson: TreePerson = {
        id: makeId("p"),
        firstName: cParts.firstName,
        middleName: cParts.middleName,
        lastName: cParts.lastName,
        suffix: cParts.suffix,
        fullName: cName,
        nickname: String(nc?.nickname || "").trim(),
        born: cBornCheck.ok ? cBornCheck.value : "",
        died: "",
        branch: targetPerson.branch,
        photoUrl: "",
      };
      people.push(childPerson);
      selectedChildIds.push(childPerson.id);
    }

    if (spouseId || selectedChildIds.length > 0) {
      // Find existing union for targetPerson + spouseId (or single-parent union if no spouseId)
      let ownUnion = unions.find((u) => {
        if (spouseId) {
          return (
            (u.personAId === targetPerson.id && u.personBId === spouseId) ||
            (u.personAId === spouseId && u.personBId === targetPerson.id)
          );
        }
        return u.personAId === targetPerson.id && !u.personBId;
      });

      // ── the spouse arrived late: fold the single-parent union into the pair ──
      //
      // The common workflow, and the one that produces the phantom label:
      //
      //   1. A relative is added before their partner exists, so they land in a
      //      single-parent union holding their children.
      //   2. The partner is added afterwards and linked.
      //
      // Without this, step 2 creates a SECOND union between the same two people
      // while the children stay on the childless single-parent one — so the
      // profile shows "Single Parent Household" directly above the spouse's
      // name, and the tree draws the couple with no children.
      //
      // The original version of this block had two faults, and together they
      // explain "sometimes they appear as single parent":
      //
      //   · It looked only for a single-parent union belonging to the person
      //     being SAVED. When you add the partner second, the single-parent
      //     union belongs to the SPOUSE, so it was never found. That is the
      //     normal direction of this workflow, so it failed most of the time.
      //   · It only ran on this path at all, never when the relationship was
      //     edited afterwards.
      //
      // Search both directions: whichever of the two already has a
      // single-parent union, adopt the other as the missing partner.
      if (spouseId) {
        const singleOf = (u: { personAId: string; personBId: string }, pid: string) =>
          !u.personBId && u.personAId === pid;

        if (!ownUnion) {
          const singleUnion =
            unions.find((u) => singleOf(u, targetPerson.id)) ||
            unions.find((u) => singleOf(u, spouseId));
          if (singleUnion) {
            const alreadyA = singleUnion.personAId === targetPerson.id;
            singleUnion.personBId = alreadyA ? spouseId : targetPerson.id;
            singleUnion.marriedYear =
              singleUnion.marriedYear || mCheck.value || "";
            ownUnion = singleUnion;
          }
        } else {
          // The pair already exists. If a stray single-parent union for either
          // of them is still holding children, move them across and drop it —
          // otherwise the children are stranded on a union with one parent
          // while the marriage sits childless next to it.
          const stray = unions.find(
            (u) =>
              u.id !== ownUnion!.id &&
              (singleOf(u, targetPerson.id) || singleOf(u, spouseId))
          );
          if (stray) {
            for (const cid of stray.childrenIds) {
              if (!ownUnion.childrenIds.includes(cid)) {
                ownUnion.childrenIds.push(cid);
              }
            }
            unions.splice(unions.indexOf(stray), 1);
          }
        }
      }

      if (!ownUnion) {
        ownUnion = {
          id: makeId("u"),
          personAId: targetPerson.id,
          personBId: spouseId || "",
          marriedYear: mCheck.value,
          childrenIds: [],
        };
        unions.push(ownUnion);
      } else if (mCheck.value) {
        ownUnion.marriedYear = mCheck.value;
      }

      for (const cid of selectedChildIds) {
        // Detach child from other unions if re-parenting
        for (const u of unions) {
          if (u.id !== ownUnion.id) {
            u.childrenIds = u.childrenIds.filter((x) => x !== cid);
          }
        }
        if (!ownUnion.childrenIds.includes(cid)) {
          ownUnion.childrenIds.push(cid);
        }
      }
    }

    const propagatedTree = autoPropagateTreeBranches({
      rootUnionId: config.tree.rootUnionId,
      people,
      unions,
    });

    const updatedConfig = await updateSiteConfigSection({
      tree: propagatedTree,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/tree");
    revalidatePath("/family");
    revalidatePath("/register");
    revalidatePath("/edit/tree");

    const savedPerson =
      updatedConfig.tree.people.find((p) => p.id === targetPerson.id) ||
      targetPerson;

    return NextResponse.json({
      ok: true,
      person: savedPerson,
      tree: updatedConfig.tree,
      config: updatedConfig,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to save relative & connections.",
      },
      { status: 500 }
    );
  }
}
