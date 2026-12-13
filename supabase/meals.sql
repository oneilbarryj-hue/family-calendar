-- Meals tab. Run once in the Supabase SQL editor. Safe to run again.

create table if not exists meals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'Meals' check (type in ('Meals', 'Sides', 'Desserts', 'Drinks')),
  ingredients text[] not null default '{}',
  link text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists meals_name_key on meals (lower(name));

-- One dinner per night
create table if not exists meal_plan (
  date date primary key,
  name text not null
);

-- Holiday and party menus
create table if not exists menus (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date not null unique,
  created_at timestamptz not null default now()
);

create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references menus(id) on delete cascade,
  section text not null check (section in ('Meals', 'Sides', 'Desserts', 'Drinks')),
  name text not null,
  ingredients text[] not null default '{}',
  link text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Signed-in family members can read and change everything; nobody else can.
do $$
declare
  t text;
begin
  foreach t in array array['meals', 'meal_plan', 'menus', 'menu_items'] loop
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
  end loop;
end $$;
