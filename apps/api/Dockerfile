FROM node:20-slim

WORKDIR /app/apps/api

COPY apps/api/package.json apps/api/package-lock.json ./
COPY packages/shared /app/packages/shared
COPY apps/api/prisma ./prisma/

RUN npm ci --no-audit --no-fund

COPY apps/api/ ./

RUN npm run build

EXPOSE 4000

CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && npm run start"]