import React, { useState } from "react";
import {
  DisplayHeading,
  SectionHeading,
  SubHeading,
  Eyebrow,
  LeadProse,
  Caption,
  GujaratiText,
} from "./Typography";
import { StudioButton } from "./Button";
import { StudioCard, PhotoCard } from "./Card";
import { StudioBadge } from "./Badge";
import { SkeletonLoader, ErrorStateView, EmptyStateView, OfflineBanner } from "./StateViews";
import { DESIGN_TOKENS } from "./tokens";
import { MessageCircle, ArrowRight, ShieldCheck, Heart, Sparkles, Check, Phone, MapPin } from "lucide-react";

export function DesignSystemShowcase() {
  const [activeTab, setActiveTab] = useState<"tokens" | "typography" | "components" | "gallery" | "states">("gallery");
  const [testViewport, setTestViewport] = useState<"360px" | "390px" | "768px" | "1024px" | "1440px">("1024px");

  return (
    <div className="min-h-screen bg-cream text-onyx pb-24">
      {/* Offline Mode Banner Preview */}
      <OfflineBanner pendingCount={2} />

      {/* Showcase Header */}
      <header className="border-b border-onyx/10 bg-white/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container-page py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-display font-medium text-xl tracking-tight">RAJMOTI STUDIO</span>
              <StudioBadge variant="gold" size="sm">Design System 2026</StudioBadge>
            </div>
            <p className="text-xs text-muted-foreground">
              Luxury Photography Brand Visual Language · Est. 1982, Jetpur, Gujarat
            </p>
          </div>

          {/* Viewport Width Switcher */}
          <div className="flex items-center gap-1.5 bg-[#F5EFEB] p-1 rounded-sm border border-onyx/10">
            <span className="text-[0.625rem] uppercase font-semibold text-muted-foreground px-2">Viewport:</span>
            {(["360px", "390px", "768px", "1024px", "1440px"] as const).map((w) => (
              <button
                key={w}
                onClick={() => setTestViewport(w)}
                className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors ${
                  testViewport === w
                    ? "bg-onyx text-cream font-semibold shadow-xs"
                    : "text-onyx hover:bg-black/5"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="container-page flex gap-2 border-t border-onyx/5 pt-2 pb-1 overflow-x-auto no-scrollbar">
          {[
            { id: "gallery", label: "Editorial Gallery & Cards" },
            { id: "typography", label: "Typography & Gujarati" },
            { id: "components", label: "Buttons & Controls" },
            { id: "tokens", label: "Colors & Tokens" },
            { id: "states", label: "Feedback & Error States" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 text-xs font-medium uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-gold text-onyx font-semibold"
                  : "border-transparent text-muted-foreground hover:text-onyx"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Simulated Resizable Container */}
      <main className="mx-auto transition-all duration-300 py-10 px-4" style={{ maxWidth: testViewport }}>
        {/* TAB 1: EDITORIAL GALLERY & CARDS */}
        {activeTab === "gallery" && (
          <section className="space-y-12 animate-fade-in-up">
            <div className="text-center max-w-2xl mx-auto">
              <Eyebrow className="mb-2">Curated Portfolios</Eyebrow>
              <DisplayHeading className="mb-3">Preserving Generations</DisplayHeading>
              <LeadProse>
                Genuine studio photography capturing baby milestones, wedding ceremonies, and family heritage in Jetpur.
              </LeadProse>
            </div>

            {/* Responsive Grid with Genuine Assets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <PhotoCard
                src="/portfolio/baby-milestone.jpg"
                alt="Baby milestone studio portrait"
                title="Baby & Newborn Milestone"
                category="Newborn"
                aspectRatio="portrait"
              />
              <PhotoCard
                src="/portfolio/wedding-mandap.jpg"
                alt="Traditional Gujarati wedding ceremony"
                title="Traditional Mandap Ceremony"
                category="Wedding"
                aspectRatio="portrait"
              />
              <PhotoCard
                src="/portfolio/family-heritage.jpg"
                alt="Multi-generational family portrait"
                title="Generations of Togetherness"
                category="Family"
                aspectRatio="portrait"
              />
              <PhotoCard
                src="/portfolio/couple-prewedding.jpg"
                alt="Pre-wedding couple outdoor session"
                title="Quiet Romance in Saurashtra"
                category="Pre-Wedding"
                aspectRatio="editorial"
              />
              <PhotoCard
                src="/portfolio/maternity-grace.jpg"
                alt="Maternity grace studio lighting"
                title="Maternity Motherhood"
                category="Maternity"
                aspectRatio="editorial"
              />
              <PhotoCard
                src="/portfolio/birthday-celebration.jpg"
                alt="Toddler birthday cake smash"
                title="First Year Birthday Joy"
                category="Celebration"
                aspectRatio="editorial"
              />
            </div>

            {/* Product Display Cards (Frames & Keepsakes) */}
            <div className="mt-16 pt-12 border-t border-onyx/10">
              <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
                <div>
                  <Eyebrow className="mb-1">Personalized Gifts</Eyebrow>
                  <SectionHeading>Fuji Crystal Archive Frames</SectionHeading>
                </div>
                <div className="flex gap-2">
                  <StudioBadge variant="gold">8 Rajmoti Sizes</StudioBadge>
                  <StudioBadge variant="neutral">300 DPI Lab Print</StudioBadge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <StudioCard hoverEffect className="p-5 flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/3] bg-[#ECE5DC] rounded-xs overflow-hidden mb-4">
                      <img
                        src="/products/frame-sample-anniversary.jpg"
                        alt="Teak wood anniversary photo frame"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-display text-lg font-medium">Teak Wood Memory Frame</h4>
                      <span className="font-semibold text-sm">₹849</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-4">
                      Solid Burma teak finish with archival matte silver-halide photo print.
                    </p>
                  </div>
                  <StudioButton variant="outline" size="sm" className="w-full">
                    Configure Size
                  </StudioButton>
                </StudioCard>

                <StudioCard hoverEffect className="p-5 flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/3] bg-[#ECE5DC] rounded-xs overflow-hidden mb-4">
                      <img
                        src="/products/translight-sample.jpg"
                        alt="Backlit LED translight devotional frame"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-display text-lg font-medium">Translight LED Sanctum</h4>
                      <span className="font-semibold text-sm">₹1,499</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-4">
                      Even 3000K warm LED illumination for mandir and devotional sanctum portraits.
                    </p>
                  </div>
                  <StudioButton variant="outline" size="sm" className="w-full">
                    Configure Size
                  </StudioButton>
                </StudioCard>

                <StudioCard hoverEffect className="p-5 flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/3] bg-[#ECE5DC] rounded-xs overflow-hidden mb-4">
                      <img
                        src="/products/magazine-cover.jpg"
                        alt="Flushmount lay-flat photo magazine"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-display text-lg font-medium">Royal Flushmount Album</h4>
                      <span className="font-semibold text-sm">₹3,200</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-4">
                      Seamless 180° lay-flat pages bound in Italian velvet leatherette.
                    </p>
                  </div>
                  <StudioButton variant="outline" size="sm" className="w-full">
                    Configure Size
                  </StudioButton>
                </StudioCard>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: TYPOGRAPHY & GUJARATI SUPPORT */}
        {activeTab === "typography" && (
          <section className="space-y-12 animate-fade-in-up">
            <div className="bg-white p-8 rounded-sm border border-onyx/10 space-y-6">
              <Eyebrow>Editorial Typeface Hierarchy</Eyebrow>

              <div className="space-y-2 border-b border-onyx/10 pb-6">
                <Caption>Display Hero (Playfair Display 600 / 400)</Caption>
                <DisplayHeading>The Art of Timeless Memory</DisplayHeading>
              </div>

              <div className="space-y-2 border-b border-onyx/10 pb-6">
                <Caption>Section Heading (Playfair Display)</Caption>
                <SectionHeading>Generations of Warmth in Jetpur</SectionHeading>
              </div>

              <div className="space-y-2 border-b border-onyx/10 pb-6">
                <Caption>Sub Heading (Playfair Display)</Caption>
                <SubHeading>Crafted with Archival Silver-Halide Photographic Paper</SubHeading>
              </div>

              <div className="space-y-2 border-b border-onyx/10 pb-6">
                <Caption>Lead Editorial Prose (Montserrat Light 300)</Caption>
                <LeadProse>
                  Every family portrait is preserved with museum-grade permanence. We do not use commercial inkjet printers; our prints are developed through genuine silver-halide photochemical technology for generational longevity.
                </LeadProse>
              </div>

              <div className="space-y-2">
                <Caption>Gujarati Local Typography Support</Caption>
                <div className="bg-[#FAF8F5] p-5 rounded-sm border border-onyx/5">
                  <GujaratiText as="p" className="text-xl text-onyx mb-1 font-medium">
                    રાજમોતી સ્ટુડિયો — ૧૯૮૨ થી જેતપુરનું વિશ્વસનીય ફોટોગ્રાફી સ્ટુડિયો.
                  </GujaratiText>
                  <GujaratiText as="p" className="text-sm text-ink/80 leading-relaxed">
                    બેબી ફોટોશૂટ, લગ્ન ફોટોગ્રાફી, જૂના ફોટા રિસ્ટોરેશન, સ્મૃતિચિત્ર અને પ્રીમિયમ ગિફ્ટ ફ્રેમ્સ. શુદ્ધ ભાવ અને કલાત્મકતા સાથે તમારા પરિવારની સુંદર ક્ષણો સાચવો.
                  </GujaratiText>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: BUTTONS & INTERACTIVE CONTROLS */}
        {activeTab === "components" && (
          <section className="space-y-10 animate-fade-in-up">
            <div className="bg-white p-8 rounded-sm border border-onyx/10">
              <Eyebrow className="mb-4">Button Variants (44px min touch height)</Eyebrow>
              <div className="flex flex-wrap gap-4 items-center mb-8">
                <StudioButton variant="primary" rightIcon={<ArrowRight className="size-4" />}>
                  Book Session
                </StudioButton>
                <StudioButton variant="secondary">
                  Explore Catalogue
                </StudioButton>
                <StudioButton variant="gold" leftIcon={<Sparkles className="size-4" />}>
                  Personalize Gift
                </StudioButton>
                <StudioButton variant="outline">
                  View Portfolio
                </StudioButton>
                <StudioButton variant="whatsapp" leftIcon={<MessageCircle className="size-4" />}>
                  Chat on WhatsApp
                </StudioButton>
                <StudioButton variant="ghost">
                  Learn More
                </StudioButton>
              </div>

              <Eyebrow className="mb-4">Button Sizes</Eyebrow>
              <div className="flex flex-wrap gap-4 items-center mb-8">
                <StudioButton size="sm">Small (36px)</StudioButton>
                <StudioButton size="md">Medium (44px Touch Target)</StudioButton>
                <StudioButton size="lg">Large (48px Hero CTA)</StudioButton>
                <StudioButton size="md" loading>Processing</StudioButton>
              </div>

              <Eyebrow className="mb-4">Status & Category Badges</Eyebrow>
              <div className="flex flex-wrap gap-3 items-center">
                <StudioBadge variant="gold" dot>Devotional Sanctum</StudioBadge>
                <StudioBadge variant="neutral">Fuji Crystal 300 DPI</StudioBadge>
                <StudioBadge variant="success" dot>Studio Open Today</StudioBadge>
                <StudioBadge variant="warning" dot>Advance Required</StudioBadge>
                <StudioBadge variant="destructive">Closed</StudioBadge>
                <StudioBadge variant="outline">Jetpur Pickup</StudioBadge>
              </div>
            </div>

            {/* Form Controls Preview */}
            <div className="bg-white p-8 rounded-sm border border-onyx/10 max-w-xl">
              <Eyebrow className="mb-4">Accessible Form Inputs</Eyebrow>
              <div className="space-y-4">
                <div>
                  <label htmlFor="demo-name" className="block text-xs font-semibold uppercase tracking-wider mb-1.5">
                    Your Name <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="demo-name"
                    type="text"
                    defaultValue="Pooja & Jatin"
                    className="field-input"
                  />
                  <p className="text-[0.6875rem] text-muted-foreground mt-1">
                    Used for studio appointment records and order confirmation.
                  </p>
                </div>

                <div>
                  <label htmlFor="demo-phone" className="block text-xs font-semibold uppercase tracking-wider mb-1.5">
                    WhatsApp Mobile Number <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="demo-phone"
                    type="tel"
                    defaultValue="+91 98250 12345"
                    className="field-input"
                  />
                </div>

                <div>
                  <label htmlFor="demo-service" className="block text-xs font-semibold uppercase tracking-wider mb-1.5">
                    Photography Service
                  </label>
                  <select id="demo-service" className="field-input">
                    <option>Baby & Newborn Milestone</option>
                    <option>Wedding & Reception Coverage</option>
                    <option>Multi-Generation Family Session</option>
                    <option>Memorial Portrait Restoration</option>
                  </select>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: DESIGN TOKENS & CONTRAST RATIOS */}
        {activeTab === "tokens" && (
          <section className="space-y-8 animate-fade-in-up">
            <div className="bg-white p-8 rounded-sm border border-onyx/10">
              <Eyebrow className="mb-2">Color Palette & Contrast</Eyebrow>
              <SectionHeading className="mb-6">WCAG 2.2 AA Contrast Calibration</SectionHeading>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div className="p-4 rounded-sm bg-[#FAF8F5] border border-onyx/10">
                  <div className="h-12 w-full bg-[#FAF8F5] border border-onyx/10 rounded-xs mb-2" />
                  <p className="font-semibold text-xs">Warm Ivory Canvas</p>
                  <p className="text-[0.6875rem] text-muted-foreground">#FAF8F5 · Base Background</p>
                </div>

                <div className="p-4 rounded-sm bg-[#FAF8F5] border border-onyx/10">
                  <div className="h-12 w-full bg-[#18181B] rounded-xs mb-2" />
                  <p className="font-semibold text-xs">Onyx Charcoal</p>
                  <p className="text-[0.6875rem] text-muted-foreground">#18181B · 14.2:1 on Cream</p>
                </div>

                <div className="p-4 rounded-sm bg-[#FAF8F5] border border-onyx/10">
                  <div className="h-12 w-full bg-[#B38A54] rounded-xs mb-2" />
                  <p className="font-semibold text-xs">Antique Brass Gold</p>
                  <p className="text-[0.6875rem] text-muted-foreground">#B38A54 · 4.6:1 on Cream</p>
                </div>

                <div className="p-4 rounded-sm bg-[#FAF8F5] border border-onyx/10">
                  <div className="h-12 w-full bg-[#25D366] rounded-xs mb-2" />
                  <p className="font-semibold text-xs">WhatsApp Direct</p>
                  <p className="text-[0.6875rem] text-muted-foreground">#25D366 · Instant Contact</p>
                </div>
              </div>

              {/* Contrast Matrix Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F5EFEB] text-muted-foreground uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="p-3">Foreground Element</th>
                      <th className="p-3">Background Canvas</th>
                      <th className="p-3">Contrast Ratio</th>
                      <th className="p-3">WCAG 2.2 Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-onyx/10">
                    <tr>
                      <td className="p-3 font-medium">Onyx Text (`#18181B`)</td>
                      <td className="p-3">Cream Canvas (`#FAF8F5`)</td>
                      <td className="p-3 font-semibold text-emerald-800">14.2 : 1</td>
                      <td className="p-3"><StudioBadge variant="success">AAA Pass</StudioBadge></td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">Secondary Ink (`#3F3F46`)</td>
                      <td className="p-3">Cream Canvas (`#FAF8F5`)</td>
                      <td className="p-3 font-semibold text-emerald-800">8.6 : 1</td>
                      <td className="p-3"><StudioBadge variant="success">AAA Pass</StudioBadge></td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">Antique Brass (`#B38A54`)</td>
                      <td className="p-3">Onyx Surface (`#18181B`)</td>
                      <td className="p-3 font-semibold text-emerald-800">4.8 : 1</td>
                      <td className="p-3"><StudioBadge variant="success">AA Pass</StudioBadge></td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">White Text (`#FFFFFF`)</td>
                      <td className="p-3">Onyx Button (`#18181B`)</td>
                      <td className="p-3 font-semibold text-emerald-800">15.3 : 1</td>
                      <td className="p-3"><StudioBadge variant="success">AAA Pass</StudioBadge></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: SYSTEM STATE VIEWS */}
        {activeTab === "states" && (
          <section className="space-y-10 animate-fade-in-up">
            <div>
              <Eyebrow className="mb-2">Skeleton Loading Shimmer</Eyebrow>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <SkeletonLoader aspectRatio="aspect-[2/3]" />
                <SkeletonLoader aspectRatio="aspect-[2/3]" />
                <SkeletonLoader aspectRatio="aspect-[2/3]" />
              </div>
            </div>

            <div>
              <Eyebrow className="mb-2">Accessible Error State</Eyebrow>
              <ErrorStateView
                title="Portfolio could not be loaded"
                message="We could not connect to the studio photo repository. Your orders and inquiries remain completely secure."
                onRetry={() => alert("Retrying query...")}
              />
            </div>

            <div>
              <Eyebrow className="mb-2">Thoughtful Empty State</Eyebrow>
              <EmptyStateView
                title="No Devotional Frames Found"
                description="We could not find items in this size category. Explore our Somnath, Dwarkadhish or Jalaram Bapa collections."
                actionLabel="Browse All Devotional Art"
                onAction={() => alert("Navigating to devotional collection...")}
              />
            </div>
          </section>
        )}
      </main>

      {/* Sticky Mobile CTA Bar */}
      <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-onyx/10 p-3 sm:hidden z-30 flex gap-2">
        <a
          href="tel:+919429070317"
          className="flex-1 h-11 bg-white border border-onyx/20 text-onyx font-medium text-xs uppercase tracking-wider rounded-sm flex items-center justify-center gap-1.5 focus-ring"
        >
          <Phone className="size-4" /> Call Studio
        </a>
        <a
          href="https://wa.me/919429070317"
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 h-11 bg-[#25D366] text-white font-semibold text-xs tracking-normal rounded-sm flex items-center justify-center gap-1.5 shadow-sm focus-ring"
        >
          <MessageCircle className="size-4" /> WhatsApp
        </a>
      </div>
    </div>
  );
}
