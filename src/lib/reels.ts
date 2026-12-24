/**
 * Cinematic Reels — data access + storage helpers.
 *
 * Reels reuse the existing architecture: the `packages` table stays the single
 * source of truth for pricing, `categories` for service taxonomy, and the
 * centralised WhatsApp utility in `@/lib/site` for every enquiry message.
 */
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { removeStoragePaths } from "@/lib/images";

export type ReelRow = Database["public"]["Tables"]["reels"]["Row"];

export type Reel = ReelRow & {
  categories?: { name: string; slug: string } | null;
  packages?: { name: string; slug: string; price: number | null; currency: string } | null;
};

/** Older reels live in this Supabase bucket; new uploads go to Cloudflare R2. */
export const REEL_BUCKET = "reels";

const REEL_FIELDS =
  "id,short_id,title,description,video_url,poster_url,aspect_ratio,category_id,package_id,location,featured,published,display_order,created_at";

const REEL_SELECT = `${REEL_FIELDS}, categories(name,slug), packages(name,slug,price,currency)`;
const WITH_PREVIEW = `${REEL_SELECT}, preview_url`;

// The existing catalogue stays readable until the additive migration is applied.
async function selectAvailableReelFields<T>(
  fetch: (fields: string) => PromiseLike<{ data: T; error: { code: string; message: string } | null }>,
) {
  const result = await fetch(WITH_PREVIEW);
  return result.error &&
    ["42703", "PGRST204"].includes(result.error.code) &&
    result.error.message.includes("preview_url")
    ? fetch(REEL_SELECT)
    : result;
}

/** Public showcase — only published reels, in curated order. */
export const publishedReelsQuery = queryOptions({
  queryKey: ["reels", "published"],
  queryFn: async (): Promise<Reel[]> => {
    const { data, error } = await selectAvailableReelFields((fields) =>
      supabase.from("reels").select(fields).eq("published", true)
        .order("display_order").order("created_at", { ascending: false }),
    );
    if (error) throw error;
    return (data ?? []) as unknown as Reel[];
  },
});

export const reelByShortIdQuery = (shortId: string) =>
  queryOptions({
    queryKey: ["reel", shortId],
    queryFn: async (): Promise<Reel | null> => {
      const { data, error } = await selectAvailableReelFields((fields) =>
        supabase.from("reels").select(fields).eq("short_id", shortId)
          .eq("published", true).maybeSingle(),
      );
      if (error) throw error;
      return (data ?? null) as unknown as Reel | null;
    },
  });

/** Admin list — every reel, published or not. */
export const adminReelsQuery = queryOptions({
  queryKey: ["reels", "admin"],
  queryFn: async (): Promise<Reel[]> => {
    const { data, error } = await supabase
      .from("reels")
      .select(`*, categories(name,slug), packages(name,slug,price,currency)`)
      .order("display_order")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as Reel[];
  },
});

/** The two canonical cinematic packages, read from the shared packages table. */
export const CINEMATIC_SLUGS = ["studio-cinematic-reel", "outdoor-cinematic-reel"] as const;

export type CinematicPackage = Database["public"]["Tables"]["packages"]["Row"] & {
  package_features?: { id: string; label: string }[] | null;
};

export const cinematicPackagesQuery = queryOptions({
  queryKey: ["packages", "cinematic"],
  queryFn: async (): Promise<CinematicPackage[]> => {
    const { data, error } = await supabase
      .from("packages")
      .select("*, package_features(*)")
      .in("slug", CINEMATIC_SLUGS as unknown as string[])
      .order("price");
    if (error) throw error;
    return (data ?? []) as unknown as CinematicPackage[];
  },
});

export function isStudioPackage(slug: string) {
  return slug === "studio-cinematic-reel";
}

/* -------------------------------------------------------------------------- */
/* Presentation helpers                                                        */
/* -------------------------------------------------------------------------- */

/** Aspect ratio as a CSS value; guards against odd CMS input. */
export function aspectValue(ratio?: string | null): string {
  const r = (ratio ?? "9:16").trim();
  return /^\d+\s*:\s*\d+$/.test(r) ? r.replace(/\s/g, "").replace(":", " / ") : "9 / 16";
}

/** Never surface camera filenames such as VID_1234 to a visitor. */
export function publicReelTitle(reel: { title?: string | null; categories?: { name: string } | null }) {
  const raw = (reel.title ?? "").trim();
  const looksTechnical =
    !raw ||
    /^(vid|mvi|dsc|img|mov|clip|movie|reel)[\s_-]*\d+$/i.test(raw) ||
    !/[a-z]{3,}/i.test(raw.replace(/\.(mp4|mov|webm|m4v)$/i, ""));
  if (looksTechnical) return reel.categories?.name ? `${reel.categories.name} Cinematic Reel` : "Cinematic Reel";
  return raw.replace(/\.(mp4|mov|webm|m4v)$/i, "");
}

/* -------------------------------------------------------------------------- */
/* Storage (admin only)                                                        */
/* -------------------------------------------------------------------------- */

export const MAX_REEL_BYTES = 50 * 1024 * 1024;

/** Removes the files behind reel links, whether they are in R2 or the older Supabase buckets. */
export async function removeReelFiles(urls: (string | null | undefined)[]) {
  const gallery: string[] = [];
  const reels: string[] = [];
  for (const url of urls) {
    if (!url) continue;
    if (url.startsWith("/media/")) gallery.push(`r2://${url.slice(7)}`);
    else {
      const match = /\/storage\/v1\/object\/(?:sign|public)\/(gallery|reels)\/([^?]+)/.exec(url);
      if (match) (match[1] === "reels" ? reels : gallery).push(decodeURIComponent(match[2]!));
    }
  }
  await removeStoragePaths(gallery);
  if (reels.length) {
    const { error } = await supabase.storage.from(REEL_BUCKET).remove(reels);
    if (error) throw error;
  }
}

/** Explains why a video may play badly for visitors. Empty when it looks fine. */
export async function videoWarnings(file: File): Promise<string[]> {
  const warnings: string[] = [];
  if (file.size > 15 * 1024 * 1024)
    warnings.push(`Large file (${Math.round(file.size / 1048576)} MB): it will start slowly on phones. Export at 1080p, about 8 Mbps.`);
  if (file.type === "video/mp4") {
    // The codec name sits in the MP4 header, which is at the start or the end of the file.
    const edge = 4 * 1024 * 1024;
    const text = new TextDecoder("latin1").decode(await file.slice(0, edge).arrayBuffer()) +
      new TextDecoder("latin1").decode(await file.slice(Math.max(edge, file.size - edge)).arrayBuffer());
    if (!/avc[13]/.test(text))
      warnings.push("This does not look like H.264 video, so some phones will not play it. Export as MP4 (H.264).");
  }
  return warnings;
}

/** Grabs a still frame from a video for its poster. Rejects if this browser cannot decode it. */
export async function capturePoster(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const once = (name: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Could not read a frame from this video")), 15000);
      video.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
      video.addEventListener("error", () => { clearTimeout(timer); reject(new Error("This browser cannot play the video")); }, { once: true });
    });
  try {
    const loaded = once("loadeddata");
    video.src = url;
    await loaded;
    const seeked = once("seeked");
    video.currentTime = Math.min(1, (video.duration || 0) / 2) || 0.01;
    await seeked;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const frame = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!frame) throw new Error("Could not read a frame from this video");
    return frame;
  } finally {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
