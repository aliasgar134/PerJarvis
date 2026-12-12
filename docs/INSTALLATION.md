# Installation and deployment

## Local

1. Install Node.js 22.18 or later.
2. `cd dashboard && npm ci`.
3. Copy `.env.example` to `.env.local`.
4. Set the Supabase project's HTTPS URL and publishable key. Never put a service-role or provider key in a `NEXT_PUBLIC_` variable.
5. `npm run dev` then open `http://localhost:3000`.
6. Register with an email and password. The current Supabase Auth project requires email confirmation, so make sure the project's mailer is operational.

`npm test`, `npm run typecheck`, and `npm run build` are local verification commands. `npm run verify:live` requires valid public Supabase values in `.env.local`. The Vercel build command in `vercel.json` also requires live Supabase connectivity; it is not an offline-only build command.

## Existing Supabase project

The existing project `perjarvis` is active and healthy in `ap-southeast-1`. JARVIS migrations have been applied through the Supabase integration. Do not create a duplicate project or apply the old connection migration a second time. For a separately created project, apply the existing SQL migrations in timestamp order, then check `pg_policies`, RLS, auth and function privileges before connecting the web app.

Supabase currently reports:

- Email/password enabled; sign-up enabled; email auto-confirm disabled.
- Site URL: `http://localhost:3000`.
- Google OAuth provider: disabled.

Update the Site URL and explicit redirect allow-list only after the final deployed URL has been chosen. Configure and verify outbound email delivery. Google Calendar OAuth requires a separate provider consent configuration and is not implemented in this app.

## Vercel

The connected Vercel account has an existing `perjarvis` project linked to this repository, with `dashboard/` as root and the Supabase public variables configured. Older deployments are Ready; a prior deployment was blocked because the commit author could not be linked to a Git account. This branch's private preview is **READY** at https://perjarvis-3n20m4g3h-aliasgar-s-dev-team.vercel.app (SSO-protected). Vercel ran all six tests, the four live Supabase probes (HTTP 200), and the Next production build. The signed-in user flow has not been tested because no account exists. Supabase Auth Site URL is now the branch preview alias, with localhost and the deployment-specific URL allow-listed. Email confirmation remains required; no user was created to test the actual confirmation email or sign-in. Before production use, move the Site URL/allow-list to the approved stable production URL and verify mail delivery/login:

1. Set root directory to `dashboard/`, framework to Next.js and region to `sin1` (Singapore).
2. Add the two browser-safe Supabase variables for the target environment.
3. Add only the server-side provider keys actually intended for use.
4. For billable AI, configure a server-only `SUPABASE_SERVICE_ROLE_KEY`, positive global ceiling, and verified exact model rates in `JARVIS_MODEL_RATES_JSON`. The browser must never receive the service-role or model secret.
5. Add the deployed site URL to Supabase Auth's Site URL/redirect allow-list, test signup/confirmation/login, then deploy.
6. Validate the built health endpoint and a full signed-in flow. A successful build alone does not prove Auth or cloud calls work.

There is no deployment URL until a Vercel project has been linked and deployed.
