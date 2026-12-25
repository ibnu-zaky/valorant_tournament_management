FROM oven/bun:1.4.4 AS bun
FROM node:20-slim

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app/apps/api

COPY apps/api/package.json apps/api/bun.lock ./
COPY packages/shared /app/packages/shared
COPY apps/api/prisma ./prisma/

RUN bun install --frozen-lockfile
RUN bun run prisma:generate

COPY apps/api/ ./

RUN bun run build

EXPOSE 4000

CMD ["sh", "-c", "bunx prisma migrate deploy && bun run start"]