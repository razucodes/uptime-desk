FROM node:26-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# Node runs the TypeScript directly, so the server needs no build step.
COPY src/server ./src/server
COPY --from=web /app/dist ./dist
USER node
EXPOSE 3200
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3200/healthz || exit 1
CMD ["node", "src/server/index.ts"]
