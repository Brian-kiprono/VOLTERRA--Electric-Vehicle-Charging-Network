# VOLTERRA — Electric Vehicle Charging Network Platform

**Powering every journey.**

VOLTERRA is a commercial-grade Electric Vehicle (EV) Charging Network Platform designed for **EV Drivers**, **Charging Station Owners**, **Charging Network Operators**, and **Platform Administrators**. Built Kenya-ready by default (`KES`, metric units, Nairobi–Nakuru–Kisumu–Eldoret–Mombasa corridors, M-Pesa Daraja adapter) while supporting international roaming standards (`USD`, `EUR`, `GBP`, Stripe webhooks, OCPI 2.2.1, OCPP 1.6J / 2.0.1).

---

## Core Architecture & Data Provenance

VOLTERRA enforces strict separation between real and simulated states across UI, API, and database layers:

| Mode / Label | Meaning |
| :--- | :--- |
| **Live verified telemetry** (`live`) | Station status backed by authenticated OCPP/OCPI hardware feeds. |
| **Verified imported record** (`verified_imported`) | Verified operator-submitted station record stored in Cloud Firestore. |
| **Demonstration dataset** (`demonstration`) | Realistic sample stations across Kenya and international hubs for evaluation. |
| **Simulation Mode** (`isSimulation: true`) | Simulated charging session and demo payment receipt (no physical energy delivery or real financial charge). |
| **Corridor Estimator Fallback** | Approximate geodesic factor (`1.24x`) displayed only when external road-routing APIs are unreachable. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Zustand, MapLibre GL JS, Lucide React
- **Backend API & Proxy:** Node.js + Express (`server.ts`) with Firebase JWKS token verification (`jose`), Zod payload validation, rate limiting, and webhook HMAC verification
- **Database & Auth:** Firebase Authentication (Google + Email/Password), Cloud Firestore (23 collections), Firebase Storage, Firebase Cloud Functions (`functions/`)
- **Hardware Gateway:** Standalone Cloud Run WebSocket OCPP 1.6J/2.0.1 gateway (`ocpp-gateway/`)
- **PWA:** `vite-plugin-pwa` with offline shell caching and `/api/*` bypass rules

---

## Quick Start (Windows + VS Code)

### Prerequisites
- **Node.js** `20+` or `22+` (`node -v`)
- **npm** (`npm -v`)
- **Firebase CLI** (`npm install -g firebase-tools`) for deploying rules, indexes, and functions
- **VS Code** with recommended extensions: ESLint, Tailwind CSS IntelliSense, Firebase

### 1. Install Dependencies
```powershell
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`):
```powershell
Copy-Item .env.example .env.local
```

**Public Frontend Variables (`VITE_*`, safe for browser bundle):**
- `VITE_DEFAULT_CURRENCY` — Default currency (`KES`)
- `VITE_DEFAULT_DISTANCE_UNIT` — `km` or `mi`
- `VITE_DEFAULT_MAP_CENTER_LAT` / `VITE_DEFAULT_MAP_CENTER_LNG` — Map center (`-1.286389`, `36.817223`)
- `VITE_ENABLE_DEMO_MODE` — `true` or `false`
- `VITE_MAPLIBRE_STYLE_URL` — Optional custom MapLibre vector style URL

**Private Backend Variables (Server `server.ts` & Cloud Functions ONLY — NEVER prefix with `VITE_`):**
- `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, `MPESA_WEBHOOK_SECRET`
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `OPENROUTESERVICE_API_KEY` or `OSRM_BASE_URL`
- `OCPI_BASE_URL`, `OCPI_PARTNER_TOKEN`
- `OCPP_GATEWAY_URL`, `OCPP_GATEWAY_SHARED_SECRET`

### 3. Run Locally
```powershell
npm run dev
```
Open `http://localhost:3000`.

---

## Firebase Setup & Deployment

1. **Provision / Link Project:**
   Ensure `firebase-applet-config.json` (or `VITE_FIREBASE_*` env vars) matches your Firebase Web App.
2. **Enable Authentication Providers in Firebase Console:**
   - Enable **Google** sign-in
   - Enable **Email/Password** sign-in
3. **Deploy Firestore Security Rules & Composite Indexes:**
   ```powershell
   npm run lint:rules
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
4. **Deploy Cloud Functions (`functions/`):**
   ```powershell
   cd functions
   npm install
   npm run build
   cd ..
   firebase deploy --only functions
   ```
5. **Seed Demonstration Stations (Optional):**
   Sign in as an administrator, open `/admin`, and click **Seed 8 Demo Stations**.

---

## OCPP 1.6J / 2.0.1 WebSocket Gateway (`ocpp-gateway/`)

Because serverless platforms do not sustain long-lived charger WebSockets, deploy `ocpp-gateway/` to **Google Cloud Run**:

```bash
cd ocpp-gateway
npm install
npm run build
gcloud run deploy volterra-ocpp-gateway --source . --allow-unauthenticated
```
Set `OCPP_GATEWAY_URL` and `OCPP_GATEWAY_SHARED_SECRET` in your backend server environment so `/api/ocpp/commands` authenticates Firebase users and relays signed commands to connected chargers.

---

## Testing, Linting & Production Build

```powershell
# Run TypeScript typecheck
npm run lint

# Validate Firestore Security Rules
npm run lint:rules

# Run Vitest unit & component tests
npm test

# Build production bundle
npm run build

# Start production Express server
npm start
```

---

## Hosting (Vercel / Netlify / Node)

- **Vercel:** Includes `vercel.json` with SPA fallback rewrites, Content-Security-Policy, and asset caching.
- **Netlify:** Includes `netlify.toml` with SPA fallback redirects and security headers.
- **Full-Stack Node Hosting (Cloud Run / Railway / Render):** Set build command `npm run build` and start command `npm start` (`node server.ts`).

---

## License

MIT — see [LICENSE](./LICENSE).
