FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM deps AS build
COPY . .
ARG VITE_API_BASE_URL=
ARG VITE_VAPID_PUBLIC_KEY=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_VAPID_PUBLIC_KEY=$VITE_VAPID_PUBLIC_KEY
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
# server/ imports shared pure modules from src/ (account-policy, transaction-notices,
# notification-policy); they have no browser or build-step dependencies.
COPY server ./server
COPY src ./src
COPY database ./database
# Migration runner plus the one-time account provisioning/reset tools. They are
# only ever executed manually through `docker exec`, never at container start.
COPY scripts/migrate-db.mjs ./scripts/migrate-db.mjs
COPY scripts/create-accounts.mjs ./scripts/create-accounts.mjs
COPY scripts/reset-password.mjs ./scripts/reset-password.mjs
COPY scripts/link-recovery-emails.mjs ./scripts/link-recovery-emails.mjs
COPY scripts/replace-accounts.mjs ./scripts/replace-accounts.mjs
# The API process runs as the non-root `node` user but must own its working
# directory so `docker exec` tooling can write the 0600 credential file into
# /app/.local-data (Git-ignored, never part of the image).
RUN mkdir -p /app/.local-data && chown -R node:node /app/.local-data /app/scripts
USER node
EXPOSE 8787
CMD ["node", "server/index.js"]

FROM nginx:1.30.8-alpine AS web
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
