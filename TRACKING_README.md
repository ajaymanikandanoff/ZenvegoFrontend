# Zenvego Live Delivery Tracking (Full Stack)

Standalone Real-Time Delivery Tracking Backend (Phase 1) + Zero-Cost Google Maps Frontend (Phase 2).

## Folder Structure
- `zenvego-tracking-module/` — Node.js + TypeScript + Express + Socket.IO + Prisma (SQLite default, Redis/Postgres-ready)
- `zenvego-tracking-ui/` — Vite + React 19 + TypeScript + Tailwind CSS (India Free Tier Google Maps + ₹0 fallback canvas)

## Run on Your Laptop

### 1. Start Backend (Terminal 1)
```bash
cd zenvego-tracking-module
# macOS/Linux:
cp .env.example .env
# Windows PowerShell:
# Copy-Item .env.example .env

npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run build
npm start
```
Backend runs on `http://localhost:4050` (supports both `/api/v1/tracking/*` and `/api/tracking/*`).

### 2. Start Frontend (Terminal 2)
```bash
cd zenvego-tracking-ui
# macOS/Linux:
cp .env.example .env
# Windows PowerShell:
# Copy-Item .env.example .env

npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser!

Optional: add your Google Maps Platform India Free-Tier key in `zenvego-tracking-ui/.env` (`VITE_GOOGLE_MAPS_API_KEY=...`). Leaving it blank automatically uses the ₹0 interactive fallback canvas.

### 3. Run Automated E2E Backend Test (Optional)
While backend is running:
```bash
cd zenvego-tracking-module
npm run verify
```
