# Cozy Prep Hub

A modern, multi-user **Study & Placement Prep Dashboard** built with a glassmorphic UI, **1,318 curated interview questions**, **617 tech & quant companies**, an **Application Tracker (Table + Kanban)**, **Study Timer & Analytics**, **installable PWA support**, and **Google / Email cloud sync** powered by **Supabase**.

🌐 **Live App:** [cozyprephub.vercel.app](https://cozyprephub.vercel.app/)

---

## Screenshots

### Dashboard & Navigation
![Cozy Prep Hub Dashboard Overview](screenshots/dashboard-overview.jpg)

### Study Sheets, Focus Timer & Progress Widgets
![Cozy Prep Hub Dashboard Widgets](screenshots/dashboard-widgets.jpg)

### Companies Directory (617 Companies)
![Cozy Prep Hub Companies Directory](screenshots/companies-directory.jpg)

---

## Features

- **Multi-User Accounts, Auth Gate & Cloud Sync (Supabase)**
  - **Continue with Google** (OAuth 2.0) and **Email / Password** Sign In, Sign Up, Forgot Password, and Log Out.
  - **Sign-In Required:** Features and dashboards are locked behind the authentication screen until a user signs in.
  - Per-user data isolation in **PostgreSQL** (`public.profiles` + `public.user_states`) with **Row-Level Security (RLS)** so each user only accesses their own data.
  - Automatic debounced cloud saving + per-user local browser caching.
- **Installable App (PWA) Across All Browsers**
  - Install **Cozy Prep Hub** on Android, iPhone/iPad, Windows, and macOS from Chrome, Firefox, Safari, Edge, or Samsung Internet via `manifest.webmanifest` and `sw.js`.
  - Offline caching for the app shell, icons, and bundled study/company datasets, with automatic cloud sync when back online.
- **11 Curated Study Sheets (1,318 Questions)**
  - *TCS NQT Questions*, *DSA Patterns*, *Striver A2Z*, *SQL Practice*, *Top 110 SQL Queries*, *GenAI Interview Q&A*, *LLM & GenAI Questions*, *LLM & GenAI Topics*, *Resume Interview Questions*, *Aptitude Tracker*, and *Communication Plan*.
  - Track completion status (`Not started`, `In progress`, `Done`, `Revise`), confidence ratings (`1–5`), custom notes, personal code/answers, random Practice mode, and add your own custom questions.
- **Companies Directory (617 Companies)**
  - Filter by priority, company type, and application status; sort by sheet order, priority, fresher CTC package, or A–Z.
  - Automatic brand logos (`thesvg` + multi-provider favicon fallback) with per-company domain override (`✎`).
  - One-click **+ Track** to add any company directly to your Application Tracker.
- **Application Tracker**
  - Switch between **Table** and **Kanban** (drag-and-drop) views across 10 hiring stages.
  - Export all applications to **CSV**.
- **Dashboard, Focus Timer & Study Analytics**
  - Greeting, 12/24-hour clock, **Focus Mode** (Pomodoro 25 min / Stopwatch), To-Do list, personal Notes, Quick Access job/AI shortcuts, global **Command Palette (`Ctrl + K`)**, and Study Analytics charts (Daily / Weekly / Monthly).
  - Customizable glass transparency, purple accent intensity, background blur, custom wallpaper upload, and JSON backup export/restore.

---

## Project Structure

```text
cozy-prep-hub/
├── index.html             # Complete frontend app (HTML + CSS + JS + question/company datasets + auth gate + PWA)
├── manifest.webmanifest   # PWA manifest (standalone mode, icons, app shortcuts)
├── sw.js                  # Service worker for offline caching & network-first updates
├── cozy-prep-icon.svg     # App vector icon / favicon
├── icons/                 # PNG app icons (192x192, 512x512, maskable 512x512, Apple 180x180)
├── screenshots/           # App screenshots for documentation
├── supabase/
│   └── schema.sql         # PostgreSQL tables (profiles, user_states), triggers, RLS & grants
├── README.md              # Project documentation
└── .gitignore
```

---

## Run Locally

> Google OAuth and Service Workers require serving the site over `http://` or `https://` (do **not** open directly via `file://`).

1. Clone this repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/cozy_prep_hub.git
   cd cozy_prep_hub
   ```
2. Open the folder in **VS Code** and start **Live Server** (e.g., `http://127.0.0.1:5500/index.html`), **or** run any quick local static server:
   ```bash
   npx serve .
   ```

---

## Backend & Auth Setup (Supabase + Google OAuth)

If you fork this project and want to connect your **own** Supabase backend:

1. **Create a Supabase Project**
   - Go to [supabase.com](https://supabase.com/) and create a new project.
2. **Create Tables & Security Policies**
   - Open **SQL Editor → New query** in Supabase, paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
   - This sets up:
     - `public.profiles` (automatically populated via `on_auth_user_created` trigger when users sign up)
     - `public.user_states` (stores each user's synced workspace JSON)
     - Strict Row-Level Security policies (`auth.uid()`) and `authenticated` table grants
3. **Configure URLs & Auth Providers**
   - Under **Authentication → URL Configuration**:
     - **Site URL**: your deployed URL (e.g., `https://your-site.vercel.app`)
     - **Redirect URLs**: add `https://your-site.vercel.app/**` and `http://127.0.0.1:5500/**`
   - Under **Authentication → Sign In / Providers → Google**:
     - Create a **Web application** OAuth Client in [Google Cloud Console](https://console.cloud.google.com/) → **Google Auth Platform**.
     - Set **Authorized JavaScript origins** to your Supabase URL + app URL.
     - Set **Authorized redirect URIs** to `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
     - Copy the Google **Client ID** and **Client Secret** into Supabase → Google Provider → **Save**.
     - In Google Auth Platform → **Branding**, complete App name, support email, home page, privacy policy link, and authorized domains, then click **Audience → Publish app** so any Google user can sign in.
4. **Connect Your Keys**
   - Copy your Supabase **Project URL** and **Publishable / Anon Key** (`sb_publishable_...` or `anon` key) from **Project Settings → API Keys**.
   - Paste them into `DEFAULT_SB_URL` and `DEFAULT_SB_KEY` near the top of the `<script>` in [`index.html`](index.html#L159) *(or remove them to allow users to enter their own via the Sign-In screen)*.

> **Security note:** The `sb_publishable_...` / `anon` key in `index.html` is intentionally public for browser clients and is secured by PostgreSQL Row-Level Security (`auth.uid()`). Never commit any `service_role` / `sb_secret_...` key or database password.

---

## Deploying

This project requires **zero build step** (pure static files):
- **Vercel / Netlify**: Connect your GitHub repository, keep the root directory as `./` and build command empty, and click **Deploy**.
- **GitHub Pages**: Enable Pages under **Settings → Pages → Deploy from `main` branch (`/root`)**.

After deploying, remember to add your live URL to Supabase **URL Configuration** and Google Cloud **Authorized JavaScript origins**.

---

## Viewing Registered Users (Admin)

In your Supabase Dashboard:
- **Authentication → Users**: View every signed-up user's email, login method (`google` / `email`), signup date, and last sign-in timestamp.
- **Table Editor → `profiles` & `user_states`**: Inspect user profile details and synced study progress.
