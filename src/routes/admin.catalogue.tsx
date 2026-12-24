import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DevotionalCatalogueAdmin } from "@/components/admin/devotional-catalogue-admin";
import {
  catalogueProductsQuery,
  publishCatalogueProducts,
  type PublishedProducts,
} from "@/features/catalogue/catalogue-products";
import { cataloguePricesQuery, publishCataloguePrices, useCataloguePrices } from "@/features/catalogue/catalogue-prices";
import { ProductPhoto } from "@/features/catalogue/ProductPhoto";
import { categories, exportCatalogue, seedProducts, useCatalogue, type Product } from "@/features/catalogue/store";
import "@/features/catalogue/shop.css";

export const Route = createFileRoute("/admin/catalogue")({
  head: () => ({ meta: [{ title: "Catalogue manager — Rajmoti Studio" }] }),
  component: Manager,
});

type Editing = { product: Product; revision: string | null; priceRevision: string | null; isNew: boolean };

const variantFields = ["size", "finish", "thickness"] as const;
const detailFields = {
  type: "Product type", material: "Material", shape: "Shape", printing: "Printing method",
  usage: "Usage", photoCapacity: "Photo capacity", production: "Preparation information",
  availability: "Availability",
} as const;
const listFields = {
  personalisation: "Personalisation options", orderTypes: "Order types", packaging: "Packaging",
  orientation: "Orientation", delivery: "Collection / delivery",
} as const;

function newProduct(): Product {
  const id = `NEW-${Date.now().toString(36).toUpperCase()}`;
  return {
    ...structuredClone(seedProducts[0]),
    id, name: "", category: "frames", type: "", material: "", description: "", image: "",
    imageKind: "", visible: true,
    variants: [{ id: id + "-01", size: "", metric: null, thickness: "", finish: "", price: null, status: "" }],
  };
}

