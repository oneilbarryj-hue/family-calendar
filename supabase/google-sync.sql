-- Google Calendar two-way sync. Run once in the Supabase SQL editor.

alter table events
  add column if not exists google_event_id text,
  add column if not exists google_etag text,
  add column if not exists google_rrule text,
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists synced_at timestamptz;

create unique index if not exists events_google_event_id_key
  on events (google_event_id) where google_event_id is not null;

-- Bump updated_at on every app edit. Sync writes change synced_at, and
-- those keep the updated_at value they supply.
create or replace function events_touch_updated_at() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.synced_at is null then new.updated_at = now(); end if;
  elsif new.synced_at is not distinct from old.synced_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists events_touch_updated_at on events;
create trigger events_touch_updated_at
  before insert or update on events
  for each row execute function events_touch_updated_at();

-- Remember deletions made in the app so they can be deleted in Google.
create table if not exists deleted_events (
  google_event_id text primary key,
  deleted_at timestamptz not null default now()
);

create or replace function events_record_delete() returns trigger as $$
begin
  if old.google_event_id is not null then
    insert into deleted_events (google_event_id) values (old.google_event_id)
    on conflict do nothing;
  end if;
  return old;
end;
$$ language plpgsql;

drop trigger if exists events_record_delete on events;
create trigger events_record_delete
  after delete on events
  for each row execute function events_record_delete();

-- Single-row table holding the Google refresh token and incremental sync token.
create table if not exists google_sync (
  id int primary key default 1 check (id = 1),
  refresh_token text,
  sync_token text,
  last_synced_at timestamptz
);

-- RLS on with no policies: only the service key (server-side) can read these.
alter table google_sync enable row level security;
alter table deleted_events enable row level security;
