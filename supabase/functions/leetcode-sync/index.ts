// Supabase Edge Function: Fetch public LeetCode accepted submissions via LeetCode GraphQL
// Deploy with: supabase functions deploy leetcode-sync
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization') || '';
    const sbUrl = Deno.env.get('SUPABASE_URL') || '';
    const sbAnon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!sbUrl || !sbAnon) {
      return new Response(JSON.stringify({ error: 'Supabase env missing' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const sb = createClient(sbUrl, sbAnon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authErr } = await sb.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const username = String(body.username || '').trim().replace(/^@/, '');
    if (!username) {
      return new Response(JSON.stringify({ error: 'Missing LeetCode username' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const query = `
      query userAccepted($username: String!, $limit: Int!) {
        matchedUser(username: $username) {
          username
          submitStats: submitStatsGlobal {
            acSubmissionNum { difficulty count }
          }
        }
        recentAcSubmissionList(username: $username, limit: $limit) {
          title
          titleSlug
          timestamp
        }
      }
    `;
    const lcRes = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Referer': 'https://leetcode.com',
        'User-Agent': 'CozyPrepHub/1.0',
      },
      body: JSON.stringify({ query, variables: { username, limit: 200 } }),
    });
    if (!lcRes.ok) {
      throw new Error(`LeetCode API HTTP ${lcRes.status}`);
    }
    const lcJson = await lcRes.json();
    const matched = lcJson?.data?.matchedUser;
    if (!matched) {
      return new Response(JSON.stringify({ error: `LeetCode user "${username}" not found` }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const recent = lcJson?.data?.recentAcSubmissionList || [];
    const stats = matched?.submitStats?.acSubmissionNum || [];
    return new Response(JSON.stringify({ username: matched.username, recent, stats }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
