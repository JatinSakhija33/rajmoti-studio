import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { packagesQuery, adminCategoriesQuery } from "@/lib/queries";
import { formatPrice } from "@/lib/site";
import { useState } from "react";
import { sessionCatalogueQuery, type SessionPackage } from "@/lib/session-catalogue";
import { saveSetting } from "@/lib/studio-settings";
import { backendKey, backendUrl, backendConfigured, liveBackend } from "@/lib/backend-mode";
import { SESSION_SETTING_KEY } from "../../shared/session-catalogue.js";

export const Route = createFileRoute("/admin/packages")({
  component: AdminPackages,
});

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function AdminPackages() {
  const qc = useQueryClient();
  const { data: packages = [] } = useQuery(packagesQuery);
  const { data: categories = [] } = useQuery(adminCategoriesQuery);

  async function addPackage() {
    const name = prompt("Package name?");
    if (!name) return;
    const { error } = await supabase.from("packages").insert({ name, slug: slugify(name) + "-" + Date.now().toString(36), description: "", price: 0 });
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["packages"] });
  }
  async function updatePkg(id: string, patch: any) {
    const { error } = await supabase.from("packages").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["packages"] });
  }
  async function delPkg(id: string) {
    if (!confirm("Delete this package?")) return;
    const { error } = await supabase.from("packages").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["packages"] });
  }
  async function addFeature(packageId: string) {
    const feature = prompt("Feature?");
    if (!feature) return;
    const { error } = await supabase.from("package_features").insert({ package_id: packageId, feature });
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["packages"] });
  }
  async function delFeature(id: string) {
    const { error } = await supabase.from("package_features").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["packages"] });
  }

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Session packages</h1>
          <p className="mt-1 text-sm text-muted-foreground">Change prices and inclusions, then press Save.</p>
        </div>
        <Link to="/packages" target="_blank" className="studio-secondary">View packages page</Link>
      </header>

      <PublishedPackages />

      <div className="mb-3 mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Portfolio page packages</h2>
          <p className="text-sm text-muted-foreground">Shown under the matching category on portfolio pages. Each field saves when you leave it.</p>
        </div>
        <button onClick={addPackage} className="studio-secondary"><Plus className="size-4" /> Add package</button>
      </div>
      {!packages.length && <p className="studio-empty">No portfolio page packages yet.</p>}
      <div className="space-y-4">
        {packages.map((p: any) => (
          <div key={p.id} className="bg-white border border-onyx/10 p-6">
            <div className="grid md:grid-cols-12 gap-4 mb-4">
              <input defaultValue={p.name} onBlur={(e) => e.target.value !== p.name && updatePkg(p.id, { name: e.target.value })} className="md:col-span-3 border border-onyx/10 px-3 py-2 text-sm font-display text-lg" />
              <select defaultValue={p.category_id ?? ""} onChange={(e) => updatePkg(p.id, { category_id: e.target.value || null })} className="md:col-span-3 border border-onyx/10 px-3 py-2 text-sm bg-white">
                <option value="">No category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input type="number" defaultValue={p.price ?? 0} onBlur={(e) => updatePkg(p.id, { price: Number(e.target.value) })} className="md:col-span-2 border border-onyx/10 px-3 py-2 text-sm" />
              <input defaultValue={p.currency} onBlur={(e) => updatePkg(p.id, { currency: e.target.value })} className="md:col-span-1 border border-onyx/10 px-3 py-2 text-sm" />
              <label className="md:col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" defaultChecked={p.featured} onChange={(e) => updatePkg(p.id, { featured: e.target.checked })} />
                Featured
              </label>
              <button onClick={() => delPkg(p.id)} className="md:col-span-1 text-destructive justify-self-end"><Trash2 className="size-4" /></button>
            </div>
            <textarea defaultValue={p.description ?? ""} onBlur={(e) => e.target.value !== p.description && updatePkg(p.id, { description: e.target.value })} className="w-full border border-onyx/10 px-3 py-2 text-sm mb-4" rows={2} placeholder="Description" />
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              <label className="text-xs">
                <span className="eyebrow text-muted-foreground block mb-1">Duration</span>
                <input defaultValue={p.duration ?? ""} placeholder="e.g. 2 hours" onBlur={(e) => e.target.value !== (p.duration ?? "") && updatePkg(p.id, { duration: e.target.value || null })} className="w-full border border-onyx/10 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs">
                <span className="eyebrow text-muted-foreground block mb-1">Edited photos</span>
                <input type="number" min={0} defaultValue={p.photos_count ?? ""} placeholder="e.g. 40" onBlur={(e) => updatePkg(p.id, { photos_count: e.target.value ? Number(e.target.value) : null })} className="w-full border border-onyx/10 px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="border-t border-onyx/10 pt-4">
              <div className="flex justify-between items-center mb-2">
                <p className="eyebrow text-muted-foreground">Features · {formatPrice(p.price, p.currency)}</p>
                <button onClick={() => addFeature(p.id)} className="eyebrow text-gold">+ Add</button>
              </div>
              <ul className="space-y-1">
                {(p.package_features ?? []).map((f: any) => (
                  <li key={f.id} className="flex items-center justify-between text-sm">
                    <span>· {f.feature}</span>
                    <button onClick={() => delFeature(f.id)} className="text-destructive"><Trash2 className="size-3" /></button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PublishedPackages() {
  const { data, isPending } = useQuery(sessionCatalogueQuery);
  if (isPending || !data) return <p role="status" className="studio-empty">Loading your packages…</p>;
  return <PublishedForm initial={data} />;
}

function PublishedForm({ initial }: { initial: SessionPackage[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const change = (id: string, patch: Partial<SessionPackage>) =>
    setDraft((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const value = draft.map(({ id, name, price, gownPrice, features, description }) => ({
        id, name: name.trim(), price, gownPrice, description,
        features: features.map((f) => f.trim()).filter(Boolean),
      }));
      await saveSetting(SESSION_SETTING_KEY, value);
      await qc.invalidateQueries({ queryKey: sessionCatalogueQuery.queryKey });
      setSaved(draft);
      toast.success("Packages saved");
      // Visitors are not signed in: confirm the database lets them read what was just saved.
      if (liveBackend && backendConfigured) {
        const response = await fetch(backendUrl + "/rest/v1/settings?select=key&key=eq." + SESSION_SETTING_KEY, { headers: { apikey: backendKey } });
        setHidden(response.ok && !(await response.json()).length);
      }
    } catch (error) {
      toast.error(error && typeof error === "object" && "message" in error ? String(error.message) : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      {hidden && <p role="alert" className="studio-notice">Saved, but visitors cannot see these changes yet. Ask your developer to apply the “public session packages” database update.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {draft.map((item) => (
          <fieldset key={item.id} className="studio-panel grid min-w-0 content-start gap-3">
            <legend className="sr-only">{item.name}</legend>
            <label className="studio-label">Package name
              <input required maxLength={80} className="studio-field" value={item.name} onChange={(e) => change(item.id, { name: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="studio-label">Price (₹)
                <input required type="number" inputMode="numeric" min={1} max={1000000} step={1} className="studio-field" value={item.price || ""} onChange={(e) => change(item.id, { price: Number(e.target.value) })} />
              </label>
              {item.gownPrice !== undefined && <label className="studio-label">Gown extra (₹)
                <input required type="number" inputMode="numeric" min={1} max={1000000} step={1} className="studio-field" value={item.gownPrice || ""} onChange={(e) => change(item.id, { gownPrice: Number(e.target.value) })} />
              </label>}
            </div>
            <label className="studio-label">Short description <span>(leave empty to keep the current one)</span>
              <input maxLength={300} className="studio-field" value={item.description ?? ""} onChange={(e) => change(item.id, { description: e.target.value })} />
            </label>
            <label className="studio-label">What’s included <span>(one per line)</span>
              <textarea required rows={Math.max(3, item.features.length + 1)} className="studio-field" value={item.features.join("\n")} onChange={(e) => change(item.id, { features: e.target.value.split("\n").slice(0, 12) })} />
            </label>
          </fieldset>
        ))}
      </div>
      <div className="studio-savebar">
        <span className="text-sm text-muted-foreground" role="status">{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <button type="submit" className="studio-primary" disabled={!dirty || saving}>{saving ? "Saving…" : "Save packages"}</button>
      </div>
    </form>
  );
}
