import { createFileRoute } from "@tanstack/react-router";
import { Catalogue } from "@/features/catalogue/catalogue";
import { DevotionalLanding } from "@/features/catalogue/DevotionalLanding";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { absUrl, breadcrumbJsonLd, productJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/products/$category/")({
  head: ({ params }) => {
    const cat = params.category.toLowerCase();
    const metaMap: Record<string, { title: string; desc: string; price: number; img: string }> = {
      devotional: {
        title: "Sacred Gujarati Mandir Murtis & Swaroops — Rajmoti Studio Jetpur",
        desc: "Consecrated Gujarati deity artwork in Cast Acrylic, Teak Frames and Backlit LED Translights. Reverently handcrafted in Jetpur.",
        price: 499,
        img: "/products/visuals/translight-dwarkadhish-lit.jpg",
      },
      frames: {
        title: "Handcrafted Photo Frames & Heritage Collages — Rajmoti Studio Jetpur",
        desc: "Single, triptych, and multi-photo wall frames crafted with natural teak finish and charcoal matte borders. 8×12 to 20×30 in.",
        price: 450,
        img: "/products/frame-sample-wedding.jpg",
      },
      mugs: {
        title: "3D Ceramic & Thermochromic Magic Photo Mugs — Rajmoti Studio Jetpur",
        desc: "Gloss white and heat-sensitive magic reveal ceramic photo mugs handcrafted in Jetpur. Ready within 2 to 4 hours.",
        price: 299,
        img: "/products/mug-sample-couple.jpg",
      },
      gifts: {
        title: "Personalized Photo Keepsakes & Gifts — Rajmoti Studio Jetpur",
        desc: "Cherished anniversary, birthday, couple and family photo gifts crafted with authentic materials at Rajmoti Studio.",
        price: 350,
        img: "/products/visuals/gift-box-signature-hamper.jpg",
      },
      magazines: {
        title: "Couple Story Magazines & Editorial Photobooks — Rajmoti Studio Jetpur",
        desc: "8–20 curated photographs printed on heavy editorial matte paper with vows, dedication dates, and scannable music QR.",
        price: 1299,
        img: "/products/magazine-cover.jpg",
      },
      acrylic: {
        title: "Cast Optical Acrylic Photo Blocks & Standoffs — Rajmoti Studio Jetpur",
        desc: "Crystal-clear optical depth and precision-polished edges with floating wall standoff studs. High-impact modern photographic displays.",
        price: 699,
        img: "/products/visuals/acrylic-wall-art-family.jpg",
      },
      canvas: {
        title: "Fine Art Stretched Canvas Photo Wraps — Rajmoti Studio Jetpur",
        desc: "Museum-grade cotton canvas stretched over seasoned pine stretcher bars. Archival pigment printing that resists fading for decades.",
        price: 899,
        img: "/products/canvas-sample.jpg",
      },
      translight: {
        title: "Backlit Illuminated LED Translights — Rajmoti Studio Jetpur",
        desc: "Evenly diffused optical illumination that brings photographs and sacred murtis to life with warm internal LED glow.",
        price: 1499,
        img: "/products/visuals/translight-dwarkadhish-lit.jpg",
      },
      keychains: {
        title: "Double-Sided Customized Photo Keychains — Rajmoti Studio Jetpur",
        desc: "Carry your favorite people everywhere. High-gloss acrylic and wood photo keychains crafted with precision.",
        price: 199,
        img: "/products/visuals/flatlay-keepsakes-novelty.jpg",
      },
      "phone-covers": {
        title: "Impact-Resistant Custom Photo Mobile Phone Cases — Rajmoti Studio Jetpur",
        desc: "Dual-layer shock-absorbing phone covers with edge-to-edge photo printing for popular iPhone, Samsung, and OnePlus models.",
        price: 399,
        img: "/products/phone-cover-sample.jpg",
      },
      albums: {
        title: "Handcrafted Flush Mount Wedding & Family Photo Albums — Rajmoti Studio Jetpur",
        desc: "Heavyweight lay-flat panoramic spreads and luxury cover options for wedding and milestone photography in Saurashtra.",
        price: 3500,
        img: "/products/visuals/album-flushmount-wedding.jpg",
      },
      printing: {
        title: "Archival Fine Art Photo Printing & Enlargements — Rajmoti Studio Jetpur",
        desc: "Professional photographic paper printing from 4×6 pocket prints to 20×30 wall enlargements with color-calibrated studio proofing.",
        price: 120,
        img: "/products/frame-sample-wedding.jpg",
      },
    };

    const info = metaMap[cat] || {
      title: `${params.category.toUpperCase()} — Rajmoti Studio Jetpur`,
      desc: `Explore handcrafted ${params.category} made with care at Rajmoti Studio in Jetpur, Gujarat.`,
      price: 350,
      img: "/products/frame-sample-wedding.jpg",
    };
    const path = `/products/${params.category}`;

    return {
      meta: [
        { title: info.title },
        { name: "description", content: info.desc },
        { property: "og:title", content: info.title },
        { property: "og:description", content: info.desc },
        { property: "og:url", content: absUrl(path) },
        { property: "og:type", content: "website" },
        { property: "og:image", content: absUrl(info.img) },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: absUrl(path) }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Products", path: "/products" },
              { name: params.category.charAt(0).toUpperCase() + params.category.slice(1), path },
            ]),
          ),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(
            productJsonLd({
              name: info.title.split("—")[0].trim(),
              description: info.desc,
              image: info.img,
              path,
              price: info.price,
              category: params.category,
            }),
          ),
        },
      ],
    };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const { category } = Route.useParams();
  const cat = category.toLowerCase();

  // Sacred Devotional Sanctum Journey
  if (cat === "devotional") {
    return (
      <div className="editorial">
        <SiteNav />
        <main>
          <DevotionalLanding />
        </main>
        <SiteFooter />
      </div>
    );
  }

  // Map semantic category route to catalogue store category
  const categoryMap: Record<string, string> = {
    frames: "frames",
    mugs: "drinkware",
    drinkware: "drinkware",
    gifts: "",
    magazines: "magazines",
    acrylic: "acrylic",
    canvas: "canvas",
    translight: "led",
    led: "led",
    keychains: "keychains",
    "phone-covers": "keychains",
    albums: "albums",
    printing: "prints",
    prints: "prints",
  };

  return <Catalogue initialCategory={categoryMap[cat] ?? cat} />;
}
