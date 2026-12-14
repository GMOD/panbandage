---
name: jbrowse-graph-display
description:
  Have the JBrowse link draw walk-file and rGFA graphs as a LinearGraphDisplay
  under the gene track, in one linear view.
metadata:
  category: ready
  area: jbrowse
  first_move:
    'Teach trackFrom in src/hubConfig.ts the rGFA (GfaTabixAdapter) track, and
    have the JBrowse link open one LinearGenomeView with a LinearGraphDisplay.'
  order: 1
---

# Improve the jbrowse integration

`graphViewLink` in `src/jbrowse.ts` opens a `GraphGenomeView` beside a
`LinearGenomeView`, tied by `connectedViewId`. `trackFrom` in `src/hubConfig.ts`
already reads walk-file tracks (`GfaWalksSyntenyAdapter`, formerly
`WalkTabixSyntenyAdapter`). The GBZ route goes with the gbz-base removal
(gfa-to-tabix `agent-docs/todo/gbz-base-removal.md`).

- Teach `trackFrom` the rGFA (`GfaTabixAdapter`) track, and `cutTrack` to match
  one to the file the graph on screen came from
- Have the JBrowse link open one `LinearGenomeView` whose tracks are the gene
  track and that lanes track with `type: 'LinearGraphDisplay'`, as the plugin's
  `LinearGraphDisplay.test.ts` does with `showTrack`
- Pass `subgraphHaplotypes`, which the display takes. Send `[]` for every
  haplotype, since on a walk track an unset value means the track's default
  lanes
- Keep `gfaViewLink`: a standalone GFA has no linear view to sit in
- Update `test/unit/jbrowse.test.ts` and any e2e spec that expects the paired
  views
