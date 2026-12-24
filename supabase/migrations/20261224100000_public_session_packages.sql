-- Let visitors read the owner's session package edits. Writes stay admin only ("admins write settings").
DROP POLICY IF EXISTS "settings public read allow-list" ON public.settings;
CREATE POLICY "settings public read allow-list" ON public.settings FOR SELECT TO anon, authenticated
USING (key IN ('maps_embed_url', 'google_profile_share_url', 'session_packages'));
