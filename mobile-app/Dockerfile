FROM oven/bun:latest AS bun
FROM node:24-bookworm-slim
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG EXPO_PUBLIC_API_URL
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL
RUN --mount=type=cache,target=/tmp/metro-cache bun x expo export --platform web --max-workers 2
ENV NODE_ENV=production CI=1
USER node
EXPOSE 3000
CMD ["bun", "node_modules/expo/bin/cli", "serve", "--port", "3000"]
