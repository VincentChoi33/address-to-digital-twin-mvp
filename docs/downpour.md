# Downpour · How the street fills

[Open the controlled experiment](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert) · [Compare the streets](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert&view=change) · [Back to the guide](../README.md)

At 60 seconds, the gate and pump together lower the mean water depth on the low road by 81.6 cm. The water upstream is **88.1 cm deeper**. The east street gains 28.0 cm. A single reading on the low road hides both increases.

[![The 60-second change map shows a shallower low road in turquoise and additional water on the upstream and east streets in orange.](images/downpour-change.jpg)](https://vincentchoi33.github.io/address-to-digital-twin-mvp/?lang=en&scenario=divert&view=change)

## Reproduce the four runs

From the repository root with Node.js 22.12+ and npm installed, run the following commands.

```sh
npm ci
npm test -- src/downpour/
node_modules/.bin/tsx scripts/compare-storm.ts > /tmp/downpour.csv
```

[The comparison script](../scripts/compare-storm.ts) runs four independent three-minute simulations. It writes 720 one-second observations plus the CSV header. Each input stays fixed from the start. The rain setting is 180 mm/h and the active pump draws from the low road.

| Settings at start | Low road at 60 s | Upstream | East street | Pumped out |
| --- | ---: | ---: | ---: | ---: |
| Neither | 106.4 cm | 39.3 cm | 36.3 cm | 0.0 m³ |
| Pump | 88.0 cm | 39.1 cm | 32.6 cm | 360.0 m³ |
| Gate | 64.6 cm | 127.4 cm | 64.3 cm | 0.0 m³ |
| Gate and pump | 24.8 cm | 127.4 cm | 64.3 cm | 325.2 m³ |

The active pump can remove up to 6 m³/s. When the gate limits the supply, the pump occasionally runs out of water. The two-control case therefore removes **less** water by pumping than the pump-only case. The lower reading also reflects water stored elsewhere and water leaving the grid.

The browser rounds whole centimetres independently, including the differences. In **Map**, select a gauge to move the one pump. **Change** subtracts the uncontrolled depth from the current depth at each cell. The gauges show area averages. The colour saturates at a magnitude of 85 cm. The absolute-depth scale saturates at 1.5 m. Select open ground for a cell reading. In 3D the pointer ray intersects the displaced surface. A tap in a low, oblique view can otherwise land several metres behind the visible water. Switching to the baseline keeps the selected cell fixed until the next tap.

## The domain and inputs

[The road layout](../src/downpour/district.ts) is a fictional 112 × 128 m district. Coordinates run east and south, with the origin in the centre. Each 1 m cell has a bed elevation, wall mask and Manning coefficient. Local elevations describe a lowered avenue with side streets, crossfall, raised pavement and a depression to the east. Buildings and the outer boundary reflect flow. Selected cells near the perimeter drain through a separate sink proportional to local depth.

The initial state includes moving water in the avenue and a partly filled depression. The normal opening is at second 12. Reset starts at second 0. Both alternatives start from the same field. A prescribed upstream hydrograph represents 0.81 km² of effective contributing area. Its multiplier rises from 0.45 to 1 over 25 s, stays at 1 through 75 s and falls to zero by 135 s. The local rain rate holds through 90 s and decays to zero by 130 s. At the highest setting the peak upstream input is 40.5 m³/s. Water arriving from outside the grid accounts for most of the volume.

Raising the gate increases the crest across 20 faces at 0.72 m/s up to 1.30 m. Overtopping and lateral diversion remain possible. The pump removes the same fraction of water and momentum throughout one of three intake areas. It can switch intakes instantly. The low-road gauge covers 180 cells, including the smaller 144-cell sump. The other two intake zones use the corresponding gauge footprints.

## What the worker computes

[The solver](../src/downpour/flow.ts) advances water depth and both horizontal discharges. It reconstructs the two water columns above the higher bed or gate crest, computes a shared local Lax–Friedrichs (Rusanov) flux and applies a hydrostatic pressure correction on each side. See [Audusse et al., SIAM Journal on Scientific Computing, 2004](https://doi.org/10.1137/S1064827503431090) for the reconstruction method.

The step is capped by `0.42 Δx / (2 max(√(gh) + max(|u|,|v|)))` and the remaining integration interval. The scheme uses semi-implicit Manning drag, followed by local rain, upstream inflow, outlet sinks and pumping. Mass balance is checked as initial storage plus the two inputs, minus cumulative outlet flow, pumped volume and current storage. A small residual tests the bookkeeping. It cannot establish physical accuracy.

[The paired experiment](../src/downpour/experiment.ts) applies controls on quarter-second boundaries independently of the drawing rate. **Show baseline** freezes the reference field at the same instant. Rewind replays the recorded inputs. A new action after a rewind replaces all later commands. **Water balance** exports one-second records and a link to the selected instant. The CSV switch columns describe the final quarter-second leading into each sample. Intake codes 0, 1 and 2 mean low road, upstream and east. Use the link to retain commands that fall between rows. It contains the time, rain setting, discrete control history, view and language.

## Numerical checks

[Tests](../src/downpour/__tests__/physics.test.ts) cover a stationary lake over uneven ground, reflection symmetry, a solid wall, a raised and lowered sill, pumping on dry ground, the four control combinations, changing intakes, branching and replay. A separate one-dimensional test releases a 2 m column of still water onto a dry, level, frictionless bed. At 2 s, before either boundary is involved, the mean absolute depth error against the Ritter solution decreased as follows.

| Cell size | 1 m | 0.5 m | 0.25 m | 0.125 m |
| --- | ---: | ---: | ---: | ---: |
| Mean absolute error | 2.248 cm | 1.652 cm | 1.122 cm | 0.715 cm |

The analytic solution is described in [Delestre et al., SWASHES, section 4.1.2](https://www.idpoisson.fr/lucas/wp-content/uploads/sites/33/2018/12/DeLuKsDaLaVoJaCo13-IJNMF-complements.pdf#page=20). The test uses its own domain and initial depth.

## Scope and credits

The scenario is uncalibrated and synthetic. It omits a pipe network, infiltration, debris, traffic displacement, vehicle motion and vertical jets. The 3D water surface interpolates a quantized copy of the field. The reflections, foam, rain streaks, vehicles, signs and lighting are visual details. Software WebGL uses one water quad per solver cell and caches the static city colour and depth while the camera stays still. It still draws the gate and the moving water in 3D. The 2D map and gauges read the numerical solution directly. The renderer cannot predict flooding, emergency access or safe driving conditions at any real address. The [Sadang inlet comparison](block-model.md) and [address studio](../README.md#full-address-studio) are separate tools.

The district, road markings and city geometry are generated in code. The 3D renderer uses [Three.js and OrbitControls](../public/storm/three-LICENSE.txt) 0.160.1 under MIT. The icons are [Lucide](../public/storm/lucide-LICENSE.txt) 0.468.0. The bundled Latin fonts are [Space Grotesk](../public/storm/space-LICENSE.txt), [Barlow Condensed](../public/storm/barlow-LICENSE.txt) and [IBM Plex Mono](../public/block/plex-LICENSE.txt) from Fontsource 6.0.0 under the SIL Open Font License.
