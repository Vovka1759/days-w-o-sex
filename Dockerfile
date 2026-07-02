FROM node:20-alpine

# musl/alpine ships without zoneinfo data, so the TZ env var and node-cron's
# timezone option would otherwise silently no-op.
RUN apk add --no-cache tzdata

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY index.js ./

CMD ["npm", "start"]