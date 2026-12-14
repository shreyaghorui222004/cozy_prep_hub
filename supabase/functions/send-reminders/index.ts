// Cozy Prep Hub — Daily Email Reminders Edge Function
// Deploy: supabase functions deploy send-reminders
// Secrets:
//   supabase secrets set RESEND_API_KEY=re_xxx REMINDER_FROM_EMAIL="Cozy Prep Hub <onboarding@resend.dev>" CRON_SECRET=random_secret
// Trigger via pg_cron (see supabase/reminders_cron.sql) or manually via authenticated user test POST.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function istDate(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86400000);
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

interface ReminderSummary {
  dueRevisions: number;
  deadlines: Array<{ company: string; kind: string; date: string }>;
  studiedToday: boolean;
  minsToday: number;
}

function summarizeState(state: any): ReminderSummary {
  const today = istDate(0);
  const soon = istDate(2);
  const items = state?.items || {};
  let dueRevisions = 0;
  for (const m of Object.values<any>(items)) {
    if ((m?.rev?.next && m.rev.next <= today) || (m?.st === 'Revise' && !m?.rev?.next)) {
      dueRevisions++;
    }
  }

  const deadlines: Array<{ company: string; kind: string; date: string }> = [];
  for (const app of (state?.apps || [])) {
    if (app.deadline && app.deadline >= today && app.deadline <= soon) {
      deadlines.push({ company: app.company, kind: 'Deadline', date: app.deadline });
    }
    if (app.interview && app.interview >= today && app.interview <= soon) {
      deadlines.push({ company: app.company, kind: 'Interview', date: app.interview });
    }
    if (app.follow && app.follow >= today && app.follow <= soon) {
      deadlines.push({ company: app.company, kind: 'Follow-up', date: app.follow });
    }
  }

  const minsToday = (state?.sess || [])
    .filter((s: any) => s.d === today)
    .reduce((sum: number, s: any) => sum + (+s.min || 0), 0);
  const qToday = +(state?.log?.[today] || 0);
  const studiedToday = minsToday > 0 || qToday > 0;

  return { dueRevisions, deadlines, studiedToday, minsToday };
}

function buildEmailHtml(name: string, sum: ReminderSummary): string {
  const rows: string[] = [];
  if (sum.dueRevisions > 0) {
    rows.push(`<li><strong>${sum.dueRevisions} question${sum.dueRevisions === 1 ? '' : 's'}</strong> due for spaced-repetition revision today.</li>`);
  }
  for (const d of sum.deadlines.slice(0, 6)) {
    rows.push(`<li><strong>${escapeHtml(d.company)}</strong> — ${d.kind} on <strong>${d.date}</strong></li>`);
  }
  if (!sum.studiedToday) {
    rows.push(`<li><strong>Keep your streak alive!</strong> You haven't logged study time or questions yet today.</li>`);
  }
  return `
    <div style="font-family:Inter,Segoe UI,sans-serif;background:#0d101b;color:#f0f0f5;padding:24px;border-radius:16px;max-width:560px">
      <h2 style="margin:0 0 8px;color:#c4b5fd">Cozy Prep Hub — Daily Reminder</h2>
      <p style="margin:0 0 14px;color:#b9bccc">Hi ${escapeHtml(name || 'there')}, here is your prep check-in for today:</p>
      <ul style="line-height:1.7;padding-left:18px;margin:0 0 18px">${rows.join('')}</ul>
      <a href="https://cozyprephub.vercel.app/#/dash" style="display:inline-block;background:#a78bfa;color:#120c26;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px">Open Cozy Prep Hub</a>
    </div>
  `;
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const sbUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const resendKey = Deno.env.get('RESEND_API_KEY') || '';
    const fromEmail = Deno.env.get('REMINDER_FROM_EMAIL') || 'Cozy Prep Hub <onboarding@resend.dev>';
    const cronSecret = Deno.env.get('CRON_SECRET') || '';

    if (!sbUrl || !serviceKey) return json({ error: 'Missing Supabase service credentials' }, 500);
    if (!resendKey) return json({ error: 'Set RESEND_API_KEY in Supabase secrets to send emails.' }, 501);

    const admin = createClient(sbUrl, serviceKey);
    const reqSecret = req.headers.get('x-cron-secret') || '';
    const authHeader = req.headers.get('Authorization') || '';

    let targetUserIds: string[] | null = null;
    let isTest = false;

    if (cronSecret && reqSecret === cronSecret) {
      // Authorized scheduled cron invocation: process all opted-in users
      targetUserIds = null;
    } else if (authHeader && anonKey) {
      // Authenticated user requesting a manual test email for themselves
      const userClient = createClient(sbUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: { user }, error } = await userClient.auth.getUser();
      if (error || !user) return json({ error: 'Unauthorized' }, 401);
      targetUserIds = [user.id];
      isTest = true;
    } else {
      return json({ error: 'Unauthorized: provide valid user token or x-cron-secret' }, 401);
    }

    let query = admin.from('user_states').select('user_id, state');
    if (targetUserIds) query = query.in('user_id', targetUserIds);
    const { data: states, error: stateErr } = await query;
    if (stateErr) throw stateErr;

    const { data: profiles, error: profErr } = await admin.from('profiles').select('id, email, full_name');
    if (profErr) throw profErr;
    const profMap = new Map((profiles || []).map(p => [p.id, p]));

    let sent = 0;
    let skipped = 0;

    for (const row of states || []) {
      const cfg = row.state?.cfg || {};
      if (!isTest && !cfg.remEmail) {
        skipped++;
        continue;
      }
      const prof = profMap.get(row.user_id);
      if (!prof?.email) {
        skipped++;
        continue;
      }
      const sum = summarizeState(row.state);
      const hasAlert = sum.dueRevisions > 0 || sum.deadlines.length > 0 || !sum.studiedToday;
      if (!isTest && !hasAlert) {
        skipped++;
        continue;
      }

      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [prof.email],
          subject: isTest ? 'Cozy Prep Hub — Test Reminder' : 'Cozy Prep Hub — Today’s Revision & Study Reminder',
          html: buildEmailHtml(prof.full_name || cfg.name || '', sum),
        }),
      });
      if (emailResp.ok) sent++;
    }

    return json({ ok: true, sent, skipped });
  } catch (err) {
    return json({ error: err?.message || 'Reminder job failed' }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
