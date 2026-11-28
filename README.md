# AI-CareerPilot

## Frontend

The React/Vite frontend is in `frontend/`.

```powershell
cd frontend
npm install
npm run dev
```

Vite prints the local URL when the development server is ready. To create a production build, run `npm run build` from `frontend/`.

## Backend

The Express API is in `backend/`. Copy `backend/.env.example` to `backend/.env`, configure MongoDB and the required application/AI settings, then run:

```powershell
cd backend
npm install
npm run dev
```

## Job discovery

The authenticated Job Applications workspace includes Discover Jobs, Saved Jobs, and My Applications. Discovery uses the keyless JobsForce India public API; no provider credential is currently configured. Search results are cached in memory briefly, link back to JobsForce India for attribution, and applications are submitted on the provider/employer site—not by CareerPilot. Saved listings and tracker records are stored in the authenticated user's MongoDB records.

JobsForce India remains the only enabled source. The discovery API and UI accept a provider filter and normalize/merge registered provider results, but no additional provider is enabled until India coverage and the provider's current usage, attribution, and commercial terms are confirmed.

| Provider | Research status | Setup / decision |
| --- | --- | --- |
| JobsForce India | Existing integration; public catalog and listing URLs are used for source attribution. | Already configured without a provider key. Confirm the provider's current API terms and rate limits before production use. |
| Adzuna | Official [overview](https://developer.adzuna.com/overview) and [search docs](https://developer.adzuna.com/docs/search) require an `app_id` and `app_key`. The accessible docs did not confirm the India market, free quota, or display/licensing terms. | Register with Adzuna, verify those points, then implement/configure the backend adapter. Keep both credentials in backend environment variables. |
| Jooble | The official [API documentation](https://jooble.org/api/about) was not accessible during review, so its India coverage, credential requirements, quota, attribution, terms, and application-link behavior could not be verified. | Do not enable until Jooble confirms API access and usage terms; obtain any credentials directly from Jooble and keep them backend-only. |
| JSearch | The [RapidAPI listing](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch) identifies a RapidAPI-hosted jobs API, but the available pricing/docs page did not expose a verifiable current quota or terms, and India coverage was not confirmed. | Check the current RapidAPI plan, India coverage, redirect/application URL behavior, and attribution requirements before registering credentials or enabling an adapter. |
| Arbeitnow | The provider's [API article](https://arbeitnow.com/blog/job-board-api) describes its unauthenticated feed as mostly European jobs and says commercial use requires contacting the provider about a monthly fee. | Not enabled: it is not a suitable verified source for India-focused discovery. |

No unverified provider credentials or fabricated listings are used. Existing employment, work-mode, location, keyword, and experience filters are retained; company matching applies to loaded results while more pages are loaded.

## Deployment configuration

- Configure `MONGODB_URI` with the production MongoDB Atlas URI, a long random `JWT_SECRET`, and `CLIENT_URL` with the exact deployed frontend origin. Production backend startup requires all three.
- Build the frontend with `VITE_API_URL` set to the deployed backend API base URL ending in `/api`. The frontend fallback is `http://localhost:5000/api` and is for local development only.
- Set `AI_PROVIDER` and the matching `GROQ_API_KEY` or `GEMINI_API_KEY` in the backend environment. Never put backend credentials in `VITE_*` variables.
- `backend/.env.example` is a local-development template; replace its localhost MongoDB URI and placeholder AI credentials before using any environment configuration for deployment.
