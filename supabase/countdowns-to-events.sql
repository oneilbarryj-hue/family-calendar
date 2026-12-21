-- Moves the old Countdown tab's entries onto the calendar. Run once in the Supabase SQL editor.
-- Safe to run again. The countdowns table is left as it is.

-- An event with the same title on the same day just gets its countdown switched on.
update events e set show_countdown = true
from countdowns c
where c.target_date::date >= current_date
  and lower(e.title) = lower(c.title)
  and e.start_time::date = c.target_date::date;

-- Everything else becomes an all-day event.
insert into events (title, start_time, end_time, all_day, person, category, color, reminder, show_countdown, user_id)
select c.title, c.target_date::date, c.target_date::date + 1, true, coalesce(c.person, 'family'), 'other',
  case c.person
    when 'chip' then '#4F78B0'
    when 'cristina' then '#C4608A'
    when 'lucia' then '#D89B2B'
    when 'bennett' then '#7D6BB8'
    else '#2F928F'
  end,
  30, true, c.user_id
from countdowns c
where c.target_date::date >= current_date
  and not exists (
    select 1 from events e
    where lower(e.title) = lower(c.title) and e.start_time::date = c.target_date::date
  );
