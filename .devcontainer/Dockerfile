# The tag must match the installed @playwright/test version: each release drives its own Chromium build.
FROM mcr.microsoft.com/playwright:v1.66.0-noble

# CI runs the tools on Node 24; the Playwright image brings a newer major. /usr/local/bin comes first in PATH.
COPY --from=node:24-bookworm-slim /usr/local/bin/node /usr/local/bin/node

COPY --from=oven/bun:1.5.0 /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
