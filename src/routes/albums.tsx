import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, ChevronLeft, ChevronRight, Rows3 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import "@/features/albums/album-viewer.css";

const albums = {
  mahir: { title: "Mahir", subtitle: "Little moments, big memories", count: 15, height: 1260 },
  jeeva: { title: "Jeeva", subtitle: "My first year", count: 14, height: 840 },
} as const;

type AlbumId = keyof typeof albums;
type Direction = -1 | 1;

export const Route = createFileRoute("/albums")({
  validateSearch: (search): { album?: AlbumId } => ({
    album: search.album === "mahir" || search.album === "jeeva" ? search.album : undefined,
  }),
  head: () => ({ meta: [{ title: "Photo Albums | Rajmoti Studio" }] }),
  component: AlbumsPage,
});

function AlbumImage({ album, sheet, eager = false, decorative = false }: {
  album: AlbumId;
  sheet: number;
  eager?: boolean;
  decorative?: boolean;
}) {
  const path = `/albums/${album}/${String(sheet + 1).padStart(2, "0")}`;
  return (
    <img
      src={path + ".webp"}
      srcSet={`${path}-small.webp 840w, ${path}.webp 1680w`}
      sizes="(min-width: 1100px) 1000px, 95vw"
      width={1680}
      height={albums[album].height}
      alt={decorative ? "" : `${albums[album].title} album, spread ${sheet + 1}`}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}

function AlbumReader({ album }: { album: AlbumId }) {
  const count = albums[album].count;
  const [sheet, setSheet] = useState(0);
  const [mode, setMode] = useState<"book" | "scroll">("book");
  const [turn, setTurn] = useState<{ outgoing: number; direction: Direction } | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const wheel = useRef({ last: 0, distance: 0, turned: false });
  const scrollStart = useRef<HTMLLIElement>(null);
  const focusReader = useRef(false);

  const move = useCallback((direction: Direction) => {
    if (turn) return;
    const next = sheet + direction;
    if (next < 0 || next >= count) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTurn({ outgoing: sheet, direction });
    }
    setSheet(next);
  }, [count, sheet, turn]);

  useEffect(() => {
    if (!turn) return;
    const timeout = window.setTimeout(() => setTurn(null), 550);
    return () => window.clearTimeout(timeout);
  }, [turn]);

  useEffect(() => {
    if (mode === "scroll") scrollStart.current?.scrollIntoView({ block: "nearest" });
    else if (focusReader.current) surface.current?.focus({ preventScroll: true });
  }, [mode]);

  useEffect(() => {
    const element = surface.current;
    if (!element || mode !== "book") return;
    function handleWheel(event: WheelEvent) {
      if (event.ctrlKey) return;
      const dominant = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!dominant) return;
      const direction = dominant > 0 ? 1 : -1;
      if (sheet + direction < 0 || sheet + direction >= count) return;
      event.preventDefault();
      const now = performance.now();
      if (now - wheel.current.last > 170) wheel.current = { last: 0, distance: 0, turned: false };
      wheel.current.last = now;
      if (wheel.current.turned || turn) return;
      wheel.current.distance += dominant * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : 80);
      if (Math.abs(wheel.current.distance) < 46) return;
      wheel.current.turned = true;
      move(direction);
    }
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [mode, sheet, turn, count, move]);

  return (
    <section className="album-reader" aria-label={`${albums[album].title} album reader`}>
      <div className="album-toolbar" aria-label="Album view">
        <button type="button" aria-pressed={mode === "book"} onClick={() => { focusReader.current = true; setMode("book"); }}>
          <BookOpen size={17} aria-hidden="true" /> Flipbook
        </button>
        <button type="button" aria-pressed={mode === "scroll"} onClick={() => setMode("scroll")}>
          <Rows3 size={17} aria-hidden="true" /> Scroll view
        </button>
      </div>
      {mode === "scroll" ? (
        <ol className="album-scroll">
          {Array.from({ length: count }, (_, index) => (
            <li key={index} ref={index === sheet ? scrollStart : undefined}>
              <AlbumImage album={album} sheet={index} />
              <span>Spread {index + 1}</span>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <div
            className="album-surface"
            ref={surface}
            role="group"
            tabIndex={0}
            aria-label="Album pages"
            aria-describedby="album-gestures"
            style={{
              aspectRatio: `1680 / ${albums[album].height}`,
              maxWidth: `min(100%, ${62 * 1680 / albums[album].height}svh)`,
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              move(event.key === "ArrowRight" ? 1 : -1);
            }}
            onPointerDown={(event) => {
              if (event.pointerType === "mouse" || !event.isPrimary) return;
              swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            }}
            onPointerCancel={() => { swipe.current = null; }}
            onPointerUp={(event) => {
              const start = swipe.current;
              swipe.current = null;
              if (!start || start.id !== event.pointerId) return;
              const x = event.clientX - start.x;
              const y = event.clientY - start.y;
              if (Math.abs(x) >= 36 && Math.abs(x) > Math.abs(y) * 1.4) move(x < 0 ? 1 : -1);
            }}
          >
            <AlbumImage album={album} sheet={sheet} eager />
            {turn && <div className={`album-leaf ${turn.direction === 1 ? "album-leaf-next" : "album-leaf-prev"}`}
              aria-hidden="true" onAnimationEnd={() => setTurn(null)}>
              <AlbumImage album={album} sheet={turn.outgoing} eager decorative />
            </div>}
          </div>
          <div hidden>
            {sheet > 0 && <AlbumImage album={album} sheet={sheet - 1} eager decorative />}
            {sheet < count - 1 && <AlbumImage album={album} sheet={sheet + 1} eager decorative />}
          </div>
          <div className="album-pagination">
            <button type="button" onClick={() => move(-1)} disabled={sheet === 0} aria-label="Previous spread">
              <ChevronLeft size={20} aria-hidden="true" /> Previous
            </button>
            <span role="status">Spread {sheet + 1} of {count}</span>
            <button type="button" onClick={() => move(1)} disabled={sheet === count - 1} aria-label="Next spread">
              Next <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
          <p id="album-gestures" className="album-gestures">Swipe, scroll over the album, or use the arrow keys.</p>
        </>
      )}
    </section>
  );
}

function AlbumsPage() {
  const { album }: { album?: AlbumId } = Route.useSearch();

  return (
    <div className="editorial">
      <SiteNav />
      <main className="ed-wrap album-main">
        {album ? (
          <>
            <Link to="/albums" search={{}} className="ed-text-button">
              <ChevronLeft size={16} aria-hidden="true" /> All albums
            </Link>
            <h1>{albums[album].title}</h1>
            <p className="ed-copy">{albums[album].subtitle}</p>
            <AlbumReader key={album} album={album} />
          </>
        ) : (
          <>
            <h1>Photo albums</h1>
            <div className="album-shelf">
              {(["mahir", "jeeva"] as const).map((id) => (
                <Link className="album-card" key={id} to="/albums" search={{ album: id }}>
                  <AlbumImage album={id} sheet={0} decorative eager />
                  <div>
                    <h2>{albums[id].title}</h2>
                    <p>{albums[id].subtitle} · {albums[id].count} spreads</p>
                  </div>
                  <ChevronRight size={20} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
