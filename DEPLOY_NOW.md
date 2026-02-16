# Deploy now – step-by-step

Your repo is committed locally. Follow these in order.

---

## Step 1: Create GitHub repo and push

1. Go to [github.com/new](https://github.com/new).
2. **Repository name:** e.g. `medicaid-provider-spending`.
3. **Public**, leave **Add README** unchecked (you already have one).
4. Click **Create repository**.
5. On the empty repo page, copy the **HTTPS** URL (e.g. `https://github.com/YOUR_USERNAME/medicaid-provider-spending.git`).
6. In a terminal, from your project folder run (replace the URL with yours):

```powershell
cd c:\Users\alex\Downloads\medicaid-provider-spending
git remote add origin https://github.com/YOUR_USERNAME/medicaid-provider-spending.git
git branch -M main
git push -u origin main
```

If Git asks for credentials, use a [Personal Access Token](https://github.com/settings/tokens) as the password.

---

## Step 2: Deploy backend (Render)

1. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Web Service**.
2. Connect GitHub if needed, then select the repo **medicaid-provider-spending**.
3. Use these settings:

   | Field | Value |
   |-------|--------|
   | **Name** | `medicaid-provider-api` (or any name) |
   | **Root Directory** | *(leave empty)* |
   | **Runtime** | Node |
   | **Build Command** | `cd backend && npm install` |
   | **Start Command** | `cd backend && npm start` |
   | **Instance Type** | Free |

4. **Environment** → Add:
   - **Key:** `FRONTEND_URL`  
   - **Value:** `https://placeholder.vercel.app`  
   (You’ll change this to your real Vercel URL after Step 3.)
5. Click **Create Web Service**. Wait until the deploy is live (green).
6. Copy the service URL, e.g. **`https://medicaid-provider-api.onrender.com`** (no trailing slash). You’ll need it for the frontend.

---

## Step 3: Deploy frontend (Vercel)

1. Go to [vercel.com/new](https://vercel.com/new) and import the same GitHub repo.
2. Settings:
   - **Root Directory:** click **Edit** → set to **`frontend`** → **Continue**.
   - **Framework Preset:** Vite (should be detected).
3. **Environment Variables** → Add:
   - **Name:** `VITE_API_URL`  
   - **Value:** the Render URL from Step 2, e.g. `https://medicaid-provider-api.onrender.com`  
   (No trailing slash.)
4. Click **Deploy**. Wait until it’s done.
5. Copy your app URL, e.g. **`https://medicaid-provider-spending.vercel.app`**.

---

## Step 4: Connect frontend and backend

1. In **Render** → your Web Service → **Environment**:
   - Change `FRONTEND_URL` to your real Vercel URL (e.g. `https://medicaid-provider-spending.vercel.app`).
2. **Manual Deploy** → **Deploy latest commit** (so the new env is used).
3. Open your Vercel URL in a browser. The app should load and show data from the API.

---

## Optional: Set your Git identity

To use your name/email on future commits:

```powershell
git config --global user.email "your@email.com"
git config --global user.name "Your Name"
```

Then amend the last commit if you want:

```powershell
git commit --amend --reset-author --no-edit
git push --force-with-lease
```

---

**Done.** Your app is live. Future pushes to `main` will trigger new deploys on both Render and Vercel.
