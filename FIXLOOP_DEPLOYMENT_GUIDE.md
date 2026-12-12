# FixLoop Deployment Guide (MongoDB Atlas + Render + Vercel)

## Architecture

- **Database**: MongoDB Atlas (`MONGODB_URI`)
- **Backend API + Socket.IO**: Render Web Service (`backend/`, configured via [render.yaml](render.yaml))
- **Frontend SPA**: Vercel (`frontend/`, configured via [frontend/vercel.json](frontend/vercel.json))

---

## 1. MongoDB Atlas Setup

1. Create a cluster in [MongoDB Atlas](https://cloud.mongodb.com/).
2. Under **Database Access**, create a database user with `readWrite` permissions on the `fixloop` database. If the password has special characters (`@`, `:`, `/`, `#`, `?`, `%`), URL-encode them.
3. Under **Network Access**, add `0.0.0.0/0` (required for Render free/dynamic outbound IPs, or restrict to Render's static outbound IPs if on a paid plan).
4. Copy the driver connection string and include the database name:
   ```text
   mongodb+srv://<username>:<encoded-password>@<cluster>.mongodb.net/fixloop?retryWrites=true&w=majority
   ```
5. Seed system roles and create the initial Super Admin against your Atlas URI (either locally with `MONGODB_URI` pointing to Atlas, or in Render's Shell after backend deploy):
   ```sh
   cd backend
   npm run seed:roles
   FIXLOOP_ADMIN_PASSWORD="YourStrongPassword12+" npm run create-admin
   ```

---

## 2. Backend Deployment on Render

You can deploy via **Blueprint** using [render.yaml](render.yaml) or manually as a **Web Service**:

- **Root Directory**: `backend`
- **Build Command**: `npm ci`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

Set these **Environment Variables** in Render:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `TRUST_PROXY_HOPS` | `1` |
| `MONGODB_URI` | Your MongoDB Atlas `mongodb+srv://...` connection string |
| `JWT_SECRET` | Strong random secret (at least 32 characters) |
| `CLIENT_URL` | Your Vercel URL, e.g. `https://fixloop.vercel.app` (comma-separated if adding preview/custom domains; first URL is used in email links) |
| `REQUIRE_EMAIL_VERIFICATION` | `false` (or `true` once SMTP is configured) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional SMTP credentials for invitation, reset, and verification emails |

Verify after deploy by opening `https://<your-render-service>.onrender.com/api/health` and confirming `"database": "Connected"`.

---

## 3. Frontend Deployment on Vercel

1. Import the GitHub repository in [Vercel](https://vercel.com/new).
2. Set **Root Directory** to `frontend`.
3. Keep the Vite defaults (**Build Command**: `npm run build`, **Output Directory**: `dist`). [frontend/vercel.json](frontend/vercel.json) already handles SPA client-side routing rewrites.
4. Set **Environment Variables** in Vercel:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL` (optional) = `https://<your-render-service>.onrender.com` (auto-derived from `VITE_API_URL` if omitted)
5. Deploy, copy your production Vercel URL (`https://...vercel.app`), and ensure `CLIENT_URL` on Render matches it exactly (no trailing slash needed).

---

## Local Verification Commands

```sh
cd backend && npm test
cd frontend && npm run build && npm run lint
```
