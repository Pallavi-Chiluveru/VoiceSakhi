# VoiceSakhi deployment

This repository contains two deployable apps: `backend/` (Express API) and `frontend/` (Vite SPA). Deploy the API on Render and the frontend on Vercel. MongoDB Atlas credentials belong only in Render's environment settings.

## 1. Prepare MongoDB Atlas

1. Create an Atlas project and cluster.
2. Create a database user with a strong password and only the database permissions VoiceSakhi needs.
3. In Network Access, allow the Render service's outbound IP addresses. If the Render plan does not provide fixed outbound IPs, follow Render and Atlas guidance for your plan; avoid leaving the database broadly reachable longer than necessary.
4. Copy the cluster's **Drivers** connection string. Replace the username, password, and database name. URL-encode special characters in the password. Keep this URI private.

## 2. Deploy the API to Render

1. Push the repository to a private or public GitHub repository. Check that `.env` files are ignored and do not stage them.
2. In Render, create a Blueprint from the repository using the root `render.yaml`, or create a Web Service manually with:
   - Root Directory: `backend`
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
3. Add environment variables in Render (never commit their values):
   - `NODE_ENV` = `production`
   - `MONGO_URI` = the private Atlas connection string
   - `CORS_ORIGINS` = the exact Vercel site origin, such as `https://your-app.vercel.app` (no path or trailing slash). Multiple origins may be comma-separated.
4. Deploy. Wait for the deploy to finish and for `/api/health` to report HTTP 200 with `database: "connected"`.
5. Copy the Render service URL, for example `https://your-service.onrender.com`.

## 3. Deploy the frontend to Vercel

1. Import the same repository into Vercel.
2. Set **Root Directory** to `frontend` and use the Vite defaults: build command `npm run build`, output directory `dist`.
3. Add the environment variable for Production (and Preview only if previews should call the API):
   - `VITE_API_URL` = `https://your-service.onrender.com/api`
4. Deploy or redeploy after setting the variable. Vite embeds `VITE_*` values at build time, so changing it requires a new frontend build.
5. Copy the deployed Vercel origin and update Render's `CORS_ORIGINS` to that exact origin. Redeploy/restart the Render service if the dashboard does not apply the change automatically.

## 4. Check the live deployment

1. Open `https://your-service.onrender.com/api/health`. Expect HTTP 200 and `database: "connected"`.
2. Open the Vercel site, sign in if applicable, and load the dashboard, customers, sales, payments, transaction history, analytics, and inventory pages.
3. In browser DevTools → Network, confirm API requests target the Render `/api/...` URL, succeed, and do not target `localhost`.
4. Confirm the browser console has no CORS, network, or runtime errors. Test a harmless read first, then create a clearly identified test customer/product/transaction and remove only those test records through the app if appropriate.
5. Test one financial write and verify its resulting record and customer balance in the app/Atlas. Avoid testing against real customer accounts.

## Common deployment errors

- **Render exits during startup / health returns 503:** check Render logs for `MONGO_URI`, Atlas database user/password, URL-encoded credentials, and Network Access allowlist. The health endpoint deliberately returns 503 until MongoDB is connected.
- **Browser reports CORS blocked:** set `CORS_ORIGINS` to the exact deployed Vercel origin (scheme and hostname; no route path), then restart/redeploy Render. Preview domains need to be listed explicitly if they must access the API.
- **Frontend reports `VITE_API_URL is required`:** add the Vercel environment variable with the Render API URL including `/api`, then trigger a new build.
- **Frontend gets 404 for API calls:** check the Vercel variable includes `/api`; API routes are under that prefix.
- **Vercel deep links return 404:** ensure `frontend/vercel.json` is included; it rewrites SPA routes to `index.html`.
- **Render cannot find a package or start script:** verify the service Root Directory is `backend` (the Blueprint already sets it).
- **Atlas authentication fails:** verify the Atlas database user (not your Atlas website login), database name, and URL-encoding of reserved password characters.

Do not treat a successful build as a completed deployment. Deployment is complete only after both hosted services are live and the checks above pass.
