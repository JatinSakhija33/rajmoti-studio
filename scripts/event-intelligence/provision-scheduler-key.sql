-- Run once on the reviewed target. Transfer the value privately from Vault
-- to the matching Pages environment as CLOUD_RECONCILE_SECRET.
do $$
begin
  if not exists (select 1 from vault.secrets where name='cloud_reconcile_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
      'cloud_reconcile_secret','Studio quality queue wake-up only');
  end if;
end $$;
