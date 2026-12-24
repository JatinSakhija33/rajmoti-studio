/**
 * Shared image pipeline: decode -> strip EXIF -> resize -> WebP -> upload.
 *
 * All encoding happens in the browser (Canvas). The server runtime is a
 * Cloudflare Worker where native image libraries (sharp) are unavailable.
 */
import { supabase } from "@/integrations/supabase/client";

export const BUCKET = "gallery"; // older Supabase photos; new uploads go to R2
export function validatePhoto(file: Blob) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPG, PNG or WebP photo.");
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw new Error("Choose a photo between 1 byte and 25 MB.");
}
export type VariantKey = "thumbnail" | "medium" | "large" | "original";

export const VARIANT_WIDTHS: Record<VariantKey, number> = {
  thumbnail: 400,
  medium: 800,
  large: 1600,
  original: 2560,
};

export const VARIANT_ORDER: VariantKey[] = ["thumbnail", "medium", "large", "original"];

export const WEBP_QUALITY: Record<VariantKey, number> = {
  thumbnail: 0.80,
  medium: 0.84,
  large: 0.90,
  original: 0.92,
};

const GALLERY_BYTE_LIMITS: Partial<Record<VariantKey, number>> = {
  thumbnail: 50 * 1024,
  medium: 100 * 1024,
};

export type StoredVariant = {
  path: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
};

export type ImageVariants = Partial<Record<VariantKey, StoredVariant>>;

export type EncodedVariant = {
  key: VariantKey;
  blob: Blob;
  width: number;
  height: number;
};

export type ProcessedImage = {
  variants: EncodedVariant[];
  width: number;
  height: number;
  dominantColor: string;
  totalBytes: number;
};

/** Minimal shape every gallery consumer relies on. */
export type GalleryImageLike = {
  id?: string;
  image_url: string;
  thumbnail_url?: string | null;
  variants?: unknown;
  width?: number | null;
  height?: number | null;
  dominant_color?: string | null;
  title?: string | null;
  alt_text?: string | null;
  caption?: string | null;
  short_id?: string | null;
};

/* -------------------------------------------------------------------------- */
/* Encoding                                                                    */
/* -------------------------------------------------------------------------- */

function isVariantRecord(v: unknown): v is StoredVariant {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o["url"] === "string" && typeof o["path"] === "string";
}

/** Safely read the `variants` jsonb column into a typed object. */
export function parseVariants(raw: unknown): ImageVariants {
  if (typeof raw !== "object" || raw === null) return {};
  const src = raw as Record<string, unknown>;
  const out: ImageVariants = {};
  for (const key of VARIANT_ORDER) {
    const v = src[key];
    if (isVariantRecord(v)) {
      out[key] = {
        path: v.path,
        url: v.url,
        width: typeof v.width === "number" ? v.width : 0,
        height: typeof v.height === "number" ? v.height : 0,
        bytes: typeof v.bytes === "number" ? v.bytes : 0,
      };
    }
  }
  return out;
}

async function decode(source: Blob): Promise<ImageBitmap> {
  // `from-image` applies the EXIF orientation; re-encoding then drops all EXIF.
  try {
    return await createImageBitmap(source, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Could not decode this photo. Export a valid JPG, PNG or WebP copy and try again.");
  }
}

function scaledSize(w: number, h: number, maxEdge: number): { width: number; height: number } {
  const longEdge = Math.max(w, h);
  if (longEdge <= maxEdge) return { width: w, height: h };
  const ratio = maxEdge / longEdge;
  return { width: Math.max(1, Math.round(w * ratio)), height: Math.max(1, Math.round(h * ratio)) };
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

async function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality),
  );
  if (!blob || blob.type !== "image/webp") throw new Error("This browser could not encode WebP");
  return blob;
}

