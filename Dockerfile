# syntax=docker/dockerfile:1
# BuildKit selects the target platform; official Node images support linux/arm64.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY simHRD-migrasi-casaos-mariadb/package*.json ./
RUN npm ci
COPY simHRD-migrasi-casaos-mariadb/ ./
RUN npm run fetch:sface-model && npm run verify:sface-model
RUN npm run lint && npm run build && npm run build:server
# Prune development-only packages in the build stage. Reuse this exact,
# verified dependency tree in runtime instead of running a second npm ci.
RUN npm prune --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/public ./public
COPY --from=build /app/api ./api
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/database ./database
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.cjs"]
