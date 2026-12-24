import { Link } from "@tanstack/react-router";
import "@/features/editorial/portfolio-refresh.css";

type Sub = { id: string; name: string; slug: string };

type Props = {
  categorySlug: string;
  subs: Sub[];
  /** Slug of the active subcategory, or null when viewing everything. */
  active: string | null;
  counts?: Record<string, number>;
};

/**
 * Sticky filter pills so a visitor can move between subcategories without
 * losing their place; horizontally scrollable on small screens.
 */
export function SubcategoryNav({ categorySlug, subs, active, counts }: Props) {
  if (subs.length === 0) return null;
  return (
    <div className="pg-filters">
      <nav aria-label="Filter by session type" className="no-scrollbar">
        <Link
          to="/portfolios/$category"
          params={{ category: categorySlug }}
          aria-current={active == null ? "page" : undefined}
        >
          All work
        </Link>
        {subs.map((s) => (
          <Link
            key={s.id}
            to="/portfolios/$category/$subcategory"
            params={{ category: categorySlug, subcategory: s.slug }}
            aria-current={active === s.slug ? "page" : undefined}
          >
            {s.name}
            {counts?.[s.id] ? <span>{counts[s.id]}</span> : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}
