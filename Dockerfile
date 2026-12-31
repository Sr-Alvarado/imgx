FROM node:26-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.20.0
COPY package.json pnpm-lock.yaml pnpm.json ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsup.config.ts ./
COPY src src
RUN pnpm build && pnpm prune --prod

FROM node:26-slim
RUN apt-get update && apt-get install --yes --no-install-recommends poppler-utils && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json TEMPLATE_GUIDE.md ./
COPY fonts fonts
COPY templates templates
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
