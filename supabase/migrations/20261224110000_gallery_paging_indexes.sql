-- Keeps paged gallery reads and counts fast with 10,000+ photographs. Additive only.
CREATE INDEX IF NOT EXISTS images_category_page_idx
  ON public.images (category_id, display_order, created_at DESC, id) WHERE hidden = false;
CREATE INDEX IF NOT EXISTS images_subcategory_page_idx
  ON public.images (subcategory_id, display_order, created_at DESC, id) WHERE hidden = false;
