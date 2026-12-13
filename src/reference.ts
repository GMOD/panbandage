import {
  backboneAssembly,
  graphBackbone,
  keyReferenceName,
  panSNContig,
  panSNSample,
  referenceLabel,
} from '@jbrowse/bandage-core'

import { memo } from './derived'
import { normal } from './genomeSearch'
import { assemblyNamed, geneTrackOf, hubLabel, withOverlay } from './hubConfig'
import {
  loadAliases,
  loadHub,
  orderedHubs,
  siteConfig,
  siteReady,
} from './hubs'
import { mergeOverlays } from './siteConfig'
import { state } from './state'

import type { Hub, HubAssembly } from './hubConfig'
import type { OrderedHub } from './hubs'
import type { Region, Target } from './jbrowse'
import type { HubOverlay } from './siteConfig'
import type { Backbone, Graph } from '@jbrowse/bandage-core'

// A graph names the sample its backbone lies on (`GRCh38#0#chr6`), not the
// assembly, and a bare contig (`chr6`) exists in every human assembly at once.
// The page binds the backbone to an assembly where someone said which it is,
// or where its PanSN prefix is an assembly's name or alias in a hub. Else it
// narrows the choice down and asks.

// the rank-0 nodes' contigs and their spans
export const backboneOf = memo((graph: Graph | undefined) => {
  const backbone = graph ? graphBackbone(graph) : undefined
  return backbone?.contigs.some(contig => contig.startUnstated)
    ? undefined
    : backbone
})

// what a declaration is keyed by: the sample, else the bare contigs
export function backboneKey(b: Backbone) {
  return b.prefixes[0] ?? b.contigs.map(c => c.contig).join(',')
}

export function backboneLabel(b: Backbone) {
  return b.contigs.map(c => c.refName).join(', ')
}

// Which assembly one graph's backbone is on, as a link or the user said, and
// the assembly's name for any contig the graph names otherwise
export interface Declaration {
  assembly: string
  hub?: string
  contigs?: Record<string, string>
}

// `chr:NC_000913.3,plasmid:NC_000914.1`, as a link spells them
export function contigsText(contigs: Record<string, string> | undefined) {
  return Object.entries(contigs ?? {})
    .map(([graph, assembly]) => `${graph}:${assembly}`)
    .join(',')
}

export function contigsFrom(text: string) {
  const pairs = text
    .split(/[\s,]+/)
    .filter(p => p.indexOf(':') > 0)
    .map(p => {
      const at = p.indexOf(':')
      return [p.slice(0, at), p.slice(at + 1)] satisfies [string, string]
    })
  return pairs.length ? Object.fromEntries(pairs) : undefined
}

export interface Choice {
  hub: Hub
  assembly: HubAssembly
}

// How a binding came about: a declaration for this graph, the hubs' and the
// site's names, or a choice the user made for every graph of the sample
export type How = 'declared' | 'named' | 'remembered'

export type Binding =
  | { status: 'none' }
  | { status: 'pending' }
  | { status: 'unknown'; reason: string; candidates: Choice[] }
  | ({ status: 'bound'; how: How } & Choice)

let linked: string[] = []

// hubs a link names, ahead of the user's and the site's
export function linkHubs(urls: string[]) {
  linked = urls
}

export const linkedHubs = () => linked

export function declarationOf(b: Backbone | undefined) {
  return b ? state.source?.declared?.[backboneKey(b)] : undefined
}

// How many alias files the page reads to narrow down bare contig names
const ALIAS_FILES = 12

