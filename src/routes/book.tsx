import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useId } from "react";
import {
  Calendar,
  Clock,
  Phone,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Sparkles,
  Camera,
  Heart,
  Baby,
  Users,
  Image as ImageIcon,
  ShieldCheck,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { absUrl, breadcrumbJsonLd, localBusinessJsonLd } from "@/lib/seo";
import { whatsappLink } from "@/lib/site";

export const Route = createFileRoute("/book")({
  validateSearch: (s: Record<string, unknown>) => ({
    service: typeof s.service === "string" ? s.service : undefined,
    package: typeof s.package === "string" ? s.package : undefined,
  }),
  head: () => {
    const title = "Book Photography Session in Jetpur | Rajmoti Studio (Est. 1982)";
    const description =
      "Book your baby photoshoot, maternity portraits, family session, royal wedding coverage, urgent 15-minute passport photos, or photo restoration in Jetpur, Gujarat. Transparent pricing & instant WhatsApp booking.";
    const path = "/book";

    const businessSchema = {
      ...localBusinessJsonLd(),
      "@id": "https://rajmotistudio.in/#business",
      potentialAction: {
        "@type": "ReserveAction",
        target: absUrl("/book"),
        result: {
          "@type": "Reservation",
          name: "Studio Photography Session",
        },
      },
    };

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: absUrl(path) },
        { property: "og:image", content: "https://rajmotistudio.in/editorial/family-hero.png" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: "https://rajmotistudio.in/editorial/family-hero.png" },
      ],
      links: [{ rel: "canonical", href: absUrl(path) }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Book Session", path },
            ]),
          ),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(businessSchema),
        },
      ],
    };
  },
  component: BookSessionPage,
});

interface ServiceOption {
  id: string;
  name: string;
  categorySlug: string;
  priceNote: string;
  turnaround: string;
  description: string;
  icon: typeof Baby;
  popular?: boolean;
}

const SERVICES: ServiceOption[] = [
  {
    id: "baby",
    name: "Baby & Newborn Milestones",
    categorySlug: "baby",
    priceNote: "From ₹2,500",
    turnaround: "1–2 hrs sitting",
    description: "Newborn sittings (first 3 weeks), monthly milestones, Krishna/princess themes & 1st birthday cake smash.",
    icon: Baby,
    popular: true,
  },
  {
    id: "maternity",
    name: "Maternity & Motherhood Portraits",
    categorySlug: "maternity",
    priceNote: "From ₹3,000",
    turnaround: "1–2 hrs sitting",
    description: "Calm indoor studio portraits and golden-hour outdoor sittings with husband and siblings included.",
    icon: Heart,
    popular: true,
  },
  {
    id: "family",
    name: "Generational Family Portraits",
    categorySlug: "family",
    priceNote: "From ₹3,500",
    turnaround: "1–2 hrs sitting",
    description: "Grandparents, parents and children together in one heirloom portrait. Studio or home setting.",
    icon: Users,
  },
  {
    id: "wedding",
    name: "Royal Wedding & Ceremonies",
    categorySlug: "wedding",
    priceNote: "From ₹15,000",
    turnaround: "Full day coverage",
    description: "Candid ceremonies, sacred mandap vows, pre-wedding couple stories and flush-mount lay-flat albums.",
    icon: Camera,
  },
  {
    id: "passport",
    name: "15-Minute Urgent Passport & Visa",
    categorySlug: "passport",
    priceNote: "₹150 (Set of 8)",
    turnaround: "15 min walk-in",
    description: "Instant walk-in service with calibrated white/grey backgrounds compliant with Indian, US & Schengen visa specifications.",
    icon: CheckCircle2,
  },
  {
    id: "restoration",
    name: "Archival Photo Restoration",
    categorySlug: "photo-restoration",
    priceNote: "From ₹350",
    turnaround: "2–4 days",
    description: "Safe digital restoration of torn, faded, water-damaged, or black-and-white family photographs.",
    icon: ImageIcon,
  },
];

