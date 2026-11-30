import { useState, useMemo } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Eye,
  EyeOff,
  MoveUp,
  MoveDown,
  Image as ImageIcon,
  Package,
  Layers,
  Sparkles,
  X,
  History,
  Save,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  getStoredStories,
  saveStories,
  type ShootStory,
  type StoryImage,
  type ConsentStatus,
  type StoryLifecycle,
} from "@/lib/shoot-stories";
import { formatPrice } from "@/lib/site";

interface Props {
  categories: any[];
  libraryImages: any[];
}

export function ShootStoriesManager({ categories, libraryImages }: Props) {
  const [stories, setStories] = useState<ShootStory[]>(() => getStoredStories());
  const [editingStory, setEditingStory] = useState<ShootStory | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("");

  const filteredStories = useMemo(() => {
    return stories.filter((s) => {
      if (filterCat && s.category_slug !== filterCat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = [s.title, s.subtitle, s.occasion, s.theme, ...s.tags].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stories, filterCat, search]);

  const handleSaveStory = (updated: ShootStory) => {
    const revision = {
      timestamp: new Date().toISOString(),
      changed_by: "Studio Admin",
      summary: editingStory ? "Updated story details and gallery ordering" : "Created new photoshoot story",
    };
    const storyWithRevision: ShootStory = {
      ...updated,
      updated_at: new Date().toISOString(),
      revisions: [revision, ...(updated.revisions || [])],
    };

    let next: ShootStory[];
    if (isCreating) {
      next = [storyWithRevision, ...stories];
      toast.success("Created new shoot story");
    } else {
      next = stories.map((s) => (s.id === storyWithRevision.id ? storyWithRevision : s));
      toast.success("Saved shoot story");
    }

    setStories(next);
    saveStories(next);
    setEditingStory(null);
    setIsCreating(false);
  };

  const handleDeleteStory = (id: string) => {
    if (!confirm("Are you sure you want to delete this shoot story?")) return;
    const next = stories.filter((s) => s.id !== id);
    setStories(next);
    saveStories(next);
    toast.success("Deleted shoot story");
  };

  const handleTogglePublish = (story: ShootStory) => {
    if (story.consent_status !== "consented" && story.status !== "published") {
      toast.error("Cannot publish: Client consent is not verified!");
      return;
    }
    const newStatus: StoryLifecycle = story.status === "published" ? "draft" : "published";
    const next = stories.map((s) => (s.id === story.id ? { ...s, status: newStatus } : s));
    setStories(next);
    saveStories(next);
    toast.success(`Story ${newStatus === "published" ? "published to public" : "moved to draft"}`);
  };

  const createBlankStory = (): ShootStory => {
    return {
      id: `story-${Date.now()}`,
      slug: `new-shoot-story-${Date.now()}`,
      category_slug: categories[0]?.slug || "wedding",
      subcategory_slug: "studio-portraits",
      category_name: categories[0]?.name || "Wedding",
      subcategory_name: "Studio Portraits",
      title: "New Photoshoot Story",
      subtitle: "Editorial celebration of family milestones and genuine connection.",
      description: "Photographed at Rajmoti Studio with tailored lighting, gentle pacing, and authentic expressions.",
      narrative: "Every session at Rajmoti Studio is guided with patience and care to preserve natural identity.",
      cover_image: {
        id: "cover-new",
        url: libraryImages[0]?.image_url || "/portfolio/wedding-mandap.jpg",
        alt: "Studio shoot cover photograph",
        caption: "Opening portrait",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 0,
        focus_point: { x: 50, y: 40 },
      },
      gallery_images: [
        {
          id: "img-1",
          url: libraryImages[0]?.image_url || "/portfolio/wedding-mandap.jpg",
          alt: "Opening portrait",
          caption: "Chapter 01: The arrival",
          width: 1200,
          height: 1500,
          ratio: "portrait",
          display_order: 0,
          theme_tag: "Opening Moment",
        },
      ],
      theme: "Studio Classic",
      tags: ["editorial", "portraiture", "jetpur"],
      occasion: "Milestone Celebration",
      package_name: "Studio Keepsake Collection",
      package_price: 3500,
      consent_status: "consented",
      consent_verified_at: new Date().toISOString(),
      consent_notes: "Written client consent signed on booking card.",
      client_anonymized_name: "Rajmoti Client",
      status: "draft",
      related_products: [
        {
          id: "FRM-DEFAULT",
          name: "Handcrafted Teak Wood Living Room Frame",
          category: "Wall Frames",
          price: 1499,
          image: "/products/frame-sample-wedding.jpg",
          link: "/products",
        },
      ],
      revisions: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  };

  return (
    <div className="space-y-6">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white border border-onyx/10 rounded-xl shadow-xs">
        <div className="flex items-center gap-3">
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="border border-onyx/15 px-3 py-2 text-xs bg-cream rounded"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search stories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-onyx/15 rounded bg-cream w-48"
            />
          </div>
        </div>

        <button
          onClick={() => {
            setEditingStory(createBlankStory());
            setIsCreating(true);
          }}
          className="px-4 py-2 bg-onyx text-cream text-xs uppercase tracking-wider font-semibold rounded hover:bg-gold transition-colors inline-flex items-center gap-2"
        >
          <Plus className="size-4" /> Create Shoot Story
        </button>
      </div>

      {/* Stories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredStories.map((story) => (
          <div
            key={story.id}
            className="bg-white border border-onyx/12 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
          >
            <div className="relative aspect-[16/10] bg-zinc-100 overflow-hidden">
              <img
                src={story.cover_image.url}
                alt={story.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider text-white ${
                    story.status === "published"
                      ? "bg-emerald-600"
                      : story.status === "review"
                        ? "bg-amber-600"
                        : "bg-zinc-600"
                  }`}
                >
                  {story.status}
                </span>
                <span className="px-2 py-0.5 rounded bg-black/60 text-white text-[10px] uppercase tracking-wider backdrop-blur-xs">
                  {story.category_name}
                </span>
              </div>

              <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px]">
                {story.gallery_images.length} photos
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                  <span>{story.occasion}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      story.consent_status === "consented"
                        ? "text-emerald-700"
                        : story.consent_status === "restricted"
                          ? "text-rose-600"
                          : "text-amber-600"
                    }`}
                  >
                    <ShieldCheck className="size-3" />
                    {story.consent_status === "consented" ? "Consented" : "Pending Consent"}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-zinc-900 line-clamp-1">
                  {story.title}
                </h3>
                <p className="text-xs text-zinc-600 mt-1 line-clamp-2 leading-relaxed">
                  {story.subtitle}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setEditingStory(story);
                      setIsCreating(false);
                    }}
                    className="p-1.5 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 rounded text-xs inline-flex items-center gap-1"
                    title="Edit Story"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => handleTogglePublish(story)}
                    className="p-1.5 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 rounded text-xs inline-flex items-center gap-1"
                    title={story.status === "published" ? "Unpublish to Draft" : "Publish"}
                  >
                    {story.status === "published" ? (
                      <EyeOff className="size-3.5 text-amber-600" />
                    ) : (
                      <Eye className="size-3.5 text-emerald-600" />
                    )}
                  </button>
                </div>

                <button
                  onClick={() => handleDeleteStory(story.id)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded text-xs"
                  title="Delete Story"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Story Editor Dialog */}
      {editingStory && (
        <StoryEditorModal
          story={editingStory}
          categories={categories}
          libraryImages={libraryImages}
          onClose={() => {
            setEditingStory(null);
            setIsCreating(false);
          }}
          onSave={handleSaveStory}
        />
      )}
    </div>
  );
}

function StoryEditorModal({
  story,
  categories,
  libraryImages,
  onClose,
  onSave,
}: {
  story: ShootStory;
  categories: any[];
  libraryImages: any[];
  onClose: () => void;
  onSave: (story: ShootStory) => void;
}) {
  const [form, setForm] = useState<ShootStory>({ ...story });
  const [activeTab, setActiveTab] = useState<"general" | "gallery" | "consent" | "crosssell">("general");

  const moveImage = (index: number, direction: "up" | "down") => {
    const list = [...form.gallery_images];
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= list.length) return;
    const temp = list[index];
    list[index] = list[target];
    list[target] = temp;
    // update display_order
    list.forEach((img, i) => (img.display_order = i));
    setForm({ ...form, gallery_images: list });
  };

  const removeImage = (id: string) => {
    if (form.gallery_images.length <= 1) {
      toast.error("Story must have at least one photograph");
      return;
    }
    const list = form.gallery_images.filter((img) => img.id !== id);
    list.forEach((img, i) => (img.display_order = i));
    setForm({ ...form, gallery_images: list });
  };

  const addImageFromLibrary = (libImg: any) => {
    const newImg: StoryImage = {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: libImg.image_url || libImg.variants?.large?.url || libImg.url,
      alt: libImg.alt_text || libImg.title || "Story photograph",
      caption: libImg.title || "",
      width: libImg.width || 1200,
      height: libImg.height || 1500,
      ratio: "portrait",
      display_order: form.gallery_images.length,
      theme_tag: "Selected Look",
    };
    setForm({
      ...form,
      gallery_images: [...form.gallery_images, newImg],
    });
    toast.success("Added photograph to story gallery");
  };

  return (
    <div className="fixed inset-0 z-[140] bg-black/70 flex items-center justify-center p-4">
      <div
        className="bg-cream max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col rounded-2xl shadow-2xl border border-onyx/20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-onyx/10 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[#B38A54] font-semibold">
              Shoot Story CMS
            </span>
            <h2 className="font-display text-xl text-zinc-950 font-medium">
              {form.title || "Untitled Story"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-zinc-100 rounded-full text-zinc-500"
            aria-label="Close editor"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Tab navigation */}
        <div className="flex border-b border-zinc-200 bg-zinc-50 px-6 gap-6 text-xs font-medium">
          <button
            onClick={() => setActiveTab("general")}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === "general"
                ? "border-zinc-900 text-zinc-900 font-semibold"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            General & Text
          </button>
          <button
            onClick={() => setActiveTab("gallery")}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === "gallery"
                ? "border-zinc-900 text-zinc-900 font-semibold"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Gallery Photos ({form.gallery_images.length})
          </button>
          <button
            onClick={() => setActiveTab("consent")}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === "consent"
                ? "border-zinc-900 text-zinc-900 font-semibold"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Client Consent & Safety
          </button>
          <button
            onClick={() => setActiveTab("crosssell")}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === "crosssell"
                ? "border-zinc-900 text-zinc-900 font-semibold"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Package & Keepsakes
          </button>
        </div>

        {/* Body content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === "general" && (
            <div className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Story Title</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">URL Slug</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-700 font-medium mb-1">Subtitle / Editorial Hook</label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-zinc-700 font-medium mb-1">Short Description (SEO & cards)</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-zinc-700 font-medium mb-1">Behind-The-Scenes Narrative Context</label>
                <textarea
                  value={form.narrative || ""}
                  onChange={(e) => setForm({ ...form, narrative: e.target.value })}
                  rows={3}
                  className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                  placeholder="Describe studio environment, gentle pacing, infant warming, or traditional Saurashtra rituals..."
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Category</label>
                  <select
                    value={form.category_slug}
                    onChange={(e) => {
                      const cat = categories.find((c) => c.slug === e.target.value);
                      setForm({
                        ...form,
                        category_slug: e.target.value,
                        category_name: cat?.name || e.target.value,
                      });
                    }}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Occasion</label>
                  <input
                    type="text"
                    value={form.occasion}
                    onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Visual Theme</label>
                  <input
                    type="text"
                    value={form.theme}
                    onChange={(e) => setForm({ ...form, theme: e.target.value })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={form.tags.join(", ")}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean),
                      })
                    }
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Lifecycle Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as StoryLifecycle })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white"
                  >
                    <option value="draft">Draft (Private)</option>
                    <option value="review">In Review (Editorial Check)</option>
                    <option value="published">Published (Live to Public)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeTab === "gallery" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                <p className="text-xs text-zinc-500">
                  Reorder photographs, set captions, and assign theme tags.
                </p>
                <span className="text-xs text-zinc-400">Drag/reorder with Move Up / Move Down</span>
              </div>

              <div className="space-y-3">
                {form.gallery_images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="p-3 bg-white border border-zinc-200 rounded-xl flex items-center gap-4 shadow-xs"
                  >
                    <span className="font-mono text-xs font-bold text-zinc-400 w-6 text-center">
                      0{idx + 1}
                    </span>
                    <img
                      src={img.url}
                      alt={img.alt}
                      className="w-16 h-16 object-cover rounded-lg border border-zinc-100"
                    />

                    <div className="flex-1 grid sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] text-zinc-400 block">Caption</label>
                        <input
                          type="text"
                          value={img.caption || ""}
                          onChange={(e) => {
                            const list = [...form.gallery_images];
                            list[idx] = { ...list[idx], caption: e.target.value };
                            setForm({ ...form, gallery_images: list });
                          }}
                          className="w-full border border-zinc-200 px-2 py-1 rounded bg-zinc-50"
                          placeholder="Chapter caption..."
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block">Theme Tag</label>
                        <input
                          type="text"
                          value={img.theme_tag || ""}
                          onChange={(e) => {
                            const list = [...form.gallery_images];
                            list[idx] = { ...list[idx], theme_tag: e.target.value };
                            setForm({ ...form, gallery_images: list });
                          }}
                          className="w-full border border-zinc-200 px-2 py-1 rounded bg-zinc-50"
                          placeholder="e.g. Sacred Rituals, Candid Laughter"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveImage(idx, "up")}
                        disabled={idx === 0}
                        className="p-1.5 hover:bg-zinc-100 rounded disabled:opacity-30"
                        title="Move Up"
                      >
                        <MoveUp className="size-4" />
                      </button>
                      <button
                        onClick={() => moveImage(idx, "down")}
                        disabled={idx === form.gallery_images.length - 1}
                        className="p-1.5 hover:bg-zinc-100 rounded disabled:opacity-30"
                        title="Move Down"
                      >
                        <MoveDown className="size-4" />
                      </button>
                      <button
                        onClick={() => {
                          setForm({
                            ...form,
                            cover_image: {
                              ...img,
                              display_order: 0,
                            },
                          });
                          toast.success("Set as story cover photograph");
                        }}
                        className={`px-2 py-1 text-[10px] rounded uppercase font-semibold tracking-wider ${
                          form.cover_image.url === img.url
                            ? "bg-amber-500/20 text-amber-900 border border-amber-500/30"
                            : "border border-zinc-200 hover:bg-zinc-50 text-zinc-600"
                        }`}
                        title="Set Cover"
                      >
                        {form.cover_image.url === img.url ? "Cover ★" : "Make Cover"}
                      </button>
                      <button
                        onClick={() => removeImage(img.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        title="Remove photo"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add from library strip */}
              <div className="mt-6 pt-4 border-t border-zinc-200">
                <h4 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider mb-2">
                  Add From Studio Asset Library ({libraryImages.length} available)
                </h4>
                <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-40 overflow-y-auto p-2 bg-white rounded-xl border border-zinc-200">
                  {libraryImages.slice(0, 24).map((libImg) => (
                    <button
                      key={libImg.id}
                      onClick={() => addImageFromLibrary(libImg)}
                      className="aspect-square rounded-lg overflow-hidden border border-zinc-200 hover:border-gold hover:scale-105 transition-all group relative"
                      title={libImg.title || "Click to add to gallery"}
                    >
                      <img
                        src={libImg.image_url || libImg.variants?.thumbnail?.url || "/portfolio/wedding-mandap.jpg"}
                        alt={libImg.alt_text || ""}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                        <Plus className="size-4" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "consent" && (
            <div className="space-y-5 text-xs">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                <div className="flex items-center gap-2 font-semibold text-sm mb-1">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  Client Privacy & Mandatory Consent Rule
                </div>
                <p className="text-xs leading-relaxed text-amber-800">
                  Never publish client photographs without written consent. In Gujarat, family and infant
                  photographs must strictly respect family privacy releases. Non-consented stories are
                  automatically blocked from public display.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Consent Verification State</label>
                  <select
                    value={form.consent_status}
                    onChange={(e) =>
                      setForm({ ...form, consent_status: e.target.value as ConsentStatus })
                    }
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                  >
                    <option value="consented">Consented (Written Release Verified)</option>
                    <option value="pending_consent">Pending Consent (Draft only)</option>
                    <option value="restricted">Restricted (Never Public)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-700 font-medium mb-1">Anonymized Client Display Name</label>
                  <input
                    type="text"
                    value={form.client_anonymized_name || ""}
                    onChange={(e) => setForm({ ...form, client_anonymized_name: e.target.value })}
                    className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                    placeholder="e.g. Anand & Priya (No full addresses/surnames without consent)"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-700 font-medium mb-1">Verification Notes & Release Reference</label>
                <textarea
                  value={form.consent_notes || ""}
                  onChange={(e) => setForm({ ...form, consent_notes: e.target.value })}
                  rows={2}
                  className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm"
                  placeholder="Record signed booking card ID, WhatsApp release confirmation, or studio register reference..."
                />
              </div>

              <div>
                <label className="block text-zinc-700 font-medium mb-1">Verified Timestamp</label>
                <input
                  type="text"
                  value={form.consent_verified_at || new Date().toISOString()}
                  onChange={(e) => setForm({ ...form, consent_verified_at: e.target.value })}
                  className="w-full border border-onyx/15 px-3 py-2 rounded bg-white text-sm font-mono"
                />
              </div>
            </div>
          )}

          {activeTab === "crosssell" && (
            <div className="space-y-5 text-xs">
              <div className="p-4 bg-white border border-zinc-200 rounded-xl space-y-3">
                <h4 className="font-semibold text-zinc-900 text-sm">Associated Photography Package</h4>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-600 mb-1">Package Name</label>
                    <input
                      type="text"
                      value={form.package_name || ""}
                      onChange={(e) => setForm({ ...form, package_name: e.target.value })}
                      className="w-full border border-zinc-200 px-3 py-2 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-600 mb-1">Package Price (₹)</label>
                    <input
                      type="number"
                      value={form.package_price || 0}
                      onChange={(e) => setForm({ ...form, package_price: Number(e.target.value) })}
                      className="w-full border border-zinc-200 px-3 py-2 rounded"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 bg-white border border-zinc-200 rounded-xl space-y-3">
                <h4 className="font-semibold text-zinc-900 text-sm">Related Physical Keepsakes (Frames/Albums)</h4>
                {form.related_products.map((prod, idx) => (
                  <div key={prod.id || idx} className="p-2 border border-zinc-100 rounded-lg flex items-center gap-3">
                    <img src={prod.image} alt={prod.name} className="w-12 h-12 object-cover rounded" />
                    <div className="flex-1">
                      <p className="font-medium text-zinc-900">{prod.name}</p>
                      <p className="text-zinc-500">{prod.category} · {formatPrice(prod.price)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="px-6 py-4 bg-white border-t border-onyx/10 flex items-center justify-between">
          <div className="text-xs text-zinc-500">
            {form.revisions?.length || 0} recorded revision(s)
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-onyx/15 rounded text-xs uppercase tracking-wider font-medium hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              onClick={() => onSave(form)}
              className="px-5 py-2 bg-onyx text-cream rounded text-xs uppercase tracking-wider font-semibold hover:bg-gold transition-colors inline-flex items-center gap-1.5"
            >
              <Save className="size-4" /> Save Story
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
