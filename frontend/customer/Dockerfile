# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS admin-build
WORKDIR /app/frontend/admin
COPY frontend/admin/package.json frontend/admin/package-lock.json ./
RUN npm ci
COPY frontend/admin ./
RUN npm run build

FROM node:22-bookworm-slim AS customer-build
WORKDIR /app/frontend/customer
COPY frontend/customer/package.json frontend/customer/package-lock.json ./
RUN npm ci
COPY frontend/customer ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app/frontend/customer
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=5173

COPY --from=customer-build /app/frontend/customer/package.json ./
COPY --from=customer-build /app/frontend/customer/node_modules ./node_modules
COPY --from=customer-build /app/frontend/customer/.next ./.next
COPY --from=customer-build /app/frontend/customer/public ./public
COPY --from=customer-build /app/frontend/customer/next.config.ts ./next.config.ts
COPY --from=customer-build /app/frontend/customer/server.mjs ./server.mjs
COPY --from=admin-build /app/frontend/admin/out /app/frontend/admin/out

EXPOSE 5173
CMD ["node", "server.mjs", "--prod", "--host", "0.0.0.0", "--port", "5173"]
