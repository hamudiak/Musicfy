# Musicfy — Free Cloud Database & Vercel-Alternative Hosting Guide

Your free cloud PostgreSQL database on **Supabase** is already provisioned, secured with Row-Level Security (RLS), and seeded with all existing playlists!

---

## Live Database Details (Already Provisioned & Seeded)
- **Provider:** Supabase (Free Tier)
- **Project Name:** `musicfy-db`
- **Project Ref / ID:** `qnrfthreafdimtvmtfme`
- **Region:** `eu-central-1`
- **Supabase API URL:** `https://qnrfthreafdimtvmtfme.supabase.co`
- **Dashboard Link:** `https://supabase.com/dashboard/project/qnrfthreafdimtvmtfme`
- **Seeded Tables:**
  - `public.playlists` (4 playlists pre-seeded including `Trendy2026` with all 5 tracks; RLS enabled)
  - `public.canvas_cache` (13 visual canvas entries pre-seeded; RLS enabled)

> **Security Note:** Never commit `DATABASE_URL` passwords or `SUPABASE_SERVICE_ROLE_KEY` into Git. Set them only inside your hosting provider's Environment Variables dashboard.

---

## Architecture Overview
- **Web + API Hosting (Vercel Alternative):** [Render.com](https://render.com) Free Web Service (using [`render.yaml`](render.yaml)) or [Koyeb](https://www.koyeb.com) / [Fly.io](https://fly.io) / Railway (using [`Dockerfile`](Dockerfile)).
- **Database Driver (`services/db.js`):** Automatically connects via `DATABASE_URL` (`pg.Pool` Postgres mode) or `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (`supabase-rest` mode), or falls back to local `playlists.json` when running offline.

---

## Deploy Musicfy on Render.com (Free Vercel Alternative — 2 Minutes)
1. Open your Supabase connection string:
   - Go to **https://supabase.com/dashboard/project/qnrfthreafdimtvmtfme**
   - Click **Connect** (top bar) → **Connection String** → **Session pooler** (IPv4 compatible).
   - Copy the PostgreSQL URI (`postgresql://postgres.qnrfthreafdimtvmtfme:<YOUR_DB_PASSWORD>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`).
2. Go to **https://dashboard.render.com** and sign in with GitHub (`hamudiak`, no credit card required for free Web Services).
3. Click **New +** → **Blueprint** (or **Web Service**), connect repository `hamudiak/Musicfy`.
4. Render automatically detects [`render.yaml`](render.yaml):
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Health Check Path:** `/api/health`
5. In **Environment Variables**, set:
   - Key: `DATABASE_URL`
   - Value: *(paste the Supabase Session Pooler URI from Step 1)*
6. Click **Apply / Deploy**. Once live (~2 minutes), visit `https://<your-render-url>/api/health`:
   - It should report `"ok": true, "storage": "postgres", "playlistsCount": 4`.

---

## Connect Your Custom Domain (`musicfyapp.live`)
1. In Render → your `musicfy-live` service → **Settings** → **Custom Domains** → **Add Custom Domain**.
2. Add `musicfyapp.live` (and `www.musicfyapp.live`).
3. Update the DNS records at your domain registrar to point to Render (replacing Vercel's old records).
4. Render automatically provisions a free Let's Encrypt SSL certificate. Both the website and Android app (`v1.0.48`) will immediately connect to Render with zero downtime.

---

## Optional Free Keep-Alive Ping (Prevent Free-Tier Sleep)
Render free services spin down after 15 minutes of inactivity. To keep Musicfy awake 24/7 for free:
1. Sign up free at **https://uptimerobot.com** or **https://cron-job.org**.
2. Create an HTTP `GET` check every **10–14 minutes** to:
   `https://musicfyapp.live/api/health` (or `https://<your-render-url>/api/health`).
