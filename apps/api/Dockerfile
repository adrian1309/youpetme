# Production image of the API (SCRUM-57). Build from the repository root, which is the context:
#   docker build -f apps/api/Dockerfile .
# No .env goes into the image (.dockerignore): the platform injects the variables at runtime.

# Node 24 as pinned in .nvmrc. Debian slim rather than Alpine: argon2 and the Prisma engines
# ship glibc binaries, and Prisma expects OpenSSL on Linux.
FROM node:24-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

# pnpm at the version pinned by `packageManager` in package.json.
FROM base AS pnpm
RUN corepack enable
COPY . .

# Compiles the API: builds @youpetme/contracts first and generates the Prisma client.
FROM pnpm AS build
RUN pnpm install --frozen-lockfile
RUN pnpm exec turbo run build --filter=@youpetme/api

# Only the API's production dependencies (the Prisma CLI included), in a stage of their own so
# that no development package reaches the final image.
FROM pnpm AS prod-deps
RUN CI=true pnpm install --frozen-lockfile --prod --filter @youpetme/api...

FROM base AS runtime
ENV NODE_ENV=production
# Same paths as in the other stages: pnpm's node_modules are symlinks inside the workspace.
COPY --from=prod-deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=node:node /repo/packages/contracts/package.json ./packages/contracts/
COPY --from=build --chown=node:node /repo/packages/contracts/dist ./packages/contracts/dist
COPY --from=build --chown=node:node /repo/apps/api/package.json /repo/apps/api/prisma.config.ts ./apps/api/
COPY --from=build --chown=node:node /repo/apps/api/prisma ./apps/api/prisma
COPY --from=build --chown=node:node /repo/apps/api/dist ./apps/api/dist
WORKDIR /repo/apps/api
USER node
EXPOSE 3000
# Applies pending migrations, then starts the API (start:prod in apps/api/package.json).
CMD ["npm", "run", "start:prod"]
