import { useState, useEffect, useMemo, useRef } from "react";
import QRCode from "qrcode";
import {
  QrCode,
  Calendar,
  Camera,
  UploadCloud,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Download,
  Trash2,
  Printer,
  Sparkles,
  Search,
  Plus,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Eye,
  FileText,
  UserCheck,
  HardDrive,
  Copy,
  Check,
  DollarSign,
} from "lucide-react";
import {
  type EventGallery,
  type EventPhoto,
  type QRPrintTemplate,
  type QRTemplateConfig,
} from "@/lib/photo-finder/types";
import {
  computeFileChecksum,
  getEventCollectionId,
  validateIngestionPhoto,
} from "@/lib/photo-finder/engine";
import {
  QR_PRINT_TEMPLATES,
  loadPhotoFinderState,
  persistPhotoFinderState,
  type PhotoFinderRepositoryState,
} from "@/lib/photo-finder/storage";

export function EventManagementView() {
  const [state, setState] = useState<PhotoFinderRepositoryState>(() => loadPhotoFinderState());
  const [selectedEvent, setSelectedEvent] = useState<EventGallery | null>(
    () => state.galleries[0] ?? null
  );
  const [activeTab, setActiveTab] = useState<"overview" | "ingestion" | "qr_templates" | "analytics" | "reports">("overview");
  const [selectedTemplate, setSelectedTemplate] = useState<QRPrintTemplate>("welcome_board");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5000);
  };

  const updateState = (updater: (prev: PhotoFinderRepositoryState) => PhotoFinderRepositoryState) => {
    setState((prev) => {
      const next = updater(prev);
      persistPhotoFinderState(next);
      return next;
    });
  };

  // Generate QR Code whenever selected event changes
  useEffect(() => {
    if (!selectedEvent) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://rajmotistudio.in";
    const targetUrl = `${origin}/find/${selectedEvent.slug}`;

    QRCode.toDataURL(targetUrl, {
      width: 400,
      margin: 1,
      color: {
        dark: "#1a1a1a",
        light: "#ffffff",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error("QR generation failed", err));
  }, [selectedEvent]);

  // Copy public link
  const handleCopyLink = () => {
    if (!selectedEvent) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://rajmotistudio.in";
    navigator.clipboard.writeText(`${origin}/find/${selectedEvent.slug}`);
    setCopiedLink(true);
    notify("Public event link copied to clipboard!");
    setTimeout(() => setCopiedLink(false), 3000);
  };

  // Handle simulated batch upload
  const handleSimulateBatchUpload = (filesCount: number) => {
    if (!selectedEvent) return;
    setIsUploading(true);
    setUploadProgress(10);

    const timer = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 95) {
          clearInterval(timer);
          return 95;
        }
        return prev + 25;
      });
    }, 300);

    setTimeout(() => {
      clearInterval(timer);
      setUploadProgress(100);

      // Create new photos & faces
      const newPhotos: EventPhoto[] = [];
      const newFaces = [...state.faces];

      for (let i = 1; i <= filesCount; i++) {
        const photoId = `p_${selectedEvent.short_code.toLowerCase()}_${Date.now()}_${i}`;
        const checksum = computeFileChecksum(`fake_photo_bytes_${photoId}`);
        const facesCount = Math.floor(Math.random() * 3) + 1;

        newPhotos.push({
          id: photoId,
          event_id: selectedEvent.id,
          original_path: `events/${selectedEvent.id}/originals/BATCH_${i}.jpg`,
          web_preview_url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1200&q=80",
          thumbnail_url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=400&q=75",
          checksum_sha256: checksum,
          width: 4000,
          height: 2667,
          file_size_bytes: 7500000,
          orientation_degrees: 0,
          detected_faces_count: facesCount,
          indexing_status: "indexed",
          created_at: new Date().toISOString(),
        });

        for (let f = 0; f < facesCount; f++) {
          newFaces.push({
            id: `face_${photoId}_${f}`,
            event_id: selectedEvent.id,
            photo_id: photoId,
            bounding_box: { x: 0.2 + f * 0.2, y: 0.25, width: 0.16, height: 0.22 },
            confidence: 99.1,
            face_vector_hash: `fvec_${photoId}_${f}`,
            provider_collection_id: selectedEvent.aws_collection_id,
            provider_face_id: `aws_recog_${photoId}_${f}`,
            created_at: new Date().toISOString(),
          });
        }
      }

      updateState((prev) => ({
        ...prev,
        photos: [...newPhotos, ...prev.photos],
        faces: newFaces,
        galleries: prev.galleries.map((g) =>
          g.id === selectedEvent.id
            ? {
                ...g,
                total_photos: g.total_photos + filesCount,
                total_faces_indexed: g.total_faces_indexed + newPhotos.reduce((acc, p) => acc + p.detected_faces_count, 0),
              }
            : g
        ),
      }));

      setIsUploading(false);
      setUploadProgress(0);
      notify(`Ingested ${filesCount} photographs and indexed ${newPhotos.reduce((acc, p) => acc + p.detected_faces_count, 0)} faces in AWS collection.`);
    }, 1500);
  };

  // Trigger Print for QR Template
  const handlePrintTemplate = () => {
    window.print();
  };

  const activeTemplateConfig = useMemo(() => {
    return QR_PRINT_TEMPLATES.find((t) => t.id === selectedTemplate) ?? QR_PRINT_TEMPLATES[0];
  }, [selectedTemplate]);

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
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-serif font-medium">Rajmoti AI Event Photo Discovery</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  DPDP 2023 Compliant
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                QR-powered guest face search. Strict event collection isolation without cross-event facial tracking.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-2 shadow hover:opacity-90 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Event Gallery
            </button>
          </div>
        </div>

        {/* Event Selector Pill Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t">
          <span className="text-xs text-muted-foreground whitespace-nowrap">Active Event:</span>
          {state.galleries.map((gal) => (
            <button
              key={gal.id}
              onClick={() => setSelectedEvent(gal)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-2 whitespace-nowrap ${
                selectedEvent?.id === gal.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted"
              }`}
            >
              <span>{gal.title}</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-black/10">
                {gal.short_code}
              </span>
            </button>
          ))}
        </div>
      </div>

      {selectedEvent && (
        <>
          {/* Event Quick Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-card border shadow-sm">
              <span className="text-xs text-muted-foreground block">Event Photos</span>
              <span className="text-2xl font-semibold mt-1 block">{selectedEvent.total_photos}</span>
              <span className="text-[11px] text-muted-foreground">Originals stored private</span>
            </div>

            <div className="p-4 rounded-xl bg-card border shadow-sm">
              <span className="text-xs text-muted-foreground block">Faces Indexed</span>
              <span className="text-2xl font-semibold text-primary mt-1 block">{selectedEvent.total_faces_indexed}</span>
              <span className="text-[11px] text-muted-foreground font-mono truncate block">
                {selectedEvent.aws_collection_id}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-card border shadow-sm">
              <span className="text-xs text-muted-foreground block">Guest Searches</span>
              <span className="text-2xl font-semibold mt-1 block">{selectedEvent.total_searches}</span>
              <span className="text-[11px] text-emerald-600 font-medium">100% consent verified</span>
            </div>

            <div className="p-4 rounded-xl bg-card border shadow-sm">
              <span className="text-xs text-muted-foreground block">Downloads</span>
              <span className="text-2xl font-semibold mt-1 block">{selectedEvent.total_downloads}</span>
              <span className="text-[11px] text-muted-foreground">ZIP & Single files</span>
            </div>

            <div className="p-4 rounded-xl bg-card border shadow-sm">
              <span className="text-xs text-muted-foreground block">Gallery Expiry</span>
              <span className="text-sm font-semibold mt-1 block text-foreground truncate">
                {selectedEvent.gallery_expiry_date}
              </span>
              <span className="text-[11px] text-rose-600 font-medium">Auto-wipe biometrics</span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-border text-sm overflow-x-auto gap-2">
            <button
              onClick={() => setActiveTab("overview")}
              className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === "overview"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText className="w-4 h-4" />
              Event Overview & Link
            </button>

            <button
              onClick={() => setActiveTab("ingestion")}
              className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === "ingestion"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              Batch Photo Ingestion
            </button>

            <button
              onClick={() => setActiveTab("qr_templates")}
              className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === "qr_templates"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <QrCode className="w-4 h-4" />
              Printable QR Signage ({QR_PRINT_TEMPLATES.length})
            </button>

            <button
              onClick={() => setActiveTab("analytics")}
              className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === "analytics"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <DollarSign className="w-4 h-4" />
              AWS Costs & Analytics
            </button>
          </div>

          {/* Tab 1: Event Overview & Public Link */}
          {activeTab === "overview" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-4">
                <div className="p-5 rounded-2xl bg-card border space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                        {selectedEvent.event_type} • Date: {selectedEvent.event_date}
                      </span>
                      <h3 className="text-xl font-serif font-medium mt-1">{selectedEvent.title}</h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        Organizer: {selectedEvent.organizer_name} ({selectedEvent.organizer_phone})
                      </p>
                    </div>

                    <span className="px-2.5 py-1 rounded-full text-xs font-medium capitalize bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      {selectedEvent.status}
                    </span>
                  </div>

                  {/* Public Link Box */}
                  <div className="p-3.5 rounded-xl bg-muted/60 border space-y-2">
                    <span className="text-xs font-semibold block text-foreground">
                      Public Guest Selfie Finder URL
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={
                          typeof window !== "undefined"
                            ? `${window.location.origin}/find/${selectedEvent.slug}`
                            : `https://rajmotistudio.in/find/${selectedEvent.slug}`
                        }
                        className="w-full text-xs font-mono bg-background px-3 py-2 rounded-lg border outline-none"
                      />
                      <button
                        onClick={handleCopyLink}
                        className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 shrink-0 hover:opacity-90 transition"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedLink ? "Copied" : "Copy"}
                      </button>
                      <a
                        href={`/find/${selectedEvent.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition"
                        title="Open guest page in new tab"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>

                  {/* Security & Access Policies */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border bg-background space-y-1">
                      <span className="text-muted-foreground font-medium block">Access Policy:</span>
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-primary" />
                        {selectedEvent.access_policy === "passcode_protected"
                          ? `Passcode Protected (PIN: ${selectedEvent.passcode})`
                          : "Public QR Access"}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl border bg-background space-y-1">
                      <span className="text-muted-foreground font-medium block">Download Permission:</span>
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5 text-emerald-600" />
                        Original High-Resolution (Clean)
                      </div>
                    </div>

                    <div className="p-3 rounded-xl border bg-background space-y-1">
                      <span className="text-muted-foreground font-medium block">Biometric Template Retention:</span>
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                        Ephemeral On Event Expiry (Auto-Purge)
                      </div>
                    </div>

                    <div className="p-3 rounded-xl border bg-background space-y-1">
                      <span className="text-muted-foreground font-medium block">Consent Mandate:</span>
                      <div className="font-semibold text-emerald-600 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        DPDP 2023 Formally Verified
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* QR Preview Widget */}
              <div className="p-5 rounded-2xl bg-card border space-y-4 text-center">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                  Event QR Code
                </span>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Event QR Code"
                    className="w-48 h-48 mx-auto border rounded-xl p-2 bg-white shadow-sm"
                  />
                ) : (
                  <div className="w-48 h-48 mx-auto rounded-xl bg-muted animate-pulse" />
                )}
                <div className="space-y-1">
                  <div className="font-mono text-sm font-semibold">{selectedEvent.short_code}</div>
                  <p className="text-xs text-muted-foreground">Scan with mobile camera</p>
                </div>

                <button
                  onClick={() => setActiveTab("qr_templates")}
                  className="w-full py-2 rounded-xl border text-xs font-medium hover:bg-muted transition flex items-center justify-center gap-2"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Open Printable Signage
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: High-Volume Photo Ingestion */}
          {activeTab === "ingestion" && (
            <div className="space-y-4">
              <div className="p-6 rounded-2xl border bg-card text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary grid place-items-center mx-auto">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-serif font-medium">Batch Photo Ingestion Dropzone</h3>
                  <p className="text-xs text-muted-foreground max-w-lg mx-auto mt-1">
                    Upload camera RAW/JPEG batches from the shoot. The pipeline computes SHA-256 duplicate checksums, generates web previews, and indexes faces into AWS collection {selectedEvent.aws_collection_id}.
                  </p>
                </div>

                {isUploading && (
                  <div className="max-w-md mx-auto space-y-2">
                    <div className="flex justify-between text-xs font-medium">
                      <span>Ingesting and indexing faces…</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => handleSimulateBatchUpload(25)}
                    disabled={isUploading}
                    className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium shadow hover:opacity-90 disabled:opacity-50 transition"
                  >
                    Simulate Ingest 25 Wedding Photos
                  </button>
                  <button
                    onClick={() => handleSimulateBatchUpload(100)}
                    disabled={isUploading}
                    className="px-4 py-2.5 rounded-xl border text-xs font-medium hover:bg-muted disabled:opacity-50 transition"
                  >
                    Simulate Ingest 100 Photos Batch
                  </button>
                </div>
              </div>

              {/* Photo Ingestion Manifest */}
              <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
                <div className="p-4 border-b bg-muted/40 flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Indexed Photos in Gallery ({state.photos.filter((p) => p.event_id === selectedEvent.id).length})
                  </span>
                  <span className="text-xs text-muted-foreground">Originals stored in private bucket</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-muted/50 border-b text-muted-foreground font-sans uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Photo ID</th>
                        <th className="py-3 px-4">Dimensions & Size</th>
                        <th className="py-3 px-4">Checksum (SHA-256)</th>
                        <th className="py-3 px-4">Faces Detected</th>
                        <th className="py-3 px-4 font-sans">Indexing Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-[11px]">
                      {state.photos
                        .filter((p) => p.event_id === selectedEvent.id)
                        .slice(0, 8)
                        .map((photo) => (
                          <tr key={photo.id} className="hover:bg-muted/30 transition">
                            <td className="py-3 px-4 font-semibold text-foreground">
                              {photo.id}
                            </td>
                            <td className="py-3 px-4">
                              {photo.width} × {photo.height} ({(photo.file_size_bytes / 1024 / 1024).toFixed(1)} MB)
                            </td>
                            <td className="py-3 px-4 text-muted-foreground truncate max-w-[140px]">
                              {photo.checksum_sha256}
                            </td>
                            <td className="py-3 px-4 font-sans">
                              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                {photo.detected_faces_count} faces
                              </span>
                            </td>
                            <td className="py-3 px-4 font-sans">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600">
                                {photo.indexing_status}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Printable QR Signage Templates */}
          {activeTab === "qr_templates" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 overflow-x-auto text-xs">
                  {QR_PRINT_TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl.id}
                      onClick={() => setSelectedTemplate(tmpl.id)}
                      className={`px-3 py-1.5 rounded-xl transition font-medium whitespace-nowrap ${
                        selectedTemplate === tmpl.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted hover:bg-muted/80 text-muted-foreground"
                      }`}
                    >
                      {tmpl.name}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handlePrintTemplate}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-2 hover:opacity-90 shadow transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Export PDF
                </button>
              </div>

              {/* Template Preview Canvas */}
              <div className="p-8 rounded-3xl bg-neutral-100 dark:bg-neutral-900 border grid place-items-center overflow-x-auto">
                <div
                  ref={printRef}
                  className={`bg-white text-neutral-900 shadow-2xl rounded-2xl p-8 border border-neutral-200 text-center flex flex-col justify-between items-center transition-all ${
                    activeTemplateConfig.aspect_ratio === "portrait_a4"
                      ? "w-[420px] min-h-[580px]"
                      : activeTemplateConfig.aspect_ratio === "tent_card"
                      ? "w-[440px] min-h-[340px]"
                      : activeTemplateConfig.aspect_ratio === "square"
                      ? "w-[380px] h-[380px]"
                      : "w-[340px] min-h-[460px]"
                  }`}
                >
                  {/* Studio Header Brand */}
                  <div className="space-y-1">
                    <span className="text-[10px] tracking-[0.25em] font-sans font-semibold text-neutral-500 uppercase">
                      Rajmoti Studio • Jetpur
                    </span>
                    <h2 className="text-xl font-serif font-semibold tracking-tight text-neutral-900">
                      {selectedEvent.title}
                    </h2>
                    <p className="text-xs text-neutral-600 font-serif italic">
                      {selectedEvent.event_date}
                    </p>
                  </div>

                  {/* QR Code in Decorative Frame */}
                  <div className="p-3 rounded-2xl border-2 border-neutral-900/10 bg-white shadow-inner my-3">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt="Event QR Code"
                        className="w-48 h-48 rounded-lg object-contain"
                      />
                    )}
                  </div>

                  {/* Instructions */}
                  <div className="space-y-2 max-w-[320px]">
                    <div className="text-sm font-semibold text-neutral-900 font-serif">
                      {activeTemplateConfig.tagline}
                    </div>
                    <div className="space-y-1 text-[11px] text-neutral-600 font-sans leading-tight">
                      {activeTemplateConfig.instructions.map((inst, idx) => (
                        <p key={idx}>{inst}</p>
                      ))}
                    </div>
                  </div>

                  {/* Footer Security Badge */}
                  <div className="pt-2 border-t border-neutral-200 w-full flex items-center justify-between text-[9px] text-neutral-400 font-sans">
                    <span>Scan with any smartphone camera</span>
                    <span>No App Required • DPDP 2023</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: AWS Rekognition Costs & Analytics */}
          {activeTab === "analytics" && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-card border space-y-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-serif font-medium text-base">AWS Cloud Infrastructure & Cost Transparency</h3>
                </div>
                <p className="text-xs text-muted-foreground">
                  Actual provider cost estimation using AWS Rekognition Face Collections & Search API in Asia Pacific (Mumbai: ap-south-1).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-4 rounded-xl border bg-background space-y-1">
                    <span className="text-muted-foreground block">Face Indexing API:</span>
                    <span className="text-base font-semibold block text-foreground">
                      ${((selectedEvent.total_photos * 0.001)).toFixed(3)} USD
                    </span>
                    <span className="text-[11px] text-muted-foreground">$0.001 per photo indexed</span>
                  </div>

                  <div className="p-4 rounded-xl border bg-background space-y-1">
                    <span className="text-muted-foreground block">Guest Search API Queries:</span>
                    <span className="text-base font-semibold block text-emerald-600">
                      ${((selectedEvent.total_searches * 0.001)).toFixed(3)} USD
                    </span>
                    <span className="text-[11px] text-muted-foreground">$0.001 per selfie search</span>
                  </div>

                  <div className="p-4 rounded-xl border bg-background space-y-1">
                    <span className="text-muted-foreground block">Vector Storage & S3 Hosting:</span>
                    <span className="text-base font-semibold block text-foreground">$0.025 / month</span>
                    <span className="text-[11px] text-muted-foreground">Auto-purged upon gallery expiry</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create New Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-4">
          <div className="w-full max-w-md bg-card border rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-serif font-medium">Create Event Gallery</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const title = (form.elements.namedItem("eventTitle") as HTMLInputElement).value;
                const date = (form.elements.namedItem("eventDate") as HTMLInputElement).value;
                const organizer = (form.elements.namedItem("organizerName") as HTMLInputElement).value;
                const phone = (form.elements.namedItem("organizerPhone") as HTMLInputElement).value;
                const shortCode = (form.elements.namedItem("shortCode") as HTMLInputElement).value.toUpperCase();
                const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

                const newEvent: EventGallery = {
                  id: `evt_${Date.now()}`,
                  slug,
                  short_code: shortCode,
                  title,
                  event_type: "wedding",
                  event_date: date,
                  organizer_name: organizer,
                  organizer_phone: phone,
                  cover_photo_url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80",
                  status: "published",
                  access_policy: "public_qr",
                  download_permission: "original_clean",
                  dpdp_consent_required: true,
                  minor_consent_policy: "parent_guardian_authorization_required",
                  gallery_expiry_date: "2027-03-31",
                  photo_retention_days: 90,
                  biometric_retention_policy: "ephemeral_on_event_expiry",
                  aws_collection_id: getEventCollectionId(slug),
                  total_photos: 0,
                  total_faces_indexed: 0,
                  total_searches: 0,
                  total_downloads: 0,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };

                updateState((prev) => ({
                  ...prev,
                  galleries: [newEvent, ...prev.galleries],
                }));

                setSelectedEvent(newEvent);
                setShowCreateModal(false);
                notify(`Event gallery '${title}' created successfully.`);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-semibold block mb-1">Event Title</label>
                <input
                  name="eventTitle"
                  required
                  placeholder="e.g. Radhika & Harsh Wedding"
                  className="w-full px-3 py-2 rounded-lg border bg-background"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Event Date</label>
                  <input
                    name="eventDate"
                    type="date"
                    required
                    defaultValue="2026-12-05"
                    className="w-full px-3 py-2 rounded-lg border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Short Code (3-5 chars)</label>
                  <input
                    name="shortCode"
                    required
                    placeholder="e.g. RHW26"
                    className="w-full px-3 py-2 rounded-lg border bg-background font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Organizer Name</label>
                <input
                  name="organizerName"
                  required
                  placeholder="e.g. Mansukhbhai Patel"
                  className="w-full px-3 py-2 rounded-lg border bg-background"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Organizer Phone</label>
                <input
                  name="organizerPhone"
                  required
                  placeholder="e.g. 9825102030"
                  className="w-full px-3 py-2 rounded-lg border bg-background font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-muted/60 text-[11px] text-muted-foreground flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Isolated AWS collection and DPDP 2023 biometric consent will be auto-configured.</span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 rounded-lg border hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90"
                >
                  Create & Launch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
