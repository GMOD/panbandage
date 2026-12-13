import { walkLayerOf, walkSpecOf } from '@jbrowse/bandage-core'

import { asked } from './asked'
import { withFacet } from './settings'
import { readLiftedWalks } from './sources'
import { state, updateSpec } from './state'
import { rebuild } from './view'

import type {
  FacetSetting,
  Graph,
  WalkEncoding,
  WalkLayer,
  WalkSpec,
} from '@jbrowse/bandage-core'

export function askWalks(walks: readonly WalkSpec[] = []) {
  asked.walks = walks.map(w => walkLayerOf(w))
}

export const askedWalks = () => asked.walks.map(l => l.walk)

// The walks to lift in a graph just opened: those a link asked for, or those
// `kept` from the graph it replaces, colours and all, where it has them
export function takeAskedWalks(graph: Graph, kept?: WalkLayer[]) {
  const names = new Set(graph.paths?.map(p => p.name))
  const layers = (kept ?? asked.walks).filter(l => names.has(l.walk))
  asked.walks = []
  return layers
}

// The lifted walks as the spec states them, each with its colour
export const walkSpecs = () => state.walkLayers.map(l => walkSpecOf(l))

const walkListeners: (() => void)[] = []

export function onWalksChange(listener: () => void) {
  walkListeners.push(listener)
}

function changed() {
  for (const listener of walkListeners) {
    listener()
  }
  rebuild()
}

// Lift the walks named, in that order, keeping the colour any already had,
// and cut again to read any the cut abridged in full where they fit
export function liftWalks(names: string[]) {
  const had = new Map(state.walkLayers.map(l => [l.walk, l]))
  state.walkLayers = names.map(walk => had.get(walk) ?? { walk })
  changed()
  readLiftedWalks(names.filter(name => !had.has(name)))
}

export function toggleWalk(name: string) {
  const names = state.walkLayers.map(l => l.walk)
  liftWalks(
    names.includes(name) ? names.filter(n => n !== name) : [...names, name],
  )
}

export function setWalkColor(name: string, color: Partial<WalkEncoding>) {
  state.walkLayers = state.walkLayers.map(l =>
    l.walk === name ? { ...l, color: { ...l.color, ...color } } : l,
  )
  changed()
}

export function setFacet(facet: FacetSetting['field']) {
  updateSpec(s => withFacet(s, facet))
  changed()
}
