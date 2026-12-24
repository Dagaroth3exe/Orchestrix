-- Fixes user_id columns that were created as `uuid` back to `text`
-- (Firebase UIDs are ~28-char alphanumeric strings, not UUIDs).
-- Drops any pre-existing RLS policies and foreign-key constraints on
-- user_id first (likely leftovers from a Supabase Auth starter template
-- pointing at auth.users) — safe to drop since the server uses the
-- service-role key, which bypasses RLS, and identity now lives in Firebase,
-- not auth.users.

do $$
declare
  pol record;
  fk record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where tablename in ('notes', 'tasks', 'alerts')
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;

  for fk in
    select conname, conrelid::regclass::text as tbl
    from pg_constraint
    where contype = 'f'
      and conrelid::regclass::text in ('notes', 'tasks', 'alerts')
  loop
    execute format('alter table %s drop constraint %I', fk.tbl, fk.conname);
  end loop;
end $$;

alter table notes alter column user_id type text using user_id::text;
alter table tasks alter column user_id type text using user_id::text;
alter table alerts alter column user_id type text using user_id::text;
