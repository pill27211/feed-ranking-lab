# ── build stage: TS → dist ──────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /usr/src/app
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

# ── run stage: prod deps만 ──────────────────────────────────────────
FROM node:20-alpine
WORKDIR /usr/src/app
COPY package.json ./
RUN npm install --omit=dev
COPY --from=build /usr/src/app/dist ./dist
COPY public ./public
CMD ["node", "dist/main.js"]
