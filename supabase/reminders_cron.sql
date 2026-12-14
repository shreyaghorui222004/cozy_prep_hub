-- Cozy Prep Hub — Daily Email Reminder Cron Setup (Supabase pg_cron + pg_net)
-- 1. Enable pg_cron and pg_net extensions in Supabase Dashboard -> Database -> Extensions.
-- 2. Deploy the Edge Function: supabase functions deploy send-reminders
-- 3. Replace YOUR_PROJECT_REF and YOUR_CRON_SECRET below, then run in Supabase SQL Editor.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Runs daily at 14:30 UTC (8:00 PM IST)
select cron.unschedule('cozy-prep-daily-reminders')
where exists (select 1 from cron.job where jobname = 'cozy-prep-daily-reminders');

select cron.schedule(
  'cozy-prep-daily-reminders',
  '30 14 * * *',
  $$
  select net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
