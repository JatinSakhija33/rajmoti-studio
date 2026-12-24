import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { AlbumImage, AlbumReader, albums, type AlbumId } from "@/features/albums/AlbumReader";

import "@/features/editorial/portfolio-refresh.css";

export const Route = createFileRoute("/albums")({
  validateSearch: (search): { album?: AlbumId } => ({
    album: search.album === "mahir" || search.album === "jeeva" ? search.album : undefined,
  }),
  head: () => ({ meta: [{ title: "Photo Albums | Rajmoti Studio" }] }),
  component: AlbumsPage,
});

function AlbumsPage() {
  const { album }: { album?: AlbumId } = Route.useSearch();

  return (
    <div className="editorial">
      <SiteNav />
      <main className="ed-wrap album-main pg-page pg-albums">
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
            <header className="pg-intro">
              <div>
                <p className="ed-kicker">Printed memories</p>
                <h1>Photo <em>albums.</em></h1>
                <p className="ed-copy">Turn the pages of sample albums designed by the studio.</p>
              </div>
            </header>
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
