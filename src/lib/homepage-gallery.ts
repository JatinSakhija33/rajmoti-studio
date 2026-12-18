/** Real, locally verified studio photographs chosen for the homepage hero. */
export const homeHeroSlides = [
  {
    id: "07867779b77190df8104",
    slug: "family",
    category: "Family photography",
    eyebrow: "Modern studio · Jetpur",
    headline: "Everyone you hold close.",
    alt: "Family portrait photographed at Rajmoti Studio in Jetpur.",
    src: "/portfolio/family/07867779b77190df8104-large-07867779b771.webp",
    medium: "/portfolio/family/07867779b77190df8104-medium-ee826b236cb0.webp",
    portrait: false,
  },
  {
    id: "9fe70fc2384d5b306ce4",
    slug: "baby",
    category: "Newborn photography",
    eyebrow: "The gentlest days",
    headline: "Tiny details, big smiles.",
    alt: "Sleeping newborn baby in a cream outfit on a soft studio set.",
    src: "/portfolio/baby/9fe70fc2384d5b306ce4-large-9fe70fc2384d.webp",
    medium: "/portfolio/baby/9fe70fc2384d5b306ce4-medium-4ae69613274a.webp",
    portrait: false,
  },
  {
    id: "342288076602f2296ab3",
    slug: "family",
    category: "Family photography",
    eyebrow: "Family together",
    headline: "A family story that stays.",
    alt: "Family portrait with grandparents at Rajmoti Studio in Jetpur.",
    src: "/portfolio/family/342288076602f2296ab3-large-342288076602.webp",
    medium: "/portfolio/family/342288076602f2296ab3-medium-627fa3b4e670.webp",
    portrait: false,
  },
  {
    id: "dac390d7fe8c318b8b42",
    slug: "baby",
    category: "Baby photography",
    eyebrow: "Little milestones",
    headline: "Bright, playful mornings.",
    alt: "Smiling child in a burgundy dress on a warm studio set.",
    src: "/portfolio/baby/dac390d7fe8c318b8b42-large-dac390d7fe8c.webp",
    medium: "/portfolio/baby/dac390d7fe8c318b8b42-medium-1318af2147a1.webp",
    portrait: false,
  },
  {
    id: "f539e908d6b8d45de2e1",
    slug: "baby",
    category: "Baby photography",
    eyebrow: "Growing up",
    headline: "Made to be framed.",
    alt: "Child in a Little Krishna costume on a floral studio set.",
    src: "/portfolio/baby/f539e908d6b8d45de2e1-large-f539e908d6b8.webp",
    medium: "/portfolio/baby/f539e908d6b8d45de2e1-medium-f1cea78cebbb.webp",
    portrait: false,
  },
] as const;

/** Interleave categories so the scrolling gallery begins with all three disciplines. */
export function interleaveGalleryPhotos<T extends { category_id: string }>(
  photos: readonly T[],
): T[] {
  const baby = photos.filter((photo) => photo.category_id === "published:baby");
  const maternity = photos.filter((photo) => photo.category_id === "published:maternity");
  const family = photos.filter((photo) => photo.category_id === "published:family");
  const mixed: T[] = [];
  const max = Math.max(baby.length, maternity.length, family.length);
  for (let index = 0; index < max; index += 1) {
    if (baby[index]) mixed.push(baby[index]);
    if (maternity[index]) mixed.push(maternity[index]);
    if (family[index]) mixed.push(family[index]);
  }
  const seen = new Set(mixed);
  return [...mixed, ...photos.filter((photo) => !seen.has(photo))];
}
