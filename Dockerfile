# Bun installs the dependencies; the images run on Node.
# oven/bun:1.4.5, pinned by its multi-platform index digest (linux/amd64 and linux/arm64)
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS bun

# BASE
FROM node:18-slim AS base
LABEL org.opencontainers.image.source=https://github.com/ricsam/enschedule
LABEL org.opencontainers.image.licenses=MIT
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update && \
    apt-get install -y jq moreutils && \
    rm -rf /var/lib/apt/lists/*

RUN npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retry-maxtimeout 120000

# The stages that install and build bring Bun; the worker and dashboard images don't
FROM base AS bun-base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx

# INSTALL BASE
FROM bun-base AS install-base
COPY . .
RUN ./release-package.sh
# The repository's own turbo (2.0.14) can't prune a bun.lock; 2.11.15 can, with frozen installs of the result
RUN bunx turbo@2.11.15 prune \
  --scope="@enschedule/worker" \
  --scope="@enschedule/worker-cli" \
  --scope="@enschedule/dashboard" \
  --scope="@enschedule-fns/log" \
  --scope="@enschedule-fns/fetch" \
  --docker

RUN rm -rf /app/out/**/node_modules

FROM bun-base AS prod-deps
COPY --from=install-base /app/out/json/ .
COPY --from=install-base /app/out/bun.lock /app/bunfig.toml ./
RUN bun install --production --frozen-lockfile

FROM bun-base AS build
COPY --from=install-base /app/out/json/ .
COPY --from=install-base /app/out/bun.lock /app/bunfig.toml ./
RUN NODE_ENV="development" bun install --frozen-lockfile
COPY --from=install-base /app/out/full/ .
RUN bunx turbo build

# Worker image
FROM base AS worker
LABEL org.opencontainers.image.description="Worker"
COPY --from=install-base /app/out/full/ .
COPY --from=install-base /app/random-token.sh ./

# Install pg-driver
RUN rm -rf /app/packages/pg-driver/node_modules
COPY --from=prod-deps /app/packages/pg-driver/node_modules/ /app/packages/pg-driver/node_modules
COPY --from=build /app/packages/pg-driver/dist /app/packages/pg-driver/dist
# Install types
RUN rm -rf /app/packages/types/node_modules
COPY --from=prod-deps /app/packages/types/node_modules/ /app/packages/types/node_modules
COPY --from=build /app/packages/types/dist /app/packages/types/dist
# Install worker
RUN rm -rf /app/packages/worker/node_modules
COPY --from=prod-deps /app/packages/worker/node_modules/ /app/packages/worker/node_modules
COPY --from=build /app/packages/worker/dist /app/packages/worker/dist
# Install worker-cli
RUN rm -rf /app/packages/worker-cli/node_modules
COPY --from=prod-deps /app/packages/worker-cli/node_modules/ /app/packages/worker-cli/node_modules
COPY --from=build /app/packages/worker-cli/dist /app/packages/worker-cli/dist

# Install functions
## fetch-fn
RUN rm -rf /app/functions/fetch/node_modules
COPY --from=prod-deps /app/functions/fetch/node_modules/ /app/functions/fetch/node_modules
## log-fn
RUN rm -rf /app/functions/log/node_modules
COPY --from=prod-deps /app/functions/log/node_modules/ /app/functions/log/node_modules

# Root node_modules
COPY --from=prod-deps /app/node_modules/ /app/node_modules

# Create the folder where the user can mount job definitions
RUN mkdir /app/packages/worker/definitions

WORKDIR /app/packages/worker

