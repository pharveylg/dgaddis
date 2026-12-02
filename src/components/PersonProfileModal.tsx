"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BRANCH_PALETTES,
  BranchConfig,
  BranchSlug,
  composeFullName,
  computeGenerationDepthMap,
  CrossClanBridgeMatch,
  FamilyTreeConfig,
  formatClanName,
  formatGenerationDepth,
  formatPersonYears,
  GalleryPhoto,
  getDisplayNickname,
  isPersonDeceased,
  parseBirthYearNum,
  parseStructuredName,
  sortPeopleChronologically,
  SUFFIX_OPTIONS,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar, MourningRibbonSvg } from "./Avatar";
import { resizeImageFile } from "./PhotoPicker";
import { useClanHref } from "@/lib/use-clan-href";

interface PersonProfileModalProps {
  personId: string | null;
  tree: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  gallery?: GalleryPhoto[];
  crossClanMatches?: CrossClanBridgeMatch[];
  onClose: () => void;
  onSelectPerson: (id: string) => void;
  onTreeUpdated?: (nextTree: FamilyTreeConfig) => void;
  onEditConnections?: (personId: string) => void;
}

const EMPTY_GALLERY: GalleryPhoto[] = [];
const EMPTY_CROSS_CLAN_MATCHES: CrossClanBridgeMatch[] = [];

