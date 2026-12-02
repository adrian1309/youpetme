# ADR-018 — Deployment

## Status

Accepted

## Date

2026-12-02

## Context

The MVP has to be reachable by the TFM reviewers. ARCH-002 left the hosting decision open, with informal candidates (Vercel for the web client, Railway or Render for the API and PostgreSQL, Cloudflare R2 for object storage), and ADR-002 requires the deployment decision to put the web client and the API under the same registrable domain, because the refresh cookie is `SameSite=Strict`.

The project is built by a single developer with limited time. The criterion for every choice is the simplest option that works.

## Considered Options

### Option 1 — Vercel for the web client, Railway for the API and PostgreSQL

Two managed platforms, each configured from its own dashboard, plus a transactional email provider and an AI provider that are already decided (ADR-014, ADR-010, ADR-011).

### Option 2 — A full cloud provider (AWS, GCP or Azure) with Infrastructure as Code

Full control of networking, storage and scaling.

### Option 3 — Render instead of Railway

Functionally equivalent to Option 1 for this project. It was not evaluated further once Option 1 worked.

## Decision

We use **Option 1**.

### Platforms

| Component | Platform | Notes |
|---|---|---|
| Web client (`apps/web`) | Vercel, Hobby plan | Static build of the Vite SPA. Production deploys on every merge to `main`. |
| API (`apps/api`) | Railway, Docker image | One replica. Deploys on every merge to `main`, once the CI of that commit passes. |
| Database | Railway PostgreSQL | Reached from the API through Railway's private network. No public access in normal operation. |
| Transactional email | Resend | Domain verified with DKIM, SPF (`send` and `rsend` CNAME records) and DMARC (`p=none`). Region Ireland (eu-west-1). The API key is restricted to sending for the domain. |
| AI provider | Anthropic API | A key dedicated to production, with prepaid credit and automatic reload disabled, so spending cannot exceed the credit. |
| Domain and DNS | Cloudflare Registrar and DNS | Every record is "DNS only" (not proxied). |
| Object storage | None | In the MVP, animal photos are external https URLs (ARCH-002). |

### Domain layout and the refresh cookie

- The web client is served from `https://youpetme.xyz` and the API from `https://api.youpetme.xyz`. Both are under the same registrable domain, so `SameSite=Strict` lets the browser send the refresh cookie in credentialed requests from the web to the API (ADR-002).
- The cookie has no `Domain` attribute, so it is bound to the API host, which is the only place where it is used.
- `WEB_ORIGIN` must be exactly the canonical origin of the web client: `https://youpetme.xyz`, with no redirect from the apex domain to `www`. CORS and the `Origin` guard accept only that origin.
- URLs under `*.vercel.app` and Vercel preview deployments are a different site and a different origin. Sign-in does not work there. This is accepted in the MVP.

### API image and start-up

- The API is distributed as a Docker image built from `apps/api/Dockerfile`, with the repository root as the build context. It has four stages on `node:24-slim` with OpenSSL, uses pnpm 11.21.0 through Corepack, contains only production dependencies and runs as the non-root `node` user.
- `pnpm deploy` was discarded. With pnpm 11, `--legacy` leaves `@youpetme/contracts` as a link to a path that does not exist in the final image, and the API did not start. The image installs the production dependencies in a separate stage and copies the built output keeping its paths.
- The image starts with `npm run start:prod`, which is `prisma migrate deploy && node dist/main.js`. Pending migrations are applied first, and if they fail the API does not start, so that deployment does not become active. For this reason the Prisma CLI is a production dependency.
- The API listens on `0.0.0.0`, on the `PORT` variable injected by the platform, or on `API_PORT` (default 3000) when `PORT` is not set.
- `GET /api/v1/health` is a public liveness probe. It does not query the database and is not subject to the rate limit. Railway uses it as the deployment healthcheck.
- Swagger is disabled when `NODE_ENV=production`.

### Client IP behind the proxy

