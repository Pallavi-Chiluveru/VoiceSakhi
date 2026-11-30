# VoiceSakhi deployment guide

## Run with Docker Compose

Prerequisites: Docker Desktop with Compose. From the repository root, optionally copy `.env.example` to `.env`, set `JWT_SECRET` to a random value (at least 32 characters), and set `GEMINI_API_KEY` only if AI features are wanted. Neither file nor key is required to start locally. Start the complete application with `docker compose up --build`, then open http://localhost:3000. The frontend proxies `/api` requests to Express on the Compose network; MongoDB data persists in the `mongodb_data` volume. Stop with `docker compose down`; add `-v` only if you intend to delete the database volume.

The API health endpoint is http://localhost:3000/api/health. If Gemini is not configured, the dashboard and shop features remain usable; AI Business Analyst reports its missing key and Gemini Live reports service unavailability. Add `GEMINI_API_KEY` to `.env` and recreate the backend (`docker compose up -d --force-recreate backend`) to enable Gemini.

For local development without Docker, start MongoDB separately, then in `backend` run `npm ci` and `npm start` with `MONGO_URI=mongodb://localhost:27017/voicesakhi`. In another terminal run `npm ci` and `npm run dev` in `frontend`; Vite serves the UI at http://localhost:5173 and the API defaults to http://localhost:5001/api. `JWT_SECRET` has a development-only default; set a private value for any shared deployment.

VoiceSakhi is configured as a Vite/React single-page app on Vercel, an Express API on Render, and MongoDB for persistence. No deployment was started as part of this audit.

## Configure MongoDB

Create or select the intended MongoDB database and create a database user with only the permissions the application needs. Configure network access for the Render service according to the selected Render plan. Put the MongoDB driver URI in Render's `MONGO_URI` setting. URL-encode reserved characters in the URI credentials. Never commit a real URI.

The application uses Mongoose models and indexes; there is no separate migration command or migration framework in this repository. Existing documents with no `owner` value are retained and are excluded from authenticated owner-scoped queries. Review and map legacy records deliberately before launch if they must be visible to a shop account. No database reset or destructive operation is part of deployment.

## Configure the Render API

Create a Render Web Service from the repository root blueprint (`render.yaml`) or configure it manually:

- Root directory: `backend`
- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/api/health`
- Runtime: Node.js

Set these variables in Render:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Private MongoDB connection URI |
| `JWT_SECRET` | Random secret of at least 32 characters |
| `COOKIE_SAME_SITE` | `none` for the separate HTTPS Vercel and Render origins |
| `CORS_ORIGINS` | Exact Vercel origin(s), comma-separated, with scheme and host only |
| `GEMINI_API_KEY` | Private Google AI Studio API key (server-side only) |
| `GEMINI_LIVE_MODEL` | Optional Live model override; defaults to `gemini-3.8-live` |
| `GEMINI_ANALYST_MODEL` | Optional text model override; defaults to `gemini-3.8-flash`, with `gemini-3.5-flash-lite` fallback on provider overload |

The service binds to `0.0.0.0` and uses the platform-provided `PORT`. In production, loopback origins are filtered from the CORS allowlist. Do not add localhost to the Render production settings. Do not use a wildcard origin with credentialed requests. If Vercel preview deployments need API access, list only the specific preview origins that should be trusted.

The Live Agent uses an authenticated WebSocket at `/api/agent/live` and requires the existing secure `voicesakhi_token` cookie. Host the backend on a persistent Render Web Service; do not move it to a serverless function that cannot retain WebSocket sessions. The Gemini key must never be added to Vercel or any `VITE_*` setting. The Live Assistant keeps its existing confirmed transaction workflow; the Business Analyst uses authenticated, read-only tools at `/api/agent/analysis/chat` and cannot write sales, payments, customers, or inventory.

After configuring the service, wait for the deployment and check `https://<render-service>/api/health`. It should return HTTP 200 and `database: "connected"`. It returns 503 until MongoDB is connected.

## Configure Vercel

Import the repository into Vercel and set the project root to `frontend`. Use the Vite build command (`npm run build`) and output directory (`dist`). `frontend/vercel.json` rewrites SPA paths to the app entry so a direct route refresh serves the client application; client-side authentication still protects dashboard pages.

Set the Vercel Production environment variable:

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://<render-service>/api` |

`VITE_API_URL` is public build configuration, not a secret. Vite embeds it in the frontend bundle; redeploy after changing it. Do not place private credentials in any `VITE_*` variable.

Once the actual Vercel hostname is known, set Render `CORS_ORIGINS` to its exact origin (for example `https://shop.example`, without a path or trailing slash) and restart/redeploy the API. The repo does not currently identify the actual production Vercel or Render service URLs, so these values must be filled with the deployed hostnames.

## Verify a deployment

1. Check the Render health endpoint and Render startup logs.
2. Open the Vercel public homepage, register a dedicated test shop, choose a language, sign out, sign in, and refresh the dashboard.
3. In browser DevTools, confirm API calls use the Render URL, the session cookie is sent, CORS preflight succeeds, and there are no localhost requests or console errors.
4. Use a dedicated test account to record a sale, credit, and payment; verify the customer balance and history, inventory, analytics, and logout behavior. Do not test against real customer records.
5. Test English, Hindi, and Telugu using an HTTPS browser with microphone permission and installed speech recognition/TTS voices. Browser speech recognition and speech synthesis are browser-provided services; the app does not configure a cloud speech provider.
6. Test the real Vercel origin against the Render allowlist. Automated local CORS tests cannot verify the hosted domains, cookie policy, DNS, or provider logs.

## Troubleshooting

- **Render health returns 503:** check the Render logs and `MONGO_URI`, database credentials, URI escaping, and MongoDB network access.
- **CORS blocks the frontend:** set `CORS_ORIGINS` to the exact HTTPS frontend origin and restart the service. Include an origin explicitly only if it should be trusted.
- **Frontend says `VITE_API_URL` is required:** set the variable in the relevant Vercel environment and rebuild.
- **API calls reach localhost:** check the Vercel build environment and ensure `VITE_API_URL` ends in `/api`.
- **A nested URL returns a Vercel 404:** confirm `frontend/vercel.json` is deployed with the project root set to `frontend`.
- **Login works but a later API call is unauthorized:** inspect browser cookie settings and verify both services use HTTPS, `COOKIE_SAME_SITE=none`, credentials-enabled CORS, and the exact frontend origin.
- **Speech output is unavailable or in the wrong language:** verify browser support and installed voices for `en-IN`, `hi-IN`, or `te-IN`; browser speech services vary by operating system and browser.

Do not treat a successful build as a completed deployment. A release should be considered ready only after the live hosted checks and critical user flows pass.
