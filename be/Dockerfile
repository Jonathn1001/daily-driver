# syntax=docker/dockerfile:1

# Debian slim rather than Alpine: bcrypt ships prebuilt binaries for glibc, so
# no compiler toolchain is needed in either stage.
FROM node:22-slim AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

# Prune to production dependencies for the runtime stage.
RUN npm ci --omit=dev

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
# Pug templates are read from disk at send time, not bundled.
COPY src/templates ./src/templates

# `node` exists in the base image; run unprivileged.
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
