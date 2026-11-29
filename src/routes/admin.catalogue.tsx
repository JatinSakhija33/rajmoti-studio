import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Download, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { GalleryPhotoPicker } from "@/components/admin/gallery-photo-picker";
import { cataloguePricesQuery } from "@/features/catalogue/catalogue-prices";
import {
  catalogueManagementQuery, catalogueProductsForAdmin, saveCatalogueProduct, type CatalogueAction,
} from "@/features/catalogue/catalogue-management";
import { categories, exportCatalogue, keys, read, type Product } from "@/features/catalogue/store";

export const Route = createFileRoute("/admin/catalogue")({
  head: () => ({ meta: [{ title: "Catalogue manager — Rajmoti Studio" }] }),
  component: Manager,
});

const detailFields = [
  ["name", "Product name"], ["type", "Product type"], ["material", "Material"],
  ["shape", "Shape"], ["printing", "Printing method"], ["usage", "Uses"],
  ["photoCapacity", "Photo capacity"], ["production", "Preparation information"],
] as const;
const listFields = [
  ["orientation", "Orientations"], ["personalisation", "Personalisation"],
  ["orderTypes", "Order types"], ["packaging", "Packaging"],
  ["delivery", "Fulfilment"], ["occasions", "Occasions"], ["recipients", "Recipients"],
] as const;
const availabilities = ["To confirm", "On request", "Made to order", "In stock", "Discontinued"];
const blankVariant = (id: string): Product["variants"][number] => ({
  id, size: "", metric: null, finish: "", thickness: "Not specified", price: null, status: "",
});
const newProduct = (): Product => {
  const id = "P-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  return {
    id, category: "frames", name: "", description: "", type: "", material: "", shape: "",
    printing: "", usage: "", photoCapacity: "", orientation: [], finishes: [], personalisation: [],
    orderTypes: ["Finished"], packaging: ["Standard"], availability: "On request", production: "",
    delivery: ["Studio collection"], image: "", imageKind: "No product photograph supplied",
    occasions: [], recipients: [], variants: [blankVariant(id + "-01")],
  };
};

