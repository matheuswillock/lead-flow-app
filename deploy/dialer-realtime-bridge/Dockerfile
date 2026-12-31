FROM oven/bun:1 AS builder

WORKDIR /app

COPY package.json ./
RUN bun install

COPY tsconfig.json ./
COPY src ./src

RUN bun run build
RUN bun install --production

FROM node:22-slim

WORKDIR /app

COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

EXPOSE 3340
CMD ["node", "dist/index.js"]
