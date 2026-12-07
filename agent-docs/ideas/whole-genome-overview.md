---
name: whole-genome-overview
description:
  A zoomed-out view of a whole chromosome or genome graph, drawn from positions
  laid out offline (odgi layout or our stress engine), that opens the region
  view we have on click. Not started; written down 2026-12-06.
---

# Whole-genome overview

Today BandageJS draws a region. It has no way to show a whole chromosome graph,
and loading an odgi layout would only help as one part of an overview mode.

## Why we can't today

- Data: walk files and GBZ cuts read a window, and a cut stops at
  `GBZ_CUT_DEFAULTS.limit` (100,000 nodes, core `gbzWindow.ts`). `loadGraph` in
  core `pipeline.ts` rejects anything over `maxNodes` and says "zoom in".
  Nothing reads a whole chromosome
- Layout: every layout runs in the browser on each load (FMMM or stress, core
  `layoutEngines.ts`). That is fine up to a few thousand nodes and slow beyond.
  A Minigraph-Cactus or pggb chromosome has millions of nodes
- Drawing: each node is drawn as its own shape, and gene names, walk threads and
  deletion arcs are placed around the nodes. There is no level of detail, no
  tiling and no GPU path

## What an overview would need

- Positions computed offline, once per graph:
  - `odgi layout` (PG-SGD) written as TSV with `-T`. It has two rows per node,
    one for each end, so each row maps onto one end of a Bandage node. Check the
    exact columns against the odgi version in use
  - or our own stress engine (`@jbrowse/graph-stress-layout`, modelled on
    PG-SGD) run from Node, which keeps a single layout codebase
- Rows are in node rank, not keyed by segment name. They line up with segment
  ids only on a compacted graph (`odgi sort -O`, ids 1..N). Check that the ids
  are dense, or ship an id column next to the positions
- A stored form that the browser reads in pieces: positions binned into tiles by
  area and zoom level (bgzip plus an index, like the walk files), so it never
  holds millions of nodes at once
- A simple drawing at low zoom: nodes merged into polylines or drawn as points,
  with no labels, genes or walk threads. WebGL is the likely renderer
- A way in: clicking or brushing the overview turns the clicked spot into
  reference coordinates and opens the region view we have today. The overview
  doesn't need to draw regions itself

## Open questions

- Is a PG-SGD layout readable as an overview, or does a chromosome come out as
  one long hairball? Render one real HPRC chromosome before building anything
- Who makes the layout file: a script shipped next to gfa-to-tabix, or a step
  added to the walk-file build?
- Does the overview belong in BandageJS, the JBrowse plugin, or both through
  core?
- Smaller first step: accept an odgi `layout -T` TSV as fixed positions for a
  whole-graph GFA load that already fits under `maxNodes`, skipping the engine.
  It's about a day's work in core plus a file picker. Worth it mainly to match
  an `odgi draw` figure

## Not covered by this

- Region views keep the layouts from ADR-042: a straight reference backbone,
  bubbles and deletion arcs. An imported layout has none of these, so don't use
  one for cuts
