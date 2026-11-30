# Imagem da API. O contexto de build é a raiz do monorepo,
# porque o serviço depende de packages/core.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/package.json
COPY api/package.json api/package.json
COPY web/package.json web/package.json
RUN npm ci
COPY packages/core packages/core
COPY api api
RUN npm run build -w @albion/core && npm run build -w @albion/api
RUN npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
USER node
EXPOSE 8080
CMD ["node", "api/dist/index.js"]
