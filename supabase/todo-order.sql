-- To-Do ordering and completion dates. Run once in the Supabase SQL editor. Safe to run again.

alter table todos
  add column if not exists sort_order double precision,
  add column if not exists completed_at timestamptz;

-- Keep today's order; new to-dos go to the bottom.
update todos set sort_order = extract(epoch from created_at) where sort_order is null;
alter table todos alter column sort_order set default extract(epoch from now());

-- The database stamps the completion date.
create or replace function todos_stamp_completed() returns trigger
language plpgsql as $$
begin
  if not coalesce(new.completed, false) then
    new.completed_at = null;
  elsif tg_op = 'INSERT' or not coalesce(old.completed, false) then
    new.completed_at = now();
  end if;
  return new;
end $$;

drop trigger if exists todos_stamp_completed on todos;
create trigger todos_stamp_completed
  before insert or update on todos
  for each row execute function todos_stamp_completed();
