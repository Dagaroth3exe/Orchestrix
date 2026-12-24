-- Adds an optional time-of-day to tasks (due_date already existed as a date).
-- Run in the Supabase SQL editor.

alter table tasks add column if not exists due_time text; -- "HH:MM", 24h, nullable
