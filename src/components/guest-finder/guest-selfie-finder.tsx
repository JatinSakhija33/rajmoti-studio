import { useState, useRef, useMemo } from "react";
import {
  Camera,
  Upload,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Download,
  Share2,
  ArrowRight,
  RefreshCw,
  Sparkles,
  Heart,
  Eye,
  Check,
  Flag,
  FileArchive,
  Info,
  ChevronLeft,
} from "lucide-react";
import type {
  EventGallery,
  GuestConsentRecord,
  GuestSearchSession,
  PhotoMatchResult,
} from "@/lib/photo-finder/types";
import {
  evaluateSelfieQuality,
  searchEventPhotosByFace,
  validateGuestConsent,
} from "@/lib/photo-finder/engine";
import { createZipArchive, type ZipFileInput } from "@/lib/photo-finder/zip-packager";
import {
  loadPhotoFinderState,
  persistPhotoFinderState,
  type PhotoFinderRepositoryState,
} from "@/lib/photo-finder/storage";

interface GuestSelfieFinderProps {
  event: EventGallery;
}

export function GuestSelfieFinder({ event }: GuestSelfieFinderProps) {
  const [step, setStep] = useState<
    "passcode" | "consent" | "capture" | "searching" | "results"
  >(event.access_policy === "passcode_protected" ? "passcode" : "consent");

  const [enteredPasscode, setEnteredPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Consent Form State
  const [consentGiven, setConsentGiven] = useState(false);
  const [ephemeralAgreed, setEphemeralAgreed] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [parentAuthorized, setParentAuthorized] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  // Selfie & Quality State
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [qualityFeedback, setQualityFeedback] = useState<string | null>(null);

  // Match Results State
  const [matches, setMatches] = useState<PhotoMatchResult[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [activePhoto, setActivePhoto] = useState<PhotoMatchResult | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Repository data for search
  const repoState = useMemo<PhotoFinderRepositoryState>(() => loadPhotoFinderState(), []);

  // Passcode verification
  const handleVerifyPasscode = (e: React.FormEvent) => {
    e.preventDefault();
    if (event.passcode && enteredPasscode.trim() !== event.passcode) {
      setPasscodeError("Incorrect event passcode. Please check with the wedding host or invite.");
      return;
    }
    setPasscodeError(null);
    setStep("consent");
  };

  // Submit Consent
  const handleProceedFromConsent = () => {
    const consent: Partial<GuestConsentRecord> = {
      consent_given: consentGiven,
      selfie_ephemeral_agreement: ephemeralAgreed,
      is_minor: isMinor,
      parent_guardian_authorized: parentAuthorized,
    };

    const validation = validateGuestConsent(consent);
    if (!validation.allowed) {
      setConsentError(validation.reason ?? "Please review and accept required consent.");
      return;
    }

    setConsentError(null);
    setStep("capture");
  };

  // Handle Photo File selection (Selfie)
  const handleSelfieSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setSelfiePreviewUrl(dataUrl);

      // Perform simulated face quality evaluation
      setIsEvaluating(true);
      setTimeout(() => {
        const quality = evaluateSelfieQuality({
          width: 800,
          height: 800,
          simulatedFaces: 1, // Single face
          brightnessEstimate: 82,
          sharpnessEstimate: 88,
        });

        setIsEvaluating(false);
        if (quality.valid) {
          setQualityFeedback(null);
          runSearch("fvec_guest_dinesh_5521"); // Matches sample photos in seed
        } else {
          setQualityFeedback(quality.feedback);
        }
      }, 700);
    };
    reader.readAsDataURL(file);
  };

  // Preset quick selfie button for fast demo/testing
  const handleQuickDemoSelfie = (faceType: "dinesh" | "bride" | "friend") => {
    setSelfiePreviewUrl("https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80");
    setIsEvaluating(true);
    setTimeout(() => {
      setIsEvaluating(false);
      const targetHash =
        faceType === "bride"
          ? "fvec_bride_ananya_8941"
          : faceType === "friend"
          ? "fvec_guest_friend_3310"
          : "fvec_guest_dinesh_5521";
      runSearch(targetHash);
    }, 600);
  };

  // Execute Search
  const runSearch = (targetHash: string) => {
    setStep("searching");

    setTimeout(() => {
      const guestSession: GuestSearchSession = {
        session_id: `sess_${Date.now()}`,
        event_id: event.id,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 7200000).toISOString(),
        consent: {
          consent_id: `cons_${Date.now()}`,
          event_id: event.id,
          guest_session_id: `sess_${Date.now()}`,
          timestamp: new Date().toISOString(),
          dpdp_notice_version: "DPDP-2023-V1.2",
          consent_given: true,
          selfie_ephemeral_agreement: true,
          is_minor: isMinor,
          parent_guardian_authorized: parentAuthorized,
        },
        selfie_quality_score: 92,
        search_count: 1,
        max_allowed_searches: 5,
        status: "active",
      };

      const result = searchEventPhotosByFace({
        eventId: event.id,
        allFaceIndices: repoState.faces,
        allPhotos: repoState.photos,
        targetVectorHash: targetHash,
        session: guestSession,
      });

      setMatches(result.matches);
      setSelectedPhotos(new Set(result.matches.map((m) => m.photo_id)));
      setStep("results");
    }, 1200);
  };

  // Toggle single selection
  const toggleSelectPhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  };

  // Select / Deselect All
  const handleToggleSelectAll = () => {
    if (selectedPhotos.size === matches.length) {
      setSelectedPhotos(new Set());
    } else {
      setSelectedPhotos(new Set(matches.map((m) => m.photo_id)));
    }
  };

  // "Download All / Selected as ZIP" via pure client-side ZIP packager
  const handleDownloadZip = () => {
    const toDownload = matches.filter((m) => selectedPhotos.has(m.photo_id));
    if (toDownload.length === 0) return;

    setIsZipping(true);

    setTimeout(() => {
      // Create ZIP bundle of photos
      const files: ZipFileInput[] = toDownload.map((m, idx) => ({
        name: `Rajmoti_${event.short_code}_Photo_${idx + 1}.jpg`,
        data: `SIMULATED_HIGH_RES_JPEG_BYTES_FOR_${m.photo_id}`,
      }));

      // Add event credits note inside ZIP
      files.push({
        name: "EVENT_CREDITS.txt",
        data: `Rajmoti Studio Jetpur • Est. 1982\nEvent: ${event.title}\nDate: ${event.event_date}\nPhotographs captured by Rajmoti Studio.\nhttps://rajmotistudio.in`,
      });

      const zipBytes = createZipArchive(files);
      const blob = new Blob([zipBytes], { type: "application/zip" });
      const downloadUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${event.slug}-photos.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      setIsZipping(false);
    }, 800);
  };

  return (
    <div className="max-w-xl mx-auto min-h-[85vh] flex flex-col justify-between py-6 px-4">
      {/* Step 1: Passcode Verification */}
      {step === "passcode" && (
        <div className="p-6 rounded-3xl bg-card border shadow-lg space-y-6 text-center my-auto animate-in fade-in">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary grid place-items-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Private Event Gallery
            </span>
            <h2 className="text-xl font-serif font-medium">{event.title}</h2>
            <p className="text-xs text-muted-foreground">
              Please enter the 4-digit passcode provided on your invitation card or table display.
            </p>
          </div>

          <form onSubmit={handleVerifyPasscode} className="space-y-4">
            <input
              type="password"
              maxLength={8}
              autoFocus
              value={enteredPasscode}
              onChange={(e) => setEnteredPasscode(e.target.value)}
              placeholder="Enter passcode"
              className="w-full text-center text-lg font-mono tracking-widest px-4 py-3 rounded-xl border bg-background focus:ring-2 focus:ring-primary outline-none"
            />
            {passcodeError && (
              <p className="text-xs text-rose-600 font-medium">{passcodeError}</p>
            )}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:opacity-90 transition"
            >
              Unlock Gallery
            </button>
          </form>
        </div>
      )}

      {/* Step 2: Informed Biometric Consent (DPDP Act 2023) */}
      {step === "consent" && (
        <div className="p-6 rounded-3xl bg-card border shadow-lg space-y-5 my-auto animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 grid place-items-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-serif font-medium">Informed Facial Search Consent</h2>
              <span className="text-[11px] text-muted-foreground font-mono">
                DPDP Act 2023 Compliant Notice
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-muted/50 border text-xs text-muted-foreground space-y-2 leading-relaxed">
            <p>
              To discover your photographs from <strong>{event.title}</strong>, our computer vision system performs a localized facial comparison strictly against images from this single event.
            </p>
            <div className="p-2.5 rounded-xl bg-background border text-[11px] space-y-1 text-foreground font-medium">
              <div className="flex items-center gap-1.5 text-emerald-600">
                <Check className="w-3.5 h-3.5" />
                <span>Zero Cross-Event Tracking (Isolated Collection)</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-600">
                <Check className="w-3.5 h-3.5" />
                <span>Ephemeral Selfie (Immediately discarded after search)</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-600">
                <Check className="w-3.5 h-3.5" />
                <span>No app installation or personal account required</span>
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="mt-0.5 rounded border-muted text-primary focus:ring-primary"
              />
              <span className="text-foreground leading-tight">
                I give consent to compare my selfie against photographs in this event album to find pictures where I appear.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ephemeralAgreed}
                onChange={(e) => setEphemeralAgreed(e.target.checked)}
                className="mt-0.5 rounded border-muted text-primary focus:ring-primary"
              />
              <span className="text-foreground leading-tight">
                I understand my selfie is used solely for this session and is not added to any permanent facial recognition database.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1 border-t">
              <input
                type="checkbox"
                checked={isMinor}
                onChange={(e) => {
                  setIsMinor(e.target.checked);
                  if (!e.target.checked) setParentAuthorized(false);
                }}
                className="mt-0.5 rounded border-muted text-primary focus:ring-primary"
              />
              <span className="text-muted-foreground leading-tight">
                This search is for a child or minor under 18 years old.
              </span>
            </label>

            {isMinor && (
              <label className="flex items-start gap-2.5 cursor-pointer pl-4 text-amber-700 dark:text-amber-400">
                <input
                  type="checkbox"
                  checked={parentAuthorized}
                  onChange={(e) => setParentAuthorized(e.target.checked)}
                  className="mt-0.5 rounded border-muted text-primary focus:ring-primary"
                />
                <span className="leading-tight font-medium">
                  I confirm I am the parent or lawful guardian providing consent for this child.
                </span>
              </label>
            )}
          </div>

          {consentError && (
            <p className="text-xs text-rose-600 font-medium">{consentError}</p>
          )}

          <button
            onClick={handleProceedFromConsent}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-medium text-xs shadow hover:opacity-90 transition flex items-center justify-center gap-2"
          >
            <span>Proceed to Take Selfie</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Step 3: Take or Upload Selfie */}
      {step === "capture" && (
        <div className="p-6 rounded-3xl bg-card border shadow-lg space-y-6 my-auto animate-in fade-in text-center">
          <div className="space-y-1">
            <h2 className="text-xl font-serif font-medium">Take a Quick Selfie</h2>
            <p className="text-xs text-muted-foreground">
              Please take a solo picture facing the camera in good light.
            </p>
          </div>

          {/* Camera Frame Preview */}
          <div className="relative w-56 h-56 mx-auto rounded-full overflow-hidden border-4 border-dashed border-primary/40 bg-muted/40 grid place-items-center">
            {selfiePreviewUrl ? (
              <img
                src={selfiePreviewUrl}
                alt="Selfie preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-muted-foreground flex flex-col items-center gap-2">
                <Camera className="w-12 h-12 stroke-[1.5]" />
                <span className="text-xs">Position face inside oval</span>
              </div>
            )}

            {isEvaluating && (
              <div className="absolute inset-0 bg-black/50 backdrop-blur-xs grid place-items-center text-white text-xs">
                <div className="flex flex-col items-center gap-2">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                  <span>Evaluating face quality…</span>
                </div>
              </div>
            )}
          </div>

          {qualityFeedback && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs flex items-center gap-2 justify-center">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{qualityFeedback}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={handleSelfieSelected}
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-medium text-xs shadow hover:opacity-90 transition flex items-center justify-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Open Device Camera</span>
            </button>

            {/* Quick Demo Selector for instant verification */}
            <div className="pt-3 border-t">
              <span className="text-[11px] text-muted-foreground block mb-2">
                Or quick test with verified guest sample:
              </span>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => handleQuickDemoSelfie("dinesh")}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted transition"
                >
                  Guest (Dinesh)
                </button>
                <button
                  onClick={() => handleQuickDemoSelfie("bride")}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted transition"
                >
                  Bride (Ananya)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Searching Animation */}
      {step === "searching" && (
        <div className="p-8 rounded-3xl bg-card border shadow-lg space-y-6 text-center my-auto animate-in fade-in">
          <div className="relative w-20 h-20 mx-auto">
            <div className="absolute inset-0 rounded-full border-4 border-primary/20 animate-ping" />
            <div className="w-20 h-20 rounded-full bg-primary/10 text-primary grid place-items-center">
              <Sparkles className="w-10 h-10 animate-pulse" />
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-serif font-medium">Scanning Event Photographs…</h3>
            <p className="text-xs text-muted-foreground">
              Comparing facial geometry against {event.total_photos} photos in collection {event.aws_collection_id}
            </p>
          </div>

          <div className="text-[11px] text-emerald-600 font-mono">
            Filtering conservative threshold (&ge; 70% confidence)
          </div>
        </div>
      )}

      {/* Step 5: Results Matched Gallery */}
      {step === "results" && (
        <div className="space-y-4 animate-in fade-in">
          {/* Top Bar with actions */}
          <div className="flex items-center justify-between gap-2 bg-card p-4 rounded-2xl border shadow-sm">
            <div>
              <h3 className="font-serif font-medium text-base">Your Matched Photographs</h3>
              <p className="text-xs text-muted-foreground">
                Found {matches.length} photos containing you in this event
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleSelectAll}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted transition"
              >
                {selectedPhotos.size === matches.length ? "Deselect" : "Select All"}
              </button>

              <button
                onClick={handleDownloadZip}
                disabled={isZipping || selectedPhotos.size === 0}
                className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 shadow hover:opacity-90 disabled:opacity-50 transition"
              >
                {isZipping ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5" />}
                <span>Download ZIP ({selectedPhotos.size})</span>
              </button>
            </div>
          </div>

          {/* Matches Grid */}
          {matches.length === 0 ? (
            <div className="p-12 text-center bg-card border rounded-2xl text-muted-foreground space-y-3">
              <Camera className="w-8 h-8 mx-auto opacity-50" />
              <p className="font-medium text-foreground">No matches found in this event</p>
              <p className="text-xs max-w-xs mx-auto">
                Try taking another selfie with closer lighting, or ask the studio photographer if photos are still being uploaded.
              </p>
              <button
                onClick={() => setStep("capture")}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium"
              >
                Take New Selfie
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {matches.map((match) => (
                <div
                  key={match.photo_id}
                  onClick={() => toggleSelectPhoto(match.photo_id)}
                  className={`group relative rounded-2xl overflow-hidden border bg-card cursor-pointer transition ${
                    selectedPhotos.has(match.photo_id)
                      ? "ring-2 ring-primary border-primary"
                      : "hover:border-primary/50"
                  }`}
                >
                  <img
                    src={match.thumbnail_url}
                    alt="Matched event photo"
                    className="w-full aspect-[4/3] object-cover group-hover:scale-102 transition duration-300"
                  />

                  {/* Confidence Badge */}
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/70 text-white backdrop-blur-xs flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                    <span>{match.similarity_percentage}% match</span>
                  </div>

                  {/* Checkbox Selector */}
                  <div
                    className={`absolute top-2 right-2 w-5 h-5 rounded-full grid place-items-center transition ${
                      selectedPhotos.has(match.photo_id)
                        ? "bg-primary text-primary-foreground"
                        : "bg-black/50 text-white"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>

                  {/* Bottom Bar on photo */}
                  <div className="p-2.5 bg-card flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground font-mono">{match.photo_id}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePhoto(match);
                      }}
                      className="text-primary hover:underline font-medium flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      View
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer help & Report Mismatch */}
          <div className="pt-4 border-t flex items-center justify-between text-xs text-muted-foreground">
            <button
              onClick={() => setStep("capture")}
              className="hover:text-foreground transition flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Search with another selfie
            </button>

            <button
              onClick={() => setShowReportModal(true)}
              className="text-muted-foreground hover:text-foreground transition flex items-center gap-1"
            >
              <Flag className="w-3.5 h-3.5" />
              Report missing / wrong photo
            </button>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {activePhoto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4">
          <div className="relative max-w-2xl w-full bg-card rounded-2xl overflow-hidden shadow-2xl border space-y-3 p-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-mono font-medium">{activePhoto.photo_id}</span>
              <button
                onClick={() => setActivePhoto(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="relative rounded-xl overflow-hidden bg-black max-h-[60vh] grid place-items-center">
              <img
                src={activePhoto.web_preview_url}
                alt="Full preview"
                className="w-full h-auto max-h-[60vh] object-contain"
              />
            </div>

            <div className="flex items-center justify-between pt-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-semibold text-[11px]">
                  {activePhoto.similarity_percentage}% match confidence
                </span>
                <span className="text-muted-foreground">
                  {activePhoto.detected_faces_count} faces detected in photo
                </span>
              </div>

              <a
                href={activePhoto.web_preview_url}
                target="_blank"
                rel="noreferrer"
                download={`Rajmoti_${activePhoto.photo_id}.jpg`}
                className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground font-medium flex items-center gap-1.5 hover:opacity-90 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download Single
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Report Mismatch Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-4">
          <div className="w-full max-w-sm bg-card border rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-medium text-sm">Feedback & Missing Photos</h3>
              <button onClick={() => setShowReportModal(false)} className="text-xs text-muted-foreground">
                ✕
              </button>
            </div>

            {reportSuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-xs font-semibold">Thank you for letting us know!</p>
                <p className="text-[11px] text-muted-foreground">
                  The studio photographer and organizer have been notified to review unindexed batch photos.
                </p>
                <button
                  onClick={() => {
                    setShowReportModal(false);
                    setReportSuccess(false);
                  }}
                  className="mt-3 px-4 py-1.5 rounded-lg border text-xs"
                >
                  Close
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setReportSuccess(true);
                }}
                className="space-y-3 text-xs"
              >
                <p className="text-muted-foreground leading-tight">
                  If you noticed photos where you appear that are missing, or a photo that isn't you, our studio team will manually check the event archive.
                </p>
                <div>
                  <label className="font-semibold block mb-1">Issue Type</label>
                  <select className="w-full px-3 py-2 rounded-lg border bg-background">
                    <option value="missing_photo">Photos of me seem missing</option>
                    <option value="not_me">One of the matched photos is not me</option>
                    <option value="minor_privacy">Request photo removal (Privacy)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Your Name / Notes</label>
                  <input
                    required
                    placeholder="e.g. Ramesh Patel • sitting on table 4"
                    className="w-full px-3 py-2 rounded-lg border bg-background"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="px-3 py-1.5 rounded-lg border"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground font-medium"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
