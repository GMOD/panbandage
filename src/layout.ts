import {
  createForceLayoutCache,
  layoutModeByValue,
} from '@jbrowse/bandage-core'

import { cancelLayout, isSuperseded, workerEngine } from './engine'
import { done, fail, progress } from './feedback'
import { takeAskedView } from './linkView'
import {
  effectiveEngine,
  effectiveMode,
  full,
  layoutFit,
  showTransformed,
  spec,
  state,
} from './state'
import { fitBesideKey, rebuild, releasePicture } from './view'

import type { Work } from './feedback'
import type { Graph } from '@jbrowse/bandage-core'

let forceCache = createForceLayoutCache()
let liveLayout = 0
let layoutWork: Work | undefined

function forceOf(graph: Graph) {
  return forceCache.layout(
    graph,
    {
      layout: { ...spec().layout, engine: effectiveEngine() },
      deletions: spec().deletions,
    },
    workerEngine,
    layoutFit(),
  )
}

// `said` is what the page says it is doing while a force layout runs. A view the
// user placed holds where `keepsView`, for the same graph folded anew, and both
// drawings are along the reference's bp, so that what was on screen still is
export async function relayout(
  said = 'Computing force-directed layout',
  keepsView = false,
) {
  const wasAlong = keepsView && state.layout?.referenceAxis === true
  showTransformed()
  const graph = state.graph
  if (!graph) {
    releasePicture()
    return
  }
  const request = ++liveLayout
  done(layoutWork)
  const start = performance.now()
  try {
    const m = layoutModeByValue(effectiveMode())
    // A force run still going keeps its worker: the cache stores what it
    // finds, so switching back to force draws at once. cancelLayout() here
    // would free the core and make that switch slow again.
    let result = m.run(graph, state.region, { spec: full() })
    let duration = performance.now() - start
    const layoutMode = result ? m.value : 'force'
    if (!result) {
      layoutWork = progress(said)
      ;({ result, duration } = await forceOf(graph))
    }
    if (request === liveLayout && state.graph === graph) {
      state.layout = result
      state.layoutMode = layoutMode
      state.layoutMs = duration
      const holds =
        wasAlong && result.referenceAxis === true && state.owner === 'user'
      state.positionsVersion++
      releasePicture()
      if (!holds) {
        state.owner = 'fit'
        fitBesideKey()
      }
      rebuild()
      if (takeAskedView()) {
        rebuild()
      }
    }
  } catch (e) {
    if (!isSuperseded(e) && request === liveLayout) {
      releasePicture()
      rebuild()
      fail(
        new Error(
          `Layout failed: ${e instanceof Error ? e.message : String(e)}`,
        ),
      )
    }
  } finally {
    if (request === liveLayout) {
      done(layoutWork)
    }
  }
}

export function rerunLayout() {
  forceCache = createForceLayoutCache()
  void relayout()
}

// Drops the layout under way, terminating a force layout's worker
export function stopLayout() {
  liveLayout++
  cancelLayout()
  releasePicture()
}
