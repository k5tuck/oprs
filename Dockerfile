# OPRS API Dockerfile
# Using AWS ECR Public Gallery to avoid Docker Hub rate limits
FROM public.ecr.aws/docker/library/node:22-alpine AS base

# Install pnpm
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

# Dependencies layer
FROM base AS deps
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/types/package.json ./packages/types/
COPY packages/ai-core/package.json ./packages/ai-core/
COPY packages/database/package.json ./packages/database/
COPY packages/ui/package.json ./packages/ui/

RUN pnpm install --frozen-lockfile || pnpm install

# Build layer
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/types/node_modules ./packages/types/node_modules
COPY --from=deps /app/packages/ai-core/node_modules ./packages/ai-core/node_modules
COPY --from=deps /app/packages/database/node_modules ./packages/database/node_modules
COPY . .

RUN pnpm run build --filter=@oprs/api...

# Production layer - run with tsx for ESM compatibility
FROM base AS runner
WORKDIR /app

COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/api/ ./apps/api/
COPY packages/ ./packages/

# Install all dependencies (including dev dependencies for tsx)
RUN pnpm install --frozen-lockfile || pnpm install

ENV NODE_ENV=production

WORKDIR /app/apps/api

EXPOSE 8080
ENV PORT=8080

CMD ["pnpm", "start"]
