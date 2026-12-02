"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  composeFullName,
  computeGenerationDepthMap,
  FamilyTreeConfig,
  formatGenerationDepth,
  formatPersonYears,
  formatUnionLabel,
  GalleryPhoto,
  getDisplayNickname,
  parseStructuredName,
  sortPeopleChronologically,
  SUFFIX_OPTIONS,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar } from "./Avatar";
import { resizeImageFile } from "./PhotoPicker";
import { SearchSelect, type SearchOption } from "./SearchSelect";
import { matchPeople } from "@/lib/person-match";

interface SmartRelativeModalProps {
  open: boolean;
  onClose: () => void;
  tree: FamilyTreeConfig;
  gallery?: GalleryPhoto[];
  /** Optional existing person ID to pre-load (e.g. when linking someone from the Unlinked tray or editing connections) */
  initialPersonId?: string | null;
  /** Optional pre-selected parent union ID (e.g. `u-root` when clicking "+ Add 1st Gen Child") */
  defaultParentUnionId?: string | null;
  onSaved?: (nextTree: FamilyTreeConfig, savedPerson: TreePerson) => void;
}

export function SmartRelativeModal({
  open,
  onClose,
  tree,
  gallery = [],
  initialPersonId = null,
  defaultParentUnionId = null,
  onSaved,
}: SmartRelativeModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedExistingId, setSelectedExistingId] = useState<string>("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [suffix, setSuffix] = useState("");
  const [nickname, setNickname] = useState("");
  const [born, setBorn] = useState("");
  const [died, setDied] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [roleOrOccupation, setRoleOrOccupation] = useState("");
  const [location, setLocation] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [notes, setNotes] = useState("");

  const fullName = useMemo(
    () => composeFullName({ firstName, middleName, lastName, suffix }),
    [firstName, middleName, lastName, suffix]
  );

  // Parents state:
  // - "none" -> Not linked yet (lands in Unlinked tray)
  // - "union:<id>" -> Existing couple/household union (e.g. Root Progenitors!)
  // - "person_pair" -> Pick 1 or 2 individual existing people as parents
  const [parentSelector, setParentSelector] = useState<string>("none");
  const [parentPersonAId, setParentPersonAId] = useState<string>("");
  const [parentPersonBId, setParentPersonBId] = useState<string>("");

  // Spouse / Partner state:
  // - "" -> Not linked / single
  // - "<personId>" -> Existing relative on tree
  // - "__new__" -> Type a new spouse right here
  const [spouseSelector, setSpouseSelector] = useState<string>("");
  const [newSpouseFirstName, setNewSpouseFirstName] = useState("");
  const [newSpouseMiddleName, setNewSpouseMiddleName] = useState("");
  const [newSpouseLastName, setNewSpouseLastName] = useState("");
  const [newSpouseSuffix, setNewSpouseSuffix] = useState("");
  const [newSpouseNickname, setNewSpouseNickname] = useState("");
  const [newSpouseBorn, setNewSpouseBorn] = useState("");
  const [marriedYear, setMarriedYear] = useState("");

  // Children state:
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);
  const [childPickDropdown, setChildPickDropdown] = useState<string>("");
  const [newChildren, setNewChildren] = useState<
    Array<{
      firstName: string;
      middleName: string;
      lastName: string;
      suffix: string;
      nickname: string;
      born: string;
    }>
  >([]);

  const [showGalleryDrawer, setShowGalleryDrawer] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [removePasscode, setRemovePasscode] = useState("");
  const [removingBusy, setRemovingBusy] = useState(false);

  const peopleById = useMemo(() => {
    const m = new Map<string, TreePerson>();
    for (const p of tree.people) m.set(p.id, p);
    return m;
  }, [tree.people]);

  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);

  const sortedPeople = useMemo(() => {
    return sortPeopleChronologically(tree.people, depthMap);
  }, [tree.people, depthMap]);

  /** everyone, as search options, minus anyone already chosen elsewhere */
  function personOptions(excludeIds: string[] = []): SearchOption[] {
    const skip = new Set(excludeIds.filter(Boolean));
    return sortedPeople
      .filter((p) => !skip.has(p.id))
      .map((p) => {
        const d = depthMap.get(p.id);
        const gen = d !== undefined ? formatGenerationDepth(d, true) : "Not linked yet";
        return {
          value: p.id,
          label: p.fullName,
          detail: `“${getDisplayNickname(p)}” · ${gen} · ${formatPersonYears(p.born, p.died).text}`,
          keywords: `${p.nickname || ""} ${p.socialHandle || ""} ${p.born || ""}`,
        };
      });
  }

  /**
   * People already in the tree who look like the one being typed: the same name
   * (spelling and accents forgiven, Jr./Sr. kept apart, birth years that disagree
   * ruled out), plus anyone whose name or nickname contains what was typed.
   */
  function findDuplicates(
    name: { fullName: string; firstName?: string; middleName?: string; lastName?: string; suffix?: string },
    bornYear: string,
    skipIds: string[] = []
  ): TreePerson[] {
    const q = name.fullName.trim().toLowerCase();
    if (q.length < 3) return [];
    const skip = new Set(skipIds.filter(Boolean));
    const out: TreePerson[] = [];
    for (const p of tree.people) {
      if (skip.has(p.id)) continue;
      const same = matchPeople({ ...name, born: bornYear }, p) !== null;
      const contains =
        p.fullName.toLowerCase().includes(q) ||
        Boolean(p.nickname && p.nickname.toLowerCase().includes(q));
      if (same || contains) out.push(p);
    }
    return out;
  }

  // live warning while typing a brand-new member
  const potentialDuplicates = useMemo(() => {
    if (selectedExistingId) return [];
    return findDuplicates({ fullName, firstName, middleName, lastName, suffix }, born);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullName, firstName, middleName, lastName, suffix, born, selectedExistingId, tree.people]);

  // the "this person is already in the tree" prompt shown when saving
  type DupFinding = {
    role: "member" | "spouse" | "child";
    name: string;
    childIndex?: number;
    matches: TreePerson[];
  };
  const [dupFindings, setDupFindings] = useState<DupFinding[] | null>(null);

  function populateFromExisting(personId: string) {
    const p = peopleById.get(personId);
    if (!p) return;
    const parts = parseStructuredName(p);
    setSelectedExistingId(p.id);
    setFirstName(parts.firstName);
    setMiddleName(parts.middleName);
    setLastName(parts.lastName);
    setSuffix(parts.suffix);
    setNickname(p.nickname || "");
    setBorn(p.born || "");
    setDied(p.died || "");
    setPhotoUrl(p.photoUrl || "");
    setRoleOrOccupation(p.roleOrOccupation || "");
    setLocation(p.location || "");
    setSocialHandle(p.socialHandle || "");
    setNotes(p.notes || "");

    // Find current parent union
    const pUnion = tree.unions.find((u) => u.childrenIds.includes(p.id));
    if (pUnion) {
      setParentSelector(`union:${pUnion.id}`);
    } else {
      setParentSelector("none");
    }

    // Find current spouse & children
    const ownUnion = tree.unions.find(
      (u) => u.personAId === p.id || u.personBId === p.id
    );
    if (ownUnion) {
      const spId =
        ownUnion.personAId === p.id ? ownUnion.personBId : ownUnion.personAId;
      setSpouseSelector(spId || "");
      setMarriedYear(ownUnion.marriedYear || "");
      setSelectedChildIds([...ownUnion.childrenIds]);
    } else {
      setSpouseSelector("");
      setMarriedYear("");
      setSelectedChildIds([]);
    }
    setNewSpouseFirstName("");
    setNewSpouseMiddleName("");
    setNewSpouseLastName("");
    setNewSpouseNickname("");
    setNewSpouseBorn("");
    setNewChildren([]);
    setConfirmRemoveOpen(false);
    setRemovePasscode("");
  }

  function resetBlankForm() {
    setSelectedExistingId("");
    setFirstName("");
    setMiddleName("");
    setLastName("");
    setNickname("");
    setBorn("");
    setDied("");
    setPhotoUrl("");
    setRoleOrOccupation("");
    setLocation("");
    setSocialHandle("");
    setNotes("");
    setParentSelector(
      defaultParentUnionId ? `union:${defaultParentUnionId}` : "none"
    );
    setParentPersonAId("");
    setParentPersonBId("");
    setSpouseSelector("");
    setNewSpouseFirstName("");
    setNewSpouseMiddleName("");
    setNewSpouseLastName("");
    setNewSpouseNickname("");
    setNewSpouseBorn("");
    setMarriedYear("");
    setSelectedChildIds([]);
    setChildPickDropdown("");
    setNewChildren([]);
    setShowGalleryDrawer(false);
    setConfirmRemoveOpen(false);
    setRemovePasscode("");
    setErrorText(null);
  }

  const wasOpenRef = useRef(false);
  const lastInitialPersonRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastInitialPersonRef.current = null;
      return;
    }
    // Only initialize fields when the modal first transitions from closed -> open
    // or when explicitly opened for a different initialPersonId.
    if (!wasOpenRef.current || lastInitialPersonRef.current !== initialPersonId) {
      wasOpenRef.current = true;
      lastInitialPersonRef.current = initialPersonId;
      if (initialPersonId && peopleById.has(initialPersonId)) {
        populateFromExisting(initialPersonId);
      } else {
        resetBlankForm();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPersonId]);

  if (!open) return null;

  async function handleDevicePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorText(null);
    try {
      const dataUrl = await resizeImageFile(file, "avatar");
      setPhotoUrl(dataUrl);
    } catch (err: unknown) {
      setErrorText(
        err instanceof Error ? err.message : "Could not process photo."
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveSelectedMember() {
    if (!selectedExistingId) return;
    if (!removePasscode.trim()) {
      setErrorText("Please enter the clan passcode to remove this member.");
      return;
    }
    setRemovingBusy(true);
    setErrorText(null);
    try {
      const res = await fetch("/api/tree/person", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: selectedExistingId,
          passcode: removePasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(data.error || "Could not remove member.");
        return;
      }
      if (onSaved && data.tree) {
        onSaved(data.tree, data.tree.people[0]);
      }
      setConfirmRemoveOpen(false);
      setRemovePasscode("");
      router.refresh();
      onClose();
    } catch (err: unknown) {
      setErrorText(
        err instanceof Error ? err.message : "Network error while removing."
      );
    } finally {
      setRemovingBusy(false);
    }
  }

  /** Before saving, look for people the form is about to create twice. */
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const findings: DupFinding[] = [];

    if (!selectedExistingId) {
      const m = findDuplicates({ fullName, firstName, middleName, lastName, suffix }, born);
      // ignore people who are only a loose text match unless the name is the same too
      const exact = m.filter(
        (p) => matchPeople({ fullName, firstName, middleName, lastName, suffix, born }, p) !== null
      );
      if (exact.length > 0) findings.push({ role: "member", name: fullName, matches: exact });
    }

    if (spouseSelector === "__new__") {
      const spouseName = {
        fullName: composeFullName({
          firstName: newSpouseFirstName,
          middleName: newSpouseMiddleName,
          lastName: newSpouseLastName,
          suffix: newSpouseSuffix,
        }),
        firstName: newSpouseFirstName,
        middleName: newSpouseMiddleName,
        lastName: newSpouseLastName,
        suffix: newSpouseSuffix,
      };
      const exact = findDuplicates(spouseName, newSpouseBorn, [selectedExistingId]).filter(
        (p) => matchPeople({ ...spouseName, born: newSpouseBorn }, p) !== null
      );
      if (exact.length > 0) findings.push({ role: "spouse", name: spouseName.fullName, matches: exact });
    }

    newChildren.forEach((c, i) => {
      const childName = {
        fullName: composeFullName({
          firstName: c.firstName,
          middleName: c.middleName,
          lastName: c.lastName,
          suffix: c.suffix,
        }),
        firstName: c.firstName,
        middleName: c.middleName,
        lastName: c.lastName,
        suffix: c.suffix,
      };
      if (!childName.fullName.trim()) return;
      const exact = findDuplicates(childName, c.born, [selectedExistingId]).filter(
        (p) => matchPeople({ ...childName, born: c.born }, p) !== null
      );
      if (exact.length > 0) {
        findings.push({ role: "child", name: childName.fullName, childIndex: i, matches: exact });
      }
    });

    if (findings.length > 0) {
      setDupFindings(findings);
      return;
    }
    void save();
  }

  async function save() {
    setDupFindings(null);
    setSaving(true);
    setErrorText(null);

    try {
      let parentMode: "none" | "union" | "single_or_pair" = "none";
      let parentUnionId = "";
      if (parentSelector.startsWith("union:")) {
        parentMode = "union";
        parentUnionId = parentSelector.slice("union:".length);
      } else if (parentSelector === "person_pair" && parentPersonAId) {
        parentMode = "single_or_pair";
      }

      const payload = {
        personId: selectedExistingId || undefined,
        firstName,
        middleName,
        lastName,
        suffix,
        fullName,
        nickname,
        born,
        died,
        photoUrl,
        roleOrOccupation,
        location,
        socialHandle,
        notes,
        parentMode,
        parentUnionId,
        parentPersonAId,
        parentPersonBId,
        spousePersonId:
          spouseSelector && spouseSelector !== "__new__" ? spouseSelector : "",
        newSpouseFirstName:
          spouseSelector === "__new__" ? newSpouseFirstName : "",
        newSpouseMiddleName:
          spouseSelector === "__new__" ? newSpouseMiddleName : "",
        newSpouseLastName:
          spouseSelector === "__new__" ? newSpouseLastName : "",
        newSpouseSuffix:
          spouseSelector === "__new__" ? newSpouseSuffix : "",
        newSpouseName:
          spouseSelector === "__new__"
            ? composeFullName({
                firstName: newSpouseFirstName,
                middleName: newSpouseMiddleName,
                lastName: newSpouseLastName,
                suffix: newSpouseSuffix,
              })
            : "",
        newSpouseNickname:
          spouseSelector === "__new__" ? newSpouseNickname : "",
        newSpouseBorn: spouseSelector === "__new__" ? newSpouseBorn : "",
        marriedYear,
        childrenIds: selectedChildIds,
        newChildren: newChildren
          .map((c) => ({
            ...c,
            fullName: composeFullName({
              firstName: c.firstName,
              middleName: c.middleName,
              lastName: c.lastName,
              suffix: c.suffix,
            }),
          }))
          .filter((c) => c.fullName.trim().length > 0),
      };

      const res = await fetch("/api/tree/member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(data.error || "Could not save relative.");
        return;
      }

      if (onSaved && data.tree && data.person) {
        onSaved(data.tree, data.person);
      }
      router.refresh();
      onClose();
    } catch (err: unknown) {
      setErrorText(
        err instanceof Error ? err.message : "Network error while saving."
      );
    } finally {
      setSaving(false);
    }
  }

  const rootUnion: TreeUnion | undefined =
    tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add or Link Family Member"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-background border border-surface-variant shadow-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-surface-variant bg-surface/95 backdrop-blur-md px-5 py-4">
          <div>
            <span className="font-label-sm text-[10px] font-bold uppercase tracking-widest text-secondary">
              Automatic Lineage &amp; Duplicate-Free Entry
            </span>
            <h2 className="font-headline-sm text-lg font-bold text-primary leading-tight">
              {selectedExistingId
                ? `Update & Link ${fullName || "Relative"}`
                : "Add or Link a Family Member"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[19px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* Clear 3-Step Visual Guide Strip so users know exactly what to do */}
          <div className="rounded-2xl border border-primary/20 bg-primary-fixed/35 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary mb-2">
              <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                assistant_direction
              </span>
              Quick 3-Step Guide
            </div>
            <div className="grid gap-2 sm:grid-cols-3 text-xs text-on-surface">
              <div className="flex items-start gap-2 rounded-xl bg-white/85 p-2.5 border border-primary/10">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-on-primary">
                  1
                </span>
                <p className="leading-snug">
                  <strong>Pick or Add:</strong> Choose an existing relative
                  below to edit, or leave as <em>New</em> and type First, Middle
                  &amp; Last Name.
                </p>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-white/85 p-2.5 border border-primary/10">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-on-primary">
                  2
                </span>
                <p className="leading-snug">
                  <strong>Connect Family:</strong> Pick their{" "}
                  <strong>Parents</strong>, <strong>Spouse</strong>, or{" "}
                  <strong>Children</strong> (anything unknown can stay{" "}
                  <em>Not linked</em>).
                </p>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-white/85 p-2.5 border border-primary/10">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-on-primary">
                  3
                </span>
                <p className="leading-snug">
                  <strong>Save:</strong> Tap{" "}
                  <strong>Save Member &amp; Connections</strong> at the bottom —
                  we’ll ask if you’d like to add another, view the tree, or
                  register!
                </p>
              </div>
            </div>
          </div>

          {/* Existing Person Selector (Prevents Duplicates!) */}
          <div className="rounded-2xl border border-branch-connector/80 bg-parchment-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-primary flex items-center gap-1.5">
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                  person_search
                </span>
                Add a new member — or select an existing member to update / remove:
              </label>
              {selectedExistingId && (
                <button
                  type="button"
                  onClick={resetBlankForm}
                  className="text-[11px] font-bold text-secondary underline"
                >
                  + Switch to brand-new member
                </button>
              )}
            </div>
            <SearchSelect
              value={selectedExistingId}
              onChange={(val) => {
                if (!val) resetBlankForm();
                else populateFromExisting(val);
              }}
              pinned={[{ value: "", label: "— Creating a new relative (not yet in the list) —" }]}
              options={personOptions()}
              placeholder="— Creating a new relative (not yet in the list) —"
            />
          </div>

          {dupFindings && (
            <div
              className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-label="Already in the tree?"
                className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border border-secondary-container bg-background p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl"
              >
                <h3 className="flex items-center gap-1.5 text-base font-bold text-primary">
                  <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
                    warning
                  </span>
                  Already in the tree?
                </h3>
                <p className="mt-1 text-xs text-bark-muted">
                  Someone with the same name is already here. Use them instead of adding a second copy,
                  or add anyway if they are a different person.
                </p>

                <div className="mt-3 space-y-3">
                  {dupFindings.map((f) => (
                    <div
                      key={`${f.role}-${f.childIndex ?? ""}`}
                      className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3"
                    >
                      <p className="text-xs font-bold text-primary">
                        {f.role === "member" ? "New member" : f.role === "spouse" ? "New spouse" : "New child"}:{" "}
                        {f.name}
                      </p>
                      <div className="mt-2 flex flex-col gap-1.5">
                        {f.matches.slice(0, 4).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              if (f.role === "member") {
                                populateFromExisting(m.id);
                              } else if (f.role === "spouse") {
                                setSpouseSelector(m.id);
                              } else if (f.childIndex !== undefined) {
                                setSelectedChildIds((prev) =>
                                  prev.includes(m.id) ? prev : [...prev, m.id]
                                );
                                setNewChildren((prev) => prev.filter((_, i) => i !== f.childIndex));
                              }
                              setDupFindings(null);
                            }}
                            className="flex items-center justify-between gap-2 rounded-lg border border-secondary bg-white px-3 py-1.5 text-left text-xs hover:bg-secondary-fixed/50"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-primary">{m.fullName}</span>
                              <span className="block text-[10.5px] text-bark-muted">
                                {formatPersonYears(m.born, m.died).text}
                              </span>
                            </span>
                            <span className="shrink-0 text-[11px] font-bold text-secondary">
                              Use this person
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDupFindings(null)}
                    className="rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container"
                  >
                    Go back
                  </button>
                  <button
                    type="button"
                    onClick={() => void save()}
                    className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-container"
                  >
                    Add anyway
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorText && (
            <div className="rounded-xl border border-error/30 bg-error-container px-3.5 py-2.5 text-xs font-semibold text-on-error-container">
              {errorText}
            </div>
          )}

          {/* Section 1: Identity & Avatar */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <Avatar
                  name={fullName || "New"}
                  photoUrl={photoUrl}
                  branch="daniel"
                  size="lg"
                  deceased={Boolean(died.trim())}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleDevicePhoto}
                />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-on-primary"
                  >
                    {uploadingPhoto ? "…" : "Upload"}
                  </button>
                  {gallery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowGalleryDrawer((v) => !v)}
                      className="rounded-full border border-branch-connector bg-white px-2 py-0.5 text-[10px] font-bold text-primary"
                    >
                      Gallery
                    </button>
                  )}
                </div>
              </div>

              <div className="grid flex-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Antonio"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    className="block text-[11px] font-bold uppercase text-bark-muted mb-1"
                    title="Maternal / maiden surname — automatically links relatives across clans!"
                  >
                    Middle / Maiden Name
                  </label>
                  <input
                    type="text"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    placeholder="e.g. Reyes (links clans!)"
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
                    placeholder="e.g. Santos"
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
                    list="suffix-options"
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    placeholder="e.g. Jr., Sr., III"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                  <datalist id="suffix-options">
                    {SUFFIX_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-[10px] text-bark-muted leading-snug">
                    Shown after the last name, e.g. &quot;Antonio Reyes Dela
                    Cruz Jr.&quot;
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Nickname (Tree Medallion)
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g. Tito Tony, Bia"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Birth Year
                  </label>
                  <input
                    type="text"
                    value={born}
                    onChange={(e) => setBorn(e.target.value)}
                    placeholder="1960"
                    className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-[11px] font-bold uppercase text-bark-muted">
                      Passing
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDied((prev) => (prev.trim() ? "" : "Passed"))
                      }
                      className={`rounded-full px-1.5 py-0.2 text-[9px] font-bold transition ${
                        died.trim()
                          ? "bg-[#1b1817] text-[#ffddae] ring-1 ring-[#D4AF37]/70"
                          : "bg-surface-container text-bark-muted hover:text-primary"
                      }`}
                      title="Toggle In Memoriam ribbon"
                    >
                      {died.trim() ? "✝ In Memoriam" : "Mark Deceased"}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={died}
                    onChange={(e) => setDied(e.target.value)}
                    placeholder="Living (or year)"
                    className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Live Duplicate Warning Banner */}
            {potentialDuplicates.length > 0 && (
              <div className="rounded-xl border border-secondary-container bg-secondary-fixed/45 p-3 space-y-1.5">
                <p className="text-xs font-bold text-on-secondary-fixed-variant flex items-center gap-1">
                  <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                    warning
                  </span>
                  Possible match already in the tree — click to select &amp;
                  avoid creating a duplicate:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {potentialDuplicates.map((dup) => (
                    <button
                      key={dup.id}
                      type="button"
                      onClick={() => populateFromExisting(dup.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white border border-secondary px-3 py-1 text-xs font-bold text-primary hover:bg-secondary-fixed"
                    >
                      <span>{dup.fullName}</span>
                      <span className="text-[10px] text-bark-muted">
                        ({formatPersonYears(dup.born, dup.died).text})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showGalleryDrawer && gallery.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 rounded-xl border border-outline-variant bg-white p-2.5 max-h-36 overflow-y-auto">
                {gallery.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setPhotoUrl(g.imageUrl);
                      setShowGalleryDrawer(false);
                    }}
                    className={`overflow-hidden rounded-lg border ${
                      photoUrl === g.imageUrl
                        ? "border-secondary ring-2 ring-secondary"
                        : "border-outline-variant"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.imageUrl}
                      alt={g.title}
                      className="aspect-square w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Automatic Connections (Parents, Spouse, Children) */}
          <div className="rounded-2xl border border-branch-connector/80 bg-parchment-canvas p-4 space-y-4">
            <div>
              <h3 className="font-headline-sm text-sm font-bold text-primary">
                Family Connections (Sets Generation &amp; Branch Automatically)
              </h3>
              <p className="text-[11px] text-bark-muted">
                Connect what you know now — anything unknown can stay{" "}
                <strong>Not linked yet</strong> and be connected later. Setting
                Parents to the <strong>Root Progenitors</strong> automatically
                creates a <strong>1st Gen Branch Lineage</strong>!
              </p>
            </div>

            {/* Parents Dropdown */}
            <div>
              <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                Parents (Select Couple / Household, or leave Not Linked)
              </label>
              <SearchSelect
                value={parentSelector}
                onChange={setParentSelector}
                placeholder="Not linked yet (place in Unlinked Relatives tray for now)"
                searchPlaceholder="Search couples by name…"
                pinned={[
                  {
                    value: "none",
                    label: "Not linked yet (place in Unlinked Relatives tray for now)",
                  },
                  ...(rootUnion
                    ? [
                        {
                          value: `union:${rootUnion.id}`,
                          label: `★ ${formatUnionLabel(rootUnion, peopleById, depthMap)}`,
                          detail: "Makes this person a 1st Gen Branch",
                        },
                      ]
                    : []),
                  {
                    value: "person_pair",
                    label: "+ Pick individual parent(s) who don't have a couple card yet…",
                  },
                ]}
                options={tree.unions
                  .filter((u) => u.id !== rootUnion?.id)
                  .map((u) => ({
                    value: `union:${u.id}`,
                    label: formatUnionLabel(u, peopleById, depthMap),
                  }))}
              />

              {parentSelector === "person_pair" && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <SearchSelect
                    value={parentPersonAId}
                    onChange={setParentPersonAId}
                    placeholder="Select Parent 1…"
                    pinned={[{ value: "", label: "Select Parent 1…" }]}
                    options={personOptions([selectedExistingId])}
                  />
                  <SearchSelect
                    value={parentPersonBId}
                    onChange={setParentPersonBId}
                    placeholder="Optional Parent 2 / Spouse…"
                    pinned={[{ value: "", label: "Optional Parent 2 / Spouse…" }]}
                    options={personOptions([selectedExistingId, parentPersonAId])}
                  />
                </div>
              )}
            </div>

            {/* Spouse / Partner Dropdown */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Spouse / Partner
                </label>
                <SearchSelect
                  value={spouseSelector}
                  onChange={setSpouseSelector}
                  placeholder="Not linked / Single"
                  pinned={[
                    { value: "", label: "Not linked / Single" },
                    {
                      value: "__new__",
                      label: "+ Enter a new spouse / partner not yet in list…",
                    },
                  ]}
                  options={personOptions([selectedExistingId])}
                />
                <p className="mt-1 text-[10.5px] text-bark-muted">
                  Search first. Only choose “new spouse” if they are not already in the list.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Marriage Year (opt.)
                </label>
                <input
                  type="text"
                  value={marriedYear}
                  onChange={(e) => setMarriedYear(e.target.value)}
                  placeholder="e.g. 1985"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {spouseSelector === "__new__" && (
              <div className="rounded-xl border border-secondary-container bg-white p-3 space-y-2.5">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Spouse First Name *
                    </label>
                    <input
                      type="text"
                      value={newSpouseFirstName}
                      onChange={(e) => setNewSpouseFirstName(e.target.value)}
                      placeholder="e.g. Clara"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Middle Name
                    </label>
                    <input
                      type="text"
                      value={newSpouseMiddleName}
                      onChange={(e) => setNewSpouseMiddleName(e.target.value)}
                      placeholder="e.g. Gomez"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Last / Maiden Name *
                    </label>
                    <input
                      type="text"
                      value={newSpouseLastName}
                      onChange={(e) => setNewSpouseLastName(e.target.value)}
                      placeholder="e.g. Morales"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Suffix (Optional)
                    </label>
                    <input
                      type="text"
                      list="suffix-options-spouse"
                      value={newSpouseSuffix}
                      onChange={(e) => setNewSpouseSuffix(e.target.value)}
                      placeholder="e.g. Jr., Sr., III"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                    <datalist id="suffix-options-spouse">
                      {SUFFIX_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Spouse Nickname
                    </label>
                    <input
                      type="text"
                      value={newSpouseNickname}
                      onChange={(e) => setNewSpouseNickname(e.target.value)}
                      placeholder="e.g. Tita Caring"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                      Spouse Birth Year
                    </label>
                    <input
                      type="text"
                      value={newSpouseBorn}
                      onChange={(e) => setNewSpouseBorn(e.target.value)}
                      placeholder="1933"
                      className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Children Picker (Existing + Add New) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold uppercase text-bark-muted">
                  Children (Link existing relatives or add new)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setNewChildren((prev) => [
                      ...prev,
                      {
                        firstName: "",
                        middleName: "",
                        lastName: lastName || "",
                        suffix: "",
                        nickname: "",
                        born: "",
                      },
                    ])
                  }
                  className="text-[11px] font-bold text-primary hover:underline"
                >
                  + Add new child row
                </button>
              </div>

              {/* Selected Existing Children Chips */}
              {selectedChildIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedChildIds.map((cid) => {
                    const cp = peopleById.get(cid);
                    if (!cp) return null;
                    return (
                      <span
                        key={cid}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-branch-connector px-2.5 py-1 text-xs font-semibold text-primary"
                      >
                        {cp.fullName}
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedChildIds((prev) =>
                              prev.filter((x) => x !== cid)
                            )
                          }
                          className="text-bark-muted hover:text-error"
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <SearchSelect
                value={childPickDropdown}
                resetOnPick
                onChange={(cid) => {
                  if (cid && !selectedChildIds.includes(cid)) {
                    setSelectedChildIds((prev) => [...prev, cid]);
                  }
                  setChildPickDropdown("");
                }}
                placeholder="Link an existing person from the list as a child…"
                options={personOptions([
                  selectedExistingId,
                  spouseSelector,
                  ...selectedChildIds,
                ])}
              />

              {newChildren.map((nc, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-xl border border-outline-variant p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-secondary">
                      New Child #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewChildren((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-xs font-bold text-error hover:underline"
                    >
                      Remove ×
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                        First Name *
                      </label>
                      <input
                        type="text"
                        value={nc.firstName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, firstName: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. Marco"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                        Middle Name
                      </label>
                      <input
                        type="text"
                        value={nc.middleName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, middleName: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. Morales"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                        Last Name *
                      </label>
                      <input
                        type="text"
                        value={nc.lastName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, lastName: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. Santos"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                        Suffix (opt.)
                      </label>
                      <input
                        type="text"
                        list={`suffix-options-child-${idx}`}
                        value={nc.suffix || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, suffix: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. Jr., III"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                      <datalist id={`suffix-options-child-${idx}`}>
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
                        value={nc.nickname}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, nickname: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. Mac"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-bark-muted mb-0.5">
                        Birth Year (opt.)
                      </label>
                      <input
                        type="text"
                        value={nc.born}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewChildren((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, born: val } : row
                            )
                          );
                        }}
                        placeholder="e.g. 1995"
                        className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Optional Details (City, Occupation, Handle, Notes) */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                City / Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Quezon City"
                className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs"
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
                placeholder="e.g. Architect"
                className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                Social Handle
              </label>
              <input
                type="text"
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder="@handle"
                className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                Family Notes / Story
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes, oral history, or connection hints if parents aren't linked yet…"
                className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          {selectedExistingId && confirmRemoveOpen && (
            <div className="rounded-2xl border border-error/40 bg-error-container/80 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-on-error-container flex items-center gap-1.5">
                <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                  lock
                </span>
                Enter the clan passcode to permanently remove{" "}
                <span className="underline">{fullName || "this member"}</span>{" "}
                from the tree:
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="password"
                  value={removePasscode}
                  onChange={(e) => setRemovePasscode(e.target.value)}
                  placeholder="Enter clan passcode…"
                  className="flex-1 rounded-xl border border-error/40 bg-white px-3 py-1.5 text-xs text-on-surface focus:border-error focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={removingBusy || !removePasscode.trim()}
                    onClick={() => void handleRemoveSelectedMember()}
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
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-surface-variant">
            {selectedExistingId ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmRemoveOpen((v) => !v);
                  setRemovePasscode("");
                  setErrorText(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-error/40 bg-error-container/50 px-3.5 py-2 text-xs font-bold text-error hover:bg-error-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                  person_remove
                </span>
                Remove Member
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-semibold text-on-surface-variant"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-60"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-bronze-burnished">
                  hub
                </span>
                {saving ? "Saving & Linking…" : "Save Member & Connections"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
