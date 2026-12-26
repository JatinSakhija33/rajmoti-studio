import { Camera, MapPin, MessageCircle, Phone, PlayCircle } from "lucide-react";
import { LANDINGS, type Video } from "@/lib/landing-content";
import pages from "@/lib/search-pages.json";
import { breadcrumbJsonLd, faqJsonLd, searchPageHead } from "@/lib/seo";
import { directionsLink, SITE, telLink, whatsappLink } from "@/lib/site";
import "@/features/editorial/portfolio-refresh.css";
import "./landing-page.css";

type Entry = { path: string; title: string; heading: string; description: string; question?: string; answer?: string };
const entries: Entry[] = [...pages.pages, ...pages.services];

export const hasLanding = (path: string) => path in LANDINGS;

function read(path: string) {
  const entry = entries.find((page) => page.path === path)!;
  const landing = LANDINGS[path];
  const faqs = [{ q: entry.question!, a: entry.answer! }, ...landing.faqs];
  return { entry, landing, faqs };
}

export function landingHead(path: string) {
  const { entry, faqs } = read(path);
  const json = (value: unknown) => ({ type: "application/ld+json", children: JSON.stringify(value) });
  return {
    ...searchPageHead(entry),
    scripts: [
      json(breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: entry.heading, path }])),
      json(faqJsonLd(faqs)),
    ],
  };
}

export function SessionLinks() {
  return (
    <nav aria-label="More session types" className="session-links">
      {Object.keys(LANDINGS).map((path) => (
        <a key={path} href={path} className="ed-text-button">
          {entries.find((page) => page.path === path)?.heading}
        </a>
      ))}
    </nav>
  );
}

function Player({ video }: { video: Video }) {
  return "youtube" in video ? (
    <iframe
      title={video.title}
      src={`https://www.youtube-nocookie.com/embed/${video.youtube}`}
      loading="lazy"
      allow="encrypted-media; picture-in-picture"
      allowFullScreen
    />
  ) : (
    <video src={video.src} title={video.title} controls preload="metadata" playsInline />
  );
}

export function LandingPage({ path }: { path: string }) {
  const { entry, landing, faqs } = read(path);
  const message = `Hello ${SITE.name}, I'd like to ask about: ${landing.enquiry}.`;
  const ask = whatsappLink(message);
  const actions = (
    <div className="pg-actions">
      <a className="ed-button landing-whatsapp" href={ask} target="_blank" rel="noreferrer">
        <MessageCircle size={16} aria-hidden /> WhatsApp us
      </a>
      <a className="ed-button outline" href={telLink()}>
        <Phone size={16} aria-hidden /> Call the studio
      </a>
      <a className="ed-text-button" href={directionsLink()}>
        <MapPin size={16} aria-hidden /> Get directions
      </a>
    </div>
  );

  return (
    <article className="landing">
      <header className="pg-intro">
        <div>
          <p className="ed-kicker">Rajmoti Studio · Jetpur, Gujarat</p>
          <h1>{entry.heading}</h1>
          <p className="ed-copy">{entry.description}</p>
          {actions}
        </div>
      </header>

      <ul className="landing-covers">
        {landing.covers.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <section aria-labelledby="landing-photos">
        <h2 id="landing-photos">Photographs</h2>
        <div className="landing-grid">
          {landing.photos.length
            ? landing.photos.map((photo) => <img key={photo.src} src={photo.src} alt={photo.alt} loading="lazy" decoding="async" />)
            : [1, 2, 3].map((slot) => (
                <a key={slot} className="landing-slot" href={ask} target="_blank" rel="noreferrer">
                  <Camera aria-hidden />
                  <span>Ask to see recent work on WhatsApp</span>
                </a>
              ))}
        </div>
      </section>

      <section aria-labelledby="landing-videos">
        <h2 id="landing-videos">Videos</h2>
        <div className="landing-grid is-video">
          {landing.videos.length ? (
            landing.videos.map((video) => <Player key={video.title} video={video} />)
          ) : (
            <a className="landing-slot" href={ask} target="_blank" rel="noreferrer">
              <PlayCircle aria-hidden />
              <span>Ask for sample films on WhatsApp</span>
            </a>
          )}
        </div>
      </section>

      <section aria-labelledby="landing-steps">
        <h2 id="landing-steps">How it works</h2>
        <ol className="landing-steps">
          {landing.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="landing-faqs">
        <h2 id="landing-faqs">Questions families ask</h2>
        {faqs.map((faq) => (
          <div key={faq.q} className="landing-faq">
            <h3>{faq.q}</h3>
            <p>{faq.a}</p>
          </div>
        ))}
      </section>

      <section className="pg-card">
        <h2>Check your date</h2>
        <p className="ed-copy">Send your date and place. We speak Gujarati, and the studio is in Jetpur.</p>
        {actions}
      </section>
      <SessionLinks />
    </article>
  );
}
