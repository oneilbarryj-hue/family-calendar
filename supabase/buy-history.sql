-- Buy List history, for "Buy again" and suggestions. Run once in the Supabase SQL editor.
-- Safe to run again.

create table if not exists buy_history (
  category text not null,
  title text not null,
  times int not null default 1,
  last_added timestamptz not null default now()
);
create unique index if not exists buy_history_key on buy_history (category, lower(title));

-- The database records items itself, so ones added from Meals count too.
create or replace function buy_list_remember() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into buy_history (category, title)
  values (coalesce(new.category, 'groceries'), trim(new.title))
  on conflict (category, lower(title))
  do update set times = buy_history.times + 1, last_added = now(), title = excluded.title;
  return new;
end $$;

drop trigger if exists buy_list_remember_added on buy_list;
create trigger buy_list_remember_added
  after insert on buy_list
  for each row execute function buy_list_remember();

-- Unchecking an item means it is needed again.
drop trigger if exists buy_list_remember_again on buy_list;
create trigger buy_list_remember_again
  after update of completed on buy_list
  for each row when (old.completed and not new.completed)
  execute function buy_list_remember();

-- Start the history with what is on the list today.
insert into buy_history (category, title, times, last_added)
select coalesce(category, 'groceries'), min(trim(title)), count(*), max(created_at)
from buy_list
group by coalesce(category, 'groceries'), lower(trim(title))
on conflict (category, lower(title)) do nothing;

alter table buy_history enable row level security;
drop policy if exists "family access" on buy_history;
create policy "family access" on buy_history for all to authenticated using (true) with check (true);
grant select, delete on buy_history to authenticated;
grant all on buy_history to service_role;