// The assemblies the backbone may be on where nothing names one: for contigs
// that name no sample, those whose sequence names include every contig; for
// a sample, those whose names or description mention it
async function candidatesFor(b: Backbone, hubs: Hub[]) {
  const all = hubs.flatMap(hub =>
    hub.assemblies.map(assembly => ({ hub, assembly })),
  )
  if (b.named) {
    const sample = normal(panSNSample(b.prefixes[0] ?? ''))
    return sample.length < 2
      ? []
      : all.filter(({ assembly: a }) =>
          normal(
            [a.name, ...a.aliases, a.displayName ?? ''].join(' '),
          ).includes(sample),
        )
  }
  const withNames = all
    .filter(c => c.assembly.refNameAliases)
    .slice(0, ALIAS_FILES)
  const named = await Promise.all(
    withNames.map(async c => {
      const rows = await loadAliases(c.assembly.refNameAliases!).catch(() => [])
      const names = new Set([
        ...rows.flat(),
        ...Object.keys(c.assembly.contigs ?? {}),
      ])
      return b.contigs.every(k => names.has(k.contig)) ? [c] : []
    }),
  )
  return named.flat()
}

const overlaid = (entry: OrderedHub, hub: Hub) =>
  withOverlay(hub, mergeOverlays(entry.site, entry.user))

function rememberedAssembly(b: Backbone, hub: Hub, user: HubOverlay) {
  const prefixes = new Set(b.prefixes.map(p => p.toLowerCase()))
  return hub.assemblies.find(a =>
    user.aliases?.[a.name]?.some(n => prefixes.has(n.toLowerCase())),
  )
}

async function resolve(
  b: Backbone,
  d: Declaration | undefined,
  entries: OrderedHub[],
): Promise<Binding> {
  const failed: string[] = []
  const loaded: { entry: OrderedHub; hub: Hub }[] = []
  const load = async (entry: OrderedHub) => {
    try {
      const hub = await loadHub(entry.url)
      if (!loaded.some(l => l.entry === entry)) {
        loaded.push({ entry, hub })
      }
      return hub
    } catch (e) {
      console.error(e)
      const label = hubLabel(entry.url)
      if (!failed.includes(label)) {
        failed.push(label)
      }
      return undefined
    }
  }
  if (d) {
    const first = d.hub ? entries.filter(e => e.url === d.hub) : []
    const rest = d.hub
      ? [
          ...(first.length ? [] : [{ url: d.hub, site: {}, user: {} }]),
          ...entries,
        ]
      : entries
    for (const entry of [...first, ...rest]) {
      const raw = await load(entry)
      const hub = raw && overlaid(entry, raw)
      const assembly = hub && assemblyNamed(hub, d.assembly)
      if (hub && assembly) {
        return { status: 'bound', how: 'declared', hub, assembly }
      }
    }
  } else if (b.prefixes.length) {
    for (const entry of entries.filter(e => e.user.aliases)) {
      const raw = await load(entry)
      const hub = raw && overlaid(entry, raw)
      const assembly = hub && rememberedAssembly(b, hub, entry.user)
      if (hub && assembly) {
        return { status: 'bound', how: 'remembered', hub, assembly }
      }
    }
    for (const entry of entries) {
      const raw = await load(entry)
      const assembly =
        raw && backboneAssembly(b, withOverlay(raw, entry.site).assemblies)
      if (raw && assembly) {
        const hub = overlaid(entry, raw)
        return {
          status: 'bound',
          how: 'named',
          hub,
          assembly: assemblyNamed(hub, assembly.name)!,
        }
      }
    }
  } else {
    await Promise.all(entries.map(load))
  }
  const couldnt = failed.length ? ` (couldn't read ${failed.join(', ')})` : ''
  const order = new Map(entries.map((e, i) => [e.url, i]))
  const hubs = loaded
    .toSorted((x, y) => order.get(x.entry.url)! - order.get(y.entry.url)!)
    .map(({ entry, hub }) => overlaid(entry, hub))
  return {
    status: 'unknown',
    reason: d
      ? `No hub has an assembly named ${d.assembly}${couldnt}`
      : !b.named
        ? `The reference ${b.contigs.map(c => c.contig).join(', ')} names no sample${couldnt}`
        : `No hub has an assembly for ${b.prefixes[0] ?? backboneLabel(b)}${couldnt}`,
    candidates: d ? [] : await candidatesFor(b, hubs),
  }
}

