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
# optional: ffprobe, needed only to accept audio / video uploads (images, models and the figure job do not use it). Off by default
# (adds about 150 MB); the deploy workflow turns it on with the repository variable CORE_WITH_FFPROBE=true.
ARG WITH_FFPROBE=false
RUN if [ "$WITH_FFPROBE" = "true" ]; then apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*; fi
COPY --from=build /out ./
# the approved robe reference picture of the face-figure job (FACE-FIGURE.md); the path is not a secret, the file is a design asset
COPY design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp /app/assets/figure/robe-ref.webp
ENV FIGURE_ROBE_REF_PATH=/app/assets/figure/robe-ref.webp
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
