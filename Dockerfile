# Multi-stage Dockerfile for Google Cloud Run
FROM node:22-slim AS builder

WORKDIR /app

# Install dependencies cleanly using lockfile
COPY package.json package-lock.json ./
RUN npm ci

# Copy source and build production SPA bundle
COPY . .
RUN npm run build

# Minimal production image (zero runtime npm dependencies required)
FROM node:22-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.mjs ./server.mjs
COPY --from=builder /app/socialStore.mjs ./socialStore.mjs
COPY --from=builder /app/package.json ./package.json

EXPOSE 8080

CMD ["node", "server.mjs"]
