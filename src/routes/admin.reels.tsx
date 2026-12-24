import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Film, Loader2, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminCategoriesQuery, packagesQuery } from "@/lib/queries";
import type { Database } from "@/integrations/supabase/types";
import { adminReelsQuery, capturePoster, MAX_REEL_BYTES, removeReelFiles, videoWarnings, type Reel } from "@/lib/reels";
import { MEDIA_SETUP, mediaStatus, optimizeSiteImage, uploadMedia } from "@/lib/images";
import "@/components/admin/media-admin.css";

export const Route = createFileRoute("/admin/reels")({
  head: () => ({ meta: [{ title: "Cinematic Reels — Admin" }] }),
  component: AdminReels,
});

type Draft = Partial<Reel> & { id?: string };
type FileField = "video_url" | "preview_url" | "poster_url";
const FILE_FIELDS: FileField[] = ["video_url", "preview_url", "poster_url"];

function AdminReels() {
  const qc = useQueryClient();
  const { data: reels = [], isLoading, isError, refetch } = useQuery(adminReelsQuery);
  const { data: categories = [] } = useQuery(adminCategoriesQuery);
  const { data: packages = [] } = useQuery(packagesQuery);
  const storage = useQuery({ queryKey: ["media-status"], queryFn: () => mediaStatus(), retry: false });
  const unbound = storage.data?.bound === false;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [original, setOriginal] = useState<Draft>({});
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["reels"] });
  };
  const cleanUp = (urls: (string | null | undefined)[]) =>
    removeReelFiles(urls).catch(() => toast.warning("The reel was updated, but some old files could not be removed."));

  function open(next: Draft) {
    setOriginal(next);
    setUploaded([]);
    setWarnings([]);
    setDraft(next);
  }

  /** Closing without saving throws away whatever was uploaded in this session. */
  function close() {
    if (busy || save.isPending) return;
    if (uploaded.length && !confirm("Discard this reel’s unsaved uploads?")) return;
    void cleanUp(uploaded);
    setDraft(null);
  }

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      if (d.published && !d.video_url) throw new Error("Upload a playable video before publishing.");
      const payload = {
        title: d.title?.trim() || "Untitled reel",
        description: d.description ?? null,
        video_url: d.video_url ?? null,
        ...(d.preview_url !== undefined && { preview_url: d.preview_url }),
        video_path: d.video_path ?? null,
        poster_url: d.poster_url ?? null,
        poster_path: d.poster_path ?? null,
        aspect_ratio: d.aspect_ratio || "9:16",
        category_id: d.category_id || null,
        package_id: d.package_id || null,
        location: d.location ?? null,
        featured: Boolean(d.featured),
        published: Boolean(d.published),
        display_order: d.display_order ?? reels.length,
      };
      const { error } = d.id
        ? await supabase.from("reels").update(payload).eq("id", d.id)
        : await supabase.from("reels").insert(payload);
      if (error) throw error;
    },
    onSuccess: (_result, d) => {
      const kept = new Set(FILE_FIELDS.map((field) => d[field]));
      void cleanUp([...uploaded, ...FILE_FIELDS.map((field) => original[field])].filter((url) => !kept.has(url)));
      toast.success("Reel saved");
      setDraft(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (reel: Reel) => {
      const { error } = await supabase.from("reels").delete().eq("id", reel.id);
      if (error) throw error;
      await cleanUp(FILE_FIELDS.map((field) => reel[field]));
    },
    onSuccess: () => {
      toast.success("Reel deleted");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function patch(id: string, values: Database["public"]["Tables"]["reels"]["Update"]) {
    const { error } = await supabase.from("reels").update(values).eq("id", id);
    if (error) toast.error(error.message);
    invalidate();
  }

  const sorted = [...reels].sort((a, b) => a.display_order - b.display_order);

  async function move(from: number, to: number) {
    const list = [...sorted];
    list.splice(to, 0, ...list.splice(from, 1));
    await Promise.all(list.map((reel, i) => reel.display_order === i ? null : patch(reel.id, { display_order: i })));
  }

  function keep(field: FileField, url: string) {
    setUploaded((list) => [...list, url]);
    setDraft((d) => d && { ...d, [field]: url });
  }

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    try {
      await task();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const onVideo = (file: File) => run("video", async () => {
    if (!["video/mp4", "video/webm"].includes(file.type)) throw new Error("Choose an MP4 or WebM video. Export a MOV as MP4 first.");
    if (file.size > MAX_REEL_BYTES) throw new Error("This video is over 50 MB. Export it at 1080p with a lower bitrate.");
    setWarnings(await videoWarnings(file));
    const { path, url } = await uploadMedia(file);
    keep("video_url", url);
    setDraft((d) => d && { ...d, video_path: path });
    try {
      keep("poster_url", await optimizeSiteImage(await capturePoster(file)));
      toast.success("Video uploaded and poster captured");
    } catch {
      toast.warning("Video uploaded. A poster could not be captured, so please add one yourself.");
    }
  });

  const onPreview = (file: File) => run("preview", async () => {
    if (!["video/mp4", "video/webm"].includes(file.type) || file.size > 750_000)
      throw new Error("Choose an MP4 or WebM hover clip smaller than 750 KB.");
    keep("preview_url", (await uploadMedia(file)).url);
    toast.success("Hover clip uploaded");
  });

  const onPoster = (file: File) => run("poster", async () => {
    keep("poster_url", await optimizeSiteImage(file));
    setDraft((d) => d && { ...d, poster_path: null });
    toast.success("Poster uploaded");
  });

  const picker = (label: string, accept: string, onFile: (file: File) => void) => (
    <label className="studio-secondary cursor-pointer focus-within:outline focus-within:outline-2">
      {label}
      <input type="file" accept={accept} className="sr-only" disabled={busy !== null || unbound} onChange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (file) onFile(file);
      }} />
    </label>
  );

  return (
    <div className="ma-page">
      <header className="ma-head">
        <div>
          <h1>Cinematic <em>reels</em></h1>
          <p>Upload a 1080p MP4 and the poster picture is made for you. Published reels appear on the website.</p>
        </div>
        <button type="button" onClick={() => open({ aspect_ratio: "9:16", published: false })} className="studio-primary">
          <Plus className="size-4" aria-hidden /> New reel
        </button>
      </header>
      {unbound && <p role="alert" className="ma-notice mb-4">{MEDIA_SETUP}</p>}

      {isError ? (
        <p role="alert" className="ma-notice">Reels couldn’t load. <button className="underline" onClick={() => void refetch()}>Try again</button></p>
      ) : isLoading ? (
        <p className="text-muted-foreground" role="status">Loading reels…</p>
      ) : sorted.length === 0 ? (
        <div className="ma-empty"><Film className="size-7 mx-auto mb-3" aria-hidden />No reels yet. Add your first cinematic film.</div>
      ) : (
        <ul className="ma-reels">
          {sorted.map((r, i) => (
            <li key={r.id} className="ma-tile">
              {r.poster_url
                ? <img className="ma-reel-media" src={r.poster_url} alt={`Poster for ${r.title}`} loading="lazy" />
                : <div className="ma-reel-media grid place-items-center text-white/70"><Film className="size-7" aria-hidden /></div>}
              <div className="ma-tile-body">
                <p className="font-semibold">{r.title}</p>
                <p className="text-muted-foreground">{[r.categories?.name, r.packages?.name].filter(Boolean).join(" · ") || `/reel/${r.short_id}`}</p>
                <div className="ma-actions items-center">
                  <span className="ma-badge mr-auto" data-tone={r.published ? undefined : "muted"}>{r.published ? "Published" : r.video_url ? "Draft" : "Needs video"}</span>
                  <button type="button" className="studio-secondary" disabled={!r.published && !r.video_url} onClick={() => patch(r.id, { published: !r.published })}>{r.published ? "Unpublish" : "Publish"}</button>
                </div>
                <div className="ma-actions">
                  <button type="button" className="studio-icon" aria-label="Edit reel" onClick={() => open(r)}><Pencil className="size-3.5" /></button>
                  <button type="button" className="studio-icon" aria-label="Feature as hero film" aria-pressed={r.featured} onClick={() => patch(r.id, { featured: !r.featured })}><Star className="size-3.5" fill={r.featured ? "currentColor" : "none"} /></button>
                  <button type="button" className="studio-icon" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft className="size-3.5" /></button>
                  <button type="button" className="studio-icon" aria-label="Move later" disabled={i === sorted.length - 1} onClick={() => move(i, i + 1)}><ArrowRight className="size-3.5" /></button>
                  <button type="button" className="studio-icon ma-danger ml-auto" aria-label="Delete reel" onClick={() => { if (confirm(`Delete “${r.title}” and its video files? This cannot be undone.`)) remove.mutate(r); }}><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {draft && (
        <div className="ma-drawer" onClick={close} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
          <div role="dialog" aria-modal="true" aria-label={draft.id ? "Edit reel" : "New reel"} className="space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="ma-title text-2xl">{draft.id ? "Edit reel" : "New reel"}</h2>
              <button type="button" autoFocus className="studio-icon" aria-label="Close" onClick={close}><X className="size-4" /></button>
            </div>

            <div className="ma-drop">
              {draft.video_url
                ? <video key={draft.video_url} src={draft.video_url} poster={draft.poster_url ?? undefined} controls playsInline preload="metadata" />
                : <p><strong>Step 1: the video.</strong><br />MP4 (H.264) up to 50 MB.</p>}
              {busy === "video" && <p role="status" className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden /> Uploading… keep this open</p>}
              {picker(draft.video_url ? "Replace video" : "Upload video", "video/mp4,video/webm", onVideo)}
              {warnings.map((warning) => <p key={warning} role="alert" className="ma-notice">{warning}</p>)}
            </div>

            <label className="ma-field">Title
              <input className="studio-field" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="ma-field">Description
              <textarea className="studio-field" rows={3} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="ma-field">Category
                <select className="studio-field" value={draft.category_id ?? ""} onChange={(e) => setDraft({ ...draft, category_id: e.target.value || null })}>
                  <option value="">None</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="ma-field">Package sold with it
                <select className="studio-field" value={draft.package_id ?? ""} onChange={(e) => setDraft({ ...draft, package_id: e.target.value || null })}>
                  <option value="">None</option>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="ma-field">Shape
                <select className="studio-field" value={draft.aspect_ratio ?? "9:16"} onChange={(e) => setDraft({ ...draft, aspect_ratio: e.target.value })}>
                  <option value="9:16">Vertical 9:16</option>
                  <option value="4:5">Portrait 4:5</option>
                  <option value="1:1">Square 1:1</option>
                  <option value="16:9">Landscape 16:9</option>
                </select>
              </label>
              <label className="ma-field">Location
                <input className="studio-field" value={draft.location ?? ""} onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
              </label>
            </div>

            <div className="ma-drop">
              <p><strong>Poster picture</strong> shown before the video plays.</p>
              {draft.poster_url && <img src={draft.poster_url} alt="Current poster" />}
              {picker(busy === "poster" ? "Uploading…" : draft.poster_url ? "Choose a different poster" : "Upload poster", "image/jpeg,image/png,image/webp", onPoster)}
            </div>

            <div className="ma-drop">
              <p><strong>Hover clip (optional)</strong><br />3–5 silent seconds, under 750 KB.</p>
              {picker(busy === "preview" ? "Uploading…" : draft.preview_url ? "Replace hover clip" : "Upload hover clip", "video/mp4,video/webm", onPreview)}
              {draft.preview_url && <button type="button" className="underline" onClick={() => setDraft({ ...draft, preview_url: null })}>Remove hover clip</button>}
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(draft.featured)} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} />
                Featured (hero film)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} />
                Published
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="button" className="studio-primary" disabled={save.isPending || busy !== null} onClick={() => save.mutate(draft)}>
                {save.isPending ? "Saving…" : "Save reel"}
              </button>
              <button type="button" className="studio-secondary" disabled={busy !== null} onClick={close}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
