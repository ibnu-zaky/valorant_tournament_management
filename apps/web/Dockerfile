FROM node:20-alpine

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

WORKDIR /app/apps/web

COPY apps/web/package*.json ./
COPY packages/shared /app/packages/shared
RUN npm ci

COPY apps/web/ ./

RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]