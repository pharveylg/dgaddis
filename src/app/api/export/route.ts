import { NextRequest, NextResponse } from "next/server";
import { getSiteConfig, listRelatives } from "@/lib/db";
import {
  computeGenerationDepthMap,
  formatClanName,
  formatGenerationDepth,
  normalizeClanSlug,
  parseStructuredName,
  sortPeopleChronologically,
  TreePerson,
} from "@/lib/family";
import { clanSlugFromRequest } from "@/lib/clan-routing";
import { requireReadPasscode } from "@/lib/passcode";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsvRow(cols: unknown[]): string {
  return cols.map(csvCell).join(",");
}

export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const dataset = (req.nextUrl.searchParams.get("dataset") || "members")
      .trim()
      .toLowerCase();
    const format = (req.nextUrl.searchParams.get("format") || "csv")
      .trim()
      .toLowerCase();

    // Household contact details (and the full backup, which embeds them) are
    // for the family, not the public. The member/union CSVs mirror the public tree.
    if (dataset === "households" || format === "json") {
      const denied = await requireReadPasscode(req);
      if (denied) return denied;
    }

    const [config, relatives] = await Promise.all([
      getSiteConfig(activeSlug),
      listRelatives(activeSlug),
    ]);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const clanPrefix =
      activeSlug === "default"
        ? (config.family.surname || "clanroots")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
        : activeSlug;

    if (format === "json") {
      const payload = {
        exportedAt: new Date().toISOString(),
        clanSlug: activeSlug,
        clanName: formatClanName(config.clan?.name || config.family.surname),
        family: config.family,
        founders: config.founders,
        reunion: config.reunion,
        tree: config.tree,
        households: relatives,
        galleryCount: config.gallery.length,
      };
      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${clanPrefix}-full-backup-${dateStamp}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const peopleById = new Map<string, TreePerson>();
    for (const p of config.tree.people) {
      peopleById.set(p.id, p);
    }
    const depthMap = computeGenerationDepthMap(config.tree);

    // UTF-8 BOM (\uFEFF) ensures Microsoft Excel & Google Sheets open accented/Filipino names cleanly
    const BOM = "\uFEFF";

    if (dataset === "households") {
      const lines: string[] = [
        toCsvRow([
          "ID",
          "Household Name",
          "Primary Contact",
          "Email",
          "Phone",
          "City / Location",
          "Branch",
          "Lineage Connection",
          "Reunion Attendance",
          "Party Size",
          "Lodging Preference",
          "Dietary Notes",
          "Family Note / Message",
          "Registered At",
        ]),
      ];

      for (const r of relatives) {
        const branchName =
          config.branches[r.branch]?.name || r.branch;
        lines.push(
          toCsvRow([
            r.id,
            r.householdName,
            r.contactName,
            r.email,
            r.phone,
            r.city,
            branchName,
            r.connection,
            r.attendance,
            r.partySize,
            r.lodgingPreference,
            r.dietaryNotes,
            r.message,
            r.registeredAt,
          ])
        );
      }

      return new NextResponse(BOM + lines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${clanPrefix}-households-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (dataset === "unions") {
      const lines: string[] = [
        toCsvRow([
          "Union ID",
          "Is Root Union",
          "Partner A ID",
          "Partner A Name",
          "Partner B ID",
          "Partner B Name",
          "Married Year",
          "Children Count",
          "Children Names",
        ]),
      ];

      for (const u of config.tree.unions) {
        const pA = peopleById.get(u.personAId);
        const pB = u.personBId ? peopleById.get(u.personBId) : undefined;
        const childNames = sortPeopleChronologically(
          u.childrenIds
            .map((cid) => peopleById.get(cid))
            .filter((c): c is TreePerson => Boolean(c))
        )
          .map((c) => c.fullName)
          .join("; ");

        lines.push(
          toCsvRow([
            u.id,
            u.id === config.tree.rootUnionId ? "Yes" : "No",
            u.personAId,
            pA?.fullName || "",
            u.personBId || "",
            pB?.fullName || "",
            u.marriedYear || "",
            u.childrenIds.length,
            childNames,
          ])
        );
      }

      return new NextResponse(BOM + lines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${clanPrefix}-couples-unions-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Default dataset === "members" (All Family Tree Members sorted by Generation & Birth Year)
    const sortedMembers = sortPeopleChronologically(
      config.tree.people,
      depthMap
    );
    const lines: string[] = [
      toCsvRow([
        "Person ID",
        "Generation",
        "Branch",
        "First Name",
        "Middle Name",
        "Last Name",
        "Suffix",
        "Full Name",
        "Nickname",
        "Birth Year",
        "Death Year",
        "Parents",
        "Spouse / Partner(s)",
        "Marriage Year(s)",
        "Children",
        "City / Location",
        "Role / Occupation",
        "Social Handle",
        "Facebook",
        "Instagram",
        "LinkedIn",
        "Notes / Biography",
      ]),
    ];

    for (const p of sortedMembers) {
      const parts = parseStructuredName(p);
      const depth = depthMap.get(p.id);
      const genLabel =
        depth !== undefined ? formatGenerationDepth(depth, true) : "Unlinked";
      const branchLabel =
        p.branch === "root"
          ? "Root / Progenitors"
          : config.branches[p.branch]?.name || p.branch;

      const parentUnion = config.tree.unions.find((u) =>
        u.childrenIds.includes(p.id)
      );
      const parentNames: string[] = [];
      if (parentUnion) {
        const pA = peopleById.get(parentUnion.personAId);
        const pB = parentUnion.personBId
          ? peopleById.get(parentUnion.personBId)
          : undefined;
        if (pA) parentNames.push(pA.fullName);
        if (pB) parentNames.push(pB.fullName);
      }

      const ownUnions = config.tree.unions.filter(
        (u) => u.personAId === p.id || u.personBId === p.id
      );
      const spouseNames: string[] = [];
      const marriageYears: string[] = [];
      const childSet = new Map<string, TreePerson>();

      for (const u of ownUnions) {
        const spId = u.personAId === p.id ? u.personBId : u.personAId;
        const sp = spId ? peopleById.get(spId) : undefined;
        if (sp) spouseNames.push(sp.fullName);
        if (u.marriedYear) marriageYears.push(u.marriedYear);
        for (const cid of u.childrenIds) {
          const cp = peopleById.get(cid);
          if (cp) childSet.set(cp.id, cp);
        }
      }

      const sortedChildrenNames = sortPeopleChronologically(
        Array.from(childSet.values())
      )
        .map((c) => c.fullName)
        .join("; ");

      lines.push(
        toCsvRow([
          p.id,
          genLabel,
          branchLabel,
          parts.firstName,
          parts.middleName,
          parts.lastName,
          parts.suffix,
          p.fullName,
          p.nickname || "",
          p.born || "",
          p.died || "",
          parentNames.join(" & "),
          spouseNames.join("; "),
          marriageYears.join("; "),
          sortedChildrenNames,
          p.location || "",
          p.roleOrOccupation || "",
          p.socialHandle || "",
          p.socialLinks?.facebook || "",
          p.socialLinks?.instagram || "",
          p.socialLinks?.linkedin || "",
          p.notes || "",
        ])
      );
    }

    return new NextResponse(BOM + lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${clanPrefix}-tree-members-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to export clan data.",
      },
      { status: 500 }
    );
  }
}
