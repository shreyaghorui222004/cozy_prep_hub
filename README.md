# Cozy Prep Hub

A study & career dashboard with prep sheets, 600+ company profiles, application tracker, study analytics, and cloud account sync.

## Architecture

- **Frontend (`index.html`)**: Single-file web app powered by Supabase Auth + PostgreSQL (`@supabase/supabase-js@2`), with per-user local caching and automatic debounced cloud sync.
- **Database & Auth (`supabase/schema.sql`)**: PostgreSQL schema with `public.profiles` and `public.user_states`, automatic signup profile trigger, `updated_at` triggers, and strict Row-Level Security (`auth.uid()`).

## Online Database & Google Auth Setup (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard and run [`supabase/schema.sql`](supabase/schema.sql).
3. Enable authentication providers under **Authentication → Providers**:
   - **Email**: Enabled by default.
   - **Google**: Enable Google, add your Google Cloud OAuth Client ID & Client Secret, and add the Supabase callback URL shown in Supabase to Google Cloud Console.
4. Under **Authentication → URL Configuration**:
   - Set **Site URL** to your app URL (for local Live Server: `http://127.0.0.1:5500/index.html`, or your deployed domain).
   - Add your app URLs to **Redirect URLs** (e.g., `http://127.0.0.1:5500/**`, `http://localhost:5500/**`, `https://your-domain.com/**`).
5. Connect the app using **either** method:
   - **In the UI (zero code edits)**: Click **Sign In** → expand **Online Database Setup (Supabase)** (or go to **Settings**), paste your **Project URL** and **Anon / Publishable Key**, and click **Save & Connect**.
   - **In code (`index.html`)**: Set `DEFAULT_SB_URL` and `DEFAULT_SB_KEY` near the top of the app `<script>` so all visitors automatically connect without entering keys.

> Note: Google OAuth redirects require serving `index.html` over `http://` or `https://` (e.g. VS Code Live Server at `http://127.0.0.1:5500/index.html`, Netlify, Vercel, or Cloudflare Pages) rather than `file://`.
