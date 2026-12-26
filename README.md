# Address → Digital Twin · Flood Simulator

[![CI](https://github.com/VincentChoi33/address-to-digital-twin-mvp/actions/workflows/ci.yml/badge.svg)](https://github.com/VincentChoi33/address-to-digital-twin-mvp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**[Open the English demo](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en)** · **[한국어 데모](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=ko)** · No account or key required.

1. Keep the preloaded Sadang scene. Look for the highlighted building.
2. Choose **Cloudburst · 140 mm/h** (극한폭우 140mm/h). On mobile, tap **Try 140 mm/h rain** above the scene. Watch peak depth and drain load, then compare the **Drainage tunnel** preset.
3. Open **Downloads** (검토 산출물) to inspect `source_manifest.json` and the localized `qa_report.html`. Expand **Archived NVIDIA results** for the June 2026 sample.

The language button changes the controls, simulation messages and QA report
in place. A link with `?lang=en` or `?lang=ko` takes precedence over the
saved preference. Korean browsers start in Korean, other browsers in English.
Original address input, source records and technical file identifiers are
preserved. Switching languages does not reset the storm or re-submit the address.

The static Pages demo never sends address prompts to the server-side agent. If
WebGL is unavailable, the analysis/export flow still works, but simulation
controls and computed metrics are unavailable. The archived June 2026 NVIDIA
images and acceptance evidence describe the committed Sadang sample, not the
current address or rainfall scenario; live GPU streaming requires a separately
configured backend. This illustrative flood preview is **not** a predictive
flood-risk assessment or a decision-grade model.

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

```bash
npm ci
npm run dev     # open the printed URL
```

To load the curated Seoul sample, keep the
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
| `npm run dev` | local web app (Vite) |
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

Optional browser-level smoke (no GPU or API keys required; tests the actual built
Pages app with WebGL intentionally disabled, third-party requests blocked and
a Sadang → different address → Sadang round trip):

```bash
# Terminal 1
VITE_STATIC_DEMO=1 VITE_BASE_PATH=/address-to-digital-twin-mvp/ npm run build
VITE_BASE_PATH=/address-to-digital-twin-mvp/ npx vite preview --host 127.0.0.1 --port 4173

# Terminal 2, in an isolated Python environment
python -m pip install playwright
python -m playwright install chromium --only-shell
python tests/browser_demo_smoke.py
python tests/browser_language.py
```

The second command runs English/Korean checks with WebGL disabled and
with software WebGL. It tests a 140 mm/h storm, language changes during
a running scene, unsubmitted edits, QA language, archive isolation and
mobile layouts. Both commands block requests to third-party map services.

Vitest covers the deterministic core: address normalization, offline twin generation, massing, manifest/QA building (incl. XSS escaping), OpenUSD/Omniverse export, and the hydrology bake/solver surfaces. GitHub Actions runs typecheck → tests → build → offline sample smoke on every push/PR.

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
