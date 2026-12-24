import { Coffee, Frame, Gift, KeyRound, Lightbulb, BookOpen, Shirt, Smartphone, type LucideIcon } from "lucide-react";
import { productPhoto } from "./catalogue-merge";
import "./shop.css";

const ICONS: Record<string, LucideIcon> = {
  drinkware: Coffee, frames: Frame, acrylic: Frame, canvas: Frame, prints: Frame,
  keychains: KeyRound, led: Lightbulb, albums: BookOpen, magazines: BookOpen,
  stationery: BookOpen, textiles: Shirt, wearables: Shirt, tech: Smartphone,
};

/** The product's own photo, else a designed tile that says there is none yet. */
export function ProductPhoto({ product }: { product: { name: string; category: string; image?: string; imageKind?: string } }) {
  const src = productPhoto(product);
  if (src) return (
    <>
      <img className="shop-photo" src={src} alt={product.name} loading="lazy" decoding="async" />
      {product.imageKind?.startsWith("Illustrative") && <small className="shop-tag">Illustration</small>}
    </>
  );
  const Icon = ICONS[product.category] ?? Gift;
  return (
    <span className="shop-photo shop-photo--none">
      <Icon size={30} strokeWidth={1.4} aria-hidden />
      <span>Made with your photo</span>
      <small>Product picture coming soon</small>
    </span>
  );
}
