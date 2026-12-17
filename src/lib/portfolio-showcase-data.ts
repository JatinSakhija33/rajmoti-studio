import publishedPhotos from "@/lib/published-portfolio.json";

export type ShowcaseTab = "weddings" | "maternity-baby" | "family" | "modelling" | "restoration";

export type ShowcasePhoto = {
  id: string;
  src: string;
  thumb: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  subcategory: string;
  category: string;
  storyTitle: string;
  storyId: string;
  tab: Exclude<ShowcaseTab, "restoration">;
};

export type ShowcaseStory = {
  id: string;
  tab: Exclude<ShowcaseTab, "restoration">;
  title: string;
  kicker: string;
  description: string;
  photos: ShowcasePhoto[];
};

type RawPhoto = (typeof publishedPhotos)[number];

function variantUrl(photo: RawPhoto, key: "thumbnail" | "medium" | "large") {
  const variant = (photo.variants as Record<string, { url?: string; width?: number; height?: number } | undefined>)[key];
  return variant?.url || "";
}

function pool(category: string, subcategories: string[]) {
  return publishedPhotos.filter(
    (photo) => photo.category === category && subcategories.includes(photo.subcategory || ""),
  );
}

/** Round-robin across subcategories so a story grid feels curated, not grouped. */
function interleave(photos: RawPhoto[], limit: number, offset = 0): RawPhoto[] {
  const buckets = new Map<string, RawPhoto[]>();
  for (const photo of photos) {
    const key = photo.subcategory || "studio";
    const bucket = buckets.get(key) || [];
    bucket.push(photo);
    buckets.set(key, bucket);
  }
  const mixed: RawPhoto[] = [];
  let round = 0;
  while (mixed.length < photos.length) {
    let added = false;
    for (const bucket of buckets.values()) {
      const item = bucket[round];
      if (item) {
        mixed.push(item);
        added = true;
      }
    }
    if (!added) break;
    round += 1;
  }
  return mixed.slice(offset, offset + limit);
}

function toPhoto(photo: RawPhoto, story: { id: string; tab: Exclude<ShowcaseTab, "restoration">; title: string }): ShowcasePhoto | null {
  const src = variantUrl(photo, "large") || variantUrl(photo, "medium");
  const thumb = variantUrl(photo, "medium") || variantUrl(photo, "thumbnail") || src;
  if (!src) return null;
  const large = (photo.variants as Record<string, { width?: number; height?: number } | undefined>).large;
  const medium = (photo.variants as Record<string, { width?: number; height?: number } | undefined>).medium;
  return {
    id: photo.id,
    src,
    thumb,
    width: large?.width || medium?.width || 1200,
    height: large?.height || medium?.height || 800,
    alt: photo.alt || photo.title || "Rajmoti Studio photograph",
    title: photo.title || "Studio portrait",
    subcategory: photo.subcategory || "",
    category: photo.category,
    storyTitle: story.title,
    storyId: story.id,
    tab: story.tab,
  };
}

type StoryDef = {
  id: string;
  tab: "maternity-baby" | "family";
  kicker: string;
  title: string;
  description: string;
  picks: { category: string; subcategories: string[]; limit: number; offset?: number }[];
};

