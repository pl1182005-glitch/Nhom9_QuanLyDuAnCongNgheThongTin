# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app/backend-node

COPY backend-node/package.json backend-node/package-lock.json ./
RUN npm ci --omit=optional || npm ci --ignore-scripts

COPY backend-node/tsconfig.json ./
COPY backend-node/src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app/backend-node
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080

COPY backend-node/package.json backend-node/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=build /app/backend-node/dist ./dist

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ARG SERVICE_NAME=gateway
ENV SERVICE_NAME=${SERVICE_NAME}
CMD ["sh", "-c", "node dist/services/${SERVICE_NAME}/main.js"]
