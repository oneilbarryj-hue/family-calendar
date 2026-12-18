-- Playroom: daily puzzle scores. Run once in the Supabase SQL editor. Safe to run again.

create table if not exists game_scores (
  id uuid primary key default gen_random_uuid(),
  game text not null default 'sudoku',
  day date not null,
  person text not null check (person in ('chip', 'cristina', 'lucia', 'bennett')),
  seconds integer not null check (seconds > 0),
  mistakes integer not null default 0,
  created_at timestamptz not null default now(),
  -- one score per person per game per day
  unique (game, day, person)
);

-- Signed-in family members can read and change everything; nobody else can.
do $$
declare
  t text := 'game_scores';
begin
  execute format('alter table %I enable row level security', t);
  execute format('drop policy if exists "family access" on %I', t);
  execute format('create policy "family access" on %I for all to authenticated using (true) with check (true)', t);
  execute format('grant select, insert, update, delete on %I to authenticated', t);
  execute format('grant all on %I to service_role', t);
  -- Live updates between phones
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
  ) then
    execute format('alter publication supabase_realtime add table %I', t);
  end if;
end $$;