async function encodeVariant(
  bitmap: ImageBitmap,
  base: { width: number; height: number },
  key: VariantKey,
): Promise<EncodedVariant> {
  const limit = GALLERY_BYTE_LIMITS[key];
  // Keep detail-rich large and full-screen copies at high quality. For the
  // two small browsing copies, reduce dimensions before using very low WebP
  // quality (which can introduce visible facial artifacts).
  const quality = limit ? [WEBP_QUALITY[key], 0.76, 0.68, 0.60] : [WEBP_QUALITY[key]];
  let edge = Math.min(Math.max(base.width, base.height), VARIANT_WIDTHS[key]);
  const canvas = makeCanvas(1, 1);
  try {
    while (true) {
      const { width, height } = scaledSize(base.width, base.height, edge);
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable in this browser");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, width, height);
      for (const level of quality) {
        const blob = await canvasToWebp(canvas, level);
        if (!limit || blob.size <= limit) return { key, blob, width, height };
      }
      if (edge === 1) throw new Error("Could not create a small WebP for the gallery");
      edge = Math.max(1, Math.floor(edge * 0.8));
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function readDominantColor(bitmap: ImageBitmap): string {
  const c = makeCanvas(1, 1);
  const ctx = c.getContext("2d");
  if (!ctx) return "#e8e2d4";
  ctx.drawImage(bitmap, 0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(r ?? 232)}${hex(g ?? 226)}${hex(b ?? 212)}`;
}

/**
 * Turn any source image (File or downloaded Blob) into the four WebP variants.
 * Never returns the raw original.
 */
export async function processImage(source: Blob): Promise<ProcessedImage> {
  validatePhoto(source);
  const bitmap = await decode(source);
  if (bitmap.width * bitmap.height > 80_000_000) {
    bitmap.close();
    throw new Error("Photo exceeds 80 megapixels. Export a smaller copy first.");
  }
  try {
    const dominantColor = readDominantColor(bitmap);
    const base = scaledSize(bitmap.width, bitmap.height, VARIANT_WIDTHS.original);

    const variants: EncodedVariant[] = [];
    let totalBytes = 0;

    for (const key of VARIANT_ORDER) {
      const variant = await encodeVariant(bitmap, base, key);
      totalBytes += variant.blob.size;
      variants.push(variant);
    }

    return { variants, width: base.width, height: base.height, dominantColor, totalBytes };
  } finally {
    bitmap.close();
  }
}

/* -------------------------------------------------------------------------- */
/* Storage                                                                     */
/* -------------------------------------------------------------------------- */

export const MEDIA_SETUP =
  "Photo and video storage is not set up yet. In Cloudflare open Workers & Pages → this project → Settings → Bindings, add an R2 bucket with the variable name MEDIA, then redeploy. Nothing was lost.";

async function mediaRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session?.access_token ?? ""}`);
  const response = await fetch(url, { ...init, headers });
  const body = await response.json().catch(() => null);
  if (body?.setup) throw Object.assign(new Error(MEDIA_SETUP), { setup: true });
  if (!response.ok || !body) throw new Error(body?.error ?? `Media upload failed (${response.status})`);
  return body as T;
}

export type MediaStatus = { bound: boolean; bytes?: number; files?: number; partial?: boolean };
export const mediaStatus = (usage = false) =>
  mediaRequest<MediaStatus>(usage ? "/api/media?usage=1" : "/api/media");

/** Stores one WebP or video in Cloudflare R2 and returns its permanent same-site link. */
export async function uploadMedia(file: Blob): Promise<{ path: string; url: string }> {
  const { key } = await mediaRequest<{ key: string }>("/api/media", {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  return { path: `r2://${key}`, url: `/media/${key}` };
}

/** Uploads every encoded variant; removes the ones already written if any fails. */
export async function uploadVariants(processed: ProcessedImage): Promise<ImageVariants> {
  const results = await Promise.allSettled(processed.variants.map((v) => uploadMedia(v.blob)));
  const stored: ImageVariants = {};
  results.forEach((result, i) => {
    const v = processed.variants[i]!;
    if (result.status === "fulfilled")
      stored[v.key] = { ...result.value, width: v.width, height: v.height, bytes: v.blob.size };
  });
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    await removeStoragePaths(Object.values(stored).map((v) => v.path)).catch(() => {});
    throw failed.reason;
  }
  return stored;
}

/** Deletes R2 objects (r2://) and older Supabase gallery objects. */
export async function removeStoragePaths(paths: string[]): Promise<void> {
  const unique = [...new Set(paths.filter(Boolean))];
  const keys = unique.filter((path) => path.startsWith("r2://")).map((path) => path.slice(5));
  const legacy = unique.filter((path) => !path.startsWith("r2://"));
  for (let i = 0; i < keys.length; i += 500) {
    await mediaRequest("/api/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys: keys.slice(i, i + 500) }),
    });
  }
  for (let i = 0; i < legacy.length; i += 500) {
    const { error } = await supabase.storage.from(BUCKET).remove(legacy.slice(i, i + 500));
    if (error) throw error;
  }
}

/** Full pipeline for a newly chosen file. Returns row-ready metadata. */
export async function optimizeAndUpload(
  file: Blob,
): Promise<{
  variants: ImageVariants;
  width: number;
  height: number;
  bytes: number;
  dominant_color: string;
  storage_path: string;
  image_url: string;
  thumbnail_url: string;
}> {
  const processed = await processImage(file);
  const variants = await uploadVariants(processed);
  const original = variants.original;
  const thumb = variants.thumbnail;
  if (!original || !thumb) throw new Error("Optimization did not produce the required sizes");
  return {
    variants,
    width: processed.width,
    height: processed.height,
    bytes: processed.totalBytes,
    dominant_color: processed.dominantColor,
    storage_path: original.path,
    image_url: original.url,
    thumbnail_url: thumb.url,
  };
}

/* -------------------------------------------------------------------------- */
/* Reading — responsive selection                                              */
/* -------------------------------------------------------------------------- */

/** Best URL for a requested size, gracefully falling back on legacy rows. */
export function variantUrl(img: GalleryImageLike, key: VariantKey): string {
  const v = parseVariants(img.variants);
  const exact = v[key];
  if (exact) return exact.url;
  // Fall back through progressively larger sizes, then legacy columns.
  const idx = VARIANT_ORDER.indexOf(key);
  for (let i = idx + 1; i < VARIANT_ORDER.length; i++) {
    const next = v[VARIANT_ORDER[i] as VariantKey];
    if (next) return next.url;
  }
  for (let i = idx - 1; i >= 0; i--) {
    const prev = v[VARIANT_ORDER[i] as VariantKey];
    if (prev) return prev.url;
  }
  if (key === "thumbnail" && img.thumbnail_url) return img.thumbnail_url;
  return img.image_url;
}

/** srcset built from whichever variants exist; empty for legacy rows. */
export function variantSrcSet(
  img: GalleryImageLike,
  keys: VariantKey[] = ["thumbnail", "medium", "large"],
): string | undefined {
  const v = parseVariants(img.variants);
  const candidates = new Map<number, string>();
  for (const key of keys) {
    const entry = v[key];
    if (entry && entry.width > 0) candidates.set(entry.width, entry.url);
  }
  return candidates.size > 1
    ? [...candidates].map(([width, url]) => `${url} ${width}w`).join(", ")
    : undefined;
}

export function isOptimized(img: { variants?: unknown; optimized_at?: string | null }): boolean {
  if (img.optimized_at) return true;
  const v = parseVariants(img.variants);
  return Boolean(v.thumbnail && v.original);
}

export function formatBytes(n: number): string {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

/**
 * Optimize and upload the WebP size used by a site-content slot.
 */
export async function optimizeSiteImage(
  file: Blob,
  size: "original" | "medium" = "original",
): Promise<string> {
  const processed = await processImage(file);
  const variant = processed.variants.find((item) => item.key === size);
  if (!variant) throw new Error("Could not create the optimized image");
  return (await uploadMedia(variant.blob)).url;
}

/* -------------------------------------------------------------------------- */
/* Public-facing titles                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Returns a human-readable title, or null when the stored value looks like a
 * camera/upload filename (e.g. "DSC 1747 copy", "IMG_2024", "021").
 * Visitors must never see technical filenames; storage paths stay untouched.
 */
export function publicImageTitle(title?: string | null): string | null {
  const raw = (title ?? "").trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/\.(jpe?g|png|webp|heic|tiff?|gif|raw|cr2|nef|arw)$/i, "")
    .replace(/\b(copy|final|edit(ed)?|export|small|large|original|scan)\b/gi, " ")
    .replace(/\b(dsc|dscn|img|imgp|pxl|dji|gopr|mvimg|photo|image|file|untitled|_mg)\b/gi, " ")
    .replace(/[\d_\-#()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Needs at least one real word of 3+ letters to count as a human title.
  if (!/[a-z]{3,}/i.test(cleaned)) return null;
  return raw;
}
