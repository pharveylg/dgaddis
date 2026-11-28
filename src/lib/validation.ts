export type ImageKind = "registration-avatar" | "avatar" | "banner";

const DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const MAX_LENGTHS: Record<ImageKind, number> = {
  "registration-avatar": 620_000, // ~600 KB encoded text
  avatar: 1_550_000, // ~1.5 MB so gallery photos can also be assigned as avatars
  banner: 1_550_000, // ~1.5 MB encoded text
};

export function validateImageUrl(
  input: unknown,
  kind: ImageKind = "avatar"
): { ok: true; value: string } | { ok: false; error: string } {
  if (input === undefined || input === null) {
    return { ok: true, value: "" };
  }
  if (typeof input !== "string") {
    return { ok: false, error: "Image URL must be a text string." };
  }
  const trimmed = input.trim();
  if (trimmed === "") {
    return { ok: true, value: "" };
  }

  // Block dangerous schemes or SVG explicitly
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:image/svg") ||
    lower.startsWith("data:text/") ||
    lower.includes("<script")
  ) {
    return {
      ok: false,
      error:
        "SVG, script URLs and unsafe data URLs are blocked. Use JPG, PNG, WebP or GIF.",
    };
  }

  // Local /images/... path
  if (trimmed.startsWith("/")) {
    if (!trimmed.startsWith("/images/") || trimmed.includes("..")) {
      return {
        ok: false,
        error: "Local image paths must stay under /images/ without '..'.",
      };
    }
    return { ok: true, value: trimmed };
  }

  // Data URL
  if (lower.startsWith("data:")) {
    if (!DATA_URL_REGEX.test(trimmed)) {
      return {
        ok: false,
        error:
          "Invalid uploaded image format. Only base64 JPEG, PNG, WebP or GIF images are accepted.",
      };
    }
    const maxLen = MAX_LENGTHS[kind];
    if (trimmed.length > maxLen) {
      return {
        ok: false,
        error: `Encoded image exceeds the size limit (${Math.round(
          maxLen / 1000
        )} KB). Please upload a smaller image.`,
      };
    }
    return { ok: true, value: trimmed };
  }

  // External HTTP/HTTPS URL
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        ok: false,
        error: "External image URLs must start with https:// or http://.",
      };
    }
    if (parsed.pathname.toLowerCase().endsWith(".svg")) {
      return {
        ok: false,
        error: "SVG images are not allowed. Use JPG, PNG, WebP or GIF.",
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      error:
        "Please enter a valid https:// image URL, upload a photo, or leave blank.",
    };
  }
}

export function validateYearField(
  raw: unknown,
  fieldName: string
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  const str = String(raw).trim();
  if (str === "") return { ok: true, value: "" };
  if (/death/i.test(fieldName) && /^passed$/i.test(str)) {
    return { ok: true, value: "Passed" };
  }
  if (!/^\d{2,4}$/.test(str)) {
    return {
      ok: false,
      error: `${fieldName} must be 2 to 4 digits (e.g. 1936), or left blank.`,
    };
  }
  return { ok: true, value: str };
}
