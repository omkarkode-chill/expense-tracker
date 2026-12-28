# Spendlog — Personal Expense Tracker

A lightweight, mobile-first Progressive Web App (PWA) for tracking personal expenses across your Android phone and laptop. Hosted for free on **GitHub Pages** with **Supabase** for private, real-time cloud sync.

Your expense records are **never** stored in this GitHub repository. Everything is locked behind Supabase Auth and Postgres **Row Level Security (RLS)** so only your signed-in account can read, add, edit, or delete your expenses.

## Features (MVP)

- **Quick add & edit** expenses (amount, category, Need/Want tag, date, note)
- **Monthly & All-Time Overview** with total spend, month-over-month delta, daily average, Needs vs Wants split, category donut chart, and daily / 6-month trend bars stacked by Needs & Wants
- **Expenses Log** grouped by date with search, category chips, Need/Want filter, and sorting
- **Cloud Sync** via Supabase Auth + Postgres RLS (plus a local-only browser mode to preview immediately)
- **Data Ownership**: spreadsheet-safe CSV export, JSON backup export, and CSV/JSON import
- **PWA Installable** on Android 16 (Chrome → Add to Home screen) with light & dark mode

---

## 3-Minute Setup (Private Cloud Sync + Free Hosting)

### 1. Create a free Supabase project
1. Sign up at [supabase.com](https://supabase.com) and create a new project (choose the Mumbai `ap-south-1` region if closest to you).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run** *(safe to re-run when upgrading an existing database — it adds `spending_type` automatically)*.
3. Copy your **Project URL** and **Publishable / Anon key** from **Project Settings → API**.

### 2. Connect Spendlog to Supabase (recommended: automatic on every device)
In this GitHub repository, go to **Settings → Secrets and variables → Actions → Variables** and add:

| Variable name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase Project URL (`https://xxxx.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase Publishable / Anon key |

Then trigger a redeploy under **Actions → Deploy to GitHub Pages → Run workflow** (or push any commit).

> These two values are safe in a client-side build **only because** `supabase/schema.sql` enables strict Row Level Security (`auth.uid() = user_id`).

### 3. Enable GitHub Pages
1. In this repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Once the workflow finishes, your live app will be available at:
   `https://<your-username>.github.io/<repo-name>/`

### 4. Lock the app to your account only
1. Open your live site, tap **Create account**, and sign up with your email and a strong password.
2. Confirm your email if prompted, and verify you can sign in and add a test expense.
3. In **Supabase → Authentication → Sign In / Providers → Email** (or **Authentication → Settings**), **disable "Allow new users to sign up"**. Now nobody else can register or access your database.

---

## Install on Android 16

1. Open your GitHub Pages URL in **Chrome**.
2. Tap the **⋮** menu → **Add to Home screen** → **Install**.
3. Spendlog will appear in your app drawer and open full-screen like a native app.

*(Note: Free Supabase projects pause after 7 days of zero database activity. If you take a break, just click **Restore project** in the Supabase dashboard.)*

---

## Local Development

```bash
npm install
cp .env.example .env.local   # optional: add your Supabase URL + key
npm run dev
```

Build and lint:

```bash
npm run lint
npm run build
```