`TRUST_PROXY=1` makes Express take the client IP from `X-Forwarded-For` through one proxy hop (Railway's). Without it, every client would share the proxy's IP in the per-IP rate limit. This assumes the DNS records are not proxied by Cloudflare. If the Cloudflare proxy were ever enabled for the API, the value would have to be `2`.

### A single API instance

The rate limit of the assistant and of AI Matching is kept in memory, per process. The API therefore runs as a single replica. Scaling out would first require moving that counter to a shared store.

### Railway is configured from its dashboard

The Railway service is configured in the dashboard, not as code:

- `RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile`, with an empty Root Directory (the repository root is the Docker context).
- Healthcheck path `/api/v1/health` and one replica.
- Pre-deploy and start commands empty (the image's `CMD` is used).
- **Wait for CI** enabled, so a commit whose CI fails is not deployed.

Railway's "Config as Code" (`railway.json`) is deprecated and is not applied to new services. Its replacement requires an additional package, a CLI and a CI token, which is not justified for this project.

### Vercel configuration

- Root Directory `apps/web`, with "Include files outside the root directory" enabled. `apps/web/vercel.json` defines the install command, the build command (`pnpm exec turbo run build --filter=@youpetme/web`, which builds `@youpetme/contracts` first), the output directory `dist` and the single-page-app rewrite to `/index.html`.
- Node.js 24.x. `ENABLE_EXPERIMENTAL_COREPACK=1` makes Vercel use the pnpm version pinned in `packageManager`.
- `VITE_API_URL=https://api.youpetme.xyz` is read at build time and embedded in the bundle. It is public, and no secret may ever use the `VITE_` prefix.
- `turbo.json` declares `VITE_*` in the `env` of the `build` task. Without it, Turborepo would not pass the variable to the build and could reuse a cached build made with another value.

### Environment variables

The API validates its configuration at start-up and refuses to start in production if a required value is missing or unsafe. Values live only in the platform dashboards, never in the repository.

| Variable | Production value or rule |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Reference to the Railway PostgreSQL service |
| `WEB_ORIGIN` | `https://youpetme.xyz` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Random, at least 32 characters, different from each other and not starting with `change-me` |
| `JWT_ACCESS_EXPIRATION`, `JWT_REFRESH_EXPIRATION` | `15m` and `7d` (ADR-002) |
| `TERMS_VERSION` | Date of the published legal texts, not the example value |
| `COOKIE_SECURE` | `true` (mandatory in production) |
| `EMAIL_DELIVERY`, `RESEND_API_KEY`, `EMAIL_FROM` | `resend`, the Resend key and a sender in the verified domain |
| `AI_PROVIDER`, `ANTHROPIC_API_KEY`, `AI_MODEL` | `anthropic`, the production key and `claude-haiku-5-5` |
| `TRUST_PROXY` | `1` |
| `RAILWAY_DOCKERFILE_PATH` | `apps/api/Dockerfile` (read by Railway, not by the API) |
| `COOKIE_SAMESITE`, `SESSION_ABSOLUTE_EXPIRATION`, `PASSWORD_RESET_EXPIRATION`, `ASSISTANT_RATE_LIMIT_PER_MINUTE` | Optional; the defaults apply |

`PORT` is injected by Railway and must not be set by hand.

### First administrator

The first administrator is created once with `seed:admin`, run from the developer's machine against the production database. For that run, public access (a TCP proxy) is enabled temporarily on the Railway PostgreSQL service and removed afterwards. The `ADMIN_*` variables exist only in that shell session. They are not part of the API image or of its environment.

### Legal texts and `TERMS_VERSION`

The legal texts live in the web bundle (`apps/web`) and their version in the `TERMS_VERSION` variable of the API. The web client does not keep a copy of the version: it reads it from `GET /api/v1/legal/terms-version`, so the version that is shown and the version that is recorded at registration always match. Every change to `/terms` or `/privacy` requires updating `TERMS_VERSION` with the date of the change (`YYYY-MM-DD`) in the same deployment. This is a manual step, and production rejects the example value of `.env.example`.

## Consequences

### Advantages

- Two managed platforms with almost no infrastructure to maintain, and automatic deployment on every merge to `main`.
- The refresh cookie works as designed in ADR-002, with no change to `SameSite` or to the CSRF protection.
- A migration or configuration error stops the deployment instead of leaving a broken API running.
- The environment can be rebuilt from this ADR, `.env.example` and the Dockerfile.

### Disadvantages and accepted limitations

- **One API instance.** There is no horizontal scaling, and each deployment restarts the API.
- **No guaranteed backups.** The MVP does not define a backup or restore policy for the Railway database.
- **Configuration outside the repository.** The Railway and Vercel dashboard settings are not versioned. This ADR is their only record.
- **No sign-in on preview URLs.** Vercel previews and `*.vercel.app` cannot be used to test the authenticated flows.
- **Experimental Corepack on Vercel.** Building with pnpm 11 relies on `ENABLE_EXPERIMENTAL_COREPACK`.
- **Time-limited trial.** Railway starts with a trial plan. A paid plan is needed to keep the services online after it ends.
- **Manual version synchronization.** Changing the legal texts without updating `TERMS_VERSION` is not detected automatically.
- **Argon2id parameters.** ADR-002 asks to re-validate them on real deployment hardware. This has not been done for Railway.

## Rejected Alternatives

### Option 2 — A full cloud provider with Infrastructure as Code

Rejected because the setup and operation it requires are out of proportion to a single-developer MVP, consistent with the decision in ARCH-002 not to adopt Infrastructure as Code.

### Option 3 — Render instead of Railway

Not adopted: equivalent for this project, and Railway worked from the start.

### Railway configuration as code

Rejected, as explained above: Config as Code is deprecated for new services, and its replacement adds a package, a CLI and a token.

### Cloudflare proxy in front of the API

Rejected to keep a single proxy hop (`TRUST_PROXY=1`) and to avoid a second layer that the MVP does not need.

## Related documents

- ARCH-002 — Application Stack
- ADR-002 — Authentication Strategy
- ADR-010 — AI Matching Approach
- ADR-011 — AI Assistant (Diango) Behaviour
- ADR-012 — Security Approach
- ADR-014 — Transactional Email Delivery
- ADR-017 — API Error Format
- TS-IAM-001 — User Registration
