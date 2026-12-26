# Downpour

**Where does the water go when you protect the lower road?** Raise a barrier in a moving storm and compare the streets on both sides.

[Start the storm](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en) · [Street view at 60 s](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert&view=street) · [See what changed](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert&view=change) · [한국어](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=ko)

[![The raised flood barrier divides a rain-soaked street. The gauge shows 25 cm of water on the low road at 60 seconds.](docs/images/downpour.jpg)](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert&view=street)

1. Open **Street view at 60 s** and press **Show baseline**. The gate and pump together lower the mean depth on the low road from **106.4 to 24.8 cm** in this run.
2. Return to **Show my run** and open **Map → Change**. The upstream gauge is **88.1 cm higher** and the eastern street is **28.0 cm higher**. Tap a gauge to send the pump there.
3. Drag the timeline back, try a different intervention and open **Water balance**. Export one-second records or open a link that replays your inputs.

[Solver, checks and assumptions](docs/downpour.md) · [Run locally](#quick-start) · [Sadang inlet comparison](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en) · [Address studio](https://vincentchoi33.github.io/address-to-digital-twin-mvp/studio.html?lang=en)

A shallow-water model evolves depth and horizontal momentum on a 1 m grid. Both runs use the same initial flow, storm and upstream inflow. The district is fictional and uncalibrated. Use it for numerical experiments only. No account, API key or model server is needed. Without WebGL 2 the interactive map runs the same equations.

## Sadang inlet comparison

[Open the block](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en) · [See the difference](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en&layout=change) · [한국어](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=ko) · [Full address studio](https://vincentchoi33.github.io/address-to-digital-twin-mvp/studio.html?lang=en)

**Can adding four drains reduce the amount of water on the block while the
deepest spot stays almost the same?** Try the same rain on two inlet layouts.
The default example opens at minute 30, just as the rain stops.

[![An interactive Sadang block with simulated depth contours, the address highlighted in orange and a chart comparing four and eight inlets.](docs/images/block-replay.jpg)](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en)

1. Press **Play** to watch 30 minutes of rain and 30 minutes of drainage.
   Drag the timeline or select a point in the chart to compare identical minutes.
2. Switch between **4 inlets**, **8 inlets** and **Difference**. In
   Difference, teal shows how much shallower the water is at each cell.
3. Choose **Place an inlet** and select open ground. Try a low spot and
   then a high spot. Use **Undo** or **Reset** to return to the original pair.
4. Open **Export** for both time series, the experiment settings, the
   original geometry, the source manifest or the address QA report.

### What changed at minute 30?

| At 140 mm/h | Four inlets | Eight inlets |
| --- | ---: | ---: |
| Rain received on the exposed ground | 586.4 m³ | 586.4 m³ |
| Water remaining | 560.5 m³ | 529.8 m³ |
| Water drained | 25.9 m³ | 56.6 m³ |
| Ground with at least 5 cm of water | 5,039 m² | 4,886 m² |
| Maximum depth, rounded | 25.2 cm | 25.2 cm |

[![Teal contours show where the four extra inlets changed surface depth at minute 30.](docs/images/block-difference.jpg)](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en&layout=change)

The largest **local** drop was 19.4 cm. Subtracting the two maximum depths
would miss it. The [calculation](src/block/runoff.ts) compares the two
layouts at each cell before finding the largest change.

### Evidence and assumptions

I built a [paired simulation](docs/block-model.md), an
[orthographic 3D view](src/block/model.ts) and a
[2D plan view](src/block/display.ts) over the same numerical frames.
The browser uses a worker to compute both layouts locally. No server, key
or discrete GPU is required. Plan view retains the full experiment if WebGL 2
is unavailable.

The included Sadang example uses saved VWorld building outlines. Terrain,
inlets, facade details and drainage behaviour in this experiment are
illustrative. Other address inputs produce procedural geometry locally.
The simulation has no measured street elevations, pipe network or calibration.
It cannot predict flood risk or guide emergency decisions.

## Full address studio

[Open the original studio](https://vincentchoi33.github.io/address-to-digital-twin-mvp/studio.html?lang=en) · [한국어](https://vincentchoi33.github.io/address-to-digital-twin-mvp/studio.html?lang=ko)

The studio retains the separate WebGL water solver, terrain and imagery
sources, address analysis, QA and OpenUSD exports. Its **Cloudburst**
control and **Drainage tunnel** preset use accelerated rainfall. Its
measurements are separate from the paired block model above.

With WebGL unavailable, the studio still supports address analysis and
downloads. The archived June 2026 NVIDIA evidence applies only to the
original Sadang sample. Live GPU streaming requires a separate backend.

Type a Korean address and generate a provenance-aware 3D preview twin with
terrain, buildings, roads, a browser flood simulation, QA artifacts, and an
optional OpenUSD/NVIDIA handoff package. TypeScript + Three.js + Vite.

**One flow, end to end:** `address → source selection → spatially aligned twin
→ flood preview → QA report → OpenUSD export`. Keyless runs use deterministic
fallbacks and explicitly label their confidence and provenance.

The core browser flow works without NVIDIA services. The optional NVIDIA track
exports a self-contained OpenUSD package and validates its units, physics,
materials, viewer contract, and handoff hashes. Historical GPU evidence is
kept separately and does not imply that external RTX, ovstream, Warp, or
Content Agents services are available in every environment.

| Validation surface | Current evidence |
| --- | --- |
| Unit tests | Run `npm test` for the current Vitest count |
| TypeScript and production build | CI-gated |
| Offline golden sample | Reproducible without API keys |
| OpenUSD package | Locally generated and contract-validated |
| Real NVIDIA runtime | Historical environment-specific evidence |

Read the [architecture](docs/architecture.md),
[data provenance policy](docs/data-provenance.md), and
[validation levels](docs/validation.md) before interpreting generated results.

![Web app](docs/images/app-screenshot.png)

| Static preview export (Sadang sample) | Generated QA / confidence report |
| :---: | :---: |
| ![Static 3D preview](docs/images/twin-preview-sadang.png) | ![QA report](docs/images/twin-qa-report-sadang.png) |

## What it does

The following pipeline describes the original studio and CLI.

**1. Address → twin pipeline** (`src/core/`, runs in Node and in the browser)

When VWorld WFS is available, the deployed `/api/agent` can anchor building
footprints to parcels and include building heights and floor counts. The
Gangnam Finance Center example has a 33-vertex footprint, a height of 202 m
and 45 floors.

- Normalizes a raw Korean address request into parcel / road / building-name candidates.
- Geocodes through a graceful fallback chain: Juso → VWorld → Nominatim → deterministic offline coordinates (Node CLI), or straight to the offline path in the browser.
- Generates target massing, surrounding context (OSM/Overpass best-effort, seeded procedural fallback), parcel boundary, and road hints.
- Emits core artifacts: `twin.json`, `source_manifest.json` (per-layer source + confidence), human-readable `qa_report.html`, standalone `preview.html`.
- Emits NVIDIA artifacts: `omniverse.usda`, `nvidia_stack_manifest.json`, and `simready_minimum_report.json`. The committed sample additionally packages an ovrtx viewer/session wrapper, GPU-host first-frame smoke script, ovstream smoke server, and NVIDIA `@nvidia/ov-web-rtc` browser client with a first-frame probe.

**2. GPU flood solver** (`src/water/`)

- **Virtual pipe model** (Mei et al.) integrated entirely on the GPU: half-float ping-pong textures, per-cell flux to 4 neighbours from hydraulic head, rainfall source, capacity-limited storm-drain sinks, open boundary.
- Static inputs baked deterministically on the CPU (`bake.ts`, unit-tested): real DEM + extruded building obstacles as the solid heightfield, drain inlets every 18m along the real road centerlines, network capacity → manhole backflow loop.
- Continuous water-surface shader: depth-based absorption (shallow teal → muddy deep), fresnel sky reflection, sun glint, depth-weighted foam. No blue boxes.
- Stylized demo physics (rainfall amplified ×200 in one constant), not SWMM.

**3. Real-data scene** (`src/scene/`)

- Terrain from **AWS Terrain Tiles** DEM with a DSM→DTM cleanup (morphological erosion + blur — the ALOS source carries tower clusters as 100m fake hills, and ocean pixels are bathymetry) and z18–19 satellite drape.
- Real WFS/OSM **building footprints extruded** with ring sanitization; physical sky + cube environment driving PBR and water reflections; rain streaks; ACES tone mapping.
- Compare heavy rain (80 mm/h), a cloudburst (140 mm/h) and a deep drainage tunnel. Use the rainfall slider, point inspector, drainage load gauge and rolling hydrograph. Web Audio provides synthesized sound.
- **Graceful degradation:** if WebGL is unavailable the app keeps running in console mode — address analysis and artifact downloads still work, with a clear banner instead of a dead page.
- LLM-style console: a deterministic local rule agent works fully offline; in deployment `/api/agent` can call an Ollama-compatible Gemma endpoint and the client falls back to the local agent when the server is absent.

> **Not** a survey-grade, cadastral, legal, BIM, or legally authoritative digital twin. Official PNU/parcel/building geometry must replace the preview massing before any production or decision-grade use.

## Quick start

With Node.js 22.12+ and npm, start the development server below. The root page opens Downpour. Append `block.html` for the Sadang drainage comparison or `studio.html` for the original address workflow. Older links with `layout` or `q` still open the block view.

```bash
npm ci
npm run dev     # open the printed URL
```

In the studio, to load the curated Seoul sample, keep the
default prompt or enter `317-6 Sadang-dong, Dongjak-gu, Seoul`. The exact
shortcut `317-6` also selects this sample. Longer numbers such as
`317-60` and other districts such as `다른동 317-6` get a separate preview.

Select the **140 mm/h** cloudburst preset on a WebGL-capable device. Watch where water pools on
low-lying streets and check whether the drains reach capacity or water
flows back through manholes.

For other locations, use the Korean spelling of the address so the offline
preview can recognize the district or city. Examples include 152 Teheran-ro
in Gangnam, Seoul, and 1408 U-dong in Haeundae, Busan. Offline locations
are approximate.

To generate the Sadang example from the command line, run the following
command in the project root. The CLI can use Juso, VWorld, Nominatim and
Overpass when network access and any required keys are available.

```bash
npx tsx src/core/runAddressTwin.ts --address "317-6 Sadang-dong, Dongjak-gu, Seoul"
```

Generate the committed NVIDIA Omniverse package for the Sadang sample:

```bash
npm run nvidia:package
npm run nvidia:simready        # requires simready-validate + SimReady Foundation
# or: npm run nvidia:simready:auto  # auto-installs validator and auto-clones Foundation
npm run nvidia:warp-flood:check    # records blocked locally, passes on a CUDA/Warp GPU host
npm run nvidia:content-agents:deploy-audit  # audits deploy prerequisites without printing secrets
npm run nvidia:content-agents:deploy:plan   # writes the concrete NVIDIA-only Docker launch plan
npm run nvidia:content-agents:check  # records blocked gate until Material/Physics endpoints or deployment auth exist
npm run nvidia:acceptance:check      # single NVIDIA-only acceptance certificate; blocked until Content Agents actually run
npm run nvidia:finish:check          # one-shot final chain; blocked safely until endpoints/key exist
npm run nvidia:finish:remote:check -- --host train1  # SSH GPU-host readiness probe; no secrets printed
npm run nvidia:key:register-and-finish -- --host train1  # hidden-prompt key install, then remote finish
# with NVIDIA_API_KEY on a GPU host: npm run nvidia:content-agents:deploy -- up
# wait/check endpoints: npm run nvidia:content-agents:deploy:status -- --wait-seconds 900
# with healthy Content Agents endpoints: npm run nvidia:content-agents
usdchecker src/samples/sadang_317_6/omniverse/sadang_317_6.usda
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | local block experiment and studio (Vite) |
| `npm run build` | typecheck + production build |
| `npm test` | unit tests (Vitest) |
| `npm run lint` | TypeScript check |
| `npm run sample:sadang` | regenerate Sadang sample artifacts |
| `npm run export:omniverse` | generate OpenUSD + NVIDIA stack/SimReady reports for the Sadang sample |
| `npm run nvidia:preflight` | probe local NVIDIA/Omniverse/SimReady runtime gates and write preflight reports |
| `npm run nvidia:handoff` | write GPU-host runbook + SHA-256 handoff manifest from an already-generated package |
| `npm run nvidia:validate` | verify the generated NVIDIA package: SHA inventory, USD physics/material/unit gates, preflight ovstream gate, and viewer no-WebGL contract |
| `npm run nvidia:package` | export OpenUSD, run preflight, write the handoff package, then run package validation |
| `npm run nvidia:simready` | run formal SimReady profile validation on `simready_asset/.../sadang_317_6.usda` when `simready-validate` + SimReady Foundation are available |
| `npm run nvidia:simready:auto` | CI/dev convenience: auto-install `simready-validate` and auto-clone NVIDIA SimReady Foundation before validation |
| `npm run nvidia:warp-flood` | run the NVIDIA Warp/CUDA shallow-water smoke and write JSON/PGM evidence; requires CUDA + `warp-lang` |
| `npm run nvidia:warp-flood:check` | write a blocked report instead of faking success when CUDA/Warp is missing |
| `npm run nvidia:content-agents:deploy-audit` | read-only audit for official NVIDIA Content Agents deployment prerequisites: GPU, Docker/Compose, NVIDIA Container Toolkit, upstream checkout, ports, and redacted provider env |
| `npm run nvidia:content-agents:deploy:plan` | render the concrete NVIDIA-only Content Agents deployment plan without printing secrets; Material/Physics are remapped to `8100/8200`, endpoint exports are written to `.tmp/nvidia-content-agents/endpoints.env`, and multi-GPU hosts auto-pin Material/Physics OVRTX sidecars to separate GPUs |
| `npm run nvidia:content-agents:deploy -- up` | start official NVIDIA Material and Physics Agent Docker Compose stacks from the upstream checkout when `NVIDIA_API_KEY` is present on a GPU host |
| `npm run nvidia:content-agents:deploy:status` | poll the deployed Material/Physics endpoints; add `-- --wait-seconds 900` for OVRTX cold starts |
| `npm run nvidia:content-agents:deploy:down` | stop the repo-managed Content Agents Docker Compose projects |
| `npm run nvidia:content-agents` | run NVIDIA Content Agents Material→Physics assignment when real Material/Physics endpoints are configured |
| `npm run nvidia:content-agents:check` | write a blocked-gate report without faking Content Agents success when endpoints or deployment auth are missing |
| `npm run nvidia:acceptance` | aggregate the NVIDIA-only acceptance gates and fail until OpenUSD, ovrtx, ovstream, Warp, SimReady, viewer contract, and Content Agents all pass |
| `npm run nvidia:acceptance:check` | same acceptance report, but returns 0 for the current explicit blocked state so CI can prove the exact remaining gate |
| `npm run nvidia:finish` | one-shot finalizer: deploy/wait Content Agents when `NVIDIA_API_KEY` exists, run Material→Physics assignment, rerun SimReady, then rerun NVIDIA-only acceptance |
| `npm run nvidia:finish:check` | same finalizer in safe blocked mode for CI/local audits; it never calls dead generated endpoints before health is ready |
| `npm run nvidia:finish:remote` | SSH wrapper that updates/clones the repo on an NVIDIA GPU host, runs `nvidia:finish`, and copies finish evidence back locally |
| `npm run nvidia:finish:remote:check` | remote dry-run/preflight mode for `train1`-style GPU hosts; reports GPU/Docker/key/endpoint readiness without printing secrets |
| `npm run nvidia:key:register` | hidden-prompt helper that installs `NVIDIA_API_KEY_FILE` as `0600` on the remote GPU host without printing the key |
| `npm run nvidia:key:register-and-finish` | installs the key on the GPU host, then immediately runs `nvidia:finish:remote` |
| `npm run prepare:deploy` | build `dist/` + copy samples for deployment |

## Project structure

```text
src/
  block/             # paired drainage model, worker and 3D / plan views
  core/              # address → twin generation (Node + browser-safe)
  scene/             # terrain (DEM+satellite), buildings (WFS extrude), sky, rain, viewer
  water/             # GPU pipe-model solver, water surface shader, CPU bake (+tests)
  nvidia/            # OpenUSD/Omniverse/SimReady package exporter
  app/               # UI shell + agent console + scenario/stats wiring
  render/            # basemap mosaic loader, Web Audio synth
  types/twin.ts      # shared twin/manifest types
  samples/           # committed Sadang sample artifacts
nvidia-viewer/        # standalone NVIDIA ov-web-rtc Direct browser client
deploy/
  server.py          # static + /api/agent (VWorld WFS + Ollama/Gemma) + tile proxy
```

## Deployment with a local model server

```bash
npm run prepare:deploy
python3 deploy/server.py        # HOST/PORT/OLLAMA_URL/GEMMA_MODEL via env or .env
```

Use `studio.html` with this optional backend. The block experiment stays local.

`deploy/server.py` serves the built app and exposes `/api/agent` (Gemma via Ollama, `gemma3:4b` default) plus the VWorld tile proxy. The browser falls back to its local agent whenever the server or model is unavailable.

Batch QA on a deployed server:

```bash
python3 deploy/batch_address_qa.py addresses.txt --project-id address_batch_20260427
```

## Optional environment

Runs with **zero keys** out of the box (offline deterministic coordinates). Keys only raise fidelity:

```bash
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `VWORLD_API_KEY` | VWorld geocoder + WMTS satellite tiles (key stays server-side) |
| `JUSO_API_KEY` | Juso address normalization (derived summary only is persisted) |
| `NOMINATIM_USER_AGENT` | occasional manual fallback tests only, not bulk geocoding |
| `VITE_BASEMAP_MODE` | empty(=arcgis) \| `procedural` \| `vworld` \| `arcgis` \| `custom` |
| `VITE_CUSTOM_TILE_URL` | e.g. `https://host/{z}/{x}/{y}.png` |

## Spatial alignment principle

Geocoding is a search hint, not the world origin:

1. Normalize/search the address with Juso/VWorld.
2. Use the search coordinate only to fetch candidate WFS parcel/building/road geometry.
3. When official WFS parcel geometry exists, re-anchor the local meter frame to the official parcel centroid; else to the official building footprint centroid.
4. Satellite imagery is draped as preview texture onto that frame — never used to infer legal geometry.

## NVIDIA Omniverse export

The NVIDIA path is documented in [`docs/nvidia-omniverse-migration.md`](docs/nvidia-omniverse-migration.md).

Current implemented package:

```text
src/samples/sadang_317_6/omniverse/
  sadang_317_6.usda
  sadang_317_6.ovrtx_viewer.usda
  nvidia_ovrtx_first_frame.py
  nvidia_ovstream_smoke_server.py
  nvidia_warp_flood_smoke.py
  ovstream_browser_client/      # includes scripts/probe-first-frame.mjs
  nvidia_stack_manifest.json
  nvidia_runtime_preflight.json
  nvidia_runtime_preflight.md
  simready_minimum_report.json
  simready_asset/sadang_317_6/simready_usd/
  handoff_manifest.json
  NVIDIA_GPU_HOST_RUNBOOK.md
  ovstream_viewer_contract.json
  OVSTREAM_VIEWER_RUNBOOK.md
  usdchecker_report.txt
  README.md
```

The USD stage is authored as meter-based, Y-up OpenUSD with `MaterialBindingAPI`, `UsdPreviewSurface` materials, a USD `PhysicsScene`, conservative `PhysicsCollisionAPI` static colliders for terrain/buildings/roads/parcel geometry, `PhysicsMassAPI` building rigid bodies, official building meshes, road ribbons, parcel boundary, terrain reference, and flood-water reference layer. The ovrtx wrapper sublayers that source stage and adds NVIDIA viewer-owned Camera → RenderProduct → RenderVar → RenderSettings wiring. Remote `train1` evidence under [`docs/evidence/`](docs/evidence/) proves GPU/Docker/NVIDIA Container Toolkit/OpenUSD Python/Python ovrtx/Python ovstream/package-validation gates, a real 1280×720 ovrtx LdrColor first frame, ovrtx→ovstream server readiness (`/healthz` 503→200 after BGRA CUDA conversion), an actual browser `@nvidia/ov-web-rtc` Direct video first frame (`videoWidth=1280`, `videoHeight=720`, `readyState=4`), a passed NVIDIA Warp/CUDA shallow-water smoke (`max_depth_m=0.1577`, `flooded_area_m2_gt_10cm=147019.7`), and a read-only Content Agents deployment audit plus concrete deploy-plan showing GPU/Docker/Compose/NVIDIA Container Toolkit/upstream checkout/ports are ready on `train1`; the official Material/Physics stacks are remapped to `8100/8200` for simultaneous same-host deployment. [`docs/evidence/nvidia-only-acceptance-sadang-2026-06-13.md`](docs/evidence/nvidia-only-acceptance-sadang-2026-06-13.md) is the single acceptance certificate, and [`docs/evidence/nvidia-finish-sadang-2026-06-13.md`](docs/evidence/nvidia-finish-sadang-2026-06-13.md) is the one-shot finalizer report. The archived acceptance report records the gates passed for that Sadang snapshot, including OpenUSD, no-WebGL NVIDIA viewer contract, ovrtx, ovstream, Warp, SimReady and Content Agents. Current remote availability is not verified by the public demo. For a new runtime deployment: provide healthy Content Agents Material/Physics endpoints, or provide `NVIDIA_API_KEY` and run `npm run nvidia:finish` on the GPU host to deploy missing Content Agents services, run material/physics assignment, rerun SimReady, and rerun acceptance. From the local Mac, `npm run nvidia:key:register-and-finish -- --host train1` prompts for the key without echoing it, stores it as `~/.secrets/nvidia_api_key` on `train1`, performs the same finish chain over SSH, builds Content Agents with host-network DNS for apt/pip, and copies the evidence back.

## Data source policy

- Default ground is fully offline; satellite tiles (VWorld/ArcGIS/custom) are live preview-only with attribution and **no caching or persistence**.
- Juso/VWorld raw responses are never persisted — only derived summaries in `source_manifest.json`.
- Nominatim: occasional manual fallback only, custom User-Agent, 1 req/sec.
- Overpass/OSM context is best-effort; on failure, seeded procedural context is generated.
- Overture Maps remains a future connector placeholder (no dataset downloads).

## Testing & CI

Run these browser checks on a local static build. They do not require an API key, a GPU or a live model server.

```bash
# Terminal 1
VITE_STATIC_DEMO=1 VITE_BASE_PATH=/address-to-digital-twin-mvp/ npm run build
VITE_BASE_PATH=/address-to-digital-twin-mvp/ npx vite preview --host 127.0.0.1 --port 4173

# Terminal 2, in an isolated Python environment
python -m pip install playwright==1.58.0
python -m playwright install chromium --only-shell
python tests/browser_storm.py
python tests/browser_block.py
python tests/browser_demo_smoke.py
python tests/browser_language.py
```

The street check compares the same 60-second fields, moves the pump, rewinds the inputs and reopens a replay link. It verifies the downloaded water balance in both languages and exercises touch layouts. The block check exercises both layouts, the difference map, time controls,
custom inlet placement, all five downloads, input isolation and both languages.
The two studio checks retain the original fallback and software WebGL coverage,
including the Sadang → different address → Sadang round trip. External
services are blocked in all four tests.

Vitest checks the shallow-water solver, timed controls and the deterministic address pipeline, including address normalization, offline twin generation, massing, manifest/QA building (incl. XSS escaping), OpenUSD/Omniverse export, and the hydrology bake/solver surfaces. GitHub Actions runs typecheck → tests → build → offline sample smoke on every push/PR.

## Upgrade path

1. Juso/VWorld keys → coordinate confidence.
2. PNU resolution → official cadastral parcel boundary.
3. GIS building integrated info → replace procedural massing with official footprints/heights.
4. DEM-backed terrain for the flood grid (replace seeded slope with real elevation).
5. AI3DAP/SolidRecon adapter → higher-detail roof/mesh/texture geometry.
6. OpenUSD/Omniverse export → NVIDIA RTX/SimReady validation path.
7. 3D Tiles/Cesium export → web-scale city viewing.

## License

[MIT](LICENSE)
