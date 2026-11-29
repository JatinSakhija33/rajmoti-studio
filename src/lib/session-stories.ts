export const storyServices = [
  { id: "baby", label: "Baby photography" },
  { id: "maternity", label: "Maternity photography" },
  { id: "family", label: "Family photography" },
  { id: "wedding", label: "Wedding photography" },
] as const;
export type StoryService = (typeof storyServices)[number]["id"];
export type SessionStory = {
  id: string;
  title: string;
  description: string;
  service: StoryService;
  photos: { url: string; alt: string }[];
  reel: string;
};

export function readSessionStories(value: unknown): SessionStory[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((story) => {
    if (!story || typeof story !== "object" || typeof story.id !== "string" ||
        typeof story.title !== "string" || !story.title.trim() ||
        typeof story.description !== "string" || !story.description.trim() ||
        !storyServices.some(({ id }) => id === story.service) || !Array.isArray(story.photos)) return [];
    const photos = story.photos.flatMap((photo: unknown) => {
      if (!photo || typeof photo !== "object" || !("url" in photo) || !("alt" in photo) ||
          typeof photo.url !== "string" || typeof photo.alt !== "string" || !photo.alt.trim()) return [];
      const origin = "https://rajmotistudio.in";
      try {
        const url = new URL(photo.url, origin);
        if (url.protocol !== "https:" || url.username || url.password ||
            (photo.url.startsWith("/") && (url.origin !== origin || url.pathname.startsWith("/demo/")))) return [];
        if (!photo.url.startsWith("/") && !photo.url.startsWith("https://")) return [];
        return [{ url: photo.url, alt: photo.alt.trim() }];
      } catch {
        return [];
      }
    });
    if (!photos.length) return [];
    return [{ id: story.id, title: story.title.trim(), description: story.description.trim(),
      service: story.service as StoryService, photos,
      reel: typeof story.reel === "string" && /^[a-z0-9-]{3,50}$/i.test(story.reel) ? story.reel : "" }];
  });
}