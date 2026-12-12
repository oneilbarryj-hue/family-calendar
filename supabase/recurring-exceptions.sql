-- Single-occurrence changes to repeating events. Run once in the Supabase SQL editor,
-- BEFORE deploying the matching code.
--
-- An exception is a row in `events` that points at its series (parent_id) and says
-- which occurrence it replaces (original_start). If is_cancelled is true, that
-- occurrence is deleted; otherwise the row's own title/time/etc. replace it.

do $$
declare
  id_type text;
begin
  select format_type(atttypid, atttypmod) into id_type
  from pg_attribute
  where attrelid = 'public.events'::regclass and attname = 'id';

  if not exists (
    select 1 from information_schema.columns
    where table_name = 'events' and column_name = 'parent_id'
  ) then
    execute format('alter table events add column parent_id %s', id_type);
    execute 'alter table events add constraint events_parent_id_fkey
             foreign key (parent_id) references events(id) on delete cascade';
  end if;
end $$;

alter table events
  add column if not exists original_start timestamptz,
  add column if not exists is_cancelled boolean not null default false;

create index if not exists events_parent_id_idx on events (parent_id);

-- One exception per occurrence
create unique index if not exists events_parent_original_key
  on events (parent_id, original_start) where parent_id is not null;