function Manager() {
  const products = useCatalogue().filter((p) => p.id !== "DEVOTIONAL-FRAMES");
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery(catalogueProductsQuery);
  const prices = useCataloguePrices().data;
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [priceInput, setPriceInput] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(data?.configured) && !busy;
  const matches = products.filter((p) =>
    (!family || p.category === family) && `${p.id} ${p.name}`.toLowerCase().includes(search.toLowerCase()));

  async function publish(revision: string | null, change: Parameters<typeof publishCatalogueProducts>[1]) {
    const saved: PublishedProducts = await publishCatalogueProducts(revision, change);
    queryClient.setQueryData(catalogueProductsQuery.queryKey, saved);
    return saved;
  }

  /** One-click list actions (show/hide, move). */
  async function quick(change: Parameters<typeof publishCatalogueProducts>[1], message: string) {
    setBusy(true);
    try {
      await publish(data?.revision ?? null, change);
      toast.success(message);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not publish.");
      void queryClient.invalidateQueries({ queryKey: catalogueProductsQuery.queryKey });
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, step: number) {
    const order = products.map((p) => p.id);
    const a = order.indexOf(matches[index].id);
    const b = order.indexOf(matches[index + step].id);
    [order[a], order[b]] = [order[b], order[a]];
    void quick({ order }, "New order published");
  }

  function edit(product: Product, isNew = false) {
    setEditing({ product: structuredClone(product), revision: data?.revision ?? null, priceRevision: prices?.revision ?? null, isNew });
    setPriceInput({});
    setError("");
  }

  const set = (patch: Partial<Product>) =>
    setEditing((e) => e && { ...e, product: { ...e.product, ...patch } });
  const setVariant = (index: number, patch: Partial<Product["variants"][number]>) =>
    set({ variants: editing!.product.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)) });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing || !ready) return;
    const { product } = editing;
    const changes: Record<string, number | null> = {};
    for (const [id, input] of Object.entries(priceInput)) {
      if (!product.variants.some((v) => v.id === id)) continue;
      const amount = input.trim();
      const paise = Math.round(Number(amount) * 100);
      if (amount && (!/^\d+(?:\.\d{1,2})?$/.test(amount) || paise < 1 || paise > 100_000_000)) {
        setError("Enter a price in rupees with up to two decimals, or leave it blank for a quotation.");
        return;
      }
      changes[id] = amount ? paise : null;
    }
    setBusy(true);
    setError("");
    try {
      // Prices live in their own document; variant.price stays the built-in value.
      const stored = seedProducts.find((p) => p.id === product.id);
      const published = data?.products?.[product.id];
      const variants = product.variants.map((v) => ({
        ...v,
        price: (published ?? stored)?.variants.find((old) => old.id === v.id)?.price ?? null,
      }));
      const saved = await publish(editing.revision, { product: { ...product, variants } });
      // Keep the editor usable if only the price step fails.
      setEditing({ ...editing, revision: saved.revision, isNew: false });
      if (Object.keys(changes).length) {
        const updated = await publishCataloguePrices(product.id, editing.priceRevision, changes);
        queryClient.setQueryData(cataloguePricesQuery.queryKey, updated);
      }
      setEditing(null);
      toast.success("Published to the website");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish the product.");
    } finally {
      setBusy(false);
    }
  }

  const draft = editing?.product;
  return (
    <div className="editorial catalogue-admin">
      <p className="ed-kicker">Studio catalogue</p>
      <div className="ed-section-heading">
        <div>
          <h1>Products</h1>
          <p>{products.length} products · {products.filter((p) => p.visible === false).length} hidden from the website</p>
        </div>
        <div className="ed-actions">
          <button type="button" className="ed-button outline" onClick={() => exportCatalogue(products)}>
            <Download size={16} /> Export CSV
          </button>
          <button type="button" className="ed-button" disabled={!ready} onClick={() => edit(newProduct(), true)}>
            <Plus size={16} /> New product
          </button>
        </div>
      </div>
      {!isPending && !data?.configured && (
        <p className="ed-notice" role="status">
          Publishing is unavailable: the catalogue storage could not be reached (Cloudflare CATALOGUE_STORE binding).
        </p>
      )}

      {draft ? (
        <form className="admin-product-editor" onSubmit={save}>
          <h2>{draft.name || "New product"}</h2>
          <div className="admin-fields">
            <label>
              Product name
              <input required maxLength={120} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label>
              Family
              <select value={draft.category} onChange={(e) => set({ category: e.target.value })}>
                {categories.filter((c) => c.id !== "gods-collection").map((c) => (
                  <option value={c.id} key={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label>
              Photo address (https://… or /products/…)
              <input maxLength={500} value={draft.image ?? ""} onChange={(e) => set({ image: e.target.value.trim(), imageKind: "" })} />
            </label>
          </div>
          <div className="shop-preview"><ProductPhoto product={draft} /></div>
          <label>
            Description
            <textarea maxLength={2000} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <label>
            <input type="checkbox" checked={draft.visible !== false} onChange={(e) => set({ visible: e.target.checked })} />{" "}
            Show on the website
          </label>

          <h3>Sizes and prices</h3>
          <p>A blank price shows “Price on request”.</p>
          <div className="comparison-scroll">
            <table className="variant-editor-table">
              <thead>
                <tr><th>Size</th><th>Finish</th><th>Thickness</th><th>Price (₹)</th><th /></tr>
              </thead>
              <tbody>
                {draft.variants.map((v, i) => {
                  const paise = prices?.prices[v.id];
                  const current = paise === undefined ? v.price : paise === null ? null : paise / 100;
                  return (
                    <tr key={v.id}>
                      {variantFields.map((key) => (
                        <td key={key}>
                          <input
                            aria-label={`${key} for variant ${i + 1}`}
                            required={key === "size"}
                            maxLength={120}
                            value={v[key]}
                            onChange={(e) => setVariant(i, { [key]: e.target.value })}
                          />
                        </td>
                      ))}
                      <td>
                        <input
                          aria-label={`Rupee price for variant ${i + 1}`}
                          inputMode="decimal"
                          maxLength={12}
                          placeholder="On request"
                          value={priceInput[v.id] ?? current ?? ""}
                          onChange={(e) => setPriceInput({ ...priceInput, [v.id]: e.target.value })}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-label={`Remove variant ${i + 1}`}
                          disabled={draft.variants.length === 1}
                          onClick={() => set({ variants: draft.variants.filter((_, j) => j !== i) })}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="ed-text-button"
            onClick={() => set({
              variants: [...draft.variants, {
                id: `${draft.id}-${crypto.randomUUID().slice(0, 5)}`,
                size: "", metric: null, thickness: "", finish: "", price: null, status: "",
              }],
            })}
          >
            <Plus size={16} /> Add size
          </button>

          <details>
            <summary>More details</summary>
            <div className="admin-fields">
              {(Object.keys(detailFields) as (keyof typeof detailFields)[]).map((key) => (
                <label key={key}>
                  {detailFields[key]}
                  <input value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
                </label>
              ))}
              {(Object.keys(listFields) as (keyof typeof listFields)[]).map((key) => (
                <label key={key}>
                  {listFields[key]} · separate with commas
                  <input
                    defaultValue={draft[key].join(", ")}
                    onChange={(e) => set({ [key]: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
                  />
                </label>
              ))}
            </div>
          </details>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="ed-actions">
            <button type="submit" className="ed-button" disabled={!ready}>
              {busy ? "Publishing…" : "Publish to website"}
            </button>
            <button type="button" className="ed-button outline" disabled={busy} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="admin-fields">
            <input
              className="admin-search"
              aria-label="Find a product to edit"
              placeholder="Find by name or code…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select aria-label="Filter by family" value={family} onChange={(e) => setFamily(e.target.value)}>
              <option value="">All families</option>
              {categories.map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}
            </select>
          </div>
          <ul className="mt-4 grid gap-2">
            {matches.map((p, i) => (
              <li key={p.id} className="shop-admin-row" data-hidden={p.visible === false}>
                <span className="shop-thumb"><ProductPhoto product={p} /></span>
                <span>
                  <strong>{p.name}</strong>
                  <br />
                  <small>
                    {categories.find((c) => c.id === p.category)?.name} · {p.variants.length} sizes
                    {p.visible === false ? " · Hidden" : ""}
                  </small>
                </span>
                <span className="shop-admin-actions">
                  <button type="button" aria-label={`Move ${p.name} up`} disabled={!ready || i === 0 || Boolean(search)} onClick={() => move(i, -1)}>
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" aria-label={`Move ${p.name} down`} disabled={!ready || i === matches.length - 1 || Boolean(search)} onClick={() => move(i, 1)}>
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    aria-pressed={p.visible !== false}
                    aria-label={`Show ${p.name} on the website`}
                    disabled={!ready}
                    onClick={() => {
                      // Keep the built-in price on the stored product; published prices are separate.
                      const stored = data?.products?.[p.id] ?? seedProducts.find((s) => s.id === p.id);
                      const variants = p.variants.map((v) => ({ ...v, price: stored?.variants.find((old) => old.id === v.id)?.price ?? null }));
                      void quick({ product: { ...p, variants, visible: p.visible === false } }, p.visible === false ? "Now on the website" : "Hidden from the website");
                    }}
                  >
                    {p.visible === false ? "Hidden" : "Shown"}
                  </button>
                  <button type="button" onClick={() => edit(p)}>Edit</button>
                </span>
              </li>
            ))}
          </ul>
          {!matches.length && <p>No products match this search.</p>}
        </>
      )}
      <DevotionalCatalogueAdmin />
    </div>
  );
}