const NONE = {
  binding: { status: 'none' } as Binding,
  ready: Promise.resolve({ status: 'none' } as Binding),
}
let current: { key: string; binding: Binding; ready: Promise<Binding> } = {
  key: '',
  ...NONE,
}
const listeners = new Set<() => void>()

export function onBindingChange(fn: () => void) {
  listeners.add(fn)
}

// The drawn backbone's binding, resolved once per backbone, declaration and
// hub list, with a promise of it for whoever waits on hubs to load
function referenceBinding() {
  const backbone = backboneOf(state.graph)
  if (!backbone) {
    return NONE
  }
  const d = declarationOf(backbone)
  const entries = orderedHubs(linked)
  const key = JSON.stringify([
    backbone.contigs.map(c => c.refName),
    d,
    entries,
    siteConfig().hubs,
  ])
  if (current.key !== key) {
    const entry = {
      key,
      binding: { status: 'pending' } as Binding,
      ready: siteReady.then(() => resolve(backbone, d, orderedHubs(linked))),
    }
    current = entry
    void entry.ready.then(b => {
      entry.binding = b
      if (current === entry) {
        for (const fn of listeners) {
          fn()
        }
      }
    })
  }
  return current
}

export const binding = () => referenceBinding().binding

export interface ReferenceWindow extends Choice {
  how: How
  backbone: Backbone
  // the cut's window where it applies, else each contig's span, named by the
  // contig alone however the window was written (`K12#1#chr:…`)
  regions: Region[]
  // the assembly's name for a contig the graph names otherwise
  contigs: Record<string, string>
}

export function referenceWindow(): ReferenceWindow | undefined {
  const b = binding()
  const backbone = backboneOf(state.graph)
  return b.status === 'bound' && backbone
    ? {
        hub: b.hub,
        assembly: b.assembly,
        how: b.how,
        backbone,
        regions: state.region
          ? [
              {
                ...state.region,
                refName: panSNContig(state.region.refName),
              },
            ]
          : backbone.contigs.map(c => ({
              refName: c.contig,
              start: c.start,
              end: c.end,
            })),
        contigs: {
          ...b.assembly.contigs,
          ...declarationOf(backbone)?.contigs,
        },
      }
    : undefined
}

// The assembly reference positions count on: the sample the backbone names,
// else the assembly it is bound to
export function referenceAssembly() {
  const b = backboneOf(state.graph)
  const bound = binding()
  return b?.named
    ? panSNSample(b.contigs[0]!.refName)
    : bound.status === 'bound'
      ? bound.assembly.name
      : undefined
}

// `GRCh38 chr6`, for a ramp or scale along the reference, where it lies on
// one contig: the core's label, after the bound assembly where the graph
// names no sample
export function referenceName() {
  const label = state.graph && referenceLabel(state.graph, state.region)
  const bound = binding()
  return label && !backboneOf(state.graph)?.named && bound.status === 'bound'
    ? `${bound.assembly.name} ${label}`
    : label
}

// What the keys call the reference, the graph's key and the walk rows' alike
export function keyReference() {
  const name = referenceName() ?? referenceAssembly()
  return state.graph
    ? keyReferenceName(state.graph, state.region, name)
    : (name ?? 'the reference')
}

// why the page has no assembly for the reference, if it hasn't
export function bindingReason(b: Binding) {
  return b.status === 'none'
    ? 'Needs a graph with reference coordinates'
    : b.status === 'pending'
      ? 'Finding the reference assembly…'
      : b.status === 'unknown'
        ? b.reason
        : undefined
}

export function assemblyLabel(c: Choice) {
  return c.assembly.displayName
    ? `${c.assembly.name}, ${c.assembly.displayName}`
    : c.assembly.name
}

export function targetOf(w: ReferenceWindow): Target {
  return {
    host: siteConfig().jbrowse,
    hub: w.hub,
    assembly: w.assembly,
    geneTrack: geneTrackOf(w),
  }
}
