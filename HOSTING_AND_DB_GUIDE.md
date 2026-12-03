# Musicfy — Free Database & Vercel-Alternative Hosting Guide

This project has been upgraded so it can run 100% free outside Vercel (zero bandwidth/payment freezes) with a persistent PostgreSQL cloud database that automatically creates tables and seeds all existing playlists (`playlists.json`) without ever wiping or modifying them.

---

## Architecture Overview
- **Web + API Hosting (Vercel Alternative):** [Render.com](https://render.com) Free Web Service (using [`render.yaml`](render.yaml)) or [Koyeb](https://www.koyeb.com) / [Fly.io](https://fly.io) / Railway (using [`Dockerfile`](Dockerfile)).
- **Persistent Cloud Database (Free Tier):** [Supabase](https://supabase.com) Free PostgreSQL (500 MB) or [Neon.tech](https://neon.tech) Free Serverless Postgres.
- **Database Driver & Auto-Seeding:** [`services/db.js`](services/db.js) + [`db/schema.sql`](db/schema.sql).
  - When `DATABASE_URL` is set, Musicfy automatically creates the `playlists` and `canvas_cache` tables on first boot and safely inserts any missing playlists from `playlists.json` (`ON CONFLICT DO NOTHING`).
  - Also supports `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (PostgREST mode), or local `playlists.json` fallback when running offline.

---

## Step 1: Create Your Free Cloud PostgreSQL Database (2 minutes)
### Option A — Supabase (Recommended)
1. Sign up free at **https://supabase.com** (no credit card required).
2. Click **New Project**, choose a name (`musicfy-db`), set a database password, and select the region closest to you.
3. Wait ~1 minute for provisioning, then click **Connect** (top bar) → **Connection String** → **Session pooler** (IPv4 compatible).
4. Copy the Postgres URI, e.g.:
   `postgresql://postgres.<ref>:<YOUR_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres`

### Option B — Neon Serverless Postgres
1. Sign up free at **https://neon.tech** → **Create Project** (`musicfy`).
2. Copy the `DATABASE_URL` connection string shown on the dashboard.

*(Optional)* You can also inspect or pre-apply [`db/schema.sql`](db/schema.sql) in the SQL Editor, though Musicfy runs it automatically on startup.

---

## Step 2: Deploy Musicfy on Render.com (Free Vercel Alternative, 3 minutes)
1. Push your latest `main` branch to GitHub (`https://github.com/hamudiak/Musicfy`).
2. Go to **https://dashboard.render.com** and sign in with GitHub (no credit card required for free Web Services).
3. Click **New +** → **Blueprint** (or **Web Service**), connect repository `hamudiak/Musicfy`.
4. Render automatically reads [`render.yaml`](render.yaml):
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Health Check Path:** `/api/health`
5. In **Environment Variables**, add:
   - Key: `DATABASE_URL`
   - Value: *(paste your Supabase/Neon URI from Step 1)*
6. Click **Apply / Deploy**. Your public site will be live within ~2 minutes (e.g. `https://musicfy-live.onrender.com`).
7. Verify deployment by visiting `https://<your-render-url>/api/health` — it should return `"ok": true, "storage": "postgres", "playlistsCount": 4`.

---

## Step 3: Connect Your Custom Domain (`musicfyapp.live`)
1. In Render → your `musicfy-live` service → **Settings** → **Custom Domains** → **Add Custom Domain**.
2. Enter `musicfyapp.live` (and `www.musicfyapp.live`).
3. Copy the `CNAME` / `A` DNS records Render gives you and update them at your domain registrar (removing Vercel's old DNS records).
4. Render automatically provisions a free Let's Encrypt SSL certificate. Both the website and the Android app (`v1.0.48+`) will automatically talk to Render with zero downtime.

---

## Step 4: Optional Free Keep-Alive Ping (Prevent Free-Tier Sleep)
Render's free tier spins down after 15 minutes of inactivity (~30s cold start). To keep Musicfy warm 24/7 for free:
1. Create a free monitor at **https://uptimerobot.com** or **https://cron-job.org**.
2. Set an HTTP `GET` check every **10–14 minutes** to:
   `https://musicfyapp.live/api/health` (or `https://<your-render-url>/api/health`).
