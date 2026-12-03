# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml).

FROM node:24-alpine AS deps
WORKDIR /repo
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
COPY services/worker/package.json services/worker/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspace @hrp/api --include-workspace-root

FROM deps AS build
COPY services/api services/api
WORKDIR /repo/services/api
# prisma.config.ts reads DATABASE_URL at generate time; a placeholder is enough (no connection is made).
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate \
 && npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache libc6-compat openssl
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/services/api/package.json ./package.json
COPY --from=build /repo/services/api/dist ./dist
COPY --from=build /repo/services/api/prisma ./prisma
COPY --from=build /repo/services/api/prisma.config.ts ./prisma.config.ts
USER node
EXPOSE 3000
# Apply committed migrations before serving traffic.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