const TIME_SLOTS = [
  "Morning (09:30 AM – 12:30 PM)",
  "Afternoon (02:00 PM – 05:00 PM)",
  "Evening (05:30 PM – 08:00 PM)",
];

function BookSessionPage() {
  const search = Route.useSearch();
  const initialService =
    SERVICES.find(
      (s) =>
        s.id === search.service?.toLowerCase() ||
        s.categorySlug === search.service?.toLowerCase(),
    )?.id || "baby";

  const [selectedService, setSelectedService] = useState<string>(initialService);
  const [preferredDate, setPreferredDate] = useState<string>("");
  const [preferredSlot, setPreferredSlot] = useState<string>(TIME_SLOTS[0]);
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [notes, setNotes] = useState<string>(search.package ? `Interested in ${search.package} package.` : "");

  const serviceObj = SERVICES.find((s) => s.id === selectedService) || SERVICES[0];

  const whatsappMessage = [
    "Namaste Rajmoti Studio! I would like to book a session at your Jetpur studio.",
    `Service: ${serviceObj.name}`,
    customerName.trim() ? `Name: ${customerName.trim()}` : "",
    customerPhone.trim() ? `Phone: ${customerPhone.trim()}` : "",
    preferredDate ? `Preferred Date: ${preferredDate}` : "",
    preferredSlot ? `Time Slot: ${preferredSlot}` : "",
    search.package ? `Selected Package: ${search.package}` : "",
    notes.trim() ? `Notes/Requirements: ${notes.trim()}` : "",
    "Please confirm studio availability and next steps. Thank you!",
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappBookingUrl = whatsappLink(whatsappMessage);

  return (
    <div className="editorial bg-[#FCF9F3] text-stone-900 min-h-dvh flex flex-col justify-between">
      <SiteNav />

      <main className="flex-1">
        {/* Hero Section */}
        <header className="bg-gradient-to-b from-[#FAF4EA] to-[#FCF9F3] border-b border-amber-900/10 py-12 md:py-16">
          <div className="container-page max-w-5xl mx-auto px-4 sm:px-6">
            <nav aria-label="Breadcrumb" className="text-xs text-stone-500 mb-4 flex items-center gap-1.5">
              <Link to="/" className="hover:text-amber-900 transition-colors">Home</Link>
              <span>/</span>
              <span className="text-stone-900 font-semibold">Book a Session</span>
            </nav>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-900/5 border border-amber-900/15 text-amber-900 text-xs font-semibold uppercase tracking-wider mb-4">
              <Sparkles className="size-3 text-amber-800" />
              <span>Preserving Memories Since 1982 · Jetpur, Gujarat</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight text-zinc-900 mb-4">
              Book Your Photography Session in Jetpur
            </h1>

            <p className="text-base sm:text-lg text-stone-700 max-w-3xl leading-relaxed">
              From tender newborn milestones and maternity portraits to multi-generational family gatherings, royal weddings, urgent passport photos, and vintage photo restorations. Schedule your time in our air-conditioned Jetpur studio.
            </p>
          </div>
        </header>

        {/* Booking Interactive Body */}
        <div className="container-page max-w-5xl mx-auto px-4 sm:px-6 py-12 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            
            {/* Left Column: Service Selection & Booking Form */}
            <div className="lg:col-span-7 space-y-8">
              <div>
                <h2 className="text-xl font-display font-medium text-stone-950 mb-4 flex items-center gap-2">
                  <span className="flex items-center justify-center size-6 rounded-full bg-amber-900 text-white text-xs font-bold">1</span>
                  Choose Your Photography or Studio Service
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SERVICES.map((s) => {
                    const Icon = s.icon;
                    const isSelected = selectedService === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedService(s.id)}
                        className={`text-left p-4 rounded-2xl border transition-all relative flex flex-col justify-between ${
                          isSelected
                            ? "bg-amber-900/5 border-amber-900 shadow-xs ring-1 ring-amber-900"
                            : "bg-white border-stone-200 hover:border-amber-900/40"
                        }`}
                      >
                        {s.popular && (
                          <span className="absolute top-2.5 right-2.5 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            Popular
                          </span>
                        )}
                        <div>
                          <div className="flex items-center gap-2.5 mb-2">
                            <div className={`p-2 rounded-xl ${isSelected ? "bg-amber-900 text-white" : "bg-stone-100 text-stone-700"}`}>
                              <Icon className="size-4" />
                            </div>
                            <span className="font-semibold text-sm text-stone-900 leading-snug">{s.name}</span>
                          </div>
                          <p className="text-xs text-stone-600 line-clamp-2 mb-3">{s.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
                          <span className="font-bold text-amber-900">{s.priceNote}</span>
                          <span className="text-stone-500">{s.turnaround}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Form Section */}
              <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-xs">
                <h2 className="text-xl font-display font-medium text-stone-950 mb-6 flex items-center gap-2">
                  <span className="flex items-center justify-center size-6 rounded-full bg-amber-900 text-white text-xs font-bold">2</span>
                  Select Preferred Date & Session Details
                </h2>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    window.open(whatsappBookingUrl, "_blank", "noopener,noreferrer");
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="pref-date" className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                        Preferred Date
                      </label>
                      <input
                        id="pref-date"
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-900/30 focus:border-amber-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="pref-slot" className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                        Preferred Time Slot
                      </label>
                      <select
                        id="pref-slot"
                        value={preferredSlot}
                        onChange={(e) => setPreferredSlot(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-900/30 focus:border-amber-900"
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="cust-name" className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                        Your Full Name
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        placeholder="e.g. Bhavesh Patel"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-900/30 focus:border-amber-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="cust-phone" className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                        WhatsApp Phone Number
                      </label>
                      <input
                        id="cust-phone"
                        type="tel"
                        placeholder="+91 94290 70317"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-900/30 focus:border-amber-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cust-notes" className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                      Session Notes, Theme Idea or Special Requests
                    </label>
                    <textarea
                      id="cust-notes"
                      rows={3}
                      placeholder="e.g. 1st birthday theme for baby boy, or 3-generation family portrait with grandparents..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-900/30 focus:border-amber-900"
                    />
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <a
                      href={whatsappBookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3.5 px-6 rounded-full bg-[#25D366] hover:bg-[#20b858] text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors text-center"
                    >
                      <MessageCircle className="size-4" />
                      <span>Confirm via WhatsApp (Fast Response)</span>
                    </a>

                    <a
                      href="tel:+919429070317"
                      className="py-3.5 px-5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors text-center"
                    >
                      <Phone className="size-4" />
                      <span>Call Studio</span>
                    </a>
                  </div>

                  <p className="text-[11px] text-stone-500 text-center mt-2">
                    🔒 No upfront payment required to hold initial consultation. We confirm your date and answer questions on WhatsApp.
                  </p>
                </form>
              </div>
            </div>

            {/* Right Column: Studio Facts, Location & Guarantees */}
            <div className="lg:col-span-5 space-y-6">
              {/* Studio Info Card */}
              <div className="bg-white p-6 sm:p-7 rounded-3xl border border-stone-200 shadow-xs space-y-5">
                <h3 className="font-display text-lg font-medium text-stone-900">
                  Studio Visit & Consultation
                </h3>

                <div className="space-y-4 text-sm text-stone-600">
                  <div className="flex items-start gap-3">
                    <MapPin className="size-4 text-amber-900 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Rajmoti Studio</p>
                      <p>Kanakia Plot, near Kamlesh Farsan,</p>
                      <p>Jetpur, Gujarat 360370</p>
                      <a
                        href="https://maps.app.goo.gl/nYgKFSidpihg1Nft6"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-amber-900 font-semibold hover:underline mt-1"
                      >
                        Open in Google Maps <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="size-4 text-amber-900 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Operating Hours</p>
                      <p>Mon – Sat: 9:00 AM – 8:30 PM</p>
                      <p>Sunday: 9:30 AM – 1:30 PM</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="size-4 text-amber-900 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Direct Telephone & WhatsApp</p>
                      <p>+91 94290 70317</p>
                      <p className="text-xs text-stone-500">Supported: Gujarati, Hindi, English</p>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-100">
                  <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider mb-2.5">
                    Studio Amenities
                  </h4>
                  <ul className="text-xs text-stone-600 space-y-1.5">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-3.5 text-emerald-700 shrink-0" />
                      <span>Air-conditioned studio with sanitized newborn props</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-3.5 text-emerald-700 shrink-0" />
                      <span>Private changing and mother-baby nursing area</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-3.5 text-emerald-700 shrink-0" />
                      <span>Soft high-CRI continuous lighting safe for newborn eyes</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-3.5 text-emerald-700 shrink-0" />
                      <span>Free convenient street parking outside the studio</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Walk-in notice */}
              <div className="p-5 rounded-2xl bg-amber-900/5 border border-amber-900/15 text-stone-800 text-xs space-y-2">
                <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="size-4" /> Need Urgent Passport Photos Today?
                </p>
                <p>
                  No prior appointment is needed for urgent passport and ID photographs. Walk in anytime between 9:00 AM and 8:30 PM for a 15-minute turnaround.
                </p>
              </div>

              {/* Links to portfolio */}
              <div className="p-5 rounded-2xl bg-stone-100 border border-stone-200 text-xs space-y-2">
                <p className="font-semibold text-stone-900">Want to see our photography work first?</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link to="/portfolios/baby" className="text-amber-900 hover:underline font-medium">Baby Portfolio →</Link>
                  <Link to="/portfolios/maternity" className="text-amber-900 hover:underline font-medium">Maternity Portfolio →</Link>
                  <Link to="/portfolios/family" className="text-amber-900 hover:underline font-medium">Family Portfolio →</Link>
                  <Link to="/portfolios/wedding" className="text-amber-900 hover:underline font-medium">Wedding Portfolio →</Link>
                </div>
              </div>
            </div>

          </div>

          {/* Genuine Local FAQ Section */}
          <section className="mt-16 pt-12 border-t border-stone-200 max-w-4xl">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-stone-950 mb-6">
              Frequently Asked Questions About Studio Bookings
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="p-5 rounded-2xl bg-white border border-stone-200">
                <h3 className="font-semibold text-stone-900 mb-2">When should we book a newborn session?</h3>
                <p className="text-stone-600 text-xs leading-relaxed">
                  The ideal window is within the first 14 to 21 days after birth, when babies sleep deeply and curl naturally. Contact us before delivery to pencil in your tentative week, then confirm the exact day once the baby arrives.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-stone-200">
                <h3 className="font-semibold text-stone-900 mb-2">Can parents and grandparents join the shoot?</h3>
                <p className="text-stone-600 text-xs leading-relaxed">
                  Yes, absolutely. Family portraits with parents, older siblings, and grandparents are warmly encouraged in both our baby and maternity sessions at no extra charge.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-stone-200">
                <h3 className="font-semibold text-stone-900 mb-2">Do you travel for wedding ceremonies outside Jetpur?</h3>
                <p className="text-stone-600 text-xs leading-relaxed">
                  Yes. We frequently photograph weddings, mandap rituals, and pre-wedding stories across Jetpur, Dhoraji, Virpur, Gondal, Rajkot, and greater Saurashtra.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-stone-200">
                <h3 className="font-semibold text-stone-900 mb-2">How do we bring damaged photos for restoration?</h3>
                <p className="text-stone-600 text-xs leading-relaxed">
                  You can walk into our Jetpur studio with the original print for careful high-resolution scanning, or send a clear smartphone photo on WhatsApp for a quick estimate.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