const STORY_DEFS: StoryDef[] = [
  {
    id: "maternity-wait",
    tab: "maternity-baby",
    kicker: "Maternity story · 01",
    title: "The wait before hello.",
    description:
      "Calm, unhurried maternity portraits — studio drapes, golden-hour outdoor frames, and couple portraits photographed in Jetpur.",
    picks: [{ category: "maternity", subcategories: ["indoor-maternity", "couple-maternity", "outdoor-maternity", "family-maternity"], limit: 20 }],
  },
  {
    id: "baby-newborn",
    tab: "maternity-baby",
    kicker: "Newborn & studio story · 02",
    title: "The gentlest first days.",
    description:
      "Newborn and studio milestone sittings, paced around feeds and naps, with parents and siblings welcome in the frame.",
    picks: [{ category: "baby", subcategories: ["newborn-portraits", "studio-portraits"], limit: 20 }],
  },
  {
    id: "baby-birthday",
    tab: "maternity-baby",
    kicker: "Birthday story · 03",
    title: "Cake smash, balloons & first birthdays.",
    description:
      "Themed birthday sets, cake-smash sessions and balloon backdrops styled at our Jetpur studio for your little one's big day.",
    picks: [{ category: "baby", subcategories: ["birthday-portraits", "princess-theme"], limit: 20 }],
  },
  {
    id: "baby-themed",
    tab: "maternity-baby",
    kicker: "Themed sets · 04",
    title: "Little Krishna, traditional & creative sets.",
    description:
      "Hand-built studio sets — Little Krishna, festive traditional looks, teddy bears, doll boxes and seasonal mini-shoots.",
    picks: [
      {
        category: "baby",
        subcategories: ["krishna-theme", "traditional-theme", "creative-sets", "boss-baby", "seasonal-portraits", "twins"],
        limit: 20,
      },
    ],
  },
  {
    id: "family-studio",
    tab: "family",
    kicker: "Family story · 01",
    title: "Everyone in one frame.",
    description:
      "Studio family portraits with parents, children, siblings and grandparents — relaxed direction and room for young ones to be themselves.",
    picks: [
      {
        category: "family",
        subcategories: ["studio-family-portrait", "three-generation-portrait", "family-with-baby", "outdoor-family-portraits"],
        limit: 20,
      },
    ],
  },
  {
    id: "family-garden",
    tab: "family",
    kicker: "Family story · 02",
    title: "Generations, laughter & garden light.",
    description:
      "Three-generation portraits, sibling moments and soft outdoor sessions photographed around Jetpur.",
    picks: [
      {
        category: "family",
        subcategories: ["studio-family-portrait", "three-generation-portrait", "family-with-baby", "outdoor-family-portraits"],
        limit: 20,
        offset: 20,
      },
    ],
  },
];

function buildStories(): ShowcaseStory[] {
  const stories: ShowcaseStory[] = [];
  for (const def of STORY_DEFS) {
    const photos: ShowcasePhoto[] = [];
    for (const pick of def.picks) {
      const raw = interleave(pool(pick.category, pick.subcategories), pick.limit, pick.offset || 0);
      for (const item of raw) {
        const photo = toPhoto(item, def);
        if (photo && !photos.some((existing) => existing.id === photo.id)) photos.push(photo);
      }
    }
    if (photos.length) {
      stories.push({
        id: def.id,
        tab: def.tab,
        title: def.title,
        kicker: def.kicker,
        description: def.description,
        photos: photos.slice(0, 20),
      });
    }
  }
  return stories;
}

export const SHOWCASE_STORIES: ShowcaseStory[] = buildStories();

export function storiesForTab(tab: ShowcaseTab): ShowcaseStory[] {
  if (tab === "restoration") return [];
  return SHOWCASE_STORIES.filter((story) => story.tab === tab);
}

export function showcaseCounts() {
  const counts: Record<ShowcaseTab, number> = {
    weddings: 0,
    "maternity-baby": 0,
    family: 0,
    modelling: 0,
    restoration: 1,
  };
  for (const story of SHOWCASE_STORIES) counts[story.tab] += story.photos.length;
  return counts;
}

/** Six verified real photographs for the Home masonry preview (all categories). */
export const HOME_MASONRY_PHOTOS: ShowcasePhoto[] = (() => {
  const baby = pool("baby", ["krishna-theme", "birthday-portraits", "studio-portraits"]);
  const maternity = pool("maternity", ["indoor-maternity", "outdoor-maternity", "couple-maternity"]);
  const family = pool("family", ["studio-family-portrait", "outdoor-family-portraits", "family-with-baby"]);
  const story = { id: "home", tab: "maternity-baby" as const, title: "Home preview" };
  const picks: RawPhoto[] = [];
  for (const list of [baby, maternity, family]) {
    for (const item of list) {
      if (picks.length < 6 && !picks.some((p) => p.id === item.id)) {
        picks.push(item);
        if (picks.filter((p) => p.category === item.category).length >= 2) break;
      }
    }
  }
  // Guarantee exactly six: top up with interleaved maternity-baby photos.
  if (picks.length < 6) {
    const fallback = interleave([...baby, ...maternity, ...family], 40);
    for (const item of fallback) {
      if (picks.length >= 6) break;
      if (!picks.some((p) => p.id === item.id)) picks.push(item);
    }
  }
  return picks
    .map((item) => toPhoto(item, story))
    .filter((photo): photo is ShowcasePhoto => Boolean(photo))
    .slice(0, 6);
})();
