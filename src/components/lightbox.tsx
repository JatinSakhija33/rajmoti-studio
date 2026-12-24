import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X, Maximize2, Share2, ZoomIn, ZoomOut, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { waMessage, whatsappLink } from "@/lib/site";
import "@/features/editorial/portfolio-refresh.css";

export type LightboxImage = {
  /** Display source — should be the `large` variant. */
  src: string;
  /** Higher-resolution source loaded only when the visitor zooms in. */
  zoomSrc?: string;
  width?: number | null;
  height?: number | null;
  dominantColor?: string | null;
  title?: string | null;
  alt?: string | null;
  caption?: string | null;
  shortId?: string | null;
};

export function Lightbox({
  images,
  startIndex,
  onClose,
  total,
  onNearEnd,
  enquiryContext,
  enquiryCategory,
  enquirySubcategory,
}: {
  images: LightboxImage[];
  startIndex: number;
  onClose: () => void;
  /** Size of the whole gallery when only part of it has been loaded. */
  total?: number;
  /** Called close to the last loaded photo so the next page can be fetched. */
  onNearEnd?: () => void;
  /** e.g. "Baby Photography" — used to pre-fill the WhatsApp enquiry. */
  enquiryContext?: string;
  /** Category / subcategory names sent along with the photo in the enquiry. */
  enquiryCategory?: string;
  enquirySubcategory?: string;
}) {
  const [i, setI] = useState(startIndex);
  const [zoom, setZoom] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  // The opener is a plain button, not a Dialog.Trigger, so focus is restored by hand.
  const opener = useRef(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

  const step = (delta: number) => {
    setZoom(false);
    setI((v) => (v + delta + images.length) % images.length);
  };

  useEffect(() => {
    if (i >= images.length - 3) onNearEnd?.();
  }, [i, images.length, onNearEnd]);

  // Preload only the immediate neighbours — never the whole gallery.
  useEffect(() => {
    for (const n of [images[i + 1], images[i - 1]]) if (n) new Image().src = n.src;
  }, [i, images]);

  const img = images[i];
  if (!img) return null;
  const photoUrl =
    typeof window !== "undefined" && img.shortId ? `${window.location.origin}/photo/${img.shortId}` : undefined;

  async function share() {
    const url = photoUrl ?? window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: img?.title || "Photograph", url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch {
      /* visitor cancelled */
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content
          ref={panel}
          className="pg-viewer"
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus(); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") step(-1);
            if (e.key === "ArrowRight") step(1);
          }}
        >
          <Dialog.Title className="sr-only">Photo viewer</Dialog.Title>
          <div className="pg-viewer-bar">
            <p aria-live="polite">{i + 1} / {Math.max(total ?? 0, images.length)}</p>
            <div>
              <button type="button" onClick={() => setZoom(!zoom)} aria-label={zoom ? "Zoom out" : "Zoom in"}>
                {zoom ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
              </button>
              <button
                type="button"
                className="pg-viewer-full"
                onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : panel.current?.requestFullscreen?.())}
                aria-label="Fullscreen"
              >
                <Maximize2 size={20} />
              </button>
              <button type="button" onClick={share} aria-label="Share"><Share2 size={20} /></button>
              <Dialog.Close aria-label="Close photo viewer"><X size={24} /></Dialog.Close>
            </div>
          </div>

          <div
            className={`pg-viewer-stage${zoom ? " is-zoomed" : ""}`}
            onDoubleClick={() => setZoom(!zoom)}
            onTouchStart={(e) => {
              const t = e.touches[0];
              touchStart.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              const start = touchStart.current;
              const t = e.changedTouches[0];
              touchStart.current = null;
              if (!start || !t || zoom) return;
              const dx = t.clientX - start.x;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - start.y)) step(dx < 0 ? 1 : -1);
            }}
          >
            <img
              key={img.src}
              src={zoom && img.zoomSrc ? img.zoomSrc : img.src}
              alt={img.alt || img.title || "Rajmoti Studio photograph"}
              width={img.width ?? undefined}
              height={img.height ?? undefined}
              style={{ backgroundColor: img.dominantColor ?? undefined }}
              draggable={false}
            />
          </div>

          {images.length > 1 && (
            <>
              <button type="button" className="pg-viewer-nav prev" onClick={() => step(-1)} aria-label="Previous photograph">
                <ChevronLeft size={26} />
              </button>
              <button type="button" className="pg-viewer-nav next" onClick={() => step(1)} aria-label="Next photograph">
                <ChevronRight size={26} />
              </button>
            </>
          )}

          <div className="pg-viewer-foot">
            <div>
              {img.title && <p className="pg-viewer-title">{img.title}</p>}
              {img.caption && <p className="pg-viewer-caption">{img.caption}</p>}
            </div>
            <a
              href={whatsappLink(
                waMessage.photoDetailed({
                  category: enquiryCategory ?? enquiryContext,
                  subcategory: enquirySubcategory,
                  title: img.title,
                  photoUrl,
                }),
              )}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={16} aria-hidden /> Enquire about this photograph
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
