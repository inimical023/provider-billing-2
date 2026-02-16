# Publishing the app to the internet

You have a **React frontend** (Vite) and a **Node.js API** (Express + SQLite). The simplest way to put them online is:

- **Backend** → [Render](https://render.com) (free tier; keeps your API and DB file)
- **Frontend** → [Vercel](https://vercel.com) (free tier; hosts the React app)

Both can connect to a **GitHub** repo and deploy on push.

---

## 1. Put the project on GitHub

1. Create a new repo on GitHub.
2. In the project folder, run:
   ```powershell
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git branch -M main
   git push -u origin main
   ```
3. **Include the database** so the API can read it:
   - Ensure `data/medicaid.db` exists (run `cd backend; npm run seed` if needed).
   - Add and commit it: `git add data/medicaid.db` (GitHub allows files under 100MB).
   - If the DB is larger, use [Git LFS](https://git-lfs.com) or build the DB in Render’s build step (see below).

---

## 2. Deploy the backend (Render)

1. Go to [render.com](https://render.com) and sign in (e.g. with GitHub).
2. **New** → **Web Service**.
3. Connect the GitHub repo and select it.
4. Settings:
   - **Name:** e.g. `medicaid-provider-api`
   - **Region:** choose one close to you.
   - **Root Directory:** leave empty (repo root).
   - **Runtime:** Node.
   - **Build Command:** `cd backend && npm install`
   - **Start Command:** `cd backend && npm start`
   - **Instance type:** Free (or paid if you prefer).
5. **Environment:**
   - Add variable: `FRONTEND_URL` = `https://YOUR_VERCEL_APP.vercel.app`  
     (You can set this after deploying the frontend and then update it here.)
   - Optional: `NODE_ENV` = `production`
6. Click **Create Web Service**. Wait for the first deploy.
7. Copy your service URL, e.g. `https://medicaid-provider-api.onrender.com`.  
   You’ll use this as the API URL for the frontend.

**If you don’t commit the DB:**  
In **Build Command** you can run the seed (e.g. `cd backend && npm install && npm run seed`). That requires the CSV files (`top_100_providers_by_paid.csv`, and optionally `spending_by_year.csv`) to be in the repo so the seed can create `data/medicaid.db`. The seed runs in Render’s build environment; the created DB is then used at runtime.

---

## 3. Deploy the frontend (Vercel)

1. Go to [vercel.com](https://vercel.com) and sign in (e.g. with GitHub).
2. **Add New** → **Project** → import the same GitHub repo.
3. Settings:
   - **Root Directory:** `frontend` (or set it in the UI).
   - **Framework Preset:** Vite.
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. **Environment variables:**
   - Add: `VITE_API_URL` = `https://medicaid-provider-api.onrender.com`  
     (Use the exact URL from Render, **no trailing slash**.)
5. Deploy. Vercel will give you a URL like `https://your-project.vercel.app`.

---

## 4. Connect frontend and backend

1. In **Render** → your Web Service → **Environment**:
   - Set `FRONTEND_URL` to your Vercel URL, e.g. `https://your-project.vercel.app`.
2. Redeploy the backend (or use “Clear build cache & deploy”) so the new env is used.
3. Open the Vercel URL in a browser. The app should load and call the Render API; CORS is set to allow that origin.

---

## 5. Optional: custom domain

- **Vercel:** Project → **Settings** → **Domains** → add your domain.
- **Render:** Service → **Settings** → **Custom Domain**.
- After changing the frontend domain, set `FRONTEND_URL` on Render to the new URL and redeploy.

---

## Checklist

| Step | Where | What |
|------|--------|------|
| DB in repo or built on deploy | GitHub / Render | `data/medicaid.db` available when API runs |
| Backend env | Render | `FRONTEND_URL` = your Vercel (or frontend) URL |
| Frontend env | Vercel | `VITE_API_URL` = your Render API URL (no trailing slash) |
| CORS | Backend | Uses `FRONTEND_URL` in production (already configured) |

---

## Other hosts

- **Frontend:** Netlify or Cloudflare Pages work the same way: build the Vite app, set `VITE_API_URL` to your API URL.
- **Backend:** Railway, Fly.io, or a small VPS can run the Node app the same way; ensure `data/medicaid.db` is present and set `FRONTEND_URL` and `PORT` as needed.
