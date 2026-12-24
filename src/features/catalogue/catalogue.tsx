import {
  GiftCustomizer,
} from "./GiftCustomizer";
import {
  giftPrice,
} from "./gift-pricing";
import {
  rememberCartPhotos,
  type GiftDraft,
} from "./gift-design";
import {
  GiftCart,
} from "./GiftCart";
import {
  GIFT_FAMILIES,
} from "./families";
import {
  ProductPhoto,
} from "./ProductPhoto";
import "@/features/editorial/storefront.css";
import searchPages from "@/lib/search-pages.json";
import {
  useState,
  useRef,
} from "react";
import {
  Link,
  useNavigate,
} from "@tanstack/react-router";
import {
  ArrowRight,
  Plus,
  ShoppingBag,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  SiteNav,
} from "@/components/site-nav";
import {
  SiteFooter,
} from "@/components/site-footer";
import {
  categories,
  useProducts,
  useQuote,
  type Product,
  type QuoteLine,
} from "./store";
import {
  toast,
} from "sonner";

export function Catalogue({ productId, preferredVariantId }: { productId?: string; preferredVariantId?: string }) {
  const [products] = useProducts();
  const [quote, setQuote] = useQuote();
  const navigate = useNavigate();
  const [showQuote, setShowQuote] = useState(false);
  const activeProduct = products.find((p) => p.id === productId);
  const lastProduct = useRef<Product | undefined>(undefined);
  if (activeProduct) lastProduct.current = activeProduct;
  const product = productId ? activeProduct : lastProduct.current;
  const open = (id?: string) => navigate({ to: "/gifts", search: { product: id, variant: undefined }, resetScroll: false });
  function add(line: QuoteLine) {
    const existing = quote.findIndex(
      (x) =>
        x.productId === line.productId &&
        x.variantId === line.variantId &&
        x.personalisation === line.personalisation &&
        x.packaging === line.packaging &&
        x.orderType === line.orderType &&
        Boolean(x.quoteOnly) === Boolean(line.quoteOnly) &&
        JSON.stringify(x.design || null) === JSON.stringify(line.design || null),
    );
    const next = [...quote];
    if (existing >= 0)
      next[existing] = {
        ...line,
        quantity: Math.min(9999, quote[existing].quantity + line.quantity),
      };
    else next.push(line);
    setQuote(next);
    toast.success(line.quoteOnly ? "Product added to your quote shortlist." : "Your gift design was saved to the cart.");
    open(undefined);
  }
  return (
    <div className="editorial gift-store shop">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-10">
        <header className="shop-hero">
          <p className="ed-kicker">Rajmoti Studio · Jetpur</p>
          <h1>
            Personalised photo gifts <em>in Jetpur.</em>
          </h1>
          <p className="ed-copy">
            Turn a favourite photograph into a mug, frame, cushion or lamp. Choose a gift below to
            see sizes and order, or preview your own photo on popular designs.
          </p>
          <div className="shop-hero__actions">
            <Link to="/products" search={{ tab: "personalized-gifts" }} className="ed-button">
              Browse all gifts <ArrowRight size={16} aria-hidden />
            </Link>
            <button type="button" className="ed-button outline" onClick={() => setShowQuote(true)}>
              <ShoppingBag size={16} aria-hidden /> Your cart <span className="count-pill">{quote.length}</span>
            </button>
          </div>
        </header>
        <section aria-labelledby="gifts-popular">
          <div className="shop-head"><h2 id="gifts-popular">Popular personalised gifts</h2></div>
          <div className="shop-grid">
            {searchPages.products.filter((item) => products.some((p) => p.id === item.sku)).map((item) => (
              <Link key={item.slug} to="/gifts/$productSlug" params={{ productSlug: item.slug }} className="shop-card">
                <span className="shop-card__media">
                  <ProductPhoto product={products.find((p) => p.id === item.sku)!} />
                </span>
                <span className="shop-card__body"><strong>{item.heading}</strong></span>
              </Link>
            ))}
          </div>
        </section>
        <section aria-labelledby="gifts-groups">
          <div className="shop-head"><h2 id="gifts-groups">Browse by kind</h2></div>
          <div className="flex flex-wrap gap-2">
            {GIFT_FAMILIES.map((family) => (
              <Link key={family.id} to="/products" search={{ tab: "personalized-gifts" }} hash={family.id} className="ed-button outline">
                {family.title}
              </Link>
            ))}
            <Link to="/products" search={{ tab: "carved-temple-18x24" }} className="ed-button outline">
              Carved temple frames
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
      <Dialog open={!!productId} onOpenChange={(v) => !v && open(undefined)}>
        <DialogContent className="ed-modal product-modal gift-product-modal">
          <DialogHeader>
            <DialogTitle>{product?.name || "Product not found"}</DialogTitle>
            <DialogDescription>
              Choose your original variant and personalize it with the interactive preview.
            </DialogDescription>
          </DialogHeader>
          {product ? (
            <ProductDetail key={product.id + ":" + (preferredVariantId ?? "")} product={product} preferredVariantId={preferredVariantId} onAdd={add} />
          ) : (
            <p>This product code is not in the directory. Close this panel to continue browsing.</p>
          )}
        </DialogContent>
      </Dialog>
      {quote.length > 0 && <div className="gift-cart-pill"><button className="ed-button" onClick={() => setShowQuote(true)}><ShoppingBag size={17}/>Your cart <span>{quote.length}</span></button></div>}
      <GiftCart open={showQuote} onOpenChange={setShowQuote} />
    </div>
  );
}
function ProductDetail({
  product: p,
  preferredVariantId,
  onAdd,
}: {
  product: Product;
  preferredVariantId?: string;
  onAdd: (line: QuoteLine) => void;
}) {
  const [variantId, setVariant] = useState(
    p.variants.find((v) => v.id === preferredVariantId)?.id ?? p.variants[0]?.id ?? "",
  );
  const [qty, setQty] = useState(1);
  const [draft, setDraft] = useState<GiftDraft | undefined>();
  const [personalisation, setPersonalisation] = useState(p.personalisation[0]);
  const [packaging, setPackaging] = useState(p.packaging[0]);
  const [orderType, setOrderType] = useState(p.orderTypes[0]);
  const v = p.variants.find((v) => v.id === variantId)!;
  const unavailable = !Number.isInteger(qty) || qty < 1 || qty > 9999 ||
    p.availability === "Discontinued";
  const selection = { productId: p.id, variantId, quantity: qty, personalisation, packaging, orderType };
  const dims = (v?.size || "").match(/^(\d+)×(\d+) in$/);
  const w = dims ? Number(dims[1]) : 0;
  const h = dims ? Number(dims[2]) : 0;
  return (
    <>
      <div className="product-detail-grid">
        <div>
          <GiftCustomizer product={p} variant={v} onChange={setDraft} />
          <div className="product-info-note">
            <strong>Before we make it</strong>
            <p>
              We confirm the material, size, finish, artwork, price and delivery with you. The
              listed options are proposed catalogue records.
            </p>
          </div>
        </div>
        <div className="product-config">
          <p className="ed-kicker">
            {p.id} · {categories.find((c) => c.id === p.category)?.name}
          </p>
          <p>{p.description}</p>
          <label>
            Proposed size / variant
            <select aria-label="Proposed size / variant" value={variantId} onChange={(e) => setVariant(e.target.value)}>
              {p.variants.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.size}
                  {v.thickness !== "Not specified" ? ` · ${v.thickness}` : ""} · {v.finish}
                </option>
              ))}
            </select>
          </label>
          {v.metric && <span className="ed-footnote">{v.metric}</span>}
          <div className="config-two">
            <label>
              Quantity
              <input
                type="number"
                min="1"
                max="9999"
                step="1"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
              />
            </label>
            <label>
              Order type
              <select value={orderType} onChange={(e) => setOrderType(e.target.value)}>
                {p.orderTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Personalisation
            <select aria-label="Personalisation" value={personalisation} onChange={(e) => setPersonalisation(e.target.value)}>
              {p.personalisation.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Packaging
            <select aria-label="Packaging" value={packaging} onChange={(e) => setPackaging(e.target.value)}>
              {p.packaging.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <div className="detail-price">
            <strong>{giftPrice(p,v) == null ? "Price on request" : `₹${giftPrice(p,v)}`}</strong>
            <span>Existing variant pricing is confirmed again by the order server.</span>
          </div>
          <button className="ed-button" disabled={unavailable}
            onClick={() => onAdd({ ...selection, quoteOnly: true })}>
            Add to quote shortlist <Plus size={16} />
          </button>
          <button className="ed-text-button" disabled={unavailable}
            onClick={() => {
              if (!draft || (draft.design.kind !== "devotional" &&
                (!draft.files.length || draft.design.photoSlots.some((slot) => slot.source !== "upload")))) {
                toast.error("Upload your own photo for each design slot before saving a design.");
                return;
              }
              rememberCartPhotos(draft);
              onAdd({ ...selection, design: draft.design });
            }}>
            Save design & add to cart
          </button>
          <small>You can request a quote without a photo. Uploaded previews remain on this device until you submit an order.</small>
        </div>
      </div>
      <h3 className="spec-heading">The specification directory</h3>
      <dl className="spec-grid">
        {Object.entries({
          "Product code": p.id,
          "Variant code": v.id,
          Material: p.material,
          Thickness: v.thickness,
          Shape: p.shape,
          Size: v.size,
          Metric: v.metric || "Not applicable / to confirm",
          "Photo capacity": p.photoCapacity,
          "Printing method": p.printing,
          Orientation: p.orientation.join(" / "),
          Finish: v.finish,
          Usage: p.usage,
          Availability: p.availability,
          Preparation: p.production,
          "Collection / delivery": p.delivery.join(" / "),
          Status: v.status,
        }).map(([k, val]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
      <details className="variant-directory">
        <summary>All proposed variants ({p.variants.length})</summary>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Size</th>
              <th>Metric</th>
              <th>Thickness</th>
              <th>Finish</th>
            </tr>
          </thead>
          <tbody>
            {p.variants.map((v) => (
              <tr key={v.id}>
                <td>{v.id}</td>
                <td>{v.size}</td>
                <td>{v.metric || "—"}</td>
                <td>{v.thickness}</td>
                <td>{v.finish}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