function Manager() {
  const query = useQuery(catalogueManagementQuery);
  const cache = useQueryClient();
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Product | null>(null);
  const [revision, setRevision] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [browserDrafts] = useState(() => read<Product[]>(keys.catalogue, []));
  const products = useMemo(() => catalogueProductsForAdmin(query.data), [query.data]);
  const rows = products.filter(({ product }) => (product.id + " " + product.name).toLowerCase().includes(search.toLowerCase().trim()));
  const canSave = Boolean(query.data?.configured) && !saving;
  const record = draft ? query.data?.records[draft.id] : undefined;

  function begin(product: Product) {
    setDraft(structuredClone(product));
    setRevision(query.data?.revision ?? null);
    setError("");
  }

  async function save(action: CatalogueAction) {
    if (!draft || !canSave) return;
    setSaving(true);
    setError("");
    try {
      const updated = await saveCatalogueProduct(action, draft, revision);
      cache.setQueryData(catalogueManagementQuery.queryKey, updated);
      await cache.invalidateQueries({ queryKey: cataloguePricesQuery.queryKey });
      setDraft(null);
      toast.success({ draft: "Draft saved", publish: "Product published", archive: "Product archived", discard: "Draft discarded" }[action]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The catalogue could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mode = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (mode !== "publish") { void save("draft"); return; }
    void save("publish");
  }

  function setVariant(index: number, values: Partial<Product["variants"][number]>) {
    setDraft((product) => product && ({
      ...product, variants: product.variants.map((item, position) => position === index ? { ...item, ...values } : item),
    }));
  }

  return (
    <div className="editorial catalogue-admin">
      <div className="ed-section-heading">
        <div>
          <h1>Product catalogue</h1>
          <p>{products.filter((row) => row.active).length} public products</p>
        </div>
        <div className="ed-actions">
          <button className="ed-button outline" onClick={() => exportCatalogue(products.filter((row) => row.active).map((row) => row.active!))}>
            <Download size={16} aria-hidden /> Export public catalogue
          </button>
          <button className="ed-button" disabled={!canSave} onClick={() => begin(newProduct())}>
            <Plus size={16} aria-hidden /> New product
          </button>
        </div>
      </div>
      {query.isPending ? <p role="status">Loading the server catalogue…</p> : query.isError ?
        <div role="alert"><p>The catalogue could not be loaded.</p>
          <button className="ed-text-button" onClick={() => void query.refetch()}>Try again</button></div> :
        !query.data?.configured && <p className="ed-notice" role="status">This environment has no private catalogue bucket. The existing list is available to review. Connect storage to save and publish.</p>}
      {draft ? (
        <form key={draft.id} className="admin-product-editor" onSubmit={saveForm}>
          <h2>{draft.name || "New product"}</h2>
          <p className="ed-footnote">SKU {draft.id} · Save a draft for review or publish it to the customer catalogue.</p>
          <div className="admin-fields">
            {detailFields.map(([field, label]) => (
              <label key={field}>{label}<input value={draft[field]} required={field === "name"} maxLength={240}
                onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} /></label>
            ))}
            <label>Product family<select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
              {categories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select></label>
            <label>Availability<select value={draft.availability} onChange={(event) => setDraft({ ...draft, availability: event.target.value })}>
              {availabilities.map((value) => <option key={value}>{value}</option>)}
            </select></label>
          </div>
          <label>Description<textarea value={draft.description} required maxLength={2200} rows={3}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
          <div className="admin-fields">
            {listFields.map(([field, label]) =>
              <OptionField key={field} label={label} values={draft[field]}
                onChange={(values) => setDraft({ ...draft, [field]: values })} />)}
          </div>
          <label>Product image URL<input value={draft.image} maxLength={2200}
            onChange={(event) => setDraft({ ...draft, image: event.target.value })} /></label>
          <GalleryPhotoPicker onSelect={(image) => setDraft({ ...draft, image })} />
          <label>How to describe this image<select value={draft.imageKind}
            onChange={(event) => setDraft({ ...draft, imageKind: event.target.value })}>
            {["No product photograph supplied", "Studio product photograph", "Illustrative product image", "Illustrative collection image"].map((value) => <option key={value}>{value}</option>)}
          </select></label>
          {draft.image && <img src={draft.image} alt="Selected catalogue artwork" className="mt-3 h-28 w-28 rounded object-contain" />}

          <h3>Sizes, finishes and prices</h3>
          <p className="ed-footnote">Leave a price blank for a studio quotation.</p>
          <div className="comparison-scroll">
            <table className="variant-editor-table">
              <thead><tr><th scope="col">Code</th><th scope="col">Size</th><th scope="col">Finish</th>
                <th scope="col">Metric</th><th scope="col">Thickness</th><th scope="col">Price (₹)</th><th scope="col">Remove</th></tr></thead>
              <tbody>{draft.variants.map((variant, index) => <tr key={variant.id}>
                <th scope="row">{variant.id}</th>
                {(["size", "finish", "metric", "thickness"] as const).map((key) => <td key={key}><input
                  aria-label={key + " for " + variant.id} value={variant[key] ?? ""}
                  required={key === "size" || key === "finish"} maxLength={120}
                  onChange={(event) => setVariant(index, { [key]: event.target.value })} /></td>)}
                <td><input aria-label={"Price for " + variant.id} type="number" min="0.01" max="1000000" step="0.01"
                  placeholder="On request" value={variant.price ?? ""}
                  onChange={(event) => setVariant(index, { price: event.target.value === "" ? null : event.target.valueAsNumber })} /></td>
                <td><button type="button" disabled={draft.variants.length === 1} className="ed-text-button"
                  onClick={() => setDraft({ ...draft, variants: draft.variants.filter((_, position) => position !== index) })}>
                  Remove<span className="sr-only"> {variant.id}</span>
                </button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <button type="button" className="ed-text-button" onClick={() => setDraft({
            ...draft, variants: [...draft.variants, blankVariant(draft.id + "-" + crypto.randomUUID().slice(0, 6).toUpperCase())],
          })}><Plus size={15} aria-hidden /> Add variant</button>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="ed-actions">
            <button type="submit" className="ed-button" value="publish" disabled={!canSave}>
              {saving ? "Saving…" : "Publish product"}
            </button>
            <button type="submit" className="ed-button outline" value="draft" disabled={!canSave}><Save size={15} aria-hidden /> Save draft</button>
            {record?.draft && <button type="button" className="ed-text-button" disabled={!canSave}
              onClick={() => { if (window.confirm("Discard this saved draft?")) void save("discard"); }}>Discard draft</button>}
            {products.some((row) => row.active?.id === draft.id) && <button type="button" className="ed-text-button" disabled={!canSave}
              onClick={() => { if (window.confirm("Archive this product and remove it from the public catalogue?")) void save("archive"); }}>
              <Archive size={15} aria-hidden /> Archive product
            </button>}
            <button type="button" className="ed-text-button" disabled={saving} onClick={() => setDraft(null)}>Close editor</button>
          </div>
        </form>
      ) : <>
        {browserDrafts.length > 0 && <details className="ed-notice">
          <summary>Open a draft from this browser</summary>
          <p>These earlier edits are stored on this device. Open an item to review and save it on the server.</p>
          <ul>{browserDrafts.map((product) => <li key={product.id}><button type="button" className="ed-text-button"
            onClick={() => begin(product)}>{product.name} · {product.id}</button></li>)}</ul>
        </details>}
        <input className="admin-search" aria-label="Find a product to edit" placeholder="Find a product by name or code…"
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="comparison-scroll">
          <table className="admin-catalogue-table">
            <thead><tr><th>Code</th><th>Product</th><th>Family</th><th>Variants</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{rows.map(({ product, state }) => <tr key={product.id}>
              <td>{product.id}</td><td>{product.name}</td>
              <td>{categories.find((category) => category.id === product.category)?.name}</td>
              <td>{product.variants.length}</td><td>{state}</td>
              <td><button type="button" onClick={() => begin(product)} aria-label={"Edit " + product.name}>Edit</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {!rows.length && <p>No products match this search.</p>}
      </>}
    </div>
  );
}

function OptionField({ label, values, onChange }: { label: string; values: string[]; onChange: (values: string[]) => void }) {
  const [value, setValue] = useState(values.join(", "));
  return <label>{label} · separate with commas
    <input value={value} onChange={(event) => {
      const text = event.target.value;
      setValue(text);
      onChange(text.split(",").map((item) => item.trim()).filter(Boolean));
    }} />
  </label>;
}
