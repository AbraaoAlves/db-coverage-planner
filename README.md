# Coverage Planner

**Live:** https://abraaoalves.me/db-coverage-planner/

[![Test and deploy](https://github.com/AbraaoAlves/db-coverage-planner/actions/workflows/pages.yml/badge.svg)](https://github.com/AbraaoAlves/db-coverage-planner/actions/workflows/pages.yml)

Where should a workload live across a set of data center metros, judged by how many people it reaches and the latency it can promise them? And where should its disaster-recovery (DR) site be, so that one regional event cannot take out both?

![The planner with the sample customer loaded: Dallas covers 9,086,915 people within 100 mi, Memphis is the recommended primary and Indianapolis the DR site.](docs/screenshot.png)

## What it does

- **Market reach.** Pick a radius (25–300 mi). The panel shows how many people live within it of the nearest selected metro, the share of the US population, and the round-trip time (RTT) that radius implies.
- **Site selection.** Tick metros one at a time, or select all 26 US metros at once. London is listed too, but the population data covers the US only.
- **Primary and DR placement.** Load a sample customer (12 offices with headcounts). The app recommends a primary metro and a DR metro and lists each office's RTT to both.
- **Offices on the map.** Click the map to add an office; click an office to remove it; hover an office to see its RTT to the primary and DR sites. The recommendation updates at once.

## Demo 

<p align="center">
  <video src="docs/coverage-planner-en.mp4" width="80%" controls>
  </video>
</p>


## Run it

Requires [Bun](https://bun.sh) 1.5 or later. Or open the repo in its [devcontainer](.devcontainer/devcontainer.json), which brings Bun, Node 24, Chromium and Docker.

```sh
bun install
bun run dev      # http://localhost:5173/
bunx playwright install chromium   # once, for the app and BDD tests
bun run check    # bun lint, typecheck, Vitest, fallow quality gate
bun run bdd      # Playwright + playwright-bdd scenarios in features/
bun run data     # rebuild public/data/ from the Census source (checksum-verified, deterministic)

# Backend parity spike (needs Docker)
# Not at the same time as `check`: a starting container changes the network, and Chromium drops its requests
bun run test:parity              # starts its own PostGIS container
docker compose up -d             # PostGIS on localhost:5433
bun server/coverage-api.ts       # http://localhost:3000/api/coverage?sites=dallas,chicago&radiusMi=100
```

## How it's tested

- **BDD first, then TDD.** Each feature starts as a failing Gherkin scenario, then red-green-refactor loops run until it passes. The [`features/`](features/) folder is the living documentation.
- **Scenarios drive the DOM only.** They click buttons and read text and attributes in a real Chromium. They never compare canvas pixels.
- **An oracle test for the numbers.** [`src/geo/coverage.test.ts`](src/geo/coverage.test.ts) runs the real data file and matches an independent Python computation exactly in 6 cases. For example, the 26 US metros at 100 mi reach 187,445,344 people (56.553%); Dallas alone at 100 mi reaches 9,086,915 (2.742%).
- **Whole-app tests without a map.** [`src/web/App.test.tsx`](src/web/App.test.tsx) renders the full `<App />` with Testing Library in a real Chromium with WebGL off, using the real worker and data file and no mocks.
- **Unit tests only for dense pure logic.** Placement has two: the DR site must respect the minimum separation, and the primary must follow the headcount weights.
- **A quality gate.** `bun lint` checks the code, and [fallow](https://www.npmjs.com/package/fallow) fails the build on dead code, unused dependencies and exports, duplication and complexity. It also enforces module boundaries: `src/geo` imports nothing from `src/web`, and `features/` imports nothing from `src/`. The build also fails if fallow's health score drops below 95. On a pull request, `fallow audit` checks only the changed files and fails on findings the change introduces. The job summary lists the files and exports that no test reaches.
- **Accessibility.** One scenario runs [axe](https://github.com/dequelabs/axe-core) on the control panel with the sample customer loaded. The map's own controls are out of its scope.
- **The scenarios stub what they do not check.** Locally and in CI, they use a blank map style, so they do not need the tile host, and skip drawing the tract dots, which no scenario reads. Runs against a deployed site (`BASE_URL`) use the real tiles and dots.
- **CI.** Pull requests must pass three parallel jobs: `check`, `bdd` (against the production build under the Pages subpath) and `parity` (the [PostGIS spike](#backend-parity-spike)). A push to `main` runs them again, deploys the build that `bdd` tested, then runs a `smoke` job: two scenarios against the live site. `smoke` reports; it does not roll back. A pull request also runs `mutation`, which reports only: fallow changes the code the PR touched and lists each change that no test catches.
- **Flake policy: no retries.** A failed scenario keeps a trace, and CI uploads it with the report. Read the trace, find the cause, fix it. The one flake so far: on software WebGL, a closed page's queued draws of 84,414 dots held up the next scenario in the same browser. With 4 workers and every scenario run three times, 24 of 30 passed in 225 s before the draws were skipped, and 30 of 30 in 77 s after.

## The data file: `tracts.bin`

[`public/data/tracts.bin`](public/data/tracts.bin) holds one point per 2020 Census tract: the tract's centre of population and its population. `bun run data` builds it from the Census text file ([`scripts/build-tracts.ts`](scripts/build-tracts.ts)): it downloads the file, checks its sha256, keeps the 50 states and DC, and writes the binary. [`public/data/manifest.json`](public/data/manifest.json) records the source URL, the checksum, the row count (84,414) and the total population (331,449,281).

### Format

All values are little-endian. A 16-byte header is followed by three columns, each holding one 4-byte value per tract. For n = 84,414 tracts:

| Bytes | Type | Content |
| --- | --- | --- |
| 0–3 | uint32 | Magic number `0x54435254`, the ASCII bytes "TRCT" |
| 4–7 | uint32 | Format version, `1` |
| 8–11 | uint32 | Row count n |
| 12–15 | — | Reserved; keeps the columns 4-byte aligned |
| 16 … 16 + 4n − 1 | float32 × n | Longitude of each tract, in degrees |
| 16 + 4n … 16 + 8n − 1 | float32 × n | Latitude of each tract, in degrees |
| 16 + 8n … 16 + 12n − 1 | uint32 × n | Population of each tract |

Row i is `lon[i]`, `lat[i]`, `pop[i]`. The file is exactly 16 + 12n bytes, here 1,012,984. Float32 keeps the coordinates to within about a metre, which does not change any covered population: the independent oracle got the same totals from float64 and from float32 coordinates.

The format is columnar because a column can be used in place as a typed array. [`decodeTracts`](src/geo/tracts.ts) checks the magic number, the version and the exact length, then returns three views over the same buffer, with no copying and no parsing:

```ts
import { decodeTracts } from './src/geo/tracts'

const { lon, lat, pop } = decodeTracts(await (await fetch(url)).arrayBuffer())
// lon, lat: Float32Array(84414); pop: Uint32Array(84414)
```

### How the app uses it

1. **Load once, in the worker.** The page sends the file's URL to [`coverage.worker.ts`](src/web/coverage.worker.ts), which fetches it and decodes it with `decodeTracts`. The decoded columns stay in the worker.
2. **Positions to the map, once.** The worker interleaves the two coordinate columns into `[lon, lat, lon, lat, …]` and transfers that buffer to the main thread, without copying it. deck.gl draws every tract from it as a grey dot.
3. **A pass per selection.** When the selected metros change, [`buildCoverage`](src/geo/coverage.ts) computes each tract's distance to its nearest selected metro (`nearestKm`). It then sorts those distances (`sortedKm`) and builds a running population total in that order (`cumPop`). The worker transfers all three arrays back.
4. **The slider costs nothing.** `populationWithin(coverage, radiusKm)` is a binary search over `sortedKm` that reads the answer from `cumPop`, an O(log n) step on the main thread with no worker round trip. On the map, `nearestKm` feeds deck.gl's `DataFilterExtension`, so the GPU shows the tracts within the radius. Moving the slider only changes the filter range.

The [backend parity spike](#backend-parity-spike) reads the same file with the same `decodeTracts` to seed PostGIS, so both sides start from identical data.

## Decisions and trade-offs

| Decision | Reason |
| --- | --- |
| Static site with a Web Worker, no server | Nothing to run or pay for. The worker decodes the data and does the O(tracts × sites) pass. Moving the radius slider is then an O(log n) binary search on the main thread, over sorted distances and their cumulative population. |
| Binary data, not JSON | `tracts.bin` is 1,012,984 B: a 16-byte header, then 84,414 rows of 12 B (Float32 longitude, Float32 latitude, Uint32 population), stored as columns ([format](#format)). The browser uses it as typed arrays with no parsing. Measured alternative: the same rows, decoded with `src/geo/tracts.ts` and passed to `JSON.stringify` as an array of `[lon,lat,pop]` rounded to the source's 6 decimals, take 2,361,977 B. With `gzip -9`, the binary is 698,274 B and the JSON 918,855 B. |
| Filtering on the GPU | deck.gl's `DataFilterExtension` gets each tract's distance to its nearest selected metro. Moving the slider changes one uniform; no JavaScript runs per point. |
| Metro centroids, not facility addresses | The tool reasons about markets, not buildings. So facility-level coverage is higher than shown, and the app says so next to the number. |
| Latency formula: `RTT_ms ≈ 2 × km × 1.5 / 200` | Two assumptions, not measurements: light in fibre travels about 200 km/ms (refractive index ≈ 1.47), and fibre routes run about 1.3–1.5 times the great-circle distance (1.5 is used). The result is about 1.5 ms per 100 km of straight line. It excludes equipment, queuing and the last mile. |
| Primary and DR rule | The primary is the metro with the lowest headcount-weighted mean RTT, out of all 27. The DR site is the best metro at least 250 mi from the primary. There is no single industry standard for that separation, so it is a parameter. For the fictional sample customer, the primary is Memphis (15.4 ms weighted mean) and the DR site is Indianapolis (384 mi away). |
| Without WebGL | The DOM controls and numbers still work, and the map area says it needs WebGL2. |

Deviations from the original plan:

- **The deck.gl overlay sits on top of the map instead of being interleaved with it.** Interleaved mode redrew 170k points on every basemap frame. On software WebGL, which CI uses, that stalled input for 6–12 s.
- **maplibre-gl is pinned to ^5.24.** deck.gl 9.4's `@deck.gl/mapbox` reads `transform._nearZ`, which maplibre 6 removed. Vite also does not bundle maplibre 6's worker URL.
- **Map clicks are hit-tested on the CPU, within 8 px.** GPU picking logged ReadPixels stall warnings.

## Measured numbers

- **Coverage build time.** `buildCoverage` for the 26 US metros, in the worker: median ≈218 ms (range 213–246 ms, n=30). That is about 2.2 M haversine calls. Measured with `performance.now()` around `buildCoverage` only, in headless Chromium (Playwright 1.66) on a Linux dev machine, against the production build. A possible ~3× speed-up (compare the haversine term and take `asin` once per tract) is protected by the oracle test.
- **Bundle size** (`vite build`, then `gzip -9`): main JS (app, React and deck.gl) 307.3 kB; maplibre-gl, loaded lazily, 269.6 kB; luma.gl WebGL chunk 6.5 kB; worker 1.8 kB; CSS 10.5 kB. The data file is 1.0 MB uncompressed.
- **Reproducible data.** Two `bun run data` runs gave identical sha256 hashes. The build also verifies the checksum of the Census source file.

## Backend parity spike

This spike checks whether a backend can serve the same coverage numbers. The web app still runs on the worker. [`server/coverage-api.ts`](server/coverage-api.ts) is a Fastify route over PostGIS 3.5 (`postgis/postgis:17-3.5`), written in plain SQL with `postgres`. `GET /api/coverage?sites=…&radiusMi=…` returns `{ population, share }`. On startup it loads the tracts from `tracts.bin`, decoded with `src/geo/tracts.ts`, in a single `unnest` insert, then builds a GiST index on `geog`.

- **Parity.** [`server/coverage-api.parity.test.ts`](server/coverage-api.parity.test.ts) starts a real PostGIS with testcontainers and calls the route through Fastify `inject`. For the 26 US metros and for Dallas alone, both at 100 mi, the API returns the same population as `src/geo`: 187,445,344 and 9,086,915. That is well inside the 0.01 percentage-point tolerance. `ST_DWithin(…, false)` measures on a sphere, as the haversine does. When the radius is passed in miles instead of metres, both cases fail. An unknown metro returns 400 and is named in the message.
- **Sphere vs spheroid.** Rerunning the query with `use_spheroid = true` gives 187,407,976 for the 26 US metros, which is 37,368 fewer people (56.5533% → 56.5420%, −0.0113 pp). For Dallas the count does not change.
- **The index needs a join.** The query written as `WHERE EXISTS (… ST_DWithin …)` is planned as a nested-loop semi join over a sequential scan of all 84,414 tracts. Its median time for the 26 US metros was 1,051 ms (range 1,027–1,374 ms, n=7). Joining sites to tracts and then summing the matching ids lets the planner probe the index once per metro: `Bitmap Index Scan on tracts_geog (actual time=0.362..0.362 rows=3488 loops=26)`, `Index Cond: (geog && _st_expand(s.geog, '160934.4'::double precision))`. That form took a median of 177 ms (range 119–199 ms, n=7). Times are from `EXPLAIN ANALYZE` on the same Linux dev machine, in Docker. The browser's worker takes about 218 ms, but it computes the distances for every radius at once.
- **No ORM.** Prisma has no type for PostGIS geography, so every query here would end up in `$queryRaw` anyway.

## What is estimated

- Latency: a formula from straight-line distance, not a measurement.
- Locations: metro centroids, not facility addresses.
- Demand: office headcount is the only weight.
- Population: 2020 Census tract centres of population, 84,414 tracts, 331,449,281 people, 50 states and DC. Each tract counts as a single point.

## Next steps

- Facility-level addresses instead of metro centroids.
- Real latency from network telemetry instead of the formula.
- Grow the backend parity spike into a backend-for-frontend inside a customer portal, serving the same data contract.
- Hazard-aware DR placement, using the FEMA National Risk Index.

---

Data: U.S. Census Bureau, 2020 centers of population by tract ([`CenPop2020_Mean_TR.txt`](https://www2.census.gov/geo/docs/reference/cenpop2020/tract/CenPop2020_Mean_TR.txt)). Basemap © OpenFreeMap, OpenMapTiles, OpenStreetMap contributors. Unofficial prototype.
