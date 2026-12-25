FROM oven/bun:1.4.4 AS bun
FROM node:20-slim

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app/apps/web

COPY apps/web/package.json apps/web/bun.lock ./
COPY packages/shared /app/packages/shared
RUN bun install --frozen-lockfile

COPY apps/web/ ./

RUN bun run build

EXPOSE 3000

CMD ["bun", "run", "start"]