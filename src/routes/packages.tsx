import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AlbumImage, AlbumReader, type AlbumId } from "@/features/albums/AlbumReader";
import { SessionBooking, type BookingLink, type SessionPackage } from "@/features/sessions/SessionBooking";
import { canonicalFor } from "@/lib/seo";
import { formatPrice } from "@/lib/site";
import portfolio from "@/lib/published-portfolio.json";
import catalogue from "@/lib/session-packages.json";
import "@/features/sessions/session-packages.css";

export const Route = createFileRoute("/packages")({
  validateSearch: (search): { id?: string; token?: string } => ({
    id: typeof search.id === "string" ? search.id : undefined,
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  head: () => ({
    meta: [{ title: "Photography packages & pricing in Jetpur — Rajmoti Studio" },
      { name:"description",content:"Baby, newborn first-year and maternity photography packages in Jetpur. Browse themes, complimentary albums and prices." },
      { name:"referrer",content:"no-referrer" }],
    links:canonicalFor("/packages").links,
  }),
  component: Packages,
});

const themes = [
  ["dac390d7fe8c318b8b42","Princess"],
  ["f539e908d6b8d45de2e1","Little Krishna"],
  ["06482d13d24b28b6e488","Boss Baby"],
] as const;
const photos = new Map(portfolio.map((photo) => [photo.id,photo]));

function SessionPhoto({ id, eager = false }: { id: string; eager?: boolean }) {
  const photo = photos.get(id);
  if (!photo) return null;
  const {medium,thumbnail} = photo.variants;
  return <img src={medium.url} srcSet={`${thumbnail.url} ${thumbnail.width}w, ${medium.url} ${medium.width}w`}
    sizes="(max-width: 650px) 88vw, 420px" width={medium.width} height={medium.height}
    alt={photo.alt} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

function Packages() {
  const {id,token}: {id?:string;token?:string} = Route.useSearch();
  const navigate = useNavigate({from:"/packages"});
  const [selection,setSelection] = useState<SessionPackage>();
  const [gowns,setGowns] = useState<Record<string,boolean>>({});
  const [sample,setSample] = useState<AlbumId>();
  const [receipt,setReceipt] = useState<BookingLink | undefined>(() => id && token ? {id,token} : undefined);

  return (
    <div className="editorial">
      <SiteNav />
      <main className="ed-wrap packages-page photo-packages">
        <header className="packages-intro">
          <div>
            <p className="ed-kicker">Photography sessions · Jetpur</p>
            <h1>Photography packages</h1>
            <p className="ed-copy">Explore our studio themes, compare what’s included and choose a date that works for your family.</p>
            <nav aria-label="Package categories" className="session-tabs">
              <a href="#baby">Baby & newborn</a><a href="#maternity">Maternity</a><a href="#custom">Family & weddings</a>
            </nav>
          </div>
          <div className="packages-theme-row">
            {themes.map(([id,label]) => <figure key={id}><SessionPhoto id={id} eager /><figcaption>{label}</figcaption></figure>)}
          </div>
        </header>

        {([{id:"baby",title:"Baby & newborn photography"},{id:"maternity",title:"Maternity photography"}] as const).map((section) => (
          <section id={section.id} key={section.id} className="photo-package-section" aria-labelledby={section.id+"-heading"}>
            <h2 id={section.id+"-heading"}>{section.title}</h2>
            <div className="photo-package-grid">
              {catalogue.filter((item) => item.category === section.id).map((item) => {
                const gown = !!gowns[item.id];
                const album = item.album === "mahir" || item.album === "jeeva" ? item.album : undefined;
                return <article key={item.id} className="photo-package">
                  {item.id === "baby-outdoor" ? <AlbumImage album="mahir" sheet={1} /> : item.photo && <SessionPhoto id={item.photo} />}
                  <div className="photo-package-body">
                    <h3>{item.name}</h3>
                    <strong className="collection-price">{formatPrice(item.price + (gown ? item.gownPrice ?? 0 : 0))}</strong>
                    <ul className="package-inclusions">{item.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
                    {item.gownPrice && <label className="package-gown"><input type="checkbox" checked={gown}
                      onChange={(event) => setGowns({...gowns,[item.id]:event.target.checked})} /> Designer gown rental +{formatPrice(item.gownPrice)}</label>}
                    {album && <button type="button" className="package-album-sample" onClick={() => setSample(album)}>
                      <AlbumImage album={album} sheet={0} decorative />
                      <span><BookOpen size={16} aria-hidden="true" /> Preview complimentary album</span>
                    </button>}
                    <button type="button" className="ed-button" onClick={() => setSelection(item)}>Book This Package <ArrowRight size={16} aria-hidden="true" /></button>
                  </div>
                </article>;
              })}
            </div>
          </section>
        ))}

        <section id="custom" className="photo-package-section" aria-labelledby="custom-heading">
          <h2 id="custom-heading">Family & weddings</h2>
          <div className="photo-package-grid">
            <article className="photo-package"><SessionPhoto id="a9c03d4682cf0ea51fcf" />
              <div className="photo-package-body"><h3>Family portraits</h3><p>Studio and outdoor portraits for families of all sizes.</p>
                <Link className="ed-button outline" to="/contact" search={{session:"Family"}}>Ask about family portraits</Link></div>
            </article>
            <article className="photo-package"><img src="/products/frame-sample-wedding.jpg" alt="Rajmoti Studio wedding photography sample" loading="lazy" />
              <div className="photo-package-body"><h3>Weddings</h3><p>Tell us your dates, venue and the events you want covered for a custom quote.</p>
                <Link className="ed-button outline" to="/contact" search={{session:"Wedding"}}>Ask about wedding coverage</Link></div>
            </article>
          </div>
        </section>
      </main>
      <SiteFooter />
      <SessionBooking item={selection} gown={selection ? !!gowns[selection.id] : false} receipt={receipt}
        onReceipt={(link) => { setReceipt(link); void navigate({search:link,replace:true,resetScroll:false}); }}
        onClose={() => { setSelection(undefined); setReceipt(undefined); void navigate({search:{},replace:true,resetScroll:false}); }} />
      <Dialog open={!!sample} onOpenChange={(open) => { if (!open) setSample(undefined); }}>
        <DialogContent className="session-album-modal">
          <DialogTitle>{sample === "mahir" ? "Mahir’s album" : "Jeeva’s first-year photobook"}</DialogTitle>
          <DialogDescription>Browse an example of our studio’s album design.</DialogDescription>
          {sample && <AlbumReader key={sample} album={sample} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
