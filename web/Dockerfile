FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/package.json
COPY api/package.json api/package.json
COPY web/package.json web/package.json
RUN npm ci
COPY packages/core packages/core
COPY web web
RUN npm run build -w @albion/web

FROM nginxinc/nginx-unprivileged:1.27-alpine
USER root
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
