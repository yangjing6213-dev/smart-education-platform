SET lock_timeout = '5s';
SET statement_timeout = '30s';

ALTER TABLE public.work_tasks
  ADD COLUMN instructions varchar(800),
  ADD CONSTRAINT work_tasks_instructions_check
    CHECK (instructions IS NULL OR length(btrim(instructions)) > 0);
