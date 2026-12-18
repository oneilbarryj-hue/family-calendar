-- High-priority flag for to-dos. Run once in the Supabase SQL editor. Safe to run again.

alter table todos
  add column if not exists urgent boolean not null default false;
