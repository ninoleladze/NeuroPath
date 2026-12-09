# NeuroPath client

Angular 22 front end for the NeuroPath API — standalone components, signals for state,
`httpResource` for data loading and a JWT + rotating refresh-token interceptor.

## Structure

```
src/app/
  core/       auth.service (signals), auth.interceptor (401 → refresh → retry),
              guards, api.service, models (API DTOs), theme.service
  layout/     shell: responsive navbar, theme toggle, footer
  shared/     reusable UI (api-error)
  features/   landing, auth, dashboard, brain-areas, exercises,
              courses, quizzes, leaderboard, profile (all lazy-loaded)
environments/ apiUrl for dev (local API) and production (Render)
```

## Run locally

1. Start the API (`NeuroPath.API`, "https" profile → https://localhost:7054).
2. `npm install` then `npm start` → http://localhost:4200

The API's CORS (`ClientApp:AllowedOrigins`) must include `http://localhost:4200` (the default).

## Build

`npm run build` → `dist/neuropath-client/browser` (static files).
Set the production API URL in `src/environments/environment.ts`.

Deployment steps: see [`docs/DEPLOY-RENDER.md`](../docs/DEPLOY-RENDER.md).
