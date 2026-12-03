# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml).

FROM node:24-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
COPY services/worker/package.json services/worker/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspace @hrp/worker --include-workspace-root

FROM deps AS build
COPY services/worker services/worker
WORKDIR /repo/services/worker
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/services/worker/package.json ./package.json
COPY --from=build /repo/services/worker/dist ./dist
USER node
CMD ["node", "dist/main.js"]
