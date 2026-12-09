-- Repair permissive policies introduced for staff. Public signup does not establish staff status.
BEGIN;
DROP POLICY IF EXISTS "staff read customers" ON public.customers;
DROP POLICY IF EXISTS "staff insert customers" ON public.customers;
DROP POLICY IF EXISTS "staff update customers" ON public.customers;
DROP POLICY IF EXISTS "staff manage contact notes" ON public.contact_notes;
DROP POLICY IF EXISTS "staff manage contact tasks" ON public.contact_tasks;
DROP POLICY IF EXISTS "staff read reminders" ON public.reminders;
DROP POLICY IF EXISTS "staff update reminders" ON public.reminders;
DROP POLICY IF EXISTS "staff read reminder offers" ON public.reminder_offers;
DROP POLICY IF EXISTS "staff read message templates" ON public.message_templates;
-- Undo the exact expression rewrite in 20260826152147 across both schemas.
-- Keep each policy's object predicates, command and role list intact.
DO $$
DECLARE p record; q text; wc text;
BEGIN
  FOR p IN SELECT * FROM pg_policies
    WHERE (schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects'))
      AND (qual LIKE '%(auth.uid() IS NOT NULL)%' OR with_check LIKE '%(auth.uid() IS NOT NULL)%')
  LOOP
    q := replace(p.qual, '(auth.uid() IS NOT NULL)', 'public.has_role(auth.uid(), ''admin''::public.app_role)');
    wc := replace(p.with_check, '(auth.uid() IS NOT NULL)', 'public.has_role(auth.uid(), ''admin''::public.app_role)');
    EXECUTE format('ALTER POLICY %I ON %I.%I %s %s',
      p.policyname, p.schemaname, p.tablename,
      CASE WHEN q IS NULL THEN '' ELSE 'USING (' || q || ')' END,
      CASE WHEN wc IS NULL THEN '' ELSE 'WITH CHECK (' || wc || ')' END);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "anyone can submit inquiry" ON public.inquiries;
CREATE POLICY "public submit new inquiry" ON public.inquiries FOR INSERT TO anon, authenticated
WITH CHECK (
  length(coalesce(name,'')) BETWEEN 1 AND 200
  AND length(coalesce(message,'')) <= 5000
  AND length(coalesce(phone,'')) <= 50
  AND length(coalesce(whatsapp,'')) <= 50
  AND length(coalesce(email,'')) <= 320
  AND (public.has_role(auth.uid(), 'admin') OR
    (status = 'new' AND admin_notes IS NULL AND customer_id IS NULL))
);
-- Append-only administrator audit metadata. Photo contents, notes, addresses and
-- contact values are deliberately omitted from the log.
CREATE TABLE public.admin_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  table_name text NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
  record_id text,
  changed_fields text[] NOT NULL,
  previous_status text,
  current_status text
);
ALTER TABLE public.admin_audit_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.admin_audit_events TO authenticated;
CREATE POLICY "admins read audit events" ON public.admin_audit_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE FUNCTION public.audit_admin_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE before_row jsonb; after_row jsonb; fields text[];
BEGIN
  before_row := CASE WHEN TG_OP = 'INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  after_row := CASE WHEN TG_OP = 'DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
  SELECT coalesce(array_agg(key ORDER BY key), ARRAY[]::text[]) INTO fields
    FROM (SELECT jsonb_object_keys(before_row || after_row) AS key) AS keys
    WHERE before_row -> key IS DISTINCT FROM after_row -> key;
  INSERT INTO public.admin_audit_events(actor_id,table_name,operation,record_id,changed_fields,previous_status,current_status)
    VALUES(auth.uid(),TG_TABLE_NAME,TG_OP,
      coalesce(after_row->>'id',before_row->>'id',after_row->>'key',before_row->>'key'),
      fields,before_row->>'status',after_row->>'status');
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION public.audit_admin_change() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['customers','contact_notes','contact_tasks','inquiries','images','reels','settings',
    'packages','package_features','bookings','gift_orders','studio_jobs','user_roles',
    'booking_services','booking_packages','booking_offers','booking_themes','booking_poses']
  LOOP
    EXECUTE format('CREATE TRIGGER audit_admin_mutation AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_admin_change()',name);
  END LOOP;
END $$;
-- Existing reminder RPC EXECUTE revocation remains in force.
COMMIT;
