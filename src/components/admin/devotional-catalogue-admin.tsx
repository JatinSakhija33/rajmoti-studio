import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { DevotionalDeity, DevotionalPricingRow } from "../../../shared/devotional-catalogue";

type CataloguePayload = {
  source: "supabase" | "seed";
  deities: DevotionalDeity[];
  pricing: DevotionalPricingRow[];
};

async function ownerPost(body: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in as studio owner to save devotional catalogue changes.");
  const res = await fetch("/api/owner/devotional-catalogue", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(payload.error || "Could not save devotional catalogue update.");
  return payload;
}

export function DevotionalCatalogueAdmin() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [deityId, setDeityId] = useState("");
  const [deityName, setDeityName] = useState("");
  const [deityRegion, setDeityRegion] = useState<"saurashtra" | "all_india">("saurashtra");
  const [deitySubtitle, setDeitySubtitle] = useState("");
  const [deityImage, setDeityImage] = useState("");
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const query = useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Could not load devotional catalogue.");
      return (await res.json()) as CataloguePayload;
    },
  });

  async function saveDeity(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await ownerPost({
        action: "upsert_deity",
        id: deityId || deityName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        name: deityName,
        region_group: deityRegion,
        subtitle: deitySubtitle,
        image_url: deityImage.trim() || null,
      });
      toast.success("Deity portrait saved.");
      setDeityId("");
      setDeityName("");
      setDeitySubtitle("");
      setDeityImage("");
      await qc.invalidateQueries({ queryKey: ["devotional-catalogue"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save deity.");
    } finally {
      setBusy(false);
    }
  }

  async function removeDeity(id: string) {
    setBusy(true);
    try {
      await ownerPost({ action: "delete_deity", id });
      toast.success("Deity removed from active selector.");
      await qc.invalidateQueries({ queryKey: ["devotional-catalogue"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove deity.");
    } finally {
      setBusy(false);
    }
  }

  async function savePriceRow(row: DevotionalPricingRow) {
    const nextPrice = Number(priceDrafts[row.id] ?? row.price_inr);
    setBusy(true);
    try {
      await ownerPost({
        action: "upsert_pricing",
        ...row,
        price_inr: nextPrice,
      });
      toast.success(`${row.size_label} (${row.finish_label}) updated to ₹${nextPrice}.`);
      await qc.invalidateQueries({ queryKey: ["devotional-catalogue"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update price.");
    } finally {
      setBusy(false);
    }
  }

  const data = query.data;

  return (
    <section className="mt-10 space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="ed-kicker">Devotional, Memorial &amp; Mandir Frames</p>
          <h2 className="font-display text-2xl">Backend Pricing Matrix &amp; Deity Manager</h2>
          <p className="text-xs text-muted-foreground">
            Source: {data?.source === "supabase" ? "Live Supabase database" : "Seeded defaults (apply migration 20261215010000 for live DB writes)"}
          </p>
        </div>
      </div>

      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-base font-semibold">Size &amp; Finish Pricing Matrix</h3>
            <div className="divide-y divide-stone-200 rounded-xl border border-stone-200">
              {data.pricing.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-stone-900">
                      {row.size_label} · {row.finish_label}
                    </p>
                    <p className="text-stone-500">SKU: {row.sku}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>₹</span>
                    <input
                      type="number"
                      min={1}
                      aria-label={`Price for ${row.size_label} ${row.finish_label}`}
                      value={priceDrafts[row.id] ?? String(row.price_inr)}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                      }
                      className="w-24 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void savePriceRow(row)}
                      className="studio-secondary"
                    >
                      <Save size={13} /> Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-base font-semibold">
              Pre-loaded Deities ({data.deities.length})
            </h3>
            <form onSubmit={saveDeity} className="grid gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Deity Name (e.g. Shree Ashapura Maa)"
                value={deityName}
                onChange={(e) => setDeityName(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 sm:col-span-2"
              />
              <select
                value={deityRegion}
                onChange={(e) => setDeityRegion(e.target.value as "saurashtra" | "all_india")}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
              >
                <option value="saurashtra">Local &amp; Saurashtra Favorite</option>
                <option value="all_india">All-India Devotional Favorite</option>
              </select>
              <input
                type="text"
                placeholder="Dham / Subtitle (e.g. Mata no Madh)"
                value={deitySubtitle}
                onChange={(e) => setDeitySubtitle(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                placeholder="Portrait URL (e.g. /deities/dwarkadhish.jpg)"
                value={deityImage}
                onChange={(e) => setDeityImage(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 sm:col-span-2"
              />
              <button type="submit" disabled={busy} className="studio-primary sm:col-span-2">
                <Plus size={14} /> Add / Update Deity Portrait
              </button>
            </form>

            <ul className="max-h-72 divide-y divide-stone-200 overflow-y-auto rounded-xl border border-stone-200 text-xs">
              {data.deities.map((deity) => (
                <li key={deity.id} className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-stone-900">{deity.name}</p>
                    <p className="text-stone-500">
                      {deity.region_group === "saurashtra" ? "Saurashtra" : "All-India"} · {deity.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removeDeity(deity.id)}
                    className="text-stone-500 hover:text-destructive"
                    aria-label={`Remove ${deity.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
