# syntax=docker/dockerfile:1
# Dashboard (React 19 + Vite 8) — build estático servido por Nginx.
# E16: Node e nginx por digest multiarch; smoke HTTP obrigatório ao atualizar os pins.
# IMPORTANTE: VITE_API_URL é BUILD-TIME (embutida no bundle). No Dokploy, passe-a como
# "Build Time Argument". Mudar em runtime NÃO tem efeito.
#
# Dokploy:  Dockerfile Path = apps/dashboard/Dockerfile  |  Context = . (raiz do monorepo)

# ============================ Stage 1: build =================================
FROM node:26.13.1-bookworm-slim@sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9 AS build
WORKDIR /app
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
# Defensivo: se algum dia o gateway entrar neste build, não baixar o Chrome do puppeteer.
ENV PUPPETEER_SKIP_DOWNLOAD=true

# Só os manifests da raiz, do dashboard e dos contracts entram: o `npm ci` NÃO instala o gateway
# (nem whatsapp-web.js/Baileys). Por isso patches/ fica DE FORA (P-055): o postinstall da raiz
# roda `patch-package --error-on-fail`, e patches de pacotes ausentes fariam o build falhar.
# Sem a pasta: "No patch files found" e segue; o dashboard não executa nenhuma das engines.
COPY package.json package-lock.json ./
COPY apps/dashboard/package.json apps/dashboard/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --strict-allow-scripts

COPY . .
RUN npm run dashboard:build

# ============================ Stage 2: Nginx ================================
FROM nginx:1.30.8-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3 AS production
COPY apps/dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html
EXPOSE 80
# 127.0.0.1 (não "localhost"): no container localhost resolve p/ ::1 (IPv6) e o wget do BusyBox
# não faz fallback p/ IPv4 — daria unhealthy mesmo com o nginx no ar.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1
