# apps/core (own service, own database). Build from the repo root:  docker build -f apps/core/Dockerfile .
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/core-types ./packages/core-types
COPY apps/core ./apps/core
# only core and its types are installed: the other workspace projects are not copied, so they are skipped by --filter
RUN pnpm install --frozen-lockfile --filter @obolo/core... --config.dedupe-peer-dependents=false \
 && pnpm --filter @obolo/core-types build \
 && pnpm --filter @obolo/core build \
 && pnpm --filter @obolo/core deploy --prod --legacy /out

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out ./
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
