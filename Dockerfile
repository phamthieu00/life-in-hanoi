# syntax=docker/dockerfile:1

# ---- build: type-check and bundle the static site ----
FROM node:24-alpine AS build
WORKDIR /app

# pnpm comes from Corepack at the exact version in package.json ("packageManager").
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# ---- runtime: unprivileged nginx (uid 101, port 8080) serving dist/ ----
FROM nginxinc/nginx-unprivileged:1.30-alpine

COPY deploy/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Numeric so Kubernetes can verify runAsNonRoot without resolving a user name.
USER 101
EXPOSE 8080