RUN cp -r /app/functions/* ./node_modules/@enschedule/

RUN cd /app/packages/worker-cli && \
    npm link

RUN mkdir -p /enschedule-functions

WORKDIR /enschedule-functions

RUN ln -s /app/packages/worker/node_modules /enschedule-functions/node_modules

RUN echo '#!/bin/bash' > docker-entry.sh && \
    echo 'ENSCHEDULE_API_HOSTNAME=0.0.0.0 \\' >> docker-entry.sh && \
    echo 'ENSCHEDULE_ACCESS_TOKEN_SECRET=${ENSCHEDULE_ACCESS_TOKEN_SECRET:-$(/app/random-token.sh ENSCHEDULE_ACCESS_TOKEN_SECRET)} \\' >> docker-entry.sh && \
    echo 'ENSCHEDULE_REFRESH_TOKEN_SECRET=${ENSCHEDULE_REFRESH_TOKEN_SECRET:-$(/app/random-token.sh ENSCHEDULE_REFRESH_TOKEN_SECRET)} \\' >> docker-entry.sh && \
    echo 'enschedule-worker start "$@"' >> docker-entry.sh && \
    chmod +x docker-entry.sh

ENTRYPOINT ["sh", "docker-entry.sh"]
CMD []

# Dashboard image
FROM base AS dashboard
LABEL org.opencontainers.image.description="Dashboard"
COPY --from=install-base /app/out/full/ .
COPY --from=install-base /app/random-token.sh ./

# Install worker-api
RUN rm -rf /app/packages/worker-api/node_modules
COPY --from=prod-deps /app/packages/worker-api/node_modules/ /app/packages/worker-api/node_modules
COPY --from=build /app/packages/worker-api/dist /app/packages/worker-api/dist
# Install types
RUN rm -rf /app/packages/types/node_modules
COPY --from=prod-deps /app/packages/types/node_modules/ /app/packages/types/node_modules
COPY --from=build /app/packages/types/dist /app/packages/types/dist
# Install dashboard
RUN rm -rf /app/apps/dashboard/node_modules
COPY --from=prod-deps /app/apps/dashboard/node_modules/ /app/apps/dashboard/node_modules
COPY --from=build /app/apps/dashboard/build /app/apps/dashboard/build
COPY --from=build /app/apps/dashboard/public/build /app/apps/dashboard/public/build

# Install functions
## fetch-fn
RUN rm -rf /app/functions/fetch/node_modules
COPY --from=prod-deps /app/functions/fetch/node_modules/ /app/functions/fetch/node_modules
## log-fn
RUN rm -rf /app/functions/log/node_modules
COPY --from=prod-deps /app/functions/log/node_modules/ /app/functions/log/node_modules

# Root node_modules
COPY --from=prod-deps /app/node_modules/ /app/node_modules

WORKDIR /app/apps/dashboard

RUN cp -r /app/functions/* ./node_modules/@enschedule/

RUN echo "HOST=0.0.0.0 npm run docker:start" > docker-entry.sh && \
    chmod +x docker-entry.sh

# Without MONO_REPO_BUILD, the server bundle inlines the @enschedule/* packages and so requires their
# dependencies (debug, express, pg, sequelize, umzug, ...), which the dashboard doesn't declare. pnpm's
# .bin/remix-serve shim found them through NODE_PATH: remix-serve's own dependencies, then pnpm's hoisted
# node_modules. Bun links .bin/remix-serve straight to its script, so the entry sets the same lookup with
# Bun's directories (the same versions resolve as in the pnpm-built image).
RUN echo '#!/bin/bash' > docker-entry.sh && \
    echo 'HOST=0.0.0.0 \\' >> docker-entry.sh && \
    echo 'NODE_PATH="$(cd -P /app/apps/dashboard/node_modules/@remix-run/serve/../.. && pwd -P):/app/node_modules/.bun/node_modules${NODE_PATH:+:$NODE_PATH}" \\' >> docker-entry.sh && \
    echo 'ENSCHEDULE_ACCESS_TOKEN_SECRET=${ENSCHEDULE_ACCESS_TOKEN_SECRET:-$(/app/random-token.sh ENSCHEDULE_ACCESS_TOKEN_SECRET)} \\' >> docker-entry.sh && \
    echo 'ENSCHEDULE_REFRESH_TOKEN_SECRET=${ENSCHEDULE_REFRESH_TOKEN_SECRET:-$(/app/random-token.sh ENSCHEDULE_REFRESH_TOKEN_SECRET)} \\' >> docker-entry.sh && \
    echo 'ENSCHEDULE_COOKIE_SESSION_SECRET=${ENSCHEDULE_COOKIE_SESSION_SECRET:-$(/app/random-token.sh ENSCHEDULE_COOKIE_SESSION_SECRET)} \\' >> docker-entry.sh && \
    echo 'npm run docker:start' >> docker-entry.sh && \
    chmod +x docker-entry.sh

CMD ["sh", "docker-entry.sh"]
