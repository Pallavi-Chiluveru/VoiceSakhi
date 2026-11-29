# VoiceSakhi production readiness checklist

**Status: NOT READY FOR DEPLOYMENT**

The repository builds and local automated checks pass, but production origins are not configured or known, authentication and financial flows have not been exercised end to end against a deployed environment, and the security/performance items below remain. No deployment, Git push, production environment change, or destructive database action was performed.

## Audit results

| Area | Status | Evidence / remaining work |
| --- | --- | --- |
| Frontend production build | Pass with warning | `npm run build` passes with a production-shaped `VITE_API_URL`. It emits an 887 KB JavaScript chunk and warns about the 500 KB chunk threshold. Each supplied logo is about 1.56–1.61 MB. |
| Frontend tests | Pass | `npm test`: 22 passed, 0 failed. Covers English/Hindi/Telugu command parsing and language/voice selection helpers. |
| Backend tests | Pass with warning | `npm test`: 7 passed, 0 failed, including production-mode CORS preflight and protected-route checks. Mongoose emits a `validateSync()` deprecation warning. |
| Lint | Pass with warnings | `npm run lint` exits successfully. It reports React hook/state warnings and unused variables; review and resolve before release. |
| Backend production startup | Locally verified | Backend startup connected to the configured local MongoDB and bound the service. This does not verify Render or the production database. |
| Database health | Locally verified | Local health endpoint reports the connected database. Production URI, access rules, indexes, and data ownership need review in the intended production database. |
| CORS | Automated local check passes | Explicit origins, credentials, methods, allowed headers, OPTIONS preflight, and production loopback rejection are tested. Actual Vercel/Render origins still need to be configured and tested. |
| Environment variables and secret tracking | Reviewed | Only placeholder `.env.example` files are tracked; local `.env` files are ignored. Git history check found no committed `backend/.env` or `frontend/.env`. Do not put secrets in frontend variables. |
| SPA route refresh | Local shell check passes | Vite preview returned the SPA shell for `/`, `/login`, `/register`, `/choose-language`, and `/dashboard`. The Vercel rewrite is configured; a hosted refresh remains unverified. |
| Authentication | Partial | JWT is stored in an HTTP-only cookie; protected API routes use authentication middleware; cookie clear options match session options. Registration/login/logout, cookie persistence, and complete account flows were not integration-tested against a deployed database. Sensitive auth routes currently have no rate limiting. |
| Authorization and data isolation | Code reviewed | Controllers use owner-scoped queries for customer, payment, transaction, and product data. Legacy records without an owner remain in the database but are not shown to owner-scoped users. Plan any legacy data mapping before launch. |
| API integration | Partial | Frontend API calls use the centralized `VITE_API_URL` and credentials. Local unauthenticated access to protected routes returns 401. Full authenticated financial flows against the target API remain unverified. |
| Voice and multilingual behavior | Automated logic only | Parser and language helper tests pass. Browser microphone recognition and actual English/Hindi/Telugu TTS voices were not tested in a real HTTPS browser. Voice availability depends on the browser and operating system. |
| Vercel / Render deployment and logs | Not verified | No live project identifiers, production URLs, provider logs, or production settings were available in the repository. No deployment was started. |

## Required production settings

Configure these manually in the named hosting service. Use actual service URLs, not the example placeholders.

### Render (`backend/`)

- `NODE_ENV=production`
- `MONGO_URI` — private production MongoDB URI
- `JWT_SECRET` — random value of at least 32 characters
- `COOKIE_SAME_SITE=none` — for separate HTTPS frontend and API origins
- `CORS_ORIGINS` — exact Vercel origin(s), comma-separated, without paths or trailing slash; no localhost

Render blueprint settings are in `render.yaml`: root directory `backend`, `npm ci`, `npm start`, health endpoint `/api/health`. The server binds to `0.0.0.0` and honors `PORT`.

### Vercel (`frontend/`)

- Project root: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_URL=https://<actual-render-service>/api`

`VITE_API_URL` is embedded in the public frontend bundle and must not contain secrets. Rebuild after changing it. `frontend/vercel.json` rewrites SPA routes to the app entry.

## Required before release

- Configure the real Vercel and Render origins and verify the live health check and credentialed CORS from the deployed site.
- Add and verify rate limiting for registration and login before exposing those endpoints publicly.
- Run registration, language selection, logout, login, refresh/session persistence, and unauthorized access flows with a dedicated test account.
- Exercise sale, credit, payment, inventory, analytics, customer history, and transaction history on the intended database using test data.
- Verify microphone recognition, detected language, displayed assistant responses, and real TTS playback for English, Hindi, and Telugu in a supported HTTPS browser.
- Review production database access and decide whether ownerless legacy records need a carefully planned mapping. Do not reset or replace existing data.
- Inspect actual Render/Vercel deployment logs and browser Network/Console results after a controlled deployment.
- Review the lint warnings and reduce the large JavaScript bundle and logo transfer sizes without changing the supplied logo assets unless the owner authorizes that separately.

## Known limitations

- No production hostnames or hosting logs are available for this audit.
- Authentication and financial flows are not covered by deployed end-to-end tests.
- Registration and login currently have no rate limiting.
- There is no standalone database migration framework; Mongoose model/index behavior is used. Ownerless legacy records are hidden by owner-scoped queries.
- Browser voice recognition and speech synthesis are platform-dependent and were not verified on physical/browser devices for all three languages.
- Build and lint pass, but bundle-size, Mongoose deprecation, and lint warnings remain.
