#syntax=docker/dockerfile:1

# Two-stage Cloud Run image:
# 1. Compile the pre-built Nitro `bun` output (including its external packages)
#    into one standalone executable with pre-compiled JSC bytecode (`--compile
#    --bytecode`). Eliminates ~1,300 `node_modules` file opens on Cloud Run's
#    gVisor filesystem and skips JS parsing at cold start, while keeping dynamic
#    imports (Firebase, Sentry, GraphQL, routes) unevaluated until first use.
# 2. Ship only the executable on a minimal Debian distroless base (glibc,
#    libstdc++, CA certificates, nonroot user).
# The deploy workflow passes .bun-version: production runs the Bun that CI tests with.
ARG BUN_VERSION=1.5.0
FROM oven/bun:${BUN_VERSION}-slim AS compile

WORKDIR /build
COPY .output/server ./

# `--sourcemap=external` embeds a compressed map inside the executable so runtime
# stack traces still point at `index.mjs:line:col` (and lazy chunks), matching the
# debug IDs and source maps `sentry-cli` uploaded before this image build.
RUN bun build index.mjs \
    --compile \
    --bytecode \
    --minify --keep-names \
    --sourcemap=external \
    --outfile /app/server

FROM gcr.io/distroless/cc-debian12:nonroot

WORKDIR /app
# Bun.serve() closes a request silent for 10 s by default, and Nitro's bun entry
# reads its idleTimeout from NITRO_BUN_IDLE_TIMEOUT (Bun caps it at 255 s). The
# scheduled jobs (award and chart watches, discoveries, syncs) and a grounded
# scan run quiet for longer, so the server waits as long as Cloud Run does
# (`timeout` in infra/function.tf) and Cloud Scheduler (`attempt_deadline`).
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    NITRO_BUN_IDLE_TIMEOUT=180

COPY --from=compile /app/server /app/server

EXPOSE 8080
CMD ["/app/server"]
