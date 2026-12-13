---
name: declined-draw-anyway-leaks-link-state
description:
  The view and walks a link asks for stay in module state when its graph is over
  the node limit and the user opens another graph instead of Draw anyway.
metadata:
  category: ready
  area: links
  first_move:
    'Carry the asked view and walks into the Draw anyway action of openGFA, and
    clear them from module state there.'
  order: 4
---

# A declined Draw anyway leaks the link's requested view and walks

- A failed fetch, cut or parse clears them (`failOpen` in `src/sources.ts`), but
  a graph over the node limit only offers Draw anyway and returns
- Repro: a link to a graph over 40,000 nodes with `view=` and `walks`; ignore
  Draw anyway and open any example: it lands on the stale view with those walks
  lifted
- The gbz path's Draw anyway (`drawPast`) cuts again through `openGbz`, which
  reads `askedWalks()`, so the walks need passing as `kept.walks` there
- Or pass the asks with the open instead of keeping them in module state (see
  the `sources.ts` split in
  [code-review-cleanups](../ideas/collections/code-review-cleanups.md))
