import { readGraphSpec } from '@jbrowse/bandage-core'

import type { GraphSpec } from '@jbrowse/bandage-core'

// The page's address after `#`, rewritten in place as the view changes so that
// it links back to what is on screen: the spec whole as `spec`, and beside it
// what is on screen rather than how it is drawn, the `view` and the selected
// `node`

// What the address holds after `#`, each with what it means
export const LINK_PARAMS = {
  spec: 'the graph and how it is drawn: a graph spec, JSON in the grammar bandage-core reads, stating only what differs from the defaults',
  view: "the layout point at the pane's centre and the zoom, as `x,y,scale`; absent when the drawing is fitted to the pane",
  node: 'the selected node, by its name',
} as const

type Beside = Exclude<keyof typeof LINK_PARAMS, 'spec'>

const hashParams = () => new URLSearchParams(location.hash.slice(1))

function replaceHash(params: URLSearchParams) {
  history.replaceState(
    null,
    '',
    params.size ? `${location.pathname}#${params}` : location.pathname,
  )
}

// whether the address names a graph; a file opened from this computer has
// nothing to link to
export const linkable = () => hashParams().has('spec')

export function writeSpec(spec: GraphSpec | undefined) {
  const params = hashParams()
  if (spec) {
    params.set('spec', JSON.stringify(spec))
  } else {
    params.delete('spec')
    params.delete('view')
    params.delete('node')
  }
  replaceHash(params)
}

// Sets `key` beside the spec of an address that names a graph, or takes it
// away where `value` is empty
export function writeBeside(key: Beside, value: string) {
  const params = hashParams()
  if (params.has('spec')) {
    if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    replaceHash(params)
  }
}

// The layout point at the pane's centre and the zoom, as `view` states them
export interface View {
  x: number
  y: number
  scale: number
}

const short = (n: number) => String(Number(n.toPrecision(6)))

export function formatView(v: View) {
  return [v.x, v.y, v.scale].map(short).join(',')
}

export function parseView(text: string | null): View | undefined {
  const [x, y, scale] = (text ?? '').split(',').map(Number)
  return text && [x, y, scale].every(n => Number.isFinite(n)) && scale! > 0
    ? { x: x!, y: y!, scale: scale! }
    : undefined
}

export interface Address {
  spec?: GraphSpec
  view?: View
  node?: string
  problems: string[]
}

function parsed(text: string): { value?: unknown; problem?: string } {
  try {
    const value: unknown = JSON.parse(text)
    return { value }
  } catch {
    return { problem: 'spec: not JSON' }
  }
}

// What an address asks: the spec it states, read whole or refused with each
// problem named, and the view and node beside it
export function readAddress(hash: string): Address {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const text = params.get('spec')
  const json = text === null ? undefined : parsed(text)
  const read =
    json && json.problem === undefined ? readGraphSpec(json.value) : undefined
  return {
    spec: read?.spec,
    view: parseView(params.get('view')),
    node: params.get('node') ?? undefined,
    problems: [
      ...(json?.problem ? [json.problem] : []),
      ...(read?.problems ?? []).map(p => `${p.path}: ${p.message}`),
    ],
  }
}
