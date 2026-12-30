FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vite.config.js ./
COPY tools/compile.mjs tools/
COPY movements movements
COPY resources resources
COPY web web
RUN npm run build && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.html' -o -name '*.bin' \) -exec gzip -9 -k {} +

FROM nginxinc/nginx-unprivileged:1.29-alpine-slim
ARG VERSION=dev
LABEL org.opencontainers.image.title="Movemend" org.opencontainers.image.version="$VERSION" org.opencontainers.image.licenses="MIT" org.opencontainers.image.source="https://github.com/au12/movemend"
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /srv
EXPOSE 2824
HEALTHCHECK --interval=60s --timeout=3s --start-period=3s CMD wget -qO- http://127.0.0.1:2824/healthz || exit 1
CMD ["nginx", "-g", "daemon off;"]
