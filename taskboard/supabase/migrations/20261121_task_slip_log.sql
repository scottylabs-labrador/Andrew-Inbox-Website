-- When/where each slip happened, for the Home daily score: [{ "from": "YYYY-MM-DD", "at": "YYYY-MM-DD" }].
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to re-run.
-- Until it's run, the app reads slips from each task's history log instead, and doesn't record new ones.
alter table public.tasks add column if not exists slip_log jsonb not null default '[]'::jsonb;
