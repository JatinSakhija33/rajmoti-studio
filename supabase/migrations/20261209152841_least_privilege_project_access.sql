-- Reconcile client privileges after inspecting the selected website project.
-- Data rows, existing owner roles and note/contact functions are retained.
BEGIN;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "profiles readable by all" ON public.profiles;
DROP POLICY IF EXISTS "profiles readable by authenticated" ON public.profiles;
DROP POLICY IF EXISTS "users and admins read profiles" ON public.profiles;
CREATE POLICY "users and admins read profiles" ON public.profiles FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()) OR public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "settings readable by authenticated" ON public.settings;
DROP POLICY IF EXISTS "settings public read allow-list" ON public.settings;
CREATE POLICY "settings public read allow-list" ON public.settings FOR SELECT TO anon, authenticated
USING (key IN ('maps_embed_url', 'google_profile_share_url'));

-- RLS does not govern TRUNCATE. Browser roles need ordinary row operations only.
DO $$ DECLARE relation record;
BEGIN
  FOR relation IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p')
  LOOP
    EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM PUBLIC, anon, authenticated', relation.relname);
  END LOOP;
END $$;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM PUBLIC, anon, authenticated;
COMMIT;
