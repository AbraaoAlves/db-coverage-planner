# Coverage Planner

**Live:** https://abraaoalves.github.io/db-coverage-planner/

A static web app that answers one question: *where in a data center footprint should a workload live, and where should its disaster-recovery site be?* It maps 27 data center metros (26 in the US plus London) over the 2020 U.S. Census tract centroids, and shows how many people live within a chosen radius of the selected metros, with an estimated round-trip latency.

Everything runs in the browser: a Web Worker decodes a 1 MB binary of 84,414 tract centroids and computes the distance from each tract to its nearest selected metro. No server, no API keys.

## Run it

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev      # http://localhost:5173/
bun run check    # typecheck, Vitest, fallow quality gate
bun run bdd      # Playwright + playwright-bdd scenarios in features/
bun run data     # rebuild public/data/ from the Census source (checksum-verified, deterministic)
```

Unofficial prototype. Data: U.S. Census Bureau 2020 centers of population; data center metros at metro level.
