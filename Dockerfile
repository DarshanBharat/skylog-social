# --- Build Stage ---
FROM node:26-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --legacy-peer-deps; else npm install --legacy-peer-deps; fi
COPY . .
ARG PUBLIC_UMAMI_SCRIPT_URL=
ENV PUBLIC_UMAMI_SCRIPT_URL=${PUBLIC_UMAMI_SCRIPT_URL}
RUN npm run build

# --- Production Stage ---
FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --legacy-peer-deps; else npm install --omit=dev --legacy-peer-deps; fi

# Copy build artifacts and runtime scripts
COPY --from=builder /app/build ./build
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/db ./db

EXPOSE 3000
ENV PORT=3000
ENV HOST=0.0.0.0

# Run migrations once in the primary process, then start the clustered Node server.
CMD ["node", "scripts/production-entry.mjs"]
