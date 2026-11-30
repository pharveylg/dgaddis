"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BRANCH_PALETTES,
  BRANCH_ROMAN,
  normalizeClanSurname,
  BranchConfig,
  BranchSlug,
  computeGenerationDepthMap,
  FamilyTreeConfig,
  GalleryCategory,
  GalleryPhoto,
  getDisplayNickname,
  getSampleImageLabel,
  parseBirthYearNum,
  sortPeopleChronologically,
  TreePerson,
} from "@/lib/family";
import { Avatar } from "./Avatar";
import { resizeImageFile } from "./PhotoPicker";
import { useClanHref } from "@/lib/use-clan-href";

interface GalleryClientProps {
  initialGallery: GalleryPhoto[];
  initialTree: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  surname: string;
}

const CATEGORY_META: Record<
  GalleryCategory,
  { label: string; icon: string }
> = {
  portrait: { label: "Portraits & Avatars", icon: "face" },
  gathering: { label: "Reunions & Gatherings", icon: "celebration" },
  heirloom: { label: "Heirlooms & Archives", icon: "history_edu" },
  homestead: { label: "Homestead & Places", icon: "cottage" },
};

const AVATAR_ID_PREFIX = "avatar:";

export function GalleryClient({
  initialGallery,
  initialTree,
  branches,
  surname,
}: GalleryClientProps) {
  const href = useClanHref();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backdropPressedRef = useRef(false);

  const [gallery, setGallery] = useState<GalleryPhoto[]>(initialGallery);
  const [tree, setTree] = useState<FamilyTreeConfig>(initialTree);

  const [categoryFilter, setCategoryFilter] = useState<GalleryCategory | "all">(
    "all"
  );
  const [branchFilter, setBranchFilter] = useState<
    BranchSlug | "root" | "all"
  >("all");
  const [showUploadDrawer, setShowUploadDrawer] = useState(false);

  // Upload Form State
  const [uploadImageUrl, setUploadImageUrl] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadYear, setUploadYear] = useState("");
  const [uploadCategory, setUploadCategory] =
    useState<GalleryCategory>("gathering");
  const [uploadBranch, setUploadBranch] = useState<BranchSlug | "root" | "all">(
    "all"
  );
  const [uploadedBy, setUploadedBy] = useState("");
  const [assignToPersonId, setAssignToPersonId] = useState("");
  const [processingFile, setProcessingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Lightbox / Assign Avatar Modal State
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [quickAssignPersonId, setQuickAssignPersonId] = useState("");
  const [assigningAvatar, setAssigningAvatar] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);

  const sortedPeople = useMemo(() => {
    return sortPeopleChronologically(tree.people, depthMap);
  }, [tree.people, depthMap]);

  // Avatars added from the tree or a profile live on the person, not in the
  // gallery list. Surface them here as read-only portraits so they show up.
  const allPhotos = useMemo(() => {
    const known = new Set(gallery.map((g) => g.imageUrl));
    const avatars: GalleryPhoto[] = [];
    for (const p of tree.people) {
      const url = (p.photoUrl || "").trim();
      if (!url || known.has(url)) continue;
      known.add(url);
      avatars.push({
        id: `${AVATAR_ID_PREFIX}${p.id}`,
        title: p.fullName,
        caption: "",
        imageUrl: url,
        yearTaken: "",
        branch: p.branch === "root" ? "root" : p.branch,
        category: "portrait",
        uploadedBy: "Family tree",
        createdAt: "",
      } as GalleryPhoto);
    }
    return [...gallery, ...avatars];
  }, [gallery, tree.people]);

  const filteredPhotos = useMemo(() => {
    return allPhotos
      .filter((item) => {
        if (categoryFilter !== "all" && item.category !== categoryFilter) {
          return false;
        }
        if (
          branchFilter !== "all" &&
          item.branch !== "all" &&
          item.branch !== branchFilter
        ) {
          return false;
        }
        return true;
      })
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const ya = parseBirthYearNum(a.item.yearTaken);
        const yb = parseBirthYearNum(b.item.yearTaken);
        if (ya !== yb) return ya - yb;
        return a.idx - b.idx;
      })
      .map((x) => x.item);
  }, [allPhotos, categoryFilter, branchFilter]);

  const activePhoto = useMemo(
    () => allPhotos.find((g) => g.id === activePhotoId) || null,
    [allPhotos, activePhotoId]
  );

  // Find which family members currently use a gallery photo as their avatar
  const peopleUsingPhotoMap = useMemo(() => {
    const map = new Map<string, TreePerson[]>();
    for (const p of tree.people) {
      if (!p.photoUrl) continue;
      const list = map.get(p.photoUrl) || [];
      list.push(p);
      map.set(p.photoUrl, list);
    }
    return map;
  }, [tree.people]);

  async function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingFile(true);
    setFeedback(null);
    try {
      const mode = uploadCategory === "portrait" ? "avatar" : "banner";
      const dataUrl = await resizeImageFile(file, mode);
      setUploadImageUrl(dataUrl);
      if (!uploadTitle.trim()) {
        const cleanBase = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        setUploadTitle(cleanBase);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not process image.",
      });
    } finally {
      setProcessingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadImageUrl) {
      setFeedback({
        type: "error",
        text: "Please choose a photo from your device or paste an image URL first.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: uploadTitle,
          caption: uploadCaption,
          imageUrl: uploadImageUrl,
          yearTaken: uploadYear,
          branch: uploadBranch,
          category: uploadCategory,
          uploadedBy,
          assignToPersonId: assignToPersonId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to upload photo.",
        });
        return;
      }

      setGallery(data.gallery || []);
      if (assignToPersonId) {
        setTree((prev) => ({
          ...prev,
          people: prev.people.map((p) =>
            p.id === assignToPersonId
              ? { ...p, photoUrl: data.photo.imageUrl }
              : p
          ),
        }));
      }
      router.refresh();

      setUploadImageUrl("");
      setUploadTitle("");
      setUploadCaption("");
      setUploadYear("");
      setAssignToPersonId("");
      setShowUploadDrawer(false);
      setFeedback({
        type: "success",
        text: assignToPersonId
          ? "Photo added to Family Gallery and set as profile avatar!"
          : "Photo uploaded to the Family Gallery!",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error while uploading.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignPhotoAsAvatar(photo: GalleryPhoto) {
    if (!quickAssignPersonId) return;
    setAssigningAvatar(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tree/person", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: quickAssignPersonId,
          photoUrl: photo.imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Could not assign avatar.",
        });
        return;
      }
      if (data.tree) {
        setTree(data.tree);
      }
      const targetPerson = tree.people.find((p) => p.id === quickAssignPersonId);
      router.refresh();
      setFeedback({
        type: "success",
        text: `Set "${photo.title}" as ${
          targetPerson ? getDisplayNickname(targetPerson) : "member"
        }'s profile & tree avatar!`,
      });
      setQuickAssignPersonId("");
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setAssigningAvatar(false);
    }
  }

  async function handleDeletePhoto(photoId: string) {
    try {
      const res = await fetch(
        `/api/gallery?id=${encodeURIComponent(photoId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        setGallery(data.gallery || []);
        setActivePhotoId(null);
        router.refresh();
        setFeedback({
          type: "success",
          text: "Photo removed from gallery.",
        });
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Bar */}
      <div className="rounded-3xl border border-surface-variant bg-surface-container-lowest p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary">
              Living Family Archive &amp; Avatar Source
            </span>
            <h1 className="font-display-md text-2xl sm:text-3xl text-primary mt-0.5">
              {normalizeClanSurname(surname)} Photo Gallery
            </h1>
            <p className="text-sm text-bark-muted mt-1 max-w-2xl">
              Upload family gatherings, ancestral heirlooms, homestead memories,
              and portraits — and pull any photo directly onto a relative&apos;s
              tree avatar with one tap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href={href("/tree")}
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-parchment-canvas px-4 py-2 font-label-md text-label-md text-primary hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-[17px] text-secondary">
                park
              </span>
              Family Map
            </Link>
            <button
              type="button"
              onClick={() => setShowUploadDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container transition"
            >
              <span className="material-symbols-outlined text-[18px] text-bronze-burnished">
                add_photo_alternate
              </span>
              {showUploadDrawer ? "Close Uploader" : "Upload Family Photo"}
            </button>
          </div>
        </div>

        {/* Category + Branch Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-variant/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                categoryFilter === "all"
                  ? "bg-primary text-on-primary"
                  : "bg-parchment-canvas text-on-surface-variant hover:bg-surface-container"
              }`}
            >
              All ({allPhotos.length})
            </button>
            {(Object.keys(CATEGORY_META) as GalleryCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(active ? "all" : cat)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-secondary text-on-secondary"
                      : "bg-parchment-canvas text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {meta.icon}
                  </span>
                  {meta.label}
                </button>
              );
            })}
          </div>

          <select
            value={branchFilter}
            onChange={(e) =>
              setBranchFilter(e.target.value as BranchSlug | "root" | "all")
            }
            aria-label="Filter gallery by branch"
            className="rounded-full border border-outline-variant bg-white px-3.5 py-1.5 text-xs font-semibold text-primary focus:border-primary focus:outline-none"
          >
            <option value="all">All Family Branches</option>
            <option value="root">Root · Progenitors</option>
            {(["daniel", "miriam", "caleb", "grace"] as BranchSlug[]).map(
              (slug) => (
                <option key={slug} value={slug}>
                  {BRANCH_ROMAN[slug]}: {branches[slug].name}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-semibold border ${
            feedback.type === "success"
              ? "bg-primary-fixed/60 border-primary/20 text-on-primary-fixed"
              : "bg-error-container border-error/30 text-on-error-container"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[17px]">
              {feedback.type === "success" ? "check_circle" : "error"}
            </span>
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Drawer */}
      {showUploadDrawer && (
        <form
          onSubmit={handleUploadSubmit}
          className="rounded-3xl border-2 border-secondary-container bg-parchment-canvas p-5 sm:p-6 shadow-md space-y-5"
        >
          <div className="flex items-center justify-between border-b border-branch-connector/60 pb-3">
            <div>
              <h2 className="font-headline-sm text-lg font-bold text-primary">
                Add Photo to the {surname} Gallery
              </h2>
              <p className="text-xs text-bark-muted">
                Upload general family memories or portraits. Optionally assign it
                straight to a family member&apos;s avatar.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleFilePicked}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={processingFile}
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary text-on-secondary px-4 py-2 text-xs font-bold shadow-xs hover:opacity-95"
            >
              <span className="material-symbols-outlined text-[16px]">
                upload_file
              </span>
              {processingFile ? "Optimizing…" : "Choose Photo from Device"}
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {/* Preview Box */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-branch-connector bg-surface-container-lowest p-4 min-h-[190px]">
              {uploadImageUrl ? (
                <div className="w-full space-y-2 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadImageUrl}
                    alt="Upload preview"
                    className="mx-auto max-h-44 rounded-xl object-cover shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setUploadImageUrl("")}
                    className="text-[11px] font-semibold text-error hover:underline"
                  >
                    Clear selected image
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-1.5 text-center text-bark-muted hover:text-primary"
                >
                  <span className="material-symbols-outlined text-4xl text-secondary">
                    cloud_upload
                  </span>
                  <span className="text-xs font-bold text-primary">
                    Tap to pick a JPEG, PNG, or WebP photo
                  </span>
                  <span className="text-[11px]">
                    Auto-resized in browser for fast loading
                  </span>
                </button>
              )}
            </div>

            {/* Metadata Inputs */}
            <div className="md:col-span-2 grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Photo Title *
                </label>
                <input
                  type="text"
                  required
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Sunday Lunch in Malolos, Lola's Wedding Portrait"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Year Taken (optional)
                </label>
                <input
                  type="text"
                  value={uploadYear}
                  onChange={(e) => setUploadYear(e.target.value)}
                  placeholder="e.g. 1978 or 2024"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Album / Category
                </label>
                <select
                  value={uploadCategory}
                  onChange={(e) =>
                    setUploadCategory(e.target.value as GalleryCategory)
                  }
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="gathering">Reunions &amp; Gatherings</option>
                  <option value="portrait">Portraits &amp; Avatars</option>
                  <option value="heirloom">Heirlooms &amp; Archives</option>
                  <option value="homestead">Homestead &amp; Places</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Family Branch Tag
                </label>
                <select
                  value={uploadBranch}
                  onChange={(e) =>
                    setUploadBranch(
                      e.target.value as BranchSlug | "root" | "all"
                    )
                  }
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="all">Whole Clan</option>
                  <option value="root">Root · Progenitors</option>
                  {(["daniel", "miriam", "caleb", "grace"] as BranchSlug[]).map(
                    (slug) => (
                      <option key={slug} value={slug}>
                        {BRANCH_ROMAN[slug]}: {branches[slug].name}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Also Set as Avatar For (optional)
                </label>
                <select
                  value={assignToPersonId}
                  onChange={(e) => setAssignToPersonId(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="">— Keep as gallery photo only —</option>
                  {sortedPeople.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} (“{getDisplayNickname(p)}”)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Shared By / Image URL Fallback
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={uploadedBy}
                    onChange={(e) => setUploadedBy(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={
                      uploadImageUrl.startsWith("data:") ? "" : uploadImageUrl
                    }
                    onChange={(e) => setUploadImageUrl(e.target.value)}
                    placeholder="Or https:// URL"
                    className="w-full rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Story / Caption
                </label>
                <textarea
                  rows={2}
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Who is in this photo, where was it taken, and why is it special?"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowUploadDrawer(false)}
              className="rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-semibold text-on-surface-variant"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">
                cloud_done
              </span>
              {submitting ? "Saving to Gallery…" : "Save to Family Gallery"}
            </button>
          </div>
        </form>
      )}

      {/* Gallery Photo Masonry / Grid */}
      {filteredPhotos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-branch-connector bg-parchment-canvas p-12 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-secondary">
            photo_album
          </span>
          <p className="font-headline-sm text-lg text-primary">
            No photos match this filter yet
          </p>
          <p className="text-xs text-bark-muted">
            Upload a portrait, family gathering, or heirloom snapshot to start
            building this album.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((item) => {
            const catMeta =
              CATEGORY_META[item.category] || CATEGORY_META.gathering;
            const linkedMembers = peopleUsingPhotoMap.get(item.imageUrl) || [];
            const branchBadge =
              item.branch === "all"
                ? "Whole Clan"
                : item.branch === "root"
                ? "Root · Progenitors"
                : `${branches[item.branch]?.name || item.branch}`;

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-3xl border border-surface-variant bg-surface-container-lowest shadow-sm hover:shadow-md hover:border-secondary/60 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActivePhotoId(item.id);
                    setQuickAssignPersonId("");
                  }}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-surface-container text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 backdrop-blur-xs px-2.5 py-0.5 text-[10px] font-bold text-white">
                      <span className="material-symbols-outlined text-[12px]">
                        {catMeta.icon}
                      </span>
                      {catMeta.label}
                    </span>
                    {item.yearTaken && (
                      <span className="rounded-full bg-secondary-fixed/95 px-2.5 py-0.5 text-[10px] font-bold text-on-secondary-fixed">
                        {item.yearTaken}
                      </span>
                    )}
                    {getSampleImageLabel(item.imageUrl) && (
                      <span className="rounded-full bg-black/80 border border-bronze-burnished/60 px-2.5 py-0.5 text-[10px] font-bold text-[#ffddae]">
                        {getSampleImageLabel(item.imageUrl)}
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-secondary">
                      <span>{branchBadge}</span>
                      {item.uploadedBy && (
                        <span className="truncate text-bark-muted">
                          via {item.uploadedBy}
                        </span>
                      )}
                    </div>
                    <h3 className="font-headline-sm text-base font-bold text-primary mt-0.5">
                      {item.title}
                    </h3>
                    {item.caption && (
                      <p className="mt-1 line-clamp-2 text-xs text-bark-muted leading-relaxed">
                        {item.caption}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-surface-variant/70 flex items-center justify-between gap-2">
                    {linkedMembers.length > 0 ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar
                          name={linkedMembers[0].fullName}
                          photoUrl={linkedMembers[0].photoUrl}
                          branch={linkedMembers[0].branch}
                          size="sm"
                        />
                        <span className="truncate text-[11px] font-semibold text-primary">
                          Avatar:{" "}
                          {linkedMembers
                            .map((m) => getDisplayNickname(m))
                            .join(", ")}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-bark-muted">
                        Archive photo
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setActivePhotoId(item.id);
                        setQuickAssignPersonId("");
                      }}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-parchment-canvas border border-branch-connector px-3 py-1 text-[11px] font-bold text-primary hover:bg-secondary-fixed/50 transition"
                    >
                      <span className="material-symbols-outlined text-[13px] text-secondary">
                        account_circle
                      </span>
                      Use as Avatar
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox & One-Click "Pull as Member Avatar" Modal */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
          onPointerDown={(e) => {
            backdropPressedRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropPressedRef.current && e.target === e.currentTarget) {
              setActivePhotoId(null);
            }
            backdropPressedRef.current = false;
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePhoto.title}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-background border border-surface-variant shadow-2xl"
          >
            <div className="relative bg-black flex items-center justify-center max-h-[52vh] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.imageUrl}
                alt={activePhoto.title}
                className="max-h-[52vh] w-auto object-contain"
              />
              <button
                type="button"
                aria-label="Close photo"
                onClick={() => setActivePhotoId(null)}
                className="absolute top-3 right-3 h-9 w-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-secondary">
                    <span>
                      {CATEGORY_META[activePhoto.category]?.label || "Archive"}
                    </span>
                    {activePhoto.yearTaken && (
                      <>
                        <span>•</span>
                        <span>{activePhoto.yearTaken}</span>
                      </>
                    )}
                    {activePhoto.uploadedBy && (
                      <>
                        <span>•</span>
                        <span className="text-bark-muted font-normal">
                          Shared by {activePhoto.uploadedBy}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="font-headline-md text-xl text-primary mt-0.5">
                    {activePhoto.title}
                  </h2>
                  {activePhoto.caption && (
                    <p className="mt-1.5 text-sm text-on-surface leading-relaxed">
                      {activePhoto.caption}
                    </p>
                  )}
                </div>

                {activePhoto.id.startsWith(AVATAR_ID_PREFIX) ? null : (
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(activePhoto.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-error/30 px-3 py-1 text-xs font-semibold text-error hover:bg-error-container/40"
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      delete
                    </span>
                    Delete
                  </button>
                )}
              </div>

              {/* Pull Photo to Any Relative's Avatar */}
              <div className="rounded-2xl border border-secondary-container bg-parchment-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-label-md text-xs font-bold uppercase tracking-wider text-primary">
                    Pull This Photo as a Profile Avatar
                  </p>
                  <p className="text-xs text-bark-muted">
                    Select any family member to immediately set this gallery
                    photo as their avatar on the Family Map and profiles.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={quickAssignPersonId}
                    onChange={(e) => setQuickAssignPersonId(e.target.value)}
                    className="rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs font-semibold text-primary focus:border-primary focus:outline-none"
                  >
                    <option value="">Choose relative…</option>
                    {sortedPeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} (“{getDisplayNickname(p)}”)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!quickAssignPersonId || assigningAvatar}
                    onClick={() => handleAssignPhotoAsAvatar(activePhoto)}
                    className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary shadow-xs hover:bg-primary-container disabled:opacity-50"
                  >
                    {assigningAvatar ? "Applying…" : "Set Avatar"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
