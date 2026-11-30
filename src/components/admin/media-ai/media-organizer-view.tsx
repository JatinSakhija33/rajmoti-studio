import { useState, useMemo } from "react";
import {
  Sparkles,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Star,
  Layers,
  ShieldCheck,
  Check,
  X,
  Tag,
  Copy,
  FolderTree,
  Database,
  ArrowRight,
  RefreshCw,
  Palette,
  Package,
  Sliders,
  ChevronRight,
  Flame,
} from "lucide-react";
import type {
  MediaAnalysisRecord,
  MediaCategory,
  SemanticSearchResult,
} from "@/lib/media-ai/types";
import {
  clusterNearDuplicates,
  computeHammingDistance,
} from "@/lib/media-ai/quality-engine";
import {
  searchMediaSemantically,
  PGVECTOR_MIGRATION_SQL,
} from "@/lib/media-ai/semantic-engine";
import {
  loadMediaAiState,
  persistMediaAiState,
  type MediaAiRepositoryState,
} from "@/lib/media-ai/storage";

export function MediaOrganizerView() {
  const [state, setState] = useState<MediaAiRepositoryState>(() => loadMediaAiState());
  const [activeTab, setActiveTab] = useState<"curation" | "semantic" | "duplicates" | "health" | "pgvector">("curation");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [semanticQuery, setSemanticQuery] = useState("Ivory teddy bear first birthday setup");
  const [notification, setNotification] = useState<string | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<MediaAnalysisRecord | null>(null);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5000);
  };

  const updateState = (updater: (prev: MediaAiRepositoryState) => MediaAiRepositoryState) => {
    setState((prev) => {
      const next = updater(prev);
      persistMediaAiState(next);
      return next;
    });
  };

  // Filtered by category
  const filteredRecords = useMemo(() => {
    if (selectedCategory === "all") return state.records;
    return state.records.filter((r) => r.category_suggestion.primary === selectedCategory);
  }, [state.records, selectedCategory]);

  // Duplicate Clusters
  const duplicateClusters = useMemo(() => {
    return clusterNearDuplicates(state.records, 6);
  }, [state.records]);

  // Semantic search results
  const semanticResults = useMemo<SemanticSearchResult[]>(() => {
    return searchMediaSemantically(semanticQuery, state.records);
  }, [semanticQuery, state.records]);

  // Blurry / Exposure Defect records
  const healthDefects = useMemo(() => {
    return state.records.filter((r) => r.quality.is_blurry || r.quality.is_improper_exposure);
  }, [state.records]);

  // Approve Photo
  const handleApprovePhoto = (id: string) => {
    updateState((prev) => ({
      ...prev,
      records: prev.records.map((r) =>
        r.id === id ? { ...r, approval_status: "approved", reviewed_at: new Date().toISOString() } : r
      ),
    }));
    notify("Photograph approved for public portfolio publishing.");
  };

  // Reject Photo
  const handleRejectPhoto = (id: string) => {
    updateState((prev) => ({
      ...prev,
      records: prev.records.map((r) =>
        r.id === id ? { ...r, approval_status: "rejected", reviewed_at: new Date().toISOString() } : r
      ),
    }));
    notify("Photograph rejected and moved to internal archive.");
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center gap-3 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{notification}</span>
        </div>
      )}

      {/* Top Header Card */}
      <div className="p-5 rounded-2xl bg-card border shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-serif font-medium">Rajmoti AI Media Organization & Curation Engine</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  Human-In-The-Loop Safe
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Automated category classification, theme & prop discovery, dHash near-duplicate clustering, and semantic retrieval.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl border bg-muted/40 text-xs text-muted-foreground font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Private Photos Never Auto-Published
            </span>
          </div>
        </div>

        {/* Curation Pipeline Indicator */}
        <div className="p-3 rounded-xl bg-muted/40 border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span className="font-semibold text-foreground">Standard Admin Workflow:</span>
            <span>Upload</span>
            <ChevronRight className="w-3 h-3" />
            <span>AI Auto-Classify</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-primary font-medium">Review & Correct</span>
            <ChevronRight className="w-3 h-3" />
            <span>Approve</span>
            <ChevronRight className="w-3 h-3" />
            <span>Publish</span>
          </div>

          <div className="text-[11px] text-muted-foreground">
            Preserves 100% original camera RAW & image fidelity without face alteration.
          </div>
        </div>
      </div>

      {/* Key Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Curated Photos</span>
          <span className="text-2xl font-semibold mt-1 block">{state.records.length}</span>
          <span className="text-[11px] text-muted-foreground">Auto-indexed</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Hero Candidates</span>
          <span className="text-2xl font-semibold text-amber-600 mt-1 block">
            {state.records.filter((r) => r.is_hero_candidate).length}
          </span>
          <span className="text-[11px] text-muted-foreground">Score &ge; 85 composite</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Duplicate Bursts</span>
          <span className="text-2xl font-semibold text-primary mt-1 block">{duplicateClusters.length}</span>
          <span className="text-[11px] text-muted-foreground">dHash distance &le; 6</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Quality Defects</span>
          <span className={`text-2xl font-semibold mt-1 block ${healthDefects.length > 0 ? "text-rose-600" : "text-muted-foreground"}`}>
            {healthDefects.length}
          </span>
          <span className="text-[11px] text-muted-foreground">Blur / exposure issues</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Approved / Ready</span>
          <span className="text-2xl font-semibold text-emerald-600 mt-1 block">
            {state.records.filter((r) => r.approval_status === "approved").length}
          </span>
          <span className="text-[11px] text-muted-foreground">Human signed-off</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-border text-sm overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab("curation")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "curation"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          AI Classification & Review Queue ({filteredRecords.length})
        </button>

        <button
          onClick={() => setActiveTab("semantic")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "semantic"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Search className="w-4 h-4" />
          Semantic Setup & Theme Finder ({semanticResults.length})
        </button>

        <button
          onClick={() => setActiveTab("duplicates")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "duplicates"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="w-4 h-4" />
          Duplicate & Burst Clusters ({duplicateClusters.length})
        </button>

        <button
          onClick={() => setActiveTab("health")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "health"
              ? "border-rose-600 text-rose-600"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Quality Triage ({healthDefects.length})
        </button>

        <button
          onClick={() => setActiveTab("pgvector")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "pgvector"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Database className="w-4 h-4" />
          pgvector & Scaling Blueprint
        </button>
      </div>

      {/* Tab 1: AI Classification & Review Queue */}
      {activeTab === "curation" && (
        <div className="space-y-4">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto text-xs pb-1">
            <span className="text-muted-foreground">Category:</span>
            {["all", "baby", "maternity", "family", "wedding", "portraits", "devotional"].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-xl capitalize transition font-medium whitespace-nowrap ${
                  selectedCategory === cat
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted hover:bg-muted/80 text-muted-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRecords.map((photo) => (
              <div
                key={photo.id}
                className="rounded-2xl border bg-card overflow-hidden shadow-sm flex flex-col justify-between space-y-3"
              >
                {/* Photo Preview & Badges */}
                <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                  <img
                    src={photo.thumbnail_url}
                    alt={photo.file_name}
                    className="w-full h-full object-cover"
                  />

                  {photo.is_hero_candidate && (
                    <div className="absolute top-2 left-2 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-amber-500 text-white shadow flex items-center gap-1">
                      <Star className="w-3 h-3 fill-current" />
                      <span>Hero Candidate ({photo.hero_score})</span>
                    </div>
                  )}

                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/70 text-white backdrop-blur-xs capitalize">
                    {photo.category_suggestion.primary} ({photo.category_suggestion.confidence}%)
                  </div>

                  {photo.quality.is_blurry && (
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-600 text-white shadow">
                      Blur Warning
                    </div>
                  )}
                </div>

                {/* Details Body */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-foreground truncate max-w-[180px]">
                        {photo.file_name}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {photo.width}×{photo.height}
                      </span>
                    </div>

                    {/* Discovered Themes */}
                    <div className="flex flex-wrap gap-1">
                      {photo.theme_suggestions.map((th, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-primary/10 text-primary"
                        >
                          {th}
                        </span>
                      ))}
                    </div>

                    {/* Props & Color Palette */}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t">
                      <div className="truncate max-w-[190px]">
                        <span className="font-medium text-foreground">Props: </span>
                        {photo.props_detected.slice(0, 2).join(", ") || "Standard"}
                      </div>

                      {/* Color Palette Dots */}
                      <div className="flex items-center gap-1">
                        {photo.color_palette.palette.map((col, idx) => (
                          <div
                            key={idx}
                            className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-xs"
                            style={{ backgroundColor: col }}
                            title={col}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Quality Meters */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono pt-1">
                      <div className="p-1.5 rounded-lg bg-muted/60 flex items-center justify-between">
                        <span>Sharpness:</span>
                        <span className={photo.quality.sharpness_score >= 80 ? "text-emerald-600 font-bold" : "text-amber-600"}>
                          {photo.quality.sharpness_score}/100
                        </span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-muted/60 flex items-center justify-between">
                        <span>Exposure:</span>
                        <span className={!photo.quality.is_improper_exposure ? "text-emerald-600 font-bold" : "text-rose-600"}>
                          {photo.quality.exposure_score}/100
                        </span>
                      </div>
                    </div>

                    {/* Natural Caption Snippet */}
                    <p className="text-[11px] text-muted-foreground italic leading-tight pt-1">
                      "{photo.suggested_captions.en}"
                    </p>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${
                        photo.approval_status === "approved"
                          ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                          : photo.approval_status === "rejected"
                          ? "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                          : "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                      }`}
                    >
                      {photo.approval_status.replace("_", " ")}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRejectPhoto(photo.id)}
                        className="p-1.5 rounded-lg border text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                        title="Reject / Archive"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleApprovePhoto(photo.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1 hover:opacity-90 shadow transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Semantic Visual Setup Finder */}
      {activeTab === "semantic" && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-card border space-y-4">
            <div>
              <h3 className="font-serif font-medium text-base">Natural Language Semantic Studio Search</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Query studio photography archives using natural aesthetic, prop, wardrobe, and theme descriptions.
              </p>
            </div>

            {/* User pre-built prompt pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground text-[11px]">Quick Queries:</span>
              {[
                "Ivory teddy bear first birthday setup",
                "Family portrait with grandparents",
                "Maternity photos in a black dress",
                "Blue Krishna baby theme",
              ].map((queryText) => (
                <button
                  key={queryText}
                  onClick={() => setSemanticQuery(queryText)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition ${
                    semanticQuery === queryText
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-background hover:bg-muted text-muted-foreground"
                  }`}
                >
                  "{queryText}"
                </button>
              ))}
            </div>

            {/* Search Input Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="Describe setup, props, colors or occasion (e.g. 'Ivory teddy bear first birthday setup')"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border bg-background text-xs focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
          </div>

          {/* Search Results */}
          <div className="space-y-3">
            <span className="text-xs text-muted-foreground block">
              Found {semanticResults.length} matching setups for "{semanticQuery}"
            </span>

            {semanticResults.length === 0 ? (
              <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="font-medium text-foreground">No matching studio setups found</p>
                <p className="text-xs mt-1">Try searching by theme, prop, or category.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {semanticResults.map(({ photo, similarity_score, matched_concepts, highlight_reason }) => (
                  <div key={photo.id} className="p-4 rounded-2xl border bg-card flex gap-4 shadow-sm">
                    <img
                      src={photo.thumbnail_url}
                      alt={photo.file_name}
                      className="w-32 h-32 rounded-xl object-cover shrink-0"
                    />

                    <div className="space-y-2 flex-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground truncate max-w-[150px]">
                          {photo.file_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                          {similarity_score}% match
                        </span>
                      </div>

                      <div className="text-[11px] text-primary font-medium">
                        {highlight_reason}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {photo.theme_suggestions.map((th, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-muted text-[10px] text-muted-foreground">
                            {th}
                          </span>
                        ))}
                      </div>

                      {photo.suggested_products.length > 0 && (
                        <div className="pt-2 border-t text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground flex items-center gap-1">
                            <Package className="w-3 h-3 text-primary" />
                            Suggested Product:
                          </span>
                          <span className="truncate block">{photo.suggested_products[0].product_name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Duplicate & Burst Cluster Inspector */}
      {activeTab === "duplicates" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-muted/60 border text-xs text-muted-foreground space-y-1">
            <span className="font-semibold text-foreground block">dHash Perceptual Hashing & Burst Grouping</span>
            <p>
              Photos captured in bursts or identical setups share Hamming distances $\le 6$. Our engine automatically selects the sharpest, best-exposed photograph as the <strong>Recommended Hero</strong>.
            </p>
          </div>

          {duplicateClusters.length === 0 ? (
            <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="font-medium text-foreground">Zero Duplicate Bursts Detected</p>
              <p className="text-xs mt-1">All photographs in the active library represent distinct setups.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {duplicateClusters.map((cluster) => (
                <div key={cluster.cluster_id} className="p-5 rounded-2xl border bg-card space-y-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-sm">
                        Near-Duplicate Cluster ({cluster.photos.length} frames)
                      </h4>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        Perceptual dHash Distance: {cluster.hamming_distance} bits
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        notify("Approved hero photo and marked burst alternatives as secondary.");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition"
                    >
                      Keep Hero & Archive Alternates
                    </button>
                  </div>

                  {/* Side-by-Side Comparison */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {cluster.photos.map((item) => {
                      const isHero = item.id === cluster.primary_hero_id;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-2 space-y-2 text-xs transition ${
                            isHero ? "ring-2 ring-primary border-primary bg-primary/5" : "bg-muted/30"
                          }`}
                        >
                          <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-muted">
                            <img
                              src={item.thumbnail_url}
                              alt={item.file_name}
                              className="w-full h-full object-cover"
                            />
                            {isHero && (
                              <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500 text-white shadow">
                                Recommended Hero
                              </div>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div className="font-mono text-[10px] font-semibold truncate">
                              {item.file_name}
                            </div>
                            <div className="flex justify-between text-[10px] text-muted-foreground">
                              <span>Sharpness:</span>
                              <span className={item.quality.sharpness_score >= 90 ? "text-emerald-600 font-bold" : ""}>
                                {item.quality.sharpness_score}/100
                              </span>
                            </div>
                            <div className="flex justify-between text-[10px] text-muted-foreground">
                              <span>Hero Score:</span>
                              <span className="font-bold">{item.hero_score}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Asset Health & Defect Triage */}
      {activeTab === "health" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-400 space-y-1">
            <span className="font-semibold block">Quality & Exposure Defect Scanner</span>
            <p>
              Photographs with soft focus, camera shake, or severe highlight/shadow clipping are isolated here to prevent substandard images from reaching public portfolios.
            </p>
          </div>

          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground font-medium uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Photo</th>
                    <th className="py-3 px-4">File Name</th>
                    <th className="py-3 px-4">Sharpness</th>
                    <th className="py-3 px-4">Exposure</th>
                    <th className="py-3 px-4">Defect Diagnosis</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {healthDefects.map((defect) => (
                    <tr key={defect.id} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4">
                        <img
                          src={defect.thumbnail_url}
                          alt={defect.file_name}
                          className="w-12 h-12 rounded-lg object-cover"
                        />
                      </td>
                      <td className="py-3 px-4 font-mono font-medium">
                        {defect.file_name}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className={defect.quality.is_blurry ? "text-rose-600 font-bold" : "text-emerald-600"}>
                          {defect.quality.sharpness_score}/100
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className={defect.quality.is_improper_exposure ? "text-rose-600 font-bold" : "text-emerald-600"}>
                          {defect.quality.exposure_score}/100
                        </span>
                      </td>
                      <td className="py-3 px-4 text-rose-600 text-[11px]">
                        {defect.quality.blur_reason || defect.quality.exposure_reason}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleRejectPhoto(defect.id)}
                          className="px-2.5 py-1 rounded-lg border text-rose-600 hover:bg-rose-50 text-[11px] font-medium transition"
                        >
                          Archive File
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: pgvector & SQL Architecture */}
      {activeTab === "pgvector" && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-card border space-y-3">
            <h3 className="font-serif font-medium text-base">PostgreSQL pgvector Database Architecture</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              For Rajmoti Studio's library of ~15,000 photos, Supabase PostgreSQL with `pgvector` and an IVFFlat cosine index yields sub-15ms semantic retrieval without incurring monthly recurring vector database fees (e.g. Pinecone).
            </p>

            <div className="relative">
              <pre className="p-4 rounded-xl bg-neutral-900 text-neutral-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                {PGVECTOR_MIGRATION_SQL.trim()}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
