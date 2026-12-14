// Cozy Prep Hub — Mock Interview AI Feedback Edge Function
// Deploy: supabase functions deploy ai-feedback
// Set secret: supabase secrets set GEMINI_API_KEY=your_key  (or OPENAI_API_KEY=your_key)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const sbUrl = Deno.env.get('SUPABASE_URL') || '';
    const sbAnon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!sbUrl || !sbAnon) {
      return json({ error: 'Supabase environment not configured' }, 500);
    }

    const sb = createClient(sbUrl, sbAnon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await sb.auth.getUser();
    if (authErr || !user) {
      return json({ error: 'Unauthorized. Please sign in first.' }, 401);
    }

    const { question, topic, sheet, modelAnswer, hints, userAnswer, targetScore } = await req.json();
    if (!question || !userAnswer || !String(userAnswer).trim()) {
      return json({ error: 'Please provide an answer before requesting AI feedback.' }, 400);
    }

    const prompt = [
      'You are an encouraging, rigorous technical/placement interviewer.',
      `Sheet: ${sheet || 'General'} | Topic: ${topic || 'General'}${targetScore ? ` | Target score: ${targetScore}` : ''}`,
      `Question: ${question}`,
      modelAnswer ? `Reference Answer:\n${String(modelAnswer).slice(0, 2000)}` : '',
      hints ? `Hints:\n${String(hints).slice(0, 800)}` : '',
      `Candidate Answer:\n${String(userAnswer).slice(0, 3000)}`,
      '',
      'Respond ONLY with valid JSON matching this schema:',
      '{"score": number (1-10), "verdict": string (short), "strengths": string[], "gaps": string[], "improvedSummary": string}',
    ].filter(Boolean).join('\n');

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const openaiKey = Deno.env.get('OPENAI_API_KEY');

    let parsed;
    if (geminiKey) {
      const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
          }),
        },
      );
      if (!resp.ok) {
        const errTxt = await resp.text();
        return json({ error: `Gemini API error (${resp.status}): ${errTxt.slice(0, 200)}` }, 502);
      }
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      parsed = JSON.parse(text);
    } else if (openaiKey) {
      const model = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3,
        }),
      });
      if (!resp.ok) {
        const errTxt = await resp.text();
        return json({ error: `OpenAI API error (${resp.status}): ${errTxt.slice(0, 200)}` }, 502);
      }
      const data = await resp.json();
      parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
    } else {
      return json({
        error: 'No LLM API key configured on the server. Set GEMINI_API_KEY or OPENAI_API_KEY using `supabase secrets set`.',
      }, 501);
    }

    return json({ feedback: parsed }, 200);
  } catch (err) {
    return json({ error: err?.message || 'Unexpected error' }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
