# One storm, two inlet layouts

The [public experiment](https://vincentchoi33.github.io/address-to-digital-twin-mvp/block.html?lang=en)
answers a narrow question about a hypothetical surface. How does changing
the set of inlets affect retained water when the terrain and rain stay fixed?

## Scene

The 100 × 100 m square is centred on the
[existing Sadang address sample](../src/samples/sadang_317_6/twin.json).
The block renderer reads the original metre coordinates. It retains 15 of
the 17 supplied outlines. In source order, it ignores empty or off-grid
footprints and skips a footprint when at least 60% of its rasterized cells
are already occupied. This is a display and simulation rule. All 17 source
records remain in the original download.

The grade function is a synthetic trough with sloping banks and shallow
depressions. Drain positions are assumptions. The four original inlets
and four comparison sites snap to the nearest available ground cells.
The user can add up to eight more in the expanded layout. No drain can be
placed inside a building or twice in one cell.

The optional address field uses the project's existing offline address
parser and procedural massing for anything outside the recognised sample.
It neither geocodes a new address against an official registry nor submits
it to a remote service. The resulting spacing and heights are illustrative.
The original studio's external services are separate.

## Time stepping

[The solver](../src/block/runoff.ts) runs in a [Web Worker](../src/block/solve.worker.ts).
The first 30 minutes receive constant rain and the following 30 receive none.
There are 12 five-second updates per minute, with an output at minute zero
and at the end of each minute.

1. Add `rain_mm_h × 0.001 × 5 / 3600` metres to each exposed square metre.
   Roofs are excluded. At 140 mm/h, 8,377 exposed cells receive 586.39 m³
   in the first half hour.
2. For a pair of adjacent ground cells, form the signed difference in
   ground elevation plus water depth. Clamp that difference between the
   negative depth on the second cell and the depth on the first cell,
   then transfer 0.22 times that amount. Compute each shared edge once.
3. Apply the equal and opposite changes simultaneously. A cell can send at
   most 4 × 0.22 of its volume before drainage, so it cannot go negative.
4. Each inlet removes the lesser of its available water and 0.012 m³/s
   multiplied by the five-second step. Edges are closed. There is no
   infiltration, roof runoff, backflow or sewer routing.

The coefficient is an illustrative redistribution rule. It is not calibrated
to measured flow velocities. For real terrain, rainfall data and engineering
decisions, a different model and independent validation would be necessary.

## Read the displays

- Blue is local standing depth. Teal in **Difference** is the reduction
  between corresponding cells. The legend clips colour at 30 cm for depth
  and 9 cm for reduction. The reported numbers use the original values.
- Depth contours are spaced by 5 cm in the depth view and 3 cm in the
  reduction view. The plan and 3D views use the same numerical fields.
- The shaded half of the volume chart is the rain interval. The blue line
  shows the base layout and the dashed green line the expanded layout.
- The reported area counts cells with depth at least 5 cm. In Difference
  it is the area that falls below this threshold after adding the inlets.
- The exact record includes 61 frames for both options. The CSV stores
  rounded display units. The JSON includes grid conventions and inlet
  positions. Keep the source geometry JSON if reproducing a custom block.

## Checks

The [regression suite](../src/block/__tests__/runoff.test.ts) checks volume
balance at every minute, bounded discharge, nonnegative depth, exclusion of
buildings, invalid inlet positions, a dry event, procedural input and the
difference between a local change and the two global maxima.

```sh
npm ci
npm test -- src/block/
```

For the full static build, browser test and studio replay see the
[testing instructions](../README.md#testing--ci).

## Interface assets

The Latin fonts come from Fontsource 6.0.0.
[Manrope](../public/block/manrope-LICENSE.txt) and
[IBM Plex Mono](../public/block/plex-LICENSE.txt) use the SIL Open Font License.
The [Lucide icons](../public/block/lucide-LICENSE.txt) come from
`lucide-static` 0.468.0. The existing project license is unchanged.
