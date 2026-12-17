/**
 * Product JSON-LD builder shared by the PDP head, the live-price client
 * updater and the storefront test suite. Keeps AggregateOffer + per-variant
 * Offer entries in one place so Google Merchant listings see every size.
 */
export function absoluteUrl(siteUrl, path) {
  const base = String(siteUrl || "https://rajmotistudio.in").replace(/\/$/, "");
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function buildProductJsonLd({
  siteUrl = "https://rajmotistudio.in",
  slug,
  title,
  description,
  images = [],
  sku,
  category,
  brandName = "Rajmoti Studio",
  offers = [],
  urlPath,
}) {
  const url = absoluteUrl(siteUrl, urlPath || `/products/${slug}`);
  const validOffers = offers
    .filter((offer) => Number.isFinite(Number(offer.price)) && Number(offer.price) > 0)
    .map((offer) => ({
      "@type": "Offer",
      name: offer.name,
      sku: offer.sku,
      priceCurrency: "INR",
      price: String(Math.round(Number(offer.price))),
      availability: offer.availability || "https://schema.org/InStock",
      url: offer.url ? absoluteUrl(siteUrl, offer.url) : url,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: brandName },
    }));
  const imageList = [...new Set(images.filter(Boolean).map((image) => absoluteUrl(siteUrl, image)))];
  const product = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": url,
    name: title,
    description,
    url,
    brand: { "@type": "Brand", name: brandName },
  };
  if (imageList.length) product.image = imageList;
  if (sku) product.sku = sku;
  if (category) product.category = category;
  if (!validOffers.length) return product;

  const prices = validOffers.map((offer) => Number(offer.price));
  product.offers = {
    "@type": "AggregateOffer",
    url,
    priceCurrency: "INR",
    lowPrice: String(Math.min(...prices)),
    highPrice: String(Math.max(...prices)),
    offerCount: String(validOffers.length),
    availability: "https://schema.org/InStock",
    seller: { "@type": "Organization", name: brandName },
    offers: validOffers,
  };
  return product;
}
