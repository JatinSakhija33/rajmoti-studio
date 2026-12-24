import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, BookOpen, Check, CalendarDays, Camera, MessageCircle, ChevronDown } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AlbumImage, AlbumReader, type AlbumId } from "@/features/albums/AlbumReader";
import { SessionBooking, type BookingLink, type SessionPackage } from "@/features/sessions/SessionBooking";
import { canonicalFor } from "@/lib/seo";
import { formatPrice } from "@/lib/site";
import portfolio from "@/lib/published-portfolio.json";
import { useSessionCatalogue } from "@/lib/session-catalogue";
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
const packageDescriptions: Record<string, string> = {
  "baby-one-theme": "A focused sitting for one favourite look.",
  "baby-three-themes": "Three different looks and memories to keep in print.",
  "baby-outdoor": "Natural outdoor moments, plus a short cinematic film.",
  "newborn-first-year": "Document every milestone, from the first month to the first birthday.",
  "maternity-studio": "A relaxed indoor portrait session celebrating the wait before hello.",
  "maternity-outdoor": "A maternity session in a natural outdoor setting.",
};
const photos = new Map(portfolio.map((photo) => [photo.id,photo]));

function SessionPhoto({ id, eager = false }: { id: string; eager?: boolean }) {
  const photo = photos.get(id);
  if (!photo) return null;
  const {medium,thumbnail} = photo.variants;
  // The card shape follows the photo, so nothing is letterboxed or cropped hard.
  return <img className={medium.width > medium.height ? "is-wide" : "is-tall"} src={medium.url} srcSet={`${thumbnail.url} ${thumbnail.width}w, ${medium.url} ${medium.width}w`}
    sizes="(max-width: 650px) 88vw, 420px" width={medium.width} height={medium.height}
    alt={photo.alt} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

function Packages() {
  const catalogue = useSessionCatalogue();
  const {id,token}: {id?:string;token?:string} = Route.useSearch();
  const navigate = useNavigate({from:"/packages"});
  const [selection,setSelection] = useState<SessionPackage>();
  const [gowns,setGowns] = useState<Record<string,boolean>>({});
  const [compare,setCompare] = useState(false);
  const [sample,setSample] = useState<AlbumId>();
  const [receipt,setReceipt] = useState<BookingLink | undefined>(() => id && token ? {id,token} : undefined);

  return (
    <div className="editorial">
      <SiteNav />
      <main className="ed-wrap packages-page photo-packages">
        <header className="packages-intro">
          <div>
            <p className="ed-kicker">Photography sessions · Jetpur</p>
            <h1>Memories worth <em>keeping.</em></h1>
            <p className="ed-copy">Photography packages for your little one, growing family and most important days. Choose a session, explore the actual studio work, and request a date in Jetpur.</p>
            <div className="packages-hero-actions"><a href="#baby" className="ed-button">Explore packages <ArrowRight size={16} /></a><Link to="/portfolios" className="ed-button outline">See our photography</Link></div>
            <nav aria-label="Package categories" className="session-tabs">
              <a href="#baby">Baby & newborn</a><a href="#maternity">Maternity</a><a href="#custom">Family & weddings</a><a href="#package-faq">FAQs</a>
            </nav>
          </div>
          <div className="packages-theme-row">
            {themes.map(([id,label]) => { const size = photos.get(id)?.variants.medium; return <figure key={id} style={{flexGrow: size ? size.width / size.height : 1}}><SessionPhoto id={id} eager /><figcaption>{label}</figcaption></figure>; })}
          </div>
        </header>

        <div className="packages-facts" aria-label="Session highlights">
          <div><Camera size={22} aria-hidden="true" /><span><strong>Real studio photography</strong><small>Explore the themes and sample albums.</small></span></div>
          <div><CalendarDays size={22} aria-hidden="true" /><span><strong>Choose your preferred date</strong><small>The studio confirms availability.</small></span></div>
          <div><MessageCircle size={22} aria-hidden="true" /><span><strong>Plan with us</strong><small>Discuss styling and any extras before the shoot.</small></span></div>
        </div>
        <div className="packages-compare">
          <button type="button" className="packages-compare-toggle" onClick={() => setCompare(!compare)} aria-expanded={compare} aria-controls="package-comparison">
            <span><strong>Compare packages at a glance</strong><small>See prices and included deliverables side by side.</small></span><ChevronDown size={20} className={compare ? "is-open" : ""} />
          </button>
          {compare && <div id="package-comparison" className="packages-table-wrap"><table><thead><tr><th scope="col">Session</th><th scope="col">Base price</th><th scope="col">What's included</th><th scope="col">Add-ons</th></tr></thead><tbody>
            {catalogue.map(item => <tr key={item.id}><th scope="row">{item.name}</th><td>{formatPrice(item.price)}</td><td>{item.features.join(" · ")}</td><td>{item.gownPrice ? "Gown charges extra (+"+formatPrice(item.gownPrice)+")" : "Ask the studio"}</td></tr>)}
          </tbody></table></div>}
        </div>

        {([{id:"baby",title:"Baby & newborn photography"},{id:"maternity",title:"Maternity photography"}] as const).map((section) => (
          <section id={section.id} key={section.id} className="photo-package-section" aria-labelledby={section.id+"-heading"}>
            <div className="packages-section-heading"><div><h2 id={section.id+"-heading"}>{section.title}</h2><p>{section.id === "baby" ? "Find a favourite theme, celebrate a milestone or capture the whole first year." : "Choose the studio for a curated indoor look or outdoor portraits for natural scenery."}</p></div><Link to="/portfolios/$category" params={{category:section.id}} className="ed-text-button">View photography <ArrowRight size={16} /></Link></div>
            <div className="photo-package-grid">
              {catalogue.filter((item) => item.category === section.id).map((item) => {
                const gown = !!gowns[item.id];
                const album = item.album === "mahir" || item.album === "jeeva" ? item.album : undefined;
                return <article key={item.id} className={"photo-package" + ((photos.get(item.photo ?? "")?.variants.medium.width ?? 2) < (photos.get(item.photo ?? "")?.variants.medium.height ?? 1) ? "" : " is-wide")}>
                  {item.id === "baby-outdoor" ? <AlbumImage album="mahir" sheet={1} /> : item.photo && <SessionPhoto id={item.photo} />}
                  <div className="photo-package-body">
                    <h3>{item.name}</h3>
                    <p className="package-description">{item.description ?? packageDescriptions[item.id]}</p>
                    <div className="package-price-line"><strong className="collection-price">{formatPrice(item.price)}</strong><span>base package</span></div>
                    <p className="package-inclusion-label">What’s included</p>
                    <ul className="package-inclusions">{item.features.map((feature) => <li key={feature}><Check size={15} aria-hidden="true" /> <span>{feature}</span></li>)}</ul>
                    {item.gownPrice && <div className="package-addon"><strong>Gown charges extra</strong><label className="package-gown"><input type="checkbox" checked={gown}
                      onChange={(event) => setGowns(previous => ({...previous,[item.id]:event.target.checked}))} /> Add designer gown rental · +{formatPrice(item.gownPrice)}</label>
                      <p aria-live="polite">Estimated total <strong>{formatPrice(item.price + (gown ? item.gownPrice : 0))}</strong></p></div>}
                    {album && <button type="button" className="package-album-sample" onClick={() => setSample(album)}>
                      <AlbumImage album={album} sheet={0} decorative />
                      <span><BookOpen size={16} aria-hidden="true" /> Preview complimentary album</span>
                    </button>}
                    <button type="button" className="ed-button" onClick={() => setSelection(item)}>Request a date <ArrowRight size={16} aria-hidden="true" /></button>
                  </div>
                </article>;
              })}
            </div>
          </section>
        ))}

        <section id="custom" className="photo-package-section" aria-labelledby="custom-heading">
<div className="packages-section-heading"><div><h2 id="custom-heading">Family & weddings</h2><p>Tell us about your occasion and we will help plan a collection.</p></div></div>
          <div className="photo-package-grid">
            <article className="photo-package"><SessionPhoto id="a9c03d4682cf0ea51fcf" />
              <div className="photo-package-body"><h3>Family portraits</h3><p>Studio and outdoor portraits for families of all sizes.</p>
                <Link className="ed-button outline" to="/contact" search={{session:"Family"}}>Ask about family portraits</Link></div>
            </article>
            <article className="photo-package is-wide"><div className="package-text-card" aria-hidden="true"><span>Haldi · Mandap · Pheras</span><em>Your wedding, your story.</em></div>
              <div className="photo-package-body"><h3>Weddings</h3><p>Tell us your dates, venue and the events you want covered for a custom quote.</p>
                <Link className="ed-button outline" to="/contact" search={{session:"Wedding"}}>Ask about wedding coverage</Link></div>
            </article>
          </div>
        </section>
        <section className="photo-package-section packages-booking" aria-labelledby="booking-steps-heading">
          <h2 id="booking-steps-heading">How booking works</h2>
          <div className="packages-facts packages-steps">
            <div><Camera size={22} aria-hidden="true" /><span><strong>Choose a package</strong><small>Review the inclusions and explore real themes.</small></span></div>
            <div><CalendarDays size={22} aria-hidden="true" /><span><strong>Request a date</strong><small>Choose your preferred day and time; tell us your theme ideas.</small></span></div>
            <div><Check size={22} aria-hidden="true" /><span><strong>Get confirmation</strong><small>The studio confirms the session and payment instructions before you pay.</small></span></div>
          </div>
        </section>
        <section className="photo-package-section packages-faq" id="package-faq" aria-labelledby="package-faq-heading">
          <div><p className="ed-kicker">Before your visit</p><h2 id="package-faq-heading">A few helpful answers.</h2><p className="ed-copy">Have something particular in mind? Ask our team before booking.</p><Link to="/contact" className="ed-button outline">Contact the studio <ArrowRight size={16} /></Link></div>
          <div className="packages-faq-list">
            <details><summary>Are maternity gowns included?<ChevronDown size={18} /></summary><p>No. Gown charges are extra. Select the optional designer gown rental on a maternity package to see its additional charge and estimated total.</p></details>
            <details><summary>Can I choose my baby's photography theme?<ChevronDown size={18} /></summary><p>Yes, explore themes such as Princess, Little Krishna and Boss Baby. Add your ideas while requesting a session so the studio can confirm the setup.</p></details>
            <details><summary>What photos and albums will I receive?<ChevronDown size={18} /></summary><p>Inclusions are listed on each package. The Three Themes and First Year collections include albums; you can preview sample albums above. Ask about any additional edits or prints.</p></details>
            <details><summary>Is my date confirmed immediately?<ChevronDown size={18} /></summary><p>No. Your date and time request is pending until the studio confirms. You can check the private booking status before making payment.</p></details>
            <details><summary>Can I arrange a custom family or wedding package?<ChevronDown size={18} /></summary><p>Yes. Share the event date, location, number of people and photography needs so we can discuss a suitable quote.</p></details>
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