export function PersonProfileModal({
  personId,
  tree,
  branches,
  gallery,
  crossClanMatches,
  onClose,
  onSelectPerson,
  onTreeUpdated,
  onEditConnections,
}: PersonProfileModalProps) {
  const href = useClanHref();
  const safeGallery = gallery ?? EMPTY_GALLERY;
  const safeCrossClanMatches = crossClanMatches ?? EMPTY_CROSS_CLAN_MATCHES;
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [showGalleryPicker, setShowGalleryPicker] = useState(false);
  const [liveGallery, setLiveGallery] = useState<GalleryPhoto[]>(safeGallery);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Local editable form fields
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [suffix, setSuffix] = useState("");
  const [nickname, setNickname] = useState("");
  const [born, setBorn] = useState("");
  const [died, setDied] = useState("");
  const [roleOrOccupation, setRoleOrOccupation] = useState("");
  const [location, setLocation] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [facebook, setFacebook] = useState("");
  const [instagram, setInstagram] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [liveCrossClanMatches, setLiveCrossClanMatches] = useState<
    CrossClanBridgeMatch[]
  >(safeCrossClanMatches);

  // Quick "+ Add Child" inline drawer state inside Member Profile (split First / Middle / Last Name)
  const [addingChildTarget, setAddingChildTarget] = useState<string | null>(
    null
  ); // union.id or "__single__"
  const [newChildFirstName, setNewChildFirstName] = useState("");
  const [newChildMiddleName, setNewChildMiddleName] = useState("");
  const [newChildLastName, setNewChildLastName] = useState("");
  const [newChildSuffix, setNewChildSuffix] = useState("");
  const [newChildNickname, setNewChildNickname] = useState("");
  const [newChildBorn, setNewChildBorn] = useState("");
  const [addingChildBusy, setAddingChildBusy] = useState(false);

  // Passcode-protected Remove Member state
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [removePasscode, setRemovePasscode] = useState("");
  const [removingBusy, setRemovingBusy] = useState(false);

  useEffect(() => {
    setLiveCrossClanMatches(safeCrossClanMatches);
  }, [safeCrossClanMatches]);

  // Fetch cross-clan matches on open if none were passed directly
  useEffect(() => {
    if (!personId || safeCrossClanMatches.length > 0) return;
    fetch("/api/clans", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.crossClanMatches)) {
          setLiveCrossClanMatches(data.crossClanMatches);
        }
      })
      .catch(() => {});
  }, [personId, safeCrossClanMatches.length]);

  useEffect(() => {
    setLiveGallery(safeGallery);
  }, [safeGallery]);

  // Lazily fetch latest gallery if user opens gallery picker and prop was empty
  useEffect(() => {
    if (!showGalleryPicker) return;
    fetch("/api/gallery")
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.gallery)) {
          setLiveGallery(data.gallery);
        }
      })
      .catch(() => {});
  }, [showGalleryPicker]);

  const peopleById = useMemo(() => {
    const map = new Map<string, TreePerson>();
    for (const p of tree.people) {
      map.set(p.id, p);
    }
    return map;
  }, [tree.people]);

  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);

  const person = personId ? peopleById.get(personId) || null : null;

  const backdropPressedRef = useRef(false);

  // Populate local fields ONLY when switching to a different person ID!
  // (Prevents background router refreshes or tree prop updates from wiping in-progress edits or closing Edit mode.)
  useEffect(() => {
    setIsEditing(false);
    setShowGalleryPicker(false);
    setAddingChildTarget(null);
    setConfirmRemoveOpen(false);
    setRemovePasscode("");
    setFeedback(null);
    if (person) {
      const parts = parseStructuredName(person);
      setFirstName(parts.firstName);
      setMiddleName(parts.middleName);
      setLastName(parts.lastName);
      setSuffix(parts.suffix);
      setNewChildFirstName("");
      setNewChildMiddleName("");
      setNewChildLastName(parts.lastName || "");
      setNewChildSuffix("");
      setNewChildNickname("");
      setNewChildBorn("");
      setNickname(person.nickname || "");
      setBorn(person.born || "");
      setDied(person.died || "");
      setRoleOrOccupation(person.roleOrOccupation || "");
      setLocation(person.location || "");
      setSocialHandle(person.socialHandle || "");
      setFacebook(person.socialLinks?.facebook || "");
      setInstagram(person.socialLinks?.instagram || "");
      setLinkedin(person.socialLinks?.linkedin || "");
      setNotes(person.notes || "");
      setPhotoUrl(person.photoUrl || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId]);

  // Close on Escape (only if user isn't actively typing inside an input/textarea/select)
  useEffect(() => {
    if (!personId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        (e.target as HTMLElement).blur();
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [personId, onClose]);

  if (!personId || !person) return null;

  const genDepth = depthMap.get(person.id);
  const genBadgeFull =
    genDepth !== undefined
      ? formatGenerationDepth(genDepth, false)
      : "Awaiting Tree Connection (Not linked)";
  const genBadgeShort =
    genDepth !== undefined ? formatGenerationDepth(genDepth, true) : "Not linked";
  const palette = BRANCH_PALETTES[person.branch] || BRANCH_PALETTES.root;
  const branchLabel =
    genDepth === undefined
      ? "Lineage: Not linked"
      : person.branch === "root"
      ? "Root / Progenitor"
      : branches[person.branch]?.name || palette.label;

  const years = formatPersonYears(person.born, person.died);
  const deceased = isPersonDeceased(person);
  const displayNick = person.nickname?.trim() || getDisplayNickname(person);

  // Compute parents (unions where this person is in childrenIds)
  const parentUnions: TreeUnion[] = tree.unions.filter((u) =>
    u.childrenIds.includes(person.id)
  );
  const rawParents: TreePerson[] = [];
  for (const pu of parentUnions) {
    const pA = peopleById.get(pu.personAId);
    const pB = pu.personBId ? peopleById.get(pu.personBId) : undefined;
    if (pA && !rawParents.some((x) => x.id === pA.id)) rawParents.push(pA);
    if (pB && !rawParents.some((x) => x.id === pB.id)) rawParents.push(pB);
  }
  const parents = sortPeopleChronologically(rawParents);

  // Compute unions / spouses / children where this person is Person A or Person B (sorted chronologically)
  const ownUnions: TreeUnion[] = tree.unions
    .filter((u) => u.personAId === person.id || u.personBId === person.id)
    .sort(
      (ua, ub) =>
        parseBirthYearNum(ua.marriedYear) - parseBirthYearNum(ub.marriedYear)
    );

  async function savePatch(patch: Record<string, unknown>, successMsg: string) {
    if (!person) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tree/person", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: person.id,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Could not save profile changes.",
        });
        return;
      }
      if (data.tree && onTreeUpdated) {
        onTreeUpdated(data.tree);
      }
      router.refresh();
      setFeedback({ type: "success", text: successMsg });
      setIsEditing(false);
      setShowGalleryPicker(false);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error while saving.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickPhotoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const dataUrl = await resizeImageFile(file, "avatar");
      setPhotoUrl(dataUrl);
      await savePatch(
        { photoUrl: dataUrl },
        "Portrait uploaded and saved to family tree."
      );
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to process image.",
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSelectGalleryAvatar(item: GalleryPhoto) {
    setPhotoUrl(item.imageUrl);
    await savePatch(
      { photoUrl: item.imageUrl },
      `Avatar updated from Family Gallery ("${item.title}").`
    );
  }

  async function handleSaveInlineForm(e: React.FormEvent) {
    e.preventDefault();
    await savePatch(
      {
        firstName,
        middleName,
        lastName,
        suffix,
        fullName: composeFullName({ firstName, middleName, lastName, suffix }),
        nickname,
        born,
        died,
        photoUrl,
        roleOrOccupation,
        location,
        socialHandle,
        socialLinks: {
          facebook,
          instagram,
          linkedin,
        },
        notes,
      },
      "Profile updated across the family tree."
    );
  }

  function openAddChildDrawer(target: string) {
    const pParts = person
      ? parseStructuredName(person)
      : { firstName: "", middleName: "", lastName: "", suffix: "" };
    setAddingChildTarget((prev) => (prev === target ? null : target));
    setNewChildFirstName("");
    setNewChildMiddleName("");
    setNewChildLastName(pParts.lastName || "");
    setNewChildSuffix("");
    setNewChildNickname("");
    setNewChildBorn("");
    setFeedback(null);
  }

  async function handleQuickAddChild(e: React.FormEvent, target: string) {
    e.preventDefault();
    if (!person) return;
    const childFull = composeFullName({
      firstName: newChildFirstName,
      middleName: newChildMiddleName,
      lastName: newChildLastName,
      suffix: newChildSuffix,
    });
    if (!childFull) {
      setFeedback({
        type: "error",
        text: "Please enter at least a first and last name for the child.",
      });
      return;
    }

    setAddingChildBusy(true);
    setFeedback(null);
    try {
      const payload =
        target === "__single__"
          ? {
              firstName: newChildFirstName.trim(),
              middleName: newChildMiddleName.trim(),
              lastName: newChildLastName.trim(),
              suffix: newChildSuffix.trim(),
              fullName: childFull,
              nickname: newChildNickname.trim(),
              born: newChildBorn.trim(),
              parentMode: "single_or_pair" as const,
              parentPersonAId: person.id,
              parentPersonBId: "",
            }
          : {
              firstName: newChildFirstName.trim(),
              middleName: newChildMiddleName.trim(),
              lastName: newChildLastName.trim(),
              suffix: newChildSuffix.trim(),
              fullName: childFull,
              nickname: newChildNickname.trim(),
              born: newChildBorn.trim(),
              parentMode: "union" as const,
              parentUnionId: target,
            };

      const res = await fetch("/api/tree/member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Could not add child.",
        });
        return;
      }

      if (onTreeUpdated && data.tree) {
        onTreeUpdated(data.tree);
      }
      setAddingChildTarget(null);
      setNewChildFirstName("");
      setNewChildMiddleName("");
      setNewChildNickname("");
      setNewChildBorn("");
      setFeedback({
        type: "success",
        text: `${childFull} added as a child of ${person.fullName}.`,
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setAddingChildBusy(false);
    }
  }

  async function handleRemoveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;
    if (!removePasscode.trim()) {
      setFeedback({
        type: "error",
        text: "Please enter the clan passcode to remove this member.",
      });
      return;
    }

    setRemovingBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tree/person", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: person.id,
          passcode: removePasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Could not remove member.",
        });
        return;
      }
      if (onTreeUpdated && data.tree) {
        onTreeUpdated(data.tree);
      }
      setConfirmRemoveOpen(false);
      setRemovePasscode("");
      router.refresh();
      onClose();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setRemovingBusy(false);
    }
  }

  function formatSocialHref(raw: string, prefix: string): string {
    const val = raw.trim();
    if (!val) return "#";
    if (val.startsWith("http://") || val.startsWith("https://")) return val;
    if (val.startsWith("@")) return `${prefix}${val.slice(1)}`;
    if (val.includes(".com/")) return `https://${val}`;
    return `${prefix}${val}`;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onPointerDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Never auto-dismiss while the user is actively editing form fields;
        // and when browsing, only close if BOTH pointerdown and click landed directly on the backdrop.
        if (
          isEditing ||
          saving ||
          uploadingPhoto ||
          Boolean(addingChildTarget) ||
          addingChildBusy ||
          confirmRemoveOpen ||
          removingBusy
        ) {
          backdropPressedRef.current = false;
          return;
        }
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPressedRef.current = false;
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={person.fullName}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-background border border-surface-variant shadow-2xl flex flex-col"
      >
        {/* Top Banner & Action Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-surface-variant/80 bg-surface/95 backdrop-blur-md px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-on-primary">
              <span aria-hidden="true" className="material-symbols-outlined text-[13px]">
                account_tree
              </span>
              {genBadgeShort}
            </span>
            <span
              className={`truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold ${palette.badgeBg} ${palette.badgeText}`}
            >
              {branchLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Primary Edit Pencil Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsEditing((prev) => !prev);
                setFeedback(null);
              }}
              title="Edit nickname, profile, social handles, photo & notes"
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition shadow-xs ${
                isEditing
                  ? "bg-secondary text-on-secondary"
                  : "bg-parchment-surface border border-branch-connector text-primary hover:bg-secondary-fixed/60"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                edit
              </span>
              {isEditing ? "Editing Profile" : "Edit"}
            </button>

            {/* Smart Connection Linker OR Full Tree Editor Deep-Link */}
            {onEditConnections ? (
              <button
                type="button"
                onClick={() => onEditConnections(person.id)}
                title="Link or update parents, spouse & children"
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-primary hover:bg-secondary-fixed/50 transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  hub
                </span>
                <span className="hidden sm:inline">Link Family</span>
              </button>
            ) : (
              <Link
                href={href(`/edit/tree?person=${encodeURIComponent(person.id)}`)}
                title="Open in Full Tree & Relationships Editor"
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary hover:bg-surface-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  conversion_path
                </span>
                <span className="hidden sm:inline">Tree Relations</span>
              </Link>
            )}

            <button
              type="button"
              aria-label="Close profile"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[19px]">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                feedback.type === "success"
                  ? "bg-primary-fixed/60 border-primary/20 text-on-primary-fixed"
                  : "bg-error-container border-error/30 text-on-error-container"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                {feedback.type === "success" ? "check_circle" : "error"}
              </span>
              <span>{feedback.text}</span>
            </div>
          )}

          {/* In Memoriam Tribute Banner (Shown when member is deceased) */}
          {deceased && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#1b1817] via-[#2b241f] to-[#1b1817] px-4 py-3 text-[#f9eed8] shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-[#D4AF37]/80 text-[#ffddae]">
                  <MourningRibbonSvg className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                    In Loving Memory · In Memoriam
                  </p>
                  <p className="text-xs italic text-[#e5d5b7] truncate">
                    Forever cherished in our family’s roots and history ({years.text}).
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-block shrink-0 rounded-full border border-[#D4AF37]/40 bg-white/5 px-2.5 py-0.5 font-serif text-[11px] italic text-[#ffddae]">
                Rest in Peace
              </span>
            </div>
          )}

          {/* Profile Hero Header + Direct Device Upload OR Pull from Gallery */}
          <div
            className={`flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl p-4 border ${
              deceased
                ? "bg-gradient-to-br from-[#f6f0e4] via-[#efe7d6] to-[#e9dec9] border-[#7a624b]/50 shadow-xs"
                : "bg-parchment-surface border-branch-connector/60"
            }`}
          >
            <div className="flex flex-col items-center gap-2 self-start sm:self-center shrink-0">
              <div className="relative">
                <Avatar
                  name={person.fullName}
                  photoUrl={photoUrl || person.photoUrl}
                  branch={person.branch}
                  size="xl"
                  deceased={deceased}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleQuickPhotoFile}
                />
                <button
                  type="button"
                  disabled={uploadingPhoto || saving}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload photo from device"
                  className="absolute -bottom-1 -right-1 inline-flex items-center gap-1 rounded-full bg-primary text-on-primary px-2 py-1 text-[10px] font-bold shadow-md hover:bg-primary-container transition"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[13px] text-bronze-burnished">
                    add_a_photo
                  </span>
                  {uploadingPhoto ? "…" : "Upload"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowGalleryPicker((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-branch-connector bg-surface-container-lowest px-2.5 py-0.5 text-[10px] font-bold text-primary hover:bg-secondary-fixed/50 transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[12px] text-secondary">
                  photo_library
                </span>
                {showGalleryPicker ? "Hide Gallery" : "Pull from Gallery"}
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                  {genBadgeFull}
                </p>
                {displayNick && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary-fixed/70 px-2.5 py-0.5 text-[11px] font-bold text-on-secondary-fixed-variant">
                    “{displayNick}”
                  </span>
                )}
              </div>

              <h2 className="font-headline-md sm:text-headline-lg text-primary leading-tight mt-0.5">
                {person.fullName}
              </h2>

              {person.middleName && (
                <p className="text-[11px] font-semibold text-secondary mt-0.5">
                  Middle / Maiden Name: <span className="text-primary">{person.middleName}</span>
                </p>
              )}

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-bark-muted">
                <span
                  className={
                    years.isMuted ? "italic text-secondary font-semibold" : ""
                  }
                >
                  {years.text}
                </span>
                {person.roleOrOccupation && (
                  <>
                    <span>•</span>
                    <span className="font-medium text-on-surface">
                      {person.roleOrOccupation}
                    </span>
                  </>
                )}
                {person.location && (
                  <span className="inline-flex items-center gap-0.5 text-bark-muted">
                    <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-secondary">
                      location_on
                    </span>
                    {person.location}
                  </span>
                )}
              </div>

              {/* Social Media Handle Chips */}
              {(person.socialHandle ||
                person.socialLinks?.facebook ||
                person.socialLinks?.instagram ||
                person.socialLinks?.linkedin) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {person.socialHandle && (
                    <a
                      href={formatSocialHref(
                        person.socialHandle,
                        "https://instagram.com/"
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest border border-outline-variant/80 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-secondary-fixed/40 transition"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[13px] text-secondary">
                        alternate_email
                      </span>
                      {person.socialHandle.replace(/^@/, "")}
                    </a>
                  )}
                  {person.socialLinks?.facebook && (
                    <a
                      href={formatSocialHref(
                        person.socialLinks.facebook,
                        "https://facebook.com/"
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest border border-outline-variant/80 px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant hover:text-primary transition"
                    >
                      Facebook ↗
                    </a>
                  )}
                  {person.socialLinks?.instagram && (
                    <a
                      href={formatSocialHref(
                        person.socialLinks.instagram,
                        "https://instagram.com/"
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest border border-outline-variant/80 px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant hover:text-primary transition"
                    >
                      Instagram ↗
                    </a>
                  )}
                  {person.socialLinks?.linkedin && (
                    <a
                      href={formatSocialHref(
                        person.socialLinks.linkedin,
                        "https://linkedin.com/in/"
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest border border-outline-variant/80 px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant hover:text-primary transition"
                    >
                      LinkedIn ↗
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Inline Gallery Avatar Picker Drawer */}
          {showGalleryPicker && (
            <div className="rounded-2xl border border-secondary-container bg-surface-container-lowest p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-label-md text-xs font-bold uppercase tracking-wider text-primary">
                    Pull Avatar from Family Photo Gallery
                  </p>
                  <p className="text-[11px] text-bark-muted">
                    Tap any photo below to set it as {displayNick}&apos;s profile
                    avatar, or upload new archive photos in the Gallery.
                  </p>
                </div>
                <Link
                  href={href("/gallery")}
                  className="shrink-0 rounded-full bg-parchment-canvas border border-branch-connector px-3 py-1 text-[11px] font-bold text-primary hover:bg-secondary-fixed/40"
                >
                  Open Full Gallery →
                </Link>
              </div>

              {liveGallery.length === 0 ? (
                <p className="text-xs italic text-bark-muted">
                  No gallery photos uploaded yet. Visit the Family Gallery to add
                  portraits and archive photos.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-52 overflow-y-auto pr-1">
                  {liveGallery.map((g) => {
                    const active = (photoUrl || person.photoUrl) === g.imageUrl;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={saving}
                        onClick={() => handleSelectGalleryAvatar(g)}
                        className={`group relative overflow-hidden rounded-xl border text-left transition ${
                          active
                            ? "border-secondary ring-2 ring-secondary"
                            : "border-outline-variant hover:border-primary"
                        }`}
                      >
                        <div className="aspect-square w-full bg-surface-container overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={g.imageUrl}
                            alt={g.title}
                            className="h-full w-full object-cover group-hover:scale-105 transition"
                          />
                        </div>
                        <div className="p-1.5 bg-white">
                          <p className="truncate text-[10px] font-bold text-primary">
                            {g.title}
                          </p>
                          {g.yearTaken && (
                            <p className="text-[9px] text-bark-muted">
                              {g.yearTaken}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Inline Edit Mode (Opened via Edit Pencil) */}
          {isEditing ? (
            <form
              onSubmit={handleSaveInlineForm}
              className="rounded-2xl border border-secondary-container bg-parchment-canvas p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-branch-connector/60 pb-2.5">
                <span className="font-label-md text-label-md uppercase tracking-wider text-secondary">
                  Editing {person.fullName}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                      photo_library
                    </span>
                    Choose from Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                      photo_camera
                    </span>
                    Upload device photo
                  </button>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Middle / Maiden Name
                  </label>
                  <input
                    type="text"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    placeholder="e.g. Reyes (links clans)"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    className="block text-[11px] font-bold uppercase text-bark-muted mb-1"
                    title="Optional — e.g. Jr., Sr., III, IV, MD"
                  >
                    Suffix (Optional)
                  </label>
                  <input
                    type="text"
                    list="profile-suffix-options"
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    placeholder="e.g. Jr., Sr., III"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                  <datalist id="profile-suffix-options">
                    {SUFFIX_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-[10px] text-bark-muted leading-snug">
                    Appears after the last name everywhere this member is shown.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Nickname (Shown on Family Map)
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g. Lolo Celo, Tito Tony, Bia"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Birth Year (2–4 digits)
                  </label>
                  <input
                    type="text"
                    value={born}
                    onChange={(e) => setBorn(e.target.value)}
                    placeholder="e.g. 1952"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-[11px] font-bold uppercase text-bark-muted">
                      Status / Passing Year
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDied((prev) => (prev.trim() ? "" : "Passed"))
                      }
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                        died.trim()
                          ? "bg-[#1b1817] text-[#ffddae] ring-1 ring-[#D4AF37]/70"
                          : "bg-surface-container text-bark-muted hover:text-primary"
                      }`}
                    >
                      {died.trim() ? "✝ In Memoriam (Tap for Living)" : "Mark Deceased"}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={died}
                    onChange={(e) => setDied(e.target.value)}
                    placeholder="Blank if living, year (e.g. 2018), or Passed"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Role / Occupation
                  </label>
                  <input
                    type="text"
                    value={roleOrOccupation}
                    onChange={(e) => setRoleOrOccupation(e.target.value)}
                    placeholder="e.g. Civil Engineer · Branch Elder"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    City / Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Quezon City / Bulacan"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Primary Social Handle
                  </label>
                  <input
                    type="text"
                    value={socialHandle}
                    onChange={(e) => setSocialHandle(e.target.value)}
                    placeholder="@handle"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Photo URL (optional)
                  </label>
                  <input
                    type="text"
                    value={photoUrl.startsWith("data:") ? "" : photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder={
                      photoUrl.startsWith("data:")
                        ? "Device photo uploaded"
                        : "https://... or /images/..."
                    }
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Facebook URL / Username
                  </label>
                  <input
                    type="text"
                    value={facebook}
                    onChange={(e) => setFacebook(e.target.value)}
                    placeholder="facebook.com/..."
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Instagram / LinkedIn
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      placeholder="IG @..."
                      className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-xs focus:border-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={linkedin}
                      onChange={(e) => setLinkedin(e.target.value)}
                      placeholder="linkedin.com/in/..."
                      className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Family Notes / Biography / Oral History
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record memories, milestones, maiden name details, or oral history notes…"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="text-xs font-semibold text-error hover:underline"
                  >
                    Remove photo
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-full border border-outline-variant bg-white px-4 py-1.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-1.5 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-60"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                      save
                    </span>
                    {saving ? "Saving…" : "Save Profile"}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* Read-Mode Family Notes & Quick Prompts */
            <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary flex items-center gap-1">
                  <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                    auto_stories
                  </span>
                  Family Notes &amp; Story
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-secondary">
                    edit
                  </span>
                  {person.notes
                    ? "Edit nickname / note"
                    : "+ Add nickname, note or handle"}
                </button>
              </div>
              {person.notes ? (
                <p className="font-body-md text-body-md text-on-surface leading-relaxed">
                  {person.notes}
                </p>
              ) : (
                <p className="font-body-sm text-body-sm italic text-bark-muted">
                  No personal note or social handle added yet. Click the{" "}
                  <strong>Edit</strong> pencil above to customize nickname, oral
                  history notes, city, or social media handles.
                </p>
              )}
            </div>
          )}

          {/* Cross-Clan Bridge Connections for this Member */}
          {(() => {
            const personClanBridges = liveCrossClanMatches.filter(
              (m) => m.localPersonId === person.id
            );
            if (personClanBridges.length === 0) return null;
            return (
              <div className="rounded-2xl border border-secondary/60 bg-secondary-fixed/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-label-md text-label-md uppercase tracking-wider text-on-secondary-fixed-variant">
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                      diversity_2
                    </span>
                    Connected Clan{personClanBridges.length > 1 ? "s" : ""} Found
                  </span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-primary">
                    Cross-Clan Link
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {personClanBridges.map((bridge) => (
                    <a
                      key={`${bridge.remoteClanSlug}:${bridge.matchType}`}
                      href={href(`/c/${encodeURIComponent(bridge.remoteClanSlug)}/tree`)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-secondary-container bg-white p-3 text-left shadow-xs hover:border-primary hover:bg-parchment-subtle transition"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-primary">
                          {formatClanName(bridge.remoteClanName, { article: true })}
                        </p>
                        <p className="text-[11px] text-bark-muted leading-snug mt-0.5">
                          {bridge.confidenceLabel} · {bridge.remoteFullName}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-0.5 shrink-0 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-on-primary">
                        Visit
                        <span aria-hidden="true" className="material-symbols-outlined text-[13px]">
                          arrow_outward
                        </span>
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Family Connections: Parents, Spouse(s)/Partner(s), and Children */}
          <div className="space-y-4">
            {/* Parents */}
            {parents.length > 0 ? (
              <div>
                <h3 className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted mb-2">
                  Parents ({formatGenerationDepth((genDepth ?? 1) - 1, true)})
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {parents.map((parent) => {
                    const pYears = formatPersonYears(parent.born, parent.died);
                    const pNick = getDisplayNickname(parent);
                    return (
                      <button
                        key={parent.id}
                        type="button"
                        onClick={() => onSelectPerson(parent.id)}
                        className="flex items-center gap-3 rounded-xl border border-surface-variant bg-surface-container-lowest p-3 text-left hover:border-secondary hover:bg-parchment-subtle transition"
                      >
                        <Avatar
                          name={parent.fullName}
                          photoUrl={parent.photoUrl}
                          branch={parent.branch}
                          size="sm"
                          deceased={isPersonDeceased(parent)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-title-md text-sm font-bold text-primary">
                            {parent.fullName}
                          </p>
                          <p className="text-[11px] text-bark-muted">
                            “{pNick}” · {pYears.text}
                          </p>
                        </div>
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-bark-muted">
                          chevron_right
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : genDepth !== 0 ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-surface-variant bg-surface-container-lowest/60 px-3.5 py-2.5">
                <span className="text-xs text-bark-muted">
                  <strong>Parents:</strong> Not linked
                </span>
                {onEditConnections && (
                  <button
                    type="button"
                    onClick={() => onEditConnections(person.id)}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    + Link parents
                  </button>
                )}
              </div>
            ) : null}

            {/* Spouse / Partner & Children per Union */}
            {ownUnions.length > 0 ? (
              ownUnions.map((union) => {
                const partnerId =
                  union.personAId === person.id
                    ? union.personBId
                    : union.personAId;
                const partner = partnerId
                  ? peopleById.get(partnerId)
                  : undefined;
                const children = sortPeopleChronologically(
                  union.childrenIds
                    .map((cid) => peopleById.get(cid))
                    .filter((c): c is TreePerson => Boolean(c))
                );

                return (
                  <div
                    key={union.id}
                    className="rounded-2xl border border-branch-connector/70 bg-parchment-canvas p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                        {partner
                          ? union.marriedYear
                            ? `Spouse · Married ${union.marriedYear}`
                            : "Partner"
                          // Show the connection as it is: the names of who is
                          // in it. No household category and no verdict — a
                          // union with children and one recorded parent is
                          // simply that person's children, and whether a second
                          // parent exists elsewhere in the tree is not
                          // something this card is entitled to guess at.
                          : union.childrenIds.length > 0
                            ? "Children"
                            : "No partner recorded"}
                      </span>
                      <Link
                        href={href(`/edit/tree?union=${encodeURIComponent(
                          union.id
                        )}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[13px] text-secondary">
                          edit
                        </span>
                        Edit couple / children
                      </Link>
                    </div>

                    {!partner && (
                      <p className="text-xs text-on-surface-variant">
                        Recorded with {person.fullName} only.
                      </p>
                    )}

                    {partner && (
                      <button
                        type="button"
                        onClick={() => onSelectPerson(partner.id)}
                        className="w-full flex items-center gap-3 rounded-xl border border-surface-variant bg-surface-container-lowest p-3 text-left hover:border-secondary transition"
                      >
                        <Avatar
                          name={partner.fullName}
                          photoUrl={partner.photoUrl}
                          branch={partner.branch}
                          size="md"
                          deceased={isPersonDeceased(partner)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="truncate font-title-md text-sm font-bold text-primary">
                              {partner.fullName}
                            </p>
                            <span className="text-[11px] font-semibold text-secondary">
                              “{getDisplayNickname(partner)}”
                            </span>
                            {union.marriedYear ? (
                              <span className="rounded-full bg-secondary-fixed px-2 py-0.2 text-[10px] font-bold text-on-secondary-fixed-variant">
                                m. {union.marriedYear}
                              </span>
                            ) : (
                              <span className="rounded-full border border-dashed border-branch-connector px-2 py-0.2 font-serif italic text-[10px] text-bark-muted">
                                partner
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-bark-muted">
                            {
                              formatPersonYears(partner.born, partner.died)
                                .text
                            }
                            {partner.roleOrOccupation
                              ? ` · ${partner.roleOrOccupation}`
                              : ""}
                          </p>
                        </div>
                        <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-bark-muted">
                          chevron_right
                        </span>
                      </button>
                    )}

                    {/* Children List + Quick Add Child (First / Middle / Last Name) */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted">
                          Children ({children.length}) ·{" "}
                          {formatGenerationDepth((genDepth ?? 0) + 1, true)}
                        </p>
                        <button
                          type="button"
                          onClick={() => openAddChildDrawer(union.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-white px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-surface-container transition"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-secondary">
                            person_add
                          </span>
                          {addingChildTarget === union.id ? "Cancel" : "+ Add Child"}
                        </button>
                      </div>

                      {addingChildTarget === union.id && (
                        <form
                          onSubmit={(e) => handleQuickAddChild(e, union.id)}
                          className="rounded-xl border border-secondary-container bg-white p-3 space-y-2.5 shadow-xs"
                        >
                          <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                            Add Child to{" "}
                            {partner
                              ? `${person.fullName} & ${partner.fullName}`
                              : person.fullName}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                First Name *
                              </label>
                              <input
                                type="text"
                                required
                                autoFocus
                                value={newChildFirstName}
                                onChange={(e) =>
                                  setNewChildFirstName(e.target.value)
                                }
                                placeholder="e.g. Marco"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                Middle Name
                              </label>
                              <input
                                type="text"
                                value={newChildMiddleName}
                                onChange={(e) =>
                                  setNewChildMiddleName(e.target.value)
                                }
                                placeholder="e.g. Morales"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                Last Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={newChildLastName}
                                onChange={(e) =>
                                  setNewChildLastName(e.target.value)
                                }
                                placeholder="e.g. Santos"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                Suffix (opt.)
                              </label>
                              <input
                                type="text"
                                list="child-suffix-options-a"
                                value={newChildSuffix}
                                onChange={(e) =>
                                  setNewChildSuffix(e.target.value)
                                }
                                placeholder="e.g. Jr., III"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                              <datalist id="child-suffix-options-a">
                                {SUFFIX_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} />
                                ))}
                              </datalist>
                            </div>
                          </div>
                          <div className="grid gap-2 grid-cols-2">
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                Nickname (opt.)
                              </label>
                              <input
                                type="text"
                                value={newChildNickname}
                                onChange={(e) =>
                                  setNewChildNickname(e.target.value)
                                }
                                placeholder="e.g. Mac"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                                Birth Year (opt.)
                              </label>
                              <input
                                type="text"
                                value={newChildBorn}
                                onChange={(e) =>
                                  setNewChildBorn(e.target.value)
                                }
                                placeholder="e.g. 1995"
                                className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setAddingChildTarget(null)}
                              className="rounded-full border border-outline-variant px-3 py-1 text-xs font-semibold text-on-surface"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={addingChildBusy}
                              className="rounded-full bg-primary px-4 py-1 text-xs font-bold text-on-primary disabled:opacity-50"
                            >
                              {addingChildBusy ? "Adding…" : "Save Child"}
                            </button>
                          </div>
                        </form>
                      )}

                      {children.length === 0 ? (
                        <p className="text-xs italic text-bark-muted">
                          No children recorded under this union yet.
                        </p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {children.map((child) => {
                            const cYears = formatPersonYears(
                              child.born,
                              child.died
                            );
                            return (
                              <button
                                key={child.id}
                                type="button"
                                onClick={() => onSelectPerson(child.id)}
                                className="flex items-center gap-2.5 rounded-xl border border-surface-variant bg-surface-container-lowest p-2.5 text-left hover:border-secondary transition"
                              >
                                <Avatar
                                  name={child.fullName}
                                  photoUrl={child.photoUrl}
                                  branch={child.branch}
                                  size="sm"
                                  deceased={isPersonDeceased(child)}
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-title-md text-xs font-bold text-primary">
                                    {child.fullName}
                                  </p>
                                  <p
                                    className={`text-[11px] ${
                                      cYears.isMuted
                                        ? "italic text-secondary font-semibold"
                                        : "text-bark-muted"
                                    }`}
                                  >
                                    “{getDisplayNickname(child)}” · {cYears.text}
                                  </p>
                                </div>
                                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-bark-muted">
                                  chevron_right
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-branch-connector bg-parchment-canvas/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <p className="text-xs text-bark-muted">
                    No spouse/partner or children linked to {person.fullName} yet.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAddChildDrawer("__single__")}
                      className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary shadow-xs hover:bg-primary-container transition"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                        person_add
                      </span>
                      {addingChildTarget === "__single__" ? "Cancel" : "+ Add Child"}
                    </button>
                    {onEditConnections ? (
                      <button
                        type="button"
                        onClick={() => onEditConnections(person.id)}
                        className="shrink-0 rounded-full bg-surface-container-lowest border border-outline-variant px-3 py-1 text-xs font-semibold text-primary hover:bg-surface-container"
                      >
                        + Link parents / spouse / child
                      </button>
                    ) : (
                      <Link
                        href={href(`/edit/tree?person=${encodeURIComponent(person.id)}`)}
                        className="shrink-0 rounded-full bg-surface-container-lowest border border-outline-variant px-3 py-1 text-xs font-semibold text-primary hover:bg-surface-container"
                      >
                        + Link spouse / child
                      </Link>
                    )}
                  </div>
                </div>

                {addingChildTarget === "__single__" && (
                  <form
                    onSubmit={(e) => handleQuickAddChild(e, "__single__")}
                    className="rounded-xl border border-secondary-container bg-white p-3 space-y-2.5 shadow-xs"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                      Add Child to {person.fullName}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          First Name *
                        </label>
                        <input
                          type="text"
                          required
                          autoFocus
                          value={newChildFirstName}
                          onChange={(e) => setNewChildFirstName(e.target.value)}
                          placeholder="e.g. Marco"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          Middle Name
                        </label>
                        <input
                          type="text"
                          value={newChildMiddleName}
                          onChange={(e) =>
                            setNewChildMiddleName(e.target.value)
                          }
                          placeholder="e.g. Morales"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          Last Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={newChildLastName}
                          onChange={(e) => setNewChildLastName(e.target.value)}
                          placeholder="e.g. Santos"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          Suffix (opt.)
                        </label>
                        <input
                          type="text"
                          list="child-suffix-options-b"
                          value={newChildSuffix}
                          onChange={(e) => setNewChildSuffix(e.target.value)}
                          placeholder="e.g. Jr., III"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                        <datalist id="child-suffix-options-b">
                          {SUFFIX_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                    <div className="grid gap-2 grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          Nickname (opt.)
                        </label>
                        <input
                          type="text"
                          value={newChildNickname}
                          onChange={(e) => setNewChildNickname(e.target.value)}
                          placeholder="e.g. Mac"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                          Birth Year (opt.)
                        </label>
                        <input
                          type="text"
                          value={newChildBorn}
                          onChange={(e) => setNewChildBorn(e.target.value)}
                          placeholder="e.g. 1995"
                          className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setAddingChildTarget(null)}
                        className="rounded-full border border-outline-variant px-3 py-1 text-xs font-semibold text-on-surface"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={addingChildBusy}
                        className="rounded-full bg-primary px-4 py-1 text-xs font-bold text-on-primary disabled:opacity-50"
                      >
                        {addingChildBusy ? "Adding…" : "Save Child"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Passcode-Protected Remove Member Option */}
            <div className="pt-3 border-t border-surface-variant">
              {!confirmRemoveOpen ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-bark-muted">
                    Added by mistake or duplicate entry?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRemoveOpen(true);
                      setRemovePasscode("");
                      setFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-error/40 bg-error-container/50 px-3 py-1 text-xs font-bold text-error hover:bg-error-container transition"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                      person_remove
                    </span>
                    Remove Member
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleRemoveMember}
                  className="rounded-2xl border border-error/40 bg-error-container/80 p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-bold text-on-error-container flex items-center gap-1.5">
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                      lock
                    </span>
                    Enter the clan passcode to permanently remove{" "}
                    <span className="underline">{person.fullName}</span> from
                    the tree:
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="password"
                      required
                      autoFocus
                      value={removePasscode}
                      onChange={(e) => setRemovePasscode(e.target.value)}
                      placeholder="Enter clan passcode…"
                      className="flex-1 rounded-xl border border-error/40 bg-white px-3 py-1.5 text-xs text-on-surface focus:border-error focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={removingBusy || !removePasscode.trim()}
                        className="rounded-full bg-error px-4 py-1.5 text-xs font-bold text-on-error disabled:opacity-50"
                      >
                        {removingBusy ? "Removing…" : "Confirm Remove"}
                      </button>
                      <button
                        type="button"
                        disabled={removingBusy}
                        onClick={() => {
                          setConfirmRemoveOpen(false);
                          setRemovePasscode("");
                        }}
                        className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-on-surface"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
