import { ReplacePhoto } from "@/features/media/replace-photo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Trash2,
  Eye,
  EyeOff,
  Star,
  X,
  Pencil,
  Link2,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminCategoriesQuery } from "@/lib/queries";
import { parseVariants, removeStoragePaths, variantUrl } from "@/lib/images";
import "@/components/admin/media-admin.css";
import { PhotoUploadPanel } from "@/components/admin/photo-upload-queue";
import { WebpOptimizer } from "@/components/admin/webp-optimizer";
import { publishedPhotoLibraryQuery } from "@/lib/published-portfolio";

export const Route = createFileRoute("/admin/images")({
  component: AdminImages,
});

/** The permanent public route of a photograph — always derived from its public id. */
function publicPhotoPath(shortId: string) {
  return `/photo/${shortId}`;
}

async function copyPublicLink(shortId: string) {
  const url = `${window.location.origin}${publicPhotoPath(shortId)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Public link copied");
  } catch {
    toast.error(url);
  }
}

// Every managed photo, fetched in pages: the shared query stops at 500.
const adminImagesQuery = {
  queryKey: ["images", "admin-all"],
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const page = (from: number) =>
      supabase.from("images").select("*, categories(name, slug), subcategories(name, slug)")
        .order("created_at", { ascending: false }).order("id").range(from, from + 999);
    const all: NonNullable<Awaited<ReturnType<typeof page>>["data"]> = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await page(from);
      if (error) throw error;
      all.push(...(data ?? []));
      if ((data?.length ?? 0) < 1000) return all;
    }
  },
};

function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

/** Deletes the rows first, then their files, so the site never points at a missing photo. */
async function deletePhotos(ids: string[]) {
  const rows: { storage_path: string | null; variants: unknown }[] = [];
  for (const part of chunks(ids, 100)) {
    const { data, error } = await supabase.from("images").delete().in("id", part).select("storage_path,variants");
    if (error) throw error;
    rows.push(...(data ?? []));
  }
  const inUse = new Set<string | null>();
  for (const part of chunks(rows.flatMap((row) => row.storage_path ?? []), 30)) {
    const { data, error } = await supabase.from("images").select("storage_path").in("storage_path", part);
    if (error) throw error;
    data?.forEach((row) => inUse.add(row.storage_path));
  }
  await removeStoragePaths(rows.filter((row) => !row.storage_path || !inUse.has(row.storage_path)).flatMap((row) =>
    [row.storage_path ?? "", ...Object.values(parseVariants(row.variants)).map((variant) => variant.path)]));
}

function AdminImages() {
  const qc = useQueryClient();
  const managed = useQuery(adminImagesQuery);
  const bundled = useQuery(publishedPhotoLibraryQuery);
  const { data: categories = [] } = useQuery(adminCategoriesQuery);
  const [filterCat, setFilterCat] = useState("");
  const [status, setStatus] = useState<"all" | "live" | "hidden" | "featured">("all");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<"all" | "managed" | "bundled">("all");
  const [viewing, setViewing] = useState<any | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [arranging, setArranging] = useState(false);
  const [working, setWorking] = useState(false);
  const [limit, setLimit] = useState(48);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const managedPhotos = (managed.data ?? []).map((photo) => ({ ...photo, bundled: false as const }));
    const ids = new Set(managedPhotos.filter((photo) => !photo.hidden).map((photo) => photo.short_id));
    const bundledPhotos = (bundled.data ?? [])
      .filter((photo) => source === "bundled" || !ids.has(photo.short_id))
      .map((photo) => ({ ...photo, bundled: true as const }));
    const photos = source === "managed" ? managedPhotos : source === "bundled" ? bundledPhotos : [...managedPhotos, ...bundledPhotos];
    return photos.filter((img) => {
      if (filterCat && img.categories?.slug !== filterCat) return false;
      const hidden = "hidden" in img && Boolean(img.hidden);
      if (status === "live" && hidden) return false;
      if (status === "hidden" && !hidden) return false;
      if (status === "featured" && !("featured" in img && img.featured)) return false;
      const tags = "tags" in img ? img.tags : undefined;
      const caption = "caption" in img ? img.caption : undefined;
      return !term || [img.title, caption, img.alt_text, img.categories?.name, img.subcategories?.name, ...(tags ?? [])]
        .filter(Boolean).join(" ").toLowerCase().includes(term);
    });
  }, [managed.data, bundled.data, filterCat, status, search, source]);

  const shown = filtered.slice(0, limit);
  const selectable = filtered.filter((photo) => !photo.bundled);
  const categoriesForFilter = new Map<string, string>();
  for (const photo of bundled.data ?? []) {
    if (photo.categories.slug && photo.categories.name) categoriesForFilter.set(photo.categories.slug, photo.categories.name);
  }
  for (const category of categories) categoriesForFilter.set(category.slug, category.name);

  function filter(change: () => void) {
    change();
    setSelected(new Set());
    setLimit(48);
    setArranging(false);
  }

  function refresh() {
    qc.invalidateQueries({ queryKey: ["images"] });
    qc.invalidateQueries({ queryKey: ["photo"] });
    qc.invalidateQueries({ queryKey: ["taxonomy"] });
  }

  function toggleOne(id: string) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }

  async function updateImage(id: string, patch: any) {
    if (patch.hidden === false && managed.data?.find((photo) => photo.id === id)?.hidden && !confirm("Publish this photo to the website? Confirm it is approved for public use.")) return false;
    const { error } = await supabase.from("images").update(patch).eq("id", id);
    if (error) {
      toast.error(error.message);
      return false;
    }
    refresh();
    return true;
  }

  async function remove(ids: string[]) {
    const what = ids.length === 1 ? "this photograph" : `${ids.length} photographs`;
    if (!ids.length || !confirm(`Permanently delete ${what} and the stored files? A category cover or page that uses one will lose its picture. This cannot be undone.`)) return;
    setWorking(true);
    try {
      await deletePhotos(ids);
      toast.success(`Deleted ${ids.length} photograph(s)`);
    } catch (error) {
      toast.error(`Delete was not fully completed: ${(error as Error).message}`);
    } finally {
      setSelected(new Set());
      setWorking(false);
      refresh();
    }
  }

  async function bulkUpdate(patch: any) {
    if (selected.size === 0) return;
    if (patch.hidden === false && !confirm(`Publish ${selected.size} photo(s)? Confirm they are approved for public use.`)) return;
    setWorking(true);
    let done = 0;
    for (const part of chunks(Array.from(selected), 100)) {
      const { error } = await supabase.from("images").update(patch).in("id", part);
      if (error) {
        toast.error(`${done} updated, then: ${error.message}`);
        break;
      }
      done += part.length;
    }
    setWorking(false);
    if (done === selected.size) {
      toast.success(`Updated ${done} photograph(s)`);
      setSelected(new Set());
    }
    refresh();
  }

  const canArrange = Boolean(filterCat) && managed.data?.some((photo) => photo.categories?.slug === filterCat);
  const count = (hidden: boolean) => managed.data?.filter((photo) => photo.hidden === hidden).length ?? "—";

  return (
    <div className="ma-page" data-owner-uploads="enabled">
      <header className="ma-head">
        <div><h1>Your <em>photographs</em></h1>
          <p>Add a folder of photos, sort them into categories and choose what visitors see. Customer originals stay under Jobs.</p></div>
        <a href="/portfolios" target="_blank" rel="noreferrer" className="studio-secondary">View public portfolio</a>
      </header>
      <div className="ma-stats" aria-label="Photo counts">
        <div><strong>{count(false)}</strong><span>Uploaded and live</span></div>
        <div><strong>{count(true)}</strong><span>Drafts and hidden</span></div>
        <div><strong>{bundled.data?.length ?? "—"}</strong><span>Built-in website archive</span></div>
      </div>
      <PhotoUploadPanel />
      <WebpOptimizer />

      <div className="ma-toolbar">
        <select className="studio-field" aria-label="Photo source" value={source} onChange={(e) => filter(() => setSource(e.target.value as typeof source))}>
          <option value="all">All photos</option><option value="managed">My uploads</option><option value="bundled">Website archive</option>
        </select>
        <select className="studio-field" aria-label="Filter by gallery category" value={filterCat} onChange={(e) => filter(() => setFilterCat(e.target.value))}>
          <option value="">All categories</option>
          {[...categoriesForFilter].map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
        </select>
        <select className="studio-field" aria-label="Filter by status" value={status} onChange={(e) => filter(() => setStatus(e.target.value as typeof status))}>
          <option value="all">Any status</option><option value="live">Live</option><option value="hidden">Draft or hidden</option><option value="featured">Featured</option>
        </select>
        <input type="search" className="studio-field" value={search} aria-label="Search photos" placeholder="Search title, caption, tag…"
          onChange={(e) => filter(() => setSearch(e.target.value))} />
        <button type="button" className="studio-secondary" disabled={!selectable.length || arranging} onClick={() => setSelected(new Set(selectable.map((photo) => photo.id)))}>
          Select all {selectable.length}
        </button>
        <button type="button" className="studio-secondary" disabled={!canArrange} aria-pressed={arranging}
          title={canArrange ? undefined : "Choose a category with uploaded photos first"}
          onClick={() => { setSelected(new Set()); setArranging(!arranging); }}>
          <ArrowUpDown className="size-4" aria-hidden /> Arrange order
        </button>
      </div>

      {source !== "bundled" && managed.isError && <p role="alert" className="ma-notice mb-4">Your uploaded photos couldn’t load. <button className="underline" onClick={() => void managed.refetch()}>Try again</button></p>}
      {source !== "managed" && bundled.isError && <p role="alert" className="ma-notice mb-4">The website archive couldn’t load. <button className="underline" onClick={() => void bundled.refetch()}>Try again</button></p>}

      {selected.size > 0 && (
        <div className="ma-bulk" role="toolbar" aria-label="Actions for selected photos">
          <strong>{selected.size} selected{working ? " · working…" : ""}</strong>
          <fieldset disabled={working} className="contents">
            <button type="button" className="studio-secondary" onClick={() => bulkUpdate({ hidden: false })}><Eye className="size-4" aria-hidden /> Publish</button>
            <button type="button" className="studio-secondary" onClick={() => bulkUpdate({ hidden: true })}><EyeOff className="size-4" aria-hidden /> Hide</button>
            <button type="button" className="studio-secondary" onClick={() => bulkUpdate({ featured: true })}><Star className="size-4" aria-hidden /> Feature</button>
            <button type="button" className="studio-secondary" onClick={() => bulkUpdate({ featured: false })}>Unfeature</button>
            <BulkAssign categories={categories} onApply={(patch) => bulkUpdate(patch)} />
            <button type="button" className="studio-secondary ma-danger ml-auto" onClick={() => remove(Array.from(selected))}><Trash2 className="size-4" aria-hidden /> Delete</button>
            <button type="button" className="studio-icon" aria-label="Clear selection" onClick={() => setSelected(new Set())}><X className="size-4" /></button>
          </fieldset>
        </div>
      )}

      {arranging ? (
        <ArrangeOrder
          photos={(managed.data ?? []).filter((photo) => photo.categories?.slug === filterCat)
            .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || b.created_at.localeCompare(a.created_at))}
          onDone={() => { setArranging(false); refresh(); }}
        />
      ) : (
        <ul className="ma-grid">
          {shown.map((img: any) => (
            <li key={`${img.bundled ? "archive" : "managed"}-${img.id}`} className="ma-tile" data-selected={selected.has(img.id)} data-hidden={Boolean(img.hidden)}>
              <button type="button" className="block w-full" aria-label={`Preview ${img.title || "photograph"}`} onClick={() => setViewing(img)}>
                <img className="ma-thumb" src={variantUrl(img, "thumbnail")} alt={img.alt_text || img.title || ""} loading="lazy" decoding="async" width={400} height={500} />
              </button>
              {!img.bundled && <label className="ma-check">
                <input type="checkbox" checked={selected.has(img.id)} onChange={() => toggleOne(img.id)} aria-label={`Select ${img.title || "photograph"}`} />
              </label>}
              <div className="ma-tile-body">
                <p className="font-semibold">{img.title || img.categories?.name || "Untitled"}</p>
                <p className="text-muted-foreground">{[img.categories?.name, img.subcategories?.name, img.theme].filter(Boolean).join(" · ")}</p>
                <span className="ma-badge mt-1" data-tone={img.hidden ? "muted" : undefined}>{img.hidden ? "Hidden" : img.bundled ? "Archive" : img.featured ? "Featured" : "Live"}</span>
                <div className="ma-actions">
                  {!img.bundled && <>
                    <button type="button" className="studio-icon" title="Edit" aria-label="Edit photo" onClick={() => setEditing(img)}><Pencil className="size-3.5" /></button>
                    <button type="button" className="studio-icon" title={img.hidden ? "Publish" : "Hide"} aria-label={img.hidden ? "Publish photo" : "Hide photo"} onClick={() => updateImage(img.id, { hidden: !img.hidden })}>{img.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
                    <button type="button" className="studio-icon" title="Feature" aria-label="Feature photo" aria-pressed={Boolean(img.featured)} onClick={() => updateImage(img.id, { featured: !img.featured })}><Star className="size-3.5" fill={img.featured ? "currentColor" : "none"} /></button>
                    <button type="button" className="studio-icon ma-danger" title="Delete" aria-label="Delete photo" onClick={() => remove([img.id])}><Trash2 className="size-3.5" /></button>
                  </>}
                  {!img.hidden && <button type="button" className="studio-icon" title="Copy public link" aria-label="Copy public link" onClick={() => copyPublicLink(img.short_id)}><Link2 className="size-3.5" /></button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!arranging && filtered.length > limit && <button type="button" className="studio-secondary mt-4" onClick={() => setLimit(limit + 48)}>Show more photos ({filtered.length - limit} left)</button>}
      {filtered.length === 0 && (
        <div className="ma-empty">
          <p className="ma-title text-2xl">{managed.isLoading || bundled.isLoading ? "Loading photos…" : "No photographs match"}</p>
          <p className="text-sm">{search || filterCat || status !== "all" ? "Try clearing the search or filters." : "Drop a folder above to start."}</p>
        </div>
      )}

      {viewing && (
        <div role="dialog" aria-modal="true" aria-label="Photo preview" className="fixed inset-0 z-[130] bg-black/90 grid place-items-center p-6"
          onClick={() => setViewing(null)} onKeyDown={(e) => { if (e.key === "Escape") setViewing(null); }}>
          <button type="button" autoFocus className="absolute top-4 right-4 text-white p-3" onClick={() => setViewing(null)}>Close preview</button>
          <img src={variantUrl(viewing, "original")} alt={viewing.alt_text || viewing.title || "Photo preview"} className="max-w-full max-h-[85vh] object-contain" />
        </div>
      )}
      {editing && (
        <EditDialog
          img={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSave={async (patch: any) => {
            if (await updateImage(editing.id, patch)) setEditing(null);
          }}
          onReplaced={(image: any) => {
            setEditing(image);
            refresh();
          }}
        />
      )}
    </div>
  );
}

/** Drag (or use the arrows) to set the order photos appear in one category. */
function ArrangeOrder({ photos, onDone }: { photos: any[]; onDone: () => void }) {
  const [list, setList] = useState(photos);
  const [dragging, setDragging] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  function move(from: number, to: number) {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    setList(next);
  }

  async function save() {
    setSaving(true);
    const changed = list.map((photo, i) => ({ photo, i })).filter(({ photo, i }) => photo.display_order !== i);
    for (const part of chunks(changed, 10)) {
      const results = await Promise.all(part.map(({ photo, i }) => supabase.from("images").update({ display_order: i }).eq("id", photo.id)));
      const failed = results.find((result) => result.error);
      if (failed) {
        setSaving(false);
        return toast.error(`Order was not fully saved: ${failed.error!.message}`);
      }
    }
    toast.success("New order saved");
    onDone();
  }

  return (
    <div>
      <div className="ma-bulk">
        <strong>Drag photos into the order visitors should see</strong>
        <button type="button" className="studio-secondary ml-auto" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save order"}</button>
      </div>
      <ol className="ma-grid">
        {list.map((photo, i) => (
          <li key={photo.id} className="ma-tile" draggable onDragStart={() => setDragging(i)} onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (dragging !== null) move(dragging, i); setDragging(null); }}>
            <img className="ma-thumb" src={variantUrl(photo, "thumbnail")} alt={photo.alt_text || photo.title || ""} loading="lazy" />
            <div className="ma-actions justify-center p-2">
              <button type="button" className="studio-icon" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft className="size-3.5" /></button>
              <span className="self-center text-xs tabular-nums">{i + 1}</span>
              <button type="button" className="studio-icon" aria-label={`Move photo ${i + 1} later`} disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><ArrowRight className="size-3.5" /></button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function EditDialog({ img, categories, onClose, onSave, onReplaced }: any) {
  const [title, setTitle] = useState(img.title ?? "");
  const [caption, setCaption] = useState(img.caption ?? "");
  const [altText, setAltText] = useState(img.alt_text ?? "");
  const [description, setDescription] = useState(img.description ?? "");
  const [categoryId, setCategoryId] = useState(img.category_id ?? "");
  const [subcategoryId, setSubcategoryId] = useState(img.subcategory_id ?? "");
  const [tags, setTags] = useState((img.tags ?? []).join(", "));
  const [theme, setTheme] = useState(img.theme ?? "");
  const [displayOrder, setDisplayOrder] = useState(img.display_order ?? 0);

  const { data: subs = [] } = useQuery({
    queryKey: ["subs-for-edit", categoryId],
    queryFn: async () => {
      if (!categoryId) return [];
      const { data } = await supabase
        .from("subcategories")
        .select("*")
        .eq("category_id", categoryId)
        .order("display_order");
      return data ?? [];
    },
    enabled: !!categoryId,
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[130] bg-onyx/70 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-cream max-w-2xl w-full max-h-[90vh] overflow-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-onyx/10">
          <p className="eyebrow text-gold">Edit photograph</p>
          <button onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>
        <div className="grid md:grid-cols-2 gap-0">
          <div>
            <img
              src={variantUrl(img, "large")}
              alt={img.alt_text || "Current photo"}
              className="w-full h-64 object-contain"
            />
            <ReplacePhoto image={img} onReplaced={onReplaced} />
          </div>
          <div className="p-6 space-y-3 text-sm">
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">
                Title (shown to visitors)
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full border border-onyx/15 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">Caption</span>
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full border border-onyx/15 px-3 py-2"
                placeholder="Short line under the photo"
              />
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">
                Alt text (SEO / accessibility)
              </span>
              <input
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                className="w-full border border-onyx/15 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">
                Description (internal notes)
              </span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full border border-onyx/15 px-3 py-2"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="eyebrow text-muted-foreground block mb-1">Category</span>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubcategoryId("");
                  }}
                  className="w-full border border-onyx/15 px-3 py-2 bg-white"
                >
                  <option value="">—</option>
                  {categories.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="eyebrow text-muted-foreground block mb-1">Subcategory</span>
                <select
                  value={subcategoryId}
                  onChange={(e) => setSubcategoryId(e.target.value)}
                  className="w-full border border-onyx/15 px-3 py-2 bg-white"
                >
                  <option value="">—</option>
                  {subs.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">Theme (optional)</span>
              <input
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-full border border-onyx/15 px-3 py-2"
                placeholder="e.g. Princess Theme"
              />
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">
                Public link (permanent)
              </span>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={`/photo/${img.short_id}`}
                  className="w-full border border-onyx/15 px-3 py-2 font-mono text-xs bg-white/60"
                />
                <button
                  onClick={() => copyPublicLink(img.short_id)}
                  className="px-3 py-2 text-xs uppercase tracking-widest border border-onyx/15 hover:border-gold"
                >
                  Copy
                </button>
              </div>
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">
                Tags (comma separated)
              </span>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="w-full border border-onyx/15 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="eyebrow text-muted-foreground block mb-1">Display order</span>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value))}
                className="w-full border border-onyx/15 px-3 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs uppercase tracking-widest border border-onyx/15"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  onSave({
                    title: title.trim() || null,
                    caption: caption.trim() || null,
                    alt_text: altText.trim() || null,
                    description: description.trim() || null,
                    category_id: categoryId || null,
                    subcategory_id: subcategoryId || null,
                    theme: theme.trim() || null,
                    tags: tags
                      .split(",")
                      .map((t: string) => t.trim())
                      .filter(Boolean),
                    display_order: displayOrder,
                  })
                }
                className="px-4 py-2 text-xs uppercase tracking-widest bg-onyx text-cream hover:bg-gold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Assign a category (and a matching subcategory) to every selected photograph. */
function BulkAssign({ categories, onApply }: { categories: any[]; onApply: (patch: any) => void }) {
  const [cat, setCat] = useState("");
  const [sub, setSub] = useState("");

  const { data: subs = [] } = useQuery({
    queryKey: ["subs-for-bulk", cat],
    queryFn: async () => {
      if (!cat) return [];
      const { data } = await supabase
        .from("subcategories")
        .select("*")
        .eq("category_id", cat)
        .order("display_order");
      return data ?? [];
    },
    enabled: !!cat,
  });

  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor="bulk-cat">
        Assign category
      </label>
      <select
        id="bulk-cat"
        value={cat}
        onChange={(e) => {
          setCat(e.target.value);
          setSub("");
        }}
        className="studio-field text-[#272923]"
      >
        <option value="">Move to category…</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="bulk-sub">
        Assign subcategory
      </label>
      <select
        id="bulk-sub"
        value={sub}
        onChange={(e) => setSub(e.target.value)}
        disabled={!cat}
        className="studio-field text-[#272923]"
      >
        <option value="">Subcategory…</option>
        {subs.map((s: any) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <button
        onClick={() => cat && onApply({ category_id: cat, subcategory_id: sub || null })}
        disabled={!cat}
        type="button"
        className="studio-secondary"
      >
        Apply
      </button>
    </div>
  );
}
