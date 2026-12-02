-- "Ideal" tasks: nice-to-have today, never overdue or slipped.
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to re-run.
alter table public.tasks add column if not exists ideal boolean not null default false;
