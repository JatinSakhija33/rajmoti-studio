-- Dynamic backend schema for Devotional God Frames, Memorial & Pitru Tribute Frames,
-- and Grand 18x24 Carved Temple Frames (Mandir Edition with Canopy Lights & Brass Ghanti).

create table if not exists public.devotional_catalogue_categories (
  id text primary key,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.devotional_deities (
  id text primary key,
  name text not null,
  region_group text not null check (region_group in ('saurashtra', 'all_india')),
  subtitle text not null default '',
  image_url text,
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.devotional_frame_pricing (
  id text primary key,
  size_code text not null,
  size_label text not null,
  finish_code text not null,
  finish_label text not null,
  price_inr integer not null check (price_inr > 0),
  sku text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (size_code, finish_code)
);

create table if not exists public.devotional_frame_products (
  id text primary key,
  sku text not null,
  category_id text not null references public.devotional_catalogue_categories(id) on delete restrict,
  title text not null,
  tagline text not null,
  description text not null,
  image_url text not null,
  alt_text text not null,
  default_deity_id text,
  is_memorial boolean not null default false,
  is_temple_edition boolean not null default false,
  starting_badge text not null,
  specs jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.devotional_catalogue_categories enable row level security;
alter table public.devotional_deities enable row level security;
alter table public.devotional_frame_pricing enable row level security;
alter table public.devotional_frame_products enable row level security;

create policy "devotional_categories_public_read" on public.devotional_catalogue_categories
  for select using (active = true);
create policy "devotional_categories_admin_write" on public.devotional_catalogue_categories
  for all using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));

create policy "devotional_deities_public_read" on public.devotional_deities
  for select using (active = true);
create policy "devotional_deities_admin_write" on public.devotional_deities
  for all using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));

create policy "devotional_pricing_public_read" on public.devotional_frame_pricing
  for select using (active = true);
create policy "devotional_pricing_admin_write" on public.devotional_frame_pricing
  for all using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));

create policy "devotional_products_public_read" on public.devotional_frame_products
  for select using (active = true);
create policy "devotional_products_admin_write" on public.devotional_frame_products
  for all using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));

insert into public.devotional_catalogue_categories (id, name, description, sort_order) values
  ('devotional-god-sant', 'Devotional God & Sant Frames', 'Custom God Photo Frame Jetpur — Saurashtra and all-India deity portraits in Simple, Unbreakable Glassless Acrylic, and Mandir finishes.', 1),
  ('memorial-tribute', 'Custom Memorial & Tribute Frames (Swargiya)', 'Memorial Swargiya Photo Frame with free studio-grade photo restoration, background retouching, and Gujarati/Hindi/English Tithi nameplate.', 2),
  ('carved-temple-18x24', 'Grand 18x24 Carved Temple Frames (Mandir Edition with Canopy Lights & Brass Ghanti)', 'Shrinathji & Dwarkadhish Temple Frame with Ghanti — architectural gold-embossed mandir frame with dual warm overhead spotlights and hanging brass bells.', 3)
on conflict (id) do nothing;

insert into public.devotional_deities (id, name, region_group, subtitle, image_url, sort_order) values
  ('dwarkadhish', 'Shree Rajadhiraj Dwarkadhish', 'saurashtra', 'Dwarka', '/deities/dwarkadhish.jpg', 1),
  ('jalaram-bapa', 'Shree Jalaram Bapa (Virpur)', 'saurashtra', 'Virpur Dham', '/deities/jalaram-bapa.jpg', 2),
  ('khodiyar-maa', 'Shree Khodiyar Maa (Matel/Rajpara)', 'saurashtra', 'Matel & Rajpara', '/deities/khodiyar-mataji.jpg', 3),
  ('swaminarayan', 'Shree Swaminarayan Bhagwan (Vadtal / BAPS / Gadhada)', 'saurashtra', 'Vadtal · BAPS · Gadhada', '/deities/swaminarayan.jpg', 4),
  ('mogal-maa', 'Shree Mogal Maa', 'saurashtra', 'Bhaguda Dham', null, 5),
  ('meldi-maa', 'Shree Meldi Maa', 'saurashtra', 'Gujarat Kuldevi', null, 6),
  ('bajrangdas-bapa', 'Shree Bajrangdas Bapa (Bagdana)', 'saurashtra', 'Bagdana Dham', null, 7),
  ('ramdevpir', 'Shree Ramdevpir Maharaj', 'saurashtra', 'Runicha Dham', null, 8),
  ('chamunda-maa', 'Shree Chamunda Maa (Chotila)', 'saurashtra', 'Chotila Dungar', null, 9),
  ('somnath-mahadev', 'Shree Somnath Mahadev', 'saurashtra', 'Prabhas Patan', '/deities/somnath.jpg', 10),
  ('shrinathji', 'Shree Shrinathji (Nathdwara)', 'all_india', 'Nathdwara', '/deities/shrinathji.jpg', 11),
  ('radha-krishna', 'Radha Krishna', 'all_india', 'Vrindavan', '/deities/radha-krishna.jpg', 12),
  ('ganeshji', 'Shree Ganeshji', 'all_india', 'Vighnaharta', '/deities/ganesha.jpg', 13),
  ('hanumanji', 'Shree Hanumanji / Salangpur Kashtabhanjan Dev', 'all_india', 'Salangpur Dham', '/deities/kashtabhanjan-hanuman.jpg', 14),
  ('tirupati-balaji', 'Shree Tirupati Balaji', 'all_india', 'Tirumala', '/deities/tirupati-balaji.jpg', 15),
  ('sai-baba', 'Shree Sai Baba', 'all_india', 'Shirdi', null, 16),
  ('maa-ambe', 'Maa Ambe / Durga', 'all_india', 'Ambaji', '/deities/umiya-mataji.jpg', 17),
  ('guru-nanak', 'Guru Nanak Dev Ji', 'all_india', 'Sikh Devotional', null, 18)
on conflict (id) do nothing;

insert into public.devotional_frame_pricing (id, size_code, size_label, finish_code, finish_label, price_inr, sku, sort_order) values
  ('8x12-simple', '8x12', '8 x 12 Inch', 'simple', 'Simple Frame', 399, 'RM-DF-8X12-SMP', 1),
  ('10x14-simple', '10x14', '10 x 14 Inch', 'simple', 'Simple Frame', 499, 'RM-DF-10X14-SMP', 2),
  ('12x18-simple', '12x18', '12 x 18 Inch', 'simple', 'Simple Frame', 650, 'RM-DF-12X18-SMP', 3),
  ('12x18-acrylic', '12x18', '12 x 18 Inch', 'acrylic', 'Glassless Acrylic Frame (Unbreakable)', 850, 'RM-DF-12X18-ACR', 4),
  ('16x24-simple', '16x24', '16 x 24 Inch', 'simple', 'Simple Frame', 1499, 'RM-DF-16X24-SMP', 5),
  ('16x24-acrylic', '16x24', '16 x 24 Inch', 'acrylic', 'Glassless Acrylic Frame (Unbreakable)', 1850, 'RM-DF-16X24-ACR', 6),
  ('18x24-acrylic', '18x24', '18 x 24 Inch', 'acrylic', 'Glassless Acrylic Frame (Unbreakable)', 1950, 'RM-DF-18X24-ACR', 7),
  ('18x24-temple', '18x24', '18 x 24 Inch', 'temple', 'Carved Temple Frame (Mandir Edition with Dual Overhead Spotlights & Hanging Brass Ghanti)', 5799, 'RM-MANDIR-1824', 8)
on conflict (id) do nothing;
