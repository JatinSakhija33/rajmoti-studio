import { SaveStyle } from "@/features/editorial/shortlist";
import { Link } from "@tanstack/react-router";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { imagesByCategoryInfiniteQuery } from "@/lib/queries";
import { GalleryImage } from "@/components/gallery-image";
import { Lightbox } from "@/components/lightbox";
import { publicImageTitle, variantUrl } from "@/lib/images";
import { distribute } from "@/lib/masonry";
import "@/features/editorial/portfolio-refresh.css";

type Props = {
  categoryId: string;
  subcategoryId?: string;
  /** Used for alt text and pre-filled enquiries. */
  contextName: string;
  /** Taxonomy names carried into the WhatsApp enquiry alongside the photo. */
  categoryName?: string;
  subcategoryName?: string;
  /** Total photographs in this gallery, when known. */
  total?: number;
  /** Called with the loaded count so the header can show it. */
  onCount?: (n: number) => void;
};

/** Pages loaded by scrolling before a button takes over, so the content below stays reachable. */
const AUTO_PAGES = 4;

function useColumns() {
  const [columns, setColumns] = useState(2);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const update = () => setColumns(wide.matches ? 3 : 2);
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, []);
  return columns;
}

export function PortfolioGallery({ categoryId, subcategoryId, contextName, categoryName, subcategoryName, total, onCount }: Props) {
  const query = useSuspenseInfiniteQuery(imagesByCategoryInfiniteQuery(categoryId, subcategoryId));
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  // Offset pages can overlap if a photo is uploaded mid-visit, so de-duplicate.
  const images = useMemo(() => [...new Map(query.data.pages.flat().map((i) => [i.id, i])).values()], [query.data]);
  // shortcut: every loaded tile stays in the DOM (lazy images only); virtualise if visitors page past ~1000.
  const columns = distribute(images, useColumns());
  const [lightbox, setLightbox] = useState<number | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const auto = query.data.pages.length < AUTO_PAGES;

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    onCount?.(images.length);
  }, [images.length, onCount]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !auto) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) loadMore();
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [auto, loadMore]);

  if (images.length === 0) {
    return (
      <div className="portfolio-no-results">
        <h2>This gallery is being curated.</h2>
        <p>Ask the studio to share recent {contextName.toLowerCase()} work.</p>
        <Link to="/contact" className="ed-button">Enquire about this session</Link>
      </div>
    );
  }

  return (
    <>
      <div className="pg-columns">
        {columns.map((column, c) => (
          <div key={c}>
            {column.map(({ item: img, index }) => (
              <div key={img.id} className="pg-tile">
                <button type="button" onClick={() => setLightbox(index)} aria-label={`View photograph ${index + 1}`}>
                  <GalleryImage
                    image={img}
                    size="thumbnail"
                    sizes="(max-width: 1023px) 50vw, 33vw"
                    alt={publicImageTitle(img.alt_text) || publicImageTitle(img.title) || contextName}
                    priority={index < 3}
                    className="w-full"
                  />
                </button>
                <SaveStyle style={{ id: img.short_id || img.id, title: img.title || contextName, image: variantUrl(img, "thumbnail") }} />
              </div>
            ))}
          </div>
        ))}
      </div>

      <div ref={sentinel} aria-hidden className="h-px" />
      <p className="sr-only" aria-live="polite">{images.length} photographs loaded</p>
      {hasNextPage && (!auto || isFetchingNextPage) && (
        <button type="button" className="portfolio-show-more" onClick={loadMore} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? "Loading photographs…" : "Show more photographs"}
        </button>
      )}

      {lightbox != null && (
        <Lightbox
          images={images.map((i) => ({
            src: variantUrl(i, "large"),
            zoomSrc: variantUrl(i, "original"),
            width: i.width,
            height: i.height,
            dominantColor: i.dominant_color,
            title: publicImageTitle(i.title),
            alt: publicImageTitle(i.alt_text),
            caption: i.description,
            shortId: i.short_id,
          }))}
          startIndex={lightbox}
          total={total}
          onNearEnd={loadMore}
          onClose={() => setLightbox(null)}
          enquiryContext={contextName}
          enquiryCategory={categoryName ?? contextName}
          enquirySubcategory={subcategoryName}
        />
      )}
    </>
  );
}
