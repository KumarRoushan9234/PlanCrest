# One image: the API, with the built web app served from the same address.
FROM node:22-alpine AS web
WORKDIR /web
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production DATA_DIR=/data
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/ ./
COPY --from=web /web/dist ./public
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- http://127.0.0.1:${PORT:-8000}/api/health || exit 1
CMD ["node", "--max-old-space-size=160", "--max-semi-space-size=2", "server.js"]
