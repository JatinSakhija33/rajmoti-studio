import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { DEVOTIONAL_DEITIES } from "../../shared/devotional-catalogue";

const REQUIRED_DEITY_IDS = [
  "dwarkadhish",
  "jalaram-bapa",
  "khodiyar-maa",
  "swaminarayan",
  "mogal-maa",
  "meldi-maa",
  "bajrangdas-bapa",
  "ramdevpir",
  "chamunda-maa",
  "somnath-mahadev",
  "shrinathji",
  "radha-krishna",
  "ganeshji",
  "hanumanji",
  "tirupati-balaji",
  "sai-baba",
  "maa-ambe",
];

export const SHORTCUT_DEITIES = REQUIRED_DEITY_IDS.flatMap((id) => {
  const deity = DEVOTIONAL_DEITIES.find((item) => item.id === id);
  return deity ? [deity] : [];
});

export function DeityStrip() {
  return (
    <section
      aria-labelledby="deity-strip-heading"
      className="rounded-2xl border border-[#b8860b]/25 bg-[#f2ece1] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="ed-kicker mb-1">Saurashtra &amp; All-India Devotional Artwork</p>
          <h2 id="deity-strip-heading" className="font-display text-2xl text-[#1c1917]">
            Shop by Deity
          </h2>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5548]">
          <Sparkles size={14} className="text-[#b8860b]" aria-hidden /> 17 deities ready for Simple,
          Glassless Acrylic &amp; Mandir frames
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {SHORTCUT_DEITIES.map((deity) => (
          <Link
            key={deity.id}
            to="/products/$slug"
            params={{ slug: "jalaram-bapa-temple-frame" }}
            search={{ deity: deity.id }}
            className="rounded-full border border-[#b8860b]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1c1917] transition hover:border-[#b8860b] hover:bg-[#faf7f2] hover:text-[#8a6508]"
          >
            {deity.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
