import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { GalleryPhotoPicker } from "@/components/admin/gallery-photo-picker";
import { publishedReelsQuery, publicReelTitle } from "@/lib/reels";
import { readSessionStories, storyServices, type SessionStory, type StoryService } from "@/lib/session-stories";

export function SessionStoriesEditor({ initial, onSave }: {
  initial: unknown;
  onSave: (stories: SessionStory[]) => Promise<void>;
}) {
  const [stories, setStories] = useState(() => readSessionStories(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const reels = useQuery({ ...publishedReelsQuery, enabled: stories.length > 0 });
  useEffect(() => setStories(readSessionStories(initial)), [initial]);

  function update(id: string, change: Partial<SessionStory>) {
    setStories((current) => current.map((story) => story.id === id ? { ...story, ...change } : story));
  }

  async function publish() {
    const publicStories = readSessionStories(stories);
    if (publicStories.length !== stories.length ||
        publicStories.some((story, index) => story.photos.length !== stories[index].photos.length)) {
      setError("Give each story a title, a description, and at least one photograph with a description.");
      return;
    }
    setError("");
    setSaving(true);
    try { await onSave(publicStories); } finally { setSaving(false); }
  }

  return <section id="session-stories" className="bg-white border border-onyx/10 p-6">
    <h2 className="font-display text-2xl">Session stories</h2>
    <p className="mt-2 text-sm text-muted-foreground">Choose published photographs from one session in the order you want people to see them. Publishing updates the public Stories page.</p>
    <div className="mt-5 space-y-5">
      {stories.map((story) => <fieldset className="space-y-3 border border-onyx/10 p-4" key={story.id} disabled={saving}>
        <legend className="px-2 text-sm font-semibold">{story.title || "New session story"}</legend>
        <label className="block text-sm">Title
          <input value={story.title} maxLength={150} className="mt-1 w-full border p-2"
            onChange={(event) => update(story.id, { title: event.target.value })} />
        </label>
        <label className="block text-sm">Session type
          <select value={story.service} className="mt-1 w-full border p-2"
            onChange={(event) => update(story.id, { service: event.target.value as StoryService })}>
            {storyServices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm">Tell visitors about this session
          <textarea rows={3} value={story.description} maxLength={900} className="mt-1 w-full border p-2"
            onChange={(event) => update(story.id, { description: event.target.value })} />
        </label>
        <label className="block text-sm">Published reel (optional)
          <select value={story.reel} className="mt-1 w-full border p-2" onChange={(event) => update(story.id, { reel: event.target.value })}>
            <option value="">No reel</option>
            {story.reel && !reels.data?.some(({ short_id }) => short_id === story.reel) && <option value={story.reel}>Current reel</option>}
            {reels.data?.map((reel) => <option key={reel.id} value={reel.short_id}>{publicReelTitle(reel)}</option>)}
          </select>
        </label>
        <ol className="space-y-3">
          {story.photos.map((photo, index) => <li key={photo.url} className="flex flex-wrap items-center gap-2">
            <img src={photo.url} alt="" width={80} height={60} className="h-15 w-20 object-contain" loading="lazy" />
            <input className="min-w-40 flex-1 border p-2 text-sm" value={photo.alt} maxLength={180}
              placeholder="Describe the photograph for accessibility" aria-label={"Description for photo " + (index + 1)}
              onChange={(event) => update(story.id, { photos: story.photos.map((item, position) =>
                position === index ? { ...item, alt: event.target.value } : item) })} />
            {[-1, 1].map((shift) => <button key={shift} type="button" className="studio-icon"
              aria-label={shift === -1 ? "Move photo earlier" : "Move photo later"}
              disabled={!story.photos[index + shift]} onClick={() => {
                const next = [...story.photos];
                [next[index], next[index + shift]] = [next[index + shift], next[index]];
                update(story.id, { photos: next });
              }}>{shift === -1 ? <ArrowUp size={16} /> : <ArrowDown size={16} />}</button>)}
            <button type="button" className="studio-icon" aria-label="Remove from this story"
              onClick={() => update(story.id, { photos: story.photos.filter((item) => item !== photo) })}><Trash2 size={16} /></button>
          </li>)}
        </ol>
        <GalleryPhotoPicker onSelect={(url) => {
          if (!story.photos.some((photo) => photo.url === url)) update(story.id, { photos: [...story.photos, { url, alt: "" }] });
        }} />
        <button type="button" className="studio-secondary" onClick={() => setStories(stories.filter((item) => item.id !== story.id))}>
          Remove story
        </button>
      </fieldset>)}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-3">
      <button className="studio-secondary" type="button" disabled={saving} onClick={() => setStories([...stories, {
        id: crypto.randomUUID(), title: "", description: "", service: "family", photos: [], reel: "",
      }])}><Plus size={16} aria-hidden /> Add session story</button>
      <button className="studio-primary" type="button" disabled={saving} onClick={() => void publish()}>{saving ? "Publishing…" : "Publish stories"}</button>
    </div>
    <a href="/stories" className="mt-3 inline-block text-sm underline" target="_blank" rel="noreferrer">Open public stories</a>
  </section>;
}