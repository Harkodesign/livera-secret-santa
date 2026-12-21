# LIVERA Secret Santa 2026

Team gift exchange: pick your name, set a 4-digit PIN, add a wishlist, take one secret spin, see your match's live wishlist.

- The draw is one random loop through the whole team (nobody gets themselves, nobody is left without a match). It is made on the server at the first spin and **never sent to any browser**, organiser included.
- PINs are stored salted and hashed (scrypt); 8 wrong tries locks a name for 15 minutes.
- No npm dependencies. Static `index.html` + Vercel serverless functions in `/api`, data in Upstash Redis.

## Deploy (about 5 minutes)

1. **GitHub** – create an empty repo (e.g. `livera-secret-santa`), then from this folder:
   ```bash
   git init && git add . && git commit -m "LIVERA Secret Santa 2026"
   git branch -M main
   git remote add origin https://github.com/<you>/livera-secret-santa.git
   git push -u origin main
   ```
2. **Vercel** – Add New → Project → import the repo → Deploy (no build settings needed).
3. **Database** – in the project: Storage → Create / Connect → **Upstash for Redis** (free tier) → connect to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
4. **Env vars** – Settings → Environment Variables:
   - `ADMIN_KEY` – your organiser password (anything you like)
   - `SESSION_SECRET` – any long random string
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables load.
6. Open `https://<your-app>.vercel.app/#admin`, enter `ADMIN_KEY`, add the team names (one per line), budget and date → Save.
7. Share the link on WhatsApp.

## Organiser tools (`/#admin`)
- Edit names, budget (₹), exchange date, a short note. Names lock once anyone has spun.
- Reset a forgotten PIN.
- Reset the whole draw (everyone spins again; wishlists and PINs stay).
