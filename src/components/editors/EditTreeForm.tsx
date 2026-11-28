"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Plus, X } from "lucide-react";
import {
  BranchConfig,
  BranchSlug,
  composeFullName,
  computeDynamicBranches,
  computeGenerationDepthMap,
  FamilyTreeConfig,
  formatGenerationDepth,
  GalleryPhoto,
  isPersonDeceased,
  parseStructuredName,
  sortPeopleChronologically,
  SUFFIX_OPTIONS,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar } from "@/components/Avatar";
import { resizeImageFile } from "@/components/PhotoPicker";
import { FamilyTreeExplorer } from "@/components/FamilyTreeExplorer";
import { StickySaveBar } from "@/components/StickySaveBar";
import { SmartRelativeModal } from "@/components/SmartRelativeModal";

interface EditTreeFormProps {
  initial: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  gallery?: GalleryPhoto[];
  surname: string;
  focusPersonId?: string;
  focusUnionId?: string;
}

export function EditTreeForm({
  initial,
  branches,
  gallery = [],
  surname,
  focusPersonId,
  focusUnionId,
}: EditTreeFormProps) {
  const [tree, setTree] = useState<FamilyTreeConfig>(initial);
  const [highlightedPerson, setHighlightedPerson] = useState<string | null>(
    focusPersonId || null
  );
  const [highlightedUnion, setHighlightedUnion] = useState<string | null>(
    focusUnionId || null
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [smartModalPersonId, setSmartModalPersonId] = useState<string | null>(
    null
  );

  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);
  const dynamicBranches = useMemo(
    () => computeDynamicBranches(tree, branches),
    [tree, branches]
  );

  const personRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const unionRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const personNameInputRefs = useRef<Record<string, HTMLInputElement | null>>(
    {}
  );

  // Scroll to and highlight deep-linked person or union
  useEffect(() => {
    if (focusPersonId && personRowRefs.current[focusPersonId]) {
      const el = personRowRefs.current[focusPersonId];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      personNameInputRefs.current[focusPersonId]?.focus();
      setHighlightedPerson(focusPersonId);
    } else if (focusUnionId && unionRowRefs.current[focusUnionId]) {
      const el = unionRowRefs.current[focusUnionId];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedUnion(focusUnionId);
    }
  }, [focusPersonId, focusUnionId]);

  function updatePerson(id: string, patch: Partial<TreePerson>) {
    setTree((prev) => ({
      ...prev,
      people: prev.people.map((p) => {
        if (p.id !== id) return p;
        const merged = { ...p, ...patch };
        if (
          patch.firstName !== undefined ||
          patch.middleName !== undefined ||
          patch.lastName !== undefined ||
          patch.suffix !== undefined
        ) {
          const prevParts = parseStructuredName(p);
          const f =
            patch.firstName !== undefined ? patch.firstName : prevParts.firstName;
          const m =
            patch.middleName !== undefined ? patch.middleName : prevParts.middleName;
          const l =
            patch.lastName !== undefined ? patch.lastName : prevParts.lastName;
          const s =
            patch.suffix !== undefined ? patch.suffix : prevParts.suffix;
          merged.firstName = f;
          merged.middleName = m;
          merged.lastName = l;
          merged.suffix = s;
          merged.fullName = composeFullName({
            firstName: f,
            middleName: m,
            lastName: l,
            suffix: s,
            fallbackFullName: merged.fullName,
          });
        }
        return merged;
      }),
    }));
  }

  function addPerson() {
    const newId = `p-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const created: TreePerson = {
      id: newId,
      firstName: "New",
      middleName: "",
      lastName: surname || "Member",
      fullName: composeFullName({
        firstName: "New",
        middleName: "",
        lastName: surname || "Member",
      }),
      nickname: "",
      born: "",
      died: "",
      branch: "daniel",
      photoUrl: "",
    };
    setTree((prev) => ({
      ...prev,
      people: [...prev.people, created],
    }));
    setHighlightedPerson(newId);
    setTimeout(() => {
      personRowRefs.current[newId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      personNameInputRefs.current[newId]?.focus();
      personNameInputRefs.current[newId]?.select();
    }, 80);
  }

  function removePerson(id: string) {
    setTree((prev) => {
      const remainingPeople = prev.people.filter((p) => p.id !== id);
      const cleanedUnions = prev.unions
        .map((u) => {
          let pA = u.personAId;
          let pB = u.personBId;
          if (pA === id && pB) {
            pA = pB;
            pB = "";
          } else if (pA === id) {
            pA = "";
          } else if (pB === id) {
            pB = "";
          }
          return {
            ...u,
            personAId: pA,
            personBId: pB,
            childrenIds: u.childrenIds.filter((cid) => cid !== id),
          };
        })
        .filter((u) => Boolean(u.personAId));

      const nextRoot = cleanedUnions.some((u) => u.id === prev.rootUnionId)
        ? prev.rootUnionId
        : cleanedUnions[0]?.id || "";

      return {
        rootUnionId: nextRoot,
        people: remainingPeople,
        unions: cleanedUnions,
      };
    });
  }

  async function handlePersonAvatarUpload(personId: string, file: File) {
    setUploadError(null);
    try {
      const dataUrl = await resizeImageFile(file, "avatar");
      updatePerson(personId, { photoUrl: dataUrl });
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : "Could not process image."
      );
    }
  }

  function updateUnion(id: string, patch: Partial<TreeUnion>) {
    setTree((prev) => ({
      ...prev,
      unions: prev.unions.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    }));
  }

  function toggleUnionChild(unionId: string, childId: string) {
    setTree((prev) => ({
      ...prev,
      unions: prev.unions.map((u) => {
        if (u.id !== unionId) return u;
        const exists = u.childrenIds.includes(childId);
        return {
          ...u,
          childrenIds: exists
            ? u.childrenIds.filter((c) => c !== childId)
            : [...u.childrenIds, childId],
        };
      }),
    }));
  }

  function addUnion() {
    const defaultPersonA = tree.people[0]?.id || "";
    if (!defaultPersonA) return;
    const newId = `u-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const created: TreeUnion = {
      id: newId,
      personAId: defaultPersonA,
      personBId: "",
      marriedYear: "",
      childrenIds: [],
    };
    setTree((prev) => ({
      ...prev,
      rootUnionId: prev.rootUnionId || newId,
      unions: [...prev.unions, created],
    }));
    setHighlightedUnion(newId);
    setTimeout(() => {
      unionRowRefs.current[newId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
  }

  function removeUnion(id: string) {
    setTree((prev) => {
      const nextUnions = prev.unions.filter((u) => u.id !== id);
      const nextRoot =
        prev.rootUnionId === id
          ? nextUnions[0]?.id || ""
          : prev.rootUnionId;
      return {
        ...prev,
        rootUnionId: nextRoot,
        unions: nextUnions,
      };
    });
  }

  async function handleSave() {
    const res = await fetch("/api/customise", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tree }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Failed to save family tree.");
    }
    setTree(data.config.tree);
  }

  return (
    <div className="pb-28 space-y-10">
      {/* Guided Smart Add / Link Banner */}
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Recommended · Automatic Lineage &amp; Duplicate Prevention
          </span>
          <h2 className="font-serif text-lg font-bold text-ink-900 mt-0.5">
            Guided Add / Link Relative
          </h2>
          <p className="text-xs text-ink-700 mt-0.5">
            Select existing parents, spouse, or children from dropdowns — 1st Generation branches and generations propagate automatically with zero manual branch setup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSmartModalPersonId(null);
            setSmartModalOpen(true);
          }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 transition"
        >
          <Plus className="h-4 w-4" />
          Open Guided Add / Link Modal
        </button>
      </div>

      {/* Part 1: Live Interactive Preview */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-ink-900">
            1. Live Tree Preview
          </h2>
          <span className="text-xs text-ink-500">
            Updates automatically as you edit people and couples below
          </span>
        </div>
        <FamilyTreeExplorer tree={tree} surname={surname} />
      </div>

      {/* Part 2: People List */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-parchment-200 pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
              Part 2 · {tree.people.length} Family Members
            </span>
            <h2 className="font-serif text-2xl font-bold text-ink-900">
              The People List
            </h2>
            <p className="text-xs text-ink-500">
              Upload a 320×320 square avatar with the camera icon, paste an{" "}
              <code>https://</code> photo URL, or enter birth and death years.
            </p>
          </div>

          <button
            type="button"
            onClick={addPerson}
            className="inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 transition"
          >
            <Plus className="h-4 w-4" />+ Add person
          </button>
        </div>

        {uploadError && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {uploadError}
          </p>
        )}

        <div className="mt-5 space-y-3">
          {tree.people.map((person) => {
            const isHighlighted = highlightedPerson === person.id;
            return (
              <div
                key={person.id}
                ref={(el) => {
                  personRowRefs.current[person.id] = el;
                }}
                className={`rounded-2xl border p-3.5 transition ${
                  isHighlighted
                    ? "highlight-target border-gold-500 bg-gold-50/70 ring-2 ring-gold-200"
                    : "border-parchment-200 bg-parchment-50/40 hover:border-parchment-300"
                }`}
              >
                <div className="grid items-center gap-3 sm:grid-cols-12">
                  {/* Camera upload button + Avatar */}
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <Avatar
                      name={person.fullName}
                      photoUrl={person.photoUrl}
                      branch={person.branch}
                      size="sm"
                      deceased={isPersonDeceased(person)}
                    />
                    <label
                      title="Upload square photo (320×320)"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-parchment-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-parchment-100"
                    >
                      <Camera className="h-3.5 w-3.5 text-gold-600" />
                      <span className="text-[11px]">Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handlePersonAvatarUpload(person.id, file);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>

                  {/* First / Middle / Last Name */}
                  {(() => {
                    const pParts = parseStructuredName(person);
                    return (
                      <div className="grid grid-cols-2 gap-1.5 sm:col-span-3 sm:grid-cols-4">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                            First
                          </label>
                          <input
                            ref={(el) => {
                              personNameInputRefs.current[person.id] = el;
                            }}
                            type="text"
                            value={
                              person.firstName !== undefined
                                ? person.firstName
                                : pParts.firstName
                            }
                            onChange={(e) =>
                              updatePerson(person.id, {
                                firstName: e.target.value,
                              })
                            }
                            placeholder="First"
                            className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs font-medium text-ink-900 focus:border-gold-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5"
                            title="Middle / Maiden surname — powers Cross-Clan bridges"
                          >
                            Middle
                          </label>
                          <input
                            type="text"
                            value={
                              person.middleName !== undefined
                                ? person.middleName
                                : pParts.middleName
                            }
                            onChange={(e) =>
                              updatePerson(person.id, {
                                middleName: e.target.value,
                              })
                            }
                            placeholder="Maiden"
                            className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs font-medium text-ink-900 focus:border-gold-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                            Last
                          </label>
                          <input
                            type="text"
                            value={
                              person.lastName !== undefined
                                ? person.lastName
                                : pParts.lastName
                            }
                            onChange={(e) =>
                              updatePerson(person.id, {
                                lastName: e.target.value,
                              })
                            }
                            placeholder="Surname"
                            className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs font-medium text-ink-900 focus:border-gold-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5"
                            title="Optional suffix — e.g. Jr., Sr., III"
                          >
                            Suffix
                          </label>
                          <input
                            type="text"
                            list="edit-tree-suffix-options"
                            value={
                              person.suffix !== undefined
                                ? person.suffix
                                : pParts.suffix
                            }
                            onChange={(e) =>
                              updatePerson(person.id, {
                                suffix: e.target.value,
                              })
                            }
                            placeholder="Jr., III"
                            className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs font-medium text-ink-900 focus:border-gold-500 focus:outline-none"
                          />
                          <datalist id="edit-tree-suffix-options">
                            {SUFFIX_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} />
                            ))}
                          </datalist>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Born & Died */}
                  <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                        Born
                      </label>
                      <input
                        type="text"
                        value={person.born}
                        onChange={(e) =>
                          updatePerson(person.id, { born: e.target.value })
                        }
                        placeholder="1936"
                        className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs focus:border-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                        Died
                      </label>
                      <input
                        type="text"
                        value={person.died}
                        onChange={(e) =>
                          updatePerson(person.id, { died: e.target.value })
                        }
                        placeholder="living"
                        className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-xs focus:border-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Automatic Derived Lineage */}
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Lineage (Auto)
                    </label>
                    {(() => {
                      const d = depthMap.get(person.id);
                      const db = dynamicBranches.find(
                        (b) =>
                          b.headPerson.id === person.id ||
                          b.descendantPeople.some((dp) => dp.id === person.id)
                      );
                      if (d === undefined) {
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setSmartModalPersonId(person.id);
                              setSmartModalOpen(true);
                            }}
                            className="w-full truncate rounded-lg border border-dashed border-amber-400 bg-amber-50 px-2 py-1.5 text-left text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                            title="Click to link parents/spouse/children"
                          >
                            Not linked · Link →
                          </button>
                        );
                      }
                      const label =
                        d === 0
                          ? "Root / Progenitor"
                          : db
                          ? `${formatGenerationDepth(d, true)} · ${db.romanLabel}`
                          : formatGenerationDepth(d, true);
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setSmartModalPersonId(person.id);
                            setSmartModalOpen(true);
                          }}
                          className="w-full truncate rounded-lg border border-parchment-300 bg-parchment-100/70 px-2 py-1.5 text-left text-[11px] font-semibold text-ink-800 hover:bg-parchment-200/70"
                          title="Auto-derived from connections — click to adjust links"
                        >
                          {label}
                        </button>
                      );
                    })()}
                  </div>

                  {/* Photo URL + Remove */}
                  <div className="sm:col-span-3 flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                        Photo URL
                      </label>
                      <input
                        type="text"
                        value={
                          person.photoUrl.startsWith("data:")
                            ? ""
                            : person.photoUrl
                        }
                        onChange={(e) =>
                          updatePerson(person.id, { photoUrl: e.target.value })
                        }
                        placeholder={
                          person.photoUrl.startsWith("data:")
                            ? "Uploaded photo active"
                            : "https://..."
                        }
                        className="w-full rounded-lg border border-parchment-300 bg-white px-2.5 py-1.5 text-xs focus:border-gold-500 focus:outline-none"
                      />
                    </div>

                    {person.photoUrl && (
                      <button
                        type="button"
                        onClick={() => updatePerson(person.id, { photoUrl: "" })}
                        title="Clear photo"
                        className="rounded-lg border border-parchment-300 bg-white px-2 py-1.5 text-[11px] text-ink-600 hover:bg-parchment-100"
                      >
                        Clear
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removePerson(person.id)}
                      title="Remove person from tree"
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Secondary Row: Nickname, Gallery Avatar Picker, Role, City, Social Handle & Notes */}
                <div className="mt-2.5 pt-2.5 border-t border-parchment-200/70 grid gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Nickname
                    </label>
                    <input
                      type="text"
                      value={person.nickname || ""}
                      onChange={(e) =>
                        updatePerson(person.id, { nickname: e.target.value })
                      }
                      placeholder="e.g. Lolo Celo"
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2.5 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Pull Gallery Avatar
                    </label>
                    <select
                      value={
                        gallery.some((g) => g.imageUrl === person.photoUrl)
                          ? person.photoUrl
                          : ""
                      }
                      onChange={(e) => {
                        if (e.target.value) {
                          updatePerson(person.id, { photoUrl: e.target.value });
                        }
                      }}
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    >
                      <option value="">Select photo…</option>
                      {gallery.map((g) => (
                        <option key={g.id} value={g.imageUrl}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Role / Occupation
                    </label>
                    <input
                      type="text"
                      value={person.roleOrOccupation || ""}
                      onChange={(e) =>
                        updatePerson(person.id, {
                          roleOrOccupation: e.target.value,
                        })
                      }
                      placeholder="e.g. Civil Engineer"
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2.5 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      City / Location
                    </label>
                    <input
                      type="text"
                      value={person.location || ""}
                      onChange={(e) =>
                        updatePerson(person.id, { location: e.target.value })
                      }
                      placeholder="e.g. Quezon City"
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2.5 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Handle
                    </label>
                    <input
                      type="text"
                      value={person.socialHandle || ""}
                      onChange={(e) =>
                        updatePerson(person.id, {
                          socialHandle: e.target.value,
                        })
                      }
                      placeholder="@id"
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold uppercase text-ink-500 mb-0.5">
                      Profile Note / Story
                    </label>
                    <input
                      type="text"
                      value={person.notes || ""}
                      onChange={(e) =>
                        updatePerson(person.id, { notes: e.target.value })
                      }
                      placeholder="Short note, milestone, or oral history…"
                      className="w-full rounded-lg border border-parchment-300 bg-white px-2.5 py-1 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Part 3: Couples & Parents List */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-parchment-200 pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
              Part 3 · {tree.unions.length} Households / Unions
            </span>
            <h2 className="font-serif text-2xl font-bold text-ink-900">
              Couples and Parents List
            </h2>
            <p className="text-xs text-ink-500">
              Leave <strong>Person B</strong> as <em>— single parent —</em> for
              single-parent households. Leave <strong>Married year</strong>{" "}
              blank for unmarried partners (renders the subtle{" "}
              <code>partner</code> badge).
            </p>
          </div>

          <button
            type="button"
            onClick={addUnion}
            className="inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 transition"
          >
            <Plus className="h-4 w-4" />+ Add couple / single parent
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {tree.unions.map((union) => {
            const isRoot = tree.rootUnionId === union.id;
            const isHighlighted = highlightedUnion === union.id;
            const pA = tree.people.find((p) => p.id === union.personAId);
            const pB = union.personBId
              ? tree.people.find((p) => p.id === union.personBId)
              : undefined;

            const candidateChildren = sortPeopleChronologically(
              tree.people.filter(
                (p) => p.id !== union.personAId && p.id !== union.personBId
              )
            );

            return (
              <div
                key={union.id}
                ref={(el) => {
                  unionRowRefs.current[union.id] = el;
                }}
                className={`rounded-2xl border p-5 transition ${
                  isHighlighted
                    ? "highlight-target border-gold-500 bg-gold-50/70 ring-2 ring-gold-200"
                    : isRoot
                    ? "border-gold-300 bg-gold-50/30"
                    : "border-parchment-200 bg-parchment-50/40"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-parchment-200">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-900">
                    <input
                      type="radio"
                      name="treeRootUnion"
                      checked={isRoot}
                      onChange={() =>
                        setTree((prev) => ({ ...prev, rootUnionId: union.id }))
                      }
                      className="text-gold-600 focus:ring-gold-500"
                    />
                    <span>Tree Root / Progenitors</span>
                    {isRoot && (
                      <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-semibold text-gold-700">
                        Top of tree (their children = 1st Gen)
                      </span>
                    )}
                  </label>

                  <button
                    type="button"
                    onClick={() => removeUnion(union.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove union
                  </button>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-ink-800 mb-1">
                      Person A *
                    </label>
                    <select
                      value={union.personAId}
                      onChange={(e) =>
                        updateUnion(union.id, { personAId: e.target.value })
                      }
                      className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium focus:border-gold-500 focus:outline-none"
                    >
                      {tree.people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-800 mb-1">
                      Person B (optional)
                    </label>
                    <select
                      value={union.personBId}
                      onChange={(e) =>
                        updateUnion(union.id, { personBId: e.target.value })
                      }
                      className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium focus:border-gold-500 focus:outline-none"
                    >
                      <option value="">— single parent —</option>
                      {tree.people
                        .filter((p) => p.id !== union.personAId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-800 mb-1">
                      Married year (blank = partner / single)
                    </label>
                    <input
                      type="text"
                      value={union.marriedYear}
                      onChange={(e) =>
                        updateUnion(union.id, { marriedYear: e.target.value })
                      }
                      placeholder="e.g. 1961 (or leave blank)"
                      className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Children checkboxes */}
                <div className="mt-4">
                  <p className="text-xs font-semibold text-ink-800 mb-2">
                    Children ({union.childrenIds.length} attached)
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 max-h-44 overflow-y-auto rounded-xl border border-parchment-200 bg-white p-3">
                    {candidateChildren.map((person) => {
                      const checked = union.childrenIds.includes(person.id);
                      return (
                        <label
                          key={person.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs ${
                            checked
                              ? "bg-forest-50 font-semibold text-forest-800"
                              : "text-ink-700 hover:bg-parchment-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleUnionChild(union.id, person.id)
                            }
                            className="rounded text-forest-700 focus:ring-gold-500"
                          />
                          <span className="truncate">
                            {person.fullName}
                            {person.born ? ` (${person.born})` : ""}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Live Summary Line */}
                <div className="mt-3 pt-2.5 border-t border-parchment-200 text-xs text-ink-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{pA?.fullName || "Unknown"}</strong>
                    {pB ? ` & ${pB.fullName}` : " (single parent)"} ·{" "}
                    {union.marriedYear.trim()
                      ? `m. ${union.marriedYear.trim()}`
                      : "no marriage date"}
                  </span>
                  <span>
                    {union.childrenIds.length}{" "}
                    {union.childrenIds.length === 1 ? "child" : "children"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <StickySaveBar onSave={handleSave} backHref="/#tree" />

      <SmartRelativeModal
        open={smartModalOpen}
        onClose={() => setSmartModalOpen(false)}
        tree={tree}
        gallery={gallery}
        initialPersonId={smartModalPersonId}
        onSaved={(nextTree) => setTree(nextTree)}
      />
    </div>
  );
}
