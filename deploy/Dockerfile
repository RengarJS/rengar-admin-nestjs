FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g pnpm@12.25.1 && pnpm install --prod --frozen-lockfile --ignore-scripts

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY dist/ ./dist/
USER node
ENV NODE_ENV=production env=prod API_HOST=0.0.0.0 API_PORT=8000
EXPOSE 8000
CMD ["node", "dist/main.js"]
