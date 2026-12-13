import {
  formatLocus,
  loadGraph,
  loadingText,
  statedSpec,
} from '@jbrowse/bandage-core'

import { readAddress, writeSpec } from './address'
import { setAsideAsked } from './asked'
import {
  dismiss,
  done,
  fail,
  idle,
  notify,
  pending,
  progress,
  report,
} from './feedback'
import { HPRC_WALKS, cutGbz, walkLinksOf } from './gbz'
import { loadGenes, stopGenes } from './genes'
import {
  EVERY_HAPLOTYPE,
  anyHollow,
  landedText,
  liftLoad,
  loadsFirst,
  sameInFull,
  withAsked,
  withoutAsked,
} from './hollow'
import { siteConfig } from './hubs'
import { relayout, stopLayout } from './layout'
import { askView, forgetAskedView } from './linkView'
import { gbzData, gbzOfData } from './query'
import { fetchOk, fileBytes, readError } from './read'
import { remember } from './recent'
import {
  backboneKey,
  backboneOf,
  linkHubs,
  linkedHubs,
  onBindingChange,
  referenceWindow,
} from './reference'
import { parseRegion } from './region'
import { withLayout } from './settings'
import {
  abridged,
  clearInteraction,
  forgetSearch,
  cutsWholeWalks,
  followSpec,
  onSpecChange,
  showTransformed,
  spec,
  state,
  updateSpec,
} from './state'
import { ui } from './ui'
import {
  draw,
  holdPicture,
  rebuild,
  releasePicture,
  scheduleDraw,
  showCaption,
} from './view'
import {
  askWalks,
  askedWalks,
  onWalksChange,
  takeAskedWalks,
  walkSpecs,
} from './walks'

import type { Work } from './feedback'
import type { GbzSource, WalkLinks } from './gbz'
import type { Asked } from './hollow'
import type { Region } from './jbrowse'
import type { Declaration } from './reference'
import type { Source } from './state'
import type {
  AbridgedCut,
  GeneData,
  GraphData,
  GraphSpec,
  LayoutModeValue,
  Unabridged,
  WalkLayer,
} from '@jbrowse/bandage-core'

let liveOpen = 0
let openAbort: AbortController | undefined
let openWork: Work | undefined

// the haplotype a Load is reading in full, until its drawing lands
let loadingNow: string | undefined

export const loadingHaplotype = () => loadingNow

function loaded() {
  loadingNow = undefined
  scheduleDraw()
}

function beginOpen(text: string) {
  openAbort?.abort()
  stopGenes()
  loadingNow = undefined
  openAbort = new AbortController()
  done(openWork)
  openWork = progress(text)
  const open = ++liveOpen
  dismiss()
  return {
    live: () => open === liveOpen,
    signal: openAbort.signal,
    work: openWork,
  }
}

// The hubs a link named, and the assembly the reference is on where someone
// chose it rather than the hubs' and the site's names finding it, so the link
// finds it again for anyone
function referenceData(): GeneData | undefined {
  const w = referenceWindow()
  const chosen = w && w.how !== 'named' ? w : undefined
  const siteHub = siteConfig().hubs.some(h => h.url === chosen?.hub.url)
  const hubs = [
    ...new Set([
      ...linkedHubs(),
      ...(chosen && !siteHub ? [chosen.hub.url] : []),
    ]),
  ]
  const contigs = chosen
    ? Object.fromEntries(
        chosen.backbone.contigs.flatMap(c =>
          chosen.contigs[c.contig]
            ? [[c.contig, chosen.contigs[c.contig]!]]
            : [],
        ),
      )
    : {}
  const data: GeneData = {
    ...(hubs.length ? { hubs } : {}),
    ...(chosen ? { assembly: chosen.assembly.name } : {}),
    ...(Object.keys(contigs).length ? { contigs } : {}),
  }
  return Object.keys(data).length ? data : undefined
}

// the path a link asks to draw x along, which the next graph to open takes
let askedAlong = ''

function failOpen(e: unknown) {
  askWalks()
  forgetAskedView()
  askedAlong = ''
  fail(e)
}

const NODE_LIMIT = 40_000
let nodeLimit = NODE_LIMIT

// what the graph on screen was read from, where a link can read it again
let linkData: GraphData | undefined

// The spec a link states: the settings, the graph's source, the assembly its
// reference is on, the walk it is drawn along and the walks lifted
function linkSpec(data: GraphData): GraphSpec {
  const s = spec()
  const walks = walkSpecs()
  const genes = referenceData()
  return statedSpec({
    ...s,
    data:
      nodeLimit === NODE_LIMIT
        ? data
        : { ...data, limits: { nodes: nodeLimit } },
    layout: { ...s.layout, along: state.referencePath || undefined },
    genes: { ...s.genes, data: genes },
    walks: walks.length ? walks : undefined,
  })
}

export function writeLink() {
  if (linkData) {
    writeSpec(linkSpec(linkData))
  }
}

function setLinkData(data: GraphData | undefined) {
  linkData = data
  if (data) {
    writeLink()
  } else {
    writeSpec(undefined)
  }
}

function declarationOf(genes: GeneData | undefined): Declaration | undefined {
  const assembly = genes?.assembly
  const contigs = genes?.contigs
  return assembly
    ? { assembly, ...(contigs ? { contigs: { ...contigs } } : {}) }
    : undefined
}

// What a graph says while its layout runs, in place of the layout's own
// words, and does once it is drawn
interface Drawing {
  said: string | undefined
  drawn: () => void
}

type Parsed = ReturnType<typeof loadGraph>

// `declare` is the assembly a link or example says the graph's reference is on,
// and `along` the path to draw x along, by default the link's `along` parameter;
// `parsed` is the graph where it was already read from `gfa`, `drawPast`
// what Draw anyway does with the graph read, in place of drawing it,
// `overLimit` what the page does first with a graph over the limit, in place
// of offering Draw anyway, and `holds` keeps the picture on screen, with its
// selected node where the graph still has it, until this graph is laid out
function openGFA(
  gfa: Source['gfa'],
  {
    declare,
    walks,
    along = askedAlong,
    ...source
  }: Omit<Source, 'gfa'> & {
    declare?: Declaration
    walks?: WalkLayer[]
    along?: string
  },
  onOpen?: () => void,
  maxNodes = nodeLimit,
  drawing?: Drawing,
  {
    parsed,
    drawPast,
    overLimit,
    holds = false,
  }: {
    parsed?: Parsed
    drawPast?: (graph: Parsed) => void
    overLimit?: (graph: Parsed) => void
    holds?: boolean
  } = {},
) {
  askedAlong = ''
  const work = progress('Parsing GFA')
  try {
    const graph =
      parsed ??
      loadGraph(gfa, source.name, { referencePath: along || undefined })
    if (graph.nodes.length > maxNodes) {
      if (overLimit) {
        overLimit(graph)
      } else {
        const restoreAsked = setAsideAsked()
        notify(
          `${source.name} has ${graph.nodes.length.toLocaleString()} nodes, over the ${maxNodes.toLocaleString()} this page draws by default. On a laptop, ${NODE_LIMIT.toLocaleString()} nodes take about 20 s to lay out.`,
          false,
          {
            label: 'Draw anyway',
            run: () => {
              restoreAsked()
              if (drawPast) {
                drawPast(graph)
              } else {
                openGFA(
                  gfa,
                  { ...source, declare, walks, along },
                  onOpen,
                  Infinity,
                  drawing,
                  { parsed: graph },
                )
              }
            },
          },
        )
      }
      return
    }
    state.referencePath = graph.referencePath === along ? along : ''
    // the path a walk-anchored cut is first drawn along is the one its region
    // is on
    const regionPath =
      source.regionPath ??
      (source.region && graph.anchoredBy === 'paths'
        ? graph.referencePath
        : undefined)
    const backbone = backboneOf(graph)
    const declared =
      declare && backbone
        ? { ...source.declared, [backboneKey(backbone)]: declare }
        : source.declared
    forgetSearch(!!source.gbz && source.gbz.db === state.source?.gbz?.db)
    state.source = { ...source, regionPath, gfa, declared }
    state.region =
      source.region && (!regionPath || graph.referencePath === regionPath)
        ? source.region
        : undefined
    const selected = state.selectedNode
    if (holds) {
      holdPicture()
    } else {
      releasePicture()
    }
    state.read = graph
    state.layout = undefined
    state.stack = []
    state.modeOverride = undefined
    state.engineOverride = undefined
    showTransformed()
    state.walkLayers = takeAskedWalks(graph, walks)
    clearInteraction()
    state.selectedNode =
      holds && state.graph?.nodes.some(node => node.id === selected)
        ? selected
        : null
    document.title = `${source.name} · panbandage`
    ui.empty.hidden = true
    showCaption()
    loadGenes()
    void relayout(drawing?.said).then(() => {
      if (state.read === graph) {
        if (state.layout) {
          drawing?.drawn()
        } else {
          loaded()
        }
      }
    })
    onOpen?.()
  } catch (e) {
    failOpen(e)
  } finally {
    done(work)
  }
}

export async function openUrl(
  url: string,
  extra: {
    description?: string
    region?: Region
    remember?: boolean
    declare?: Declaration
    declared?: Source['declared']
  } = {},
) {
  const name = url.slice(url.lastIndexOf('/') + 1) || url
  const { live, signal, work } = beginOpen(`Fetching ${name}`)
  try {
    const res = await fetchOk(url, { signal }).catch((e: unknown) => {
      throw readError(e, url)
    })
    const text = await fileBytes(await res.blob())
    const absolute = new URL(url, location.href)
    const recent = extra.remember
      ? ({ kind: 'url', url: absolute.href, name } as const)
      : undefined
    if (live()) {
      openGFA(
        text,
        {
          name,
          description: extra.description,
          region: extra.region,
          url: absolute.protocol.startsWith('http') ? absolute.href : undefined,
          declare: extra.declare,
          declared: extra.declared,
          recent,
        },
        () => {
          setLinkData({ url, format: { type: 'gfa' } })
          rememberSource()
        },
      )
    }
  } catch (e) {
    if (live() && !signal.aborted) {
      failOpen(e)
    }
  } finally {
    done(work)
  }
}

// What a re-cut keeps of the region on screen, or the recent list of a cut
interface Kept {
  declared: Source['declared']
  regionPath: Source['regionPath']
  referencePath: string
  walks: WalkLayer[]
  recent: Source['recent']
}

// The cut the page asked before it drew, with the graph read from it
interface Refused {
  gfa: Source['gfa']
  abridged: AbridgedCut
  parsed: Parsed
}

// `asked` is the click the cut answers, which keeps the drawing where the
// cut reads the same haplotypes in full as the one on screen, and draws past
// the nodes this page draws by default where the drawing it answers was.
// `past` is the cut Draw anyway was clicked on: the region is cut again as a
// load from the drawing would cut it, so what each length-only haplotype
// offers is what that load would do, and drawn from `past` where both read
// the same haplotypes in full. `within` is a cut over the limit with
// haplotypes length only, cut again as Draw anyway would before it is
// offered, and drawn where that cut is within the limit, since reading
// haplotypes in full can take fewer nodes than their hollow marks
export async function openGbz(
  src: GbzSource,
  description?: string,
  rememberIt = false,
  declare?: Declaration,
  kept: Partial<Kept> = {},
  {
    asked,
    past,
    within,
  }: { asked?: Asked; past?: Refused; within?: Refused } = {},
) {
  const loading = asked && 'load' in asked ? asked.load : undefined
  const { live, signal, work } = beginOpen(
    loading === undefined ? 'Opening the cut' : loadingText(loading),
  )
  const wholeWalks = cutsWholeWalks()
  const lifted = kept.walks?.map(l => l.walk) ?? askedWalks()
  loadingNow = loading
  draw()
  const previous = abridged()
  const drawnNow = state.source?.gbz
  const holds =
    !!state.layout &&
    state.stack.length === 0 &&
    drawnNow?.db === src.db &&
    drawnNow.region === src.region
  const onScreen = asked ? state.read?.nodes : undefined
  const drawnPast = past !== undefined || (onScreen?.length ?? 0) > nodeLimit
  const tried = past ?? within
  try {
    parseRegion(src.region)
    const {
      gfa,
      region,
      sample,
      abridged: next,
    } = await cutGbz(
      wholeWalks ? { ...src, snarls: 'overlapping' } : src,
      text => {
        if (loading === undefined) {
          report(work, text)
        }
      },
      signal,
      { lifted, nodeLimit: drawnPast || within ? undefined : nodeLimit },
    )
    if (!live()) {
      return
    }
    const cut = { ...src, region: formatLocus(parseRegion(src.region)) }
    const opened = () => {
      setLinkData(gbzData(cut))
      if (rememberIt) {
        rememberSource()
      }
    }
    const drawn = () => {
      loaded()
      const said = asked && next ? landedText(asked, previous, next) : undefined
      if (said) {
        notify(said, false)
      }
    }
    if (
      asked &&
      previous &&
      next &&
      state.source &&
      sameInFull(previous, next)
    ) {
      state.source = { ...state.source, gbz: cut, abridged: next }
      opened()
      drawn()
      rebuild()
    } else {
      const reread =
        tried && next && sameInFull(tried.abridged, next) ? tried : undefined
      openGFA(
        reread?.gfa ?? gfa,
        {
          name: `${sample} ${src.region}`,
          description,
          region,
          gbz: cut,
          abridged: next,
          wholeWalks,
          sample,
          declare,
          declared: kept.declared,
          regionPath: kept.regionPath,
          walks: kept.walks,
          along: kept.referencePath,
          recent:
            kept.recent ??
            (rememberIt
              ? { kind: 'gbz', gbz: cut, name: src.region }
              : undefined),
        },
        opened,
        drawnPast ? Infinity : nodeLimit,
        {
          said: loading === undefined ? undefined : loadingText(loading),
          drawn,
        },
        {
          holds,
          parsed: reread?.parsed,
          drawPast:
            next && anyHollow(next) && !within
              ? parsed => {
                  void openGbz(src, description, rememberIt, declare, kept, {
                    asked,
                    past: { gfa, abridged: next, parsed },
                  })
                }
              : undefined,
          overLimit:
            next && anyHollow(next) && !asked && !tried
              ? parsed => {
                  void openGbz(src, description, rememberIt, declare, kept, {
                    within: { gfa, abridged: next, parsed },
                  })
                }
              : undefined,
        },
      )
    }
  } catch (e) {
    if (live()) {
      loaded()
    }
    if (live() && !signal.aborted) {
      failOpen(readError(e, src.db))
    }
  } finally {
    done(work)
  }
}

export async function openFile(
  file: File | Promise<File>,
  name: string,
  handle?: FileSystemFileHandle,
  declared?: Source['declared'],
) {
  const { live, work } = beginOpen(`Reading ${name}`)
  try {
    const text = await fileBytes(await file)
    if (live()) {
      const recent = handle
        ? ({ kind: 'file', handle, name } as const)
        : undefined
      openGFA(text, { name, declared, recent }, () => {
        setLinkData(undefined)
        rememberSource()
      })
    }
  } catch (e) {
    if (live()) {
      failOpen(e)
    }
  } finally {
    done(work)
  }
}

// Cuts the region on screen again when walk rows came to need whole walks, or
// stopped needing them, and says whether it did. Not while another open is
// under way, which the re-cut would cancel, nor inside a popped bubble, which
// it would close; Back cuts it then.
export function recut() {
  const source = state.source
  if (
    !source?.gbz ||
    pending(openWork) ||
    state.stack.length > 0 ||
    !!source.wholeWalks === cutsWholeWalks()
  ) {
    return false
  }
  void openGbz(source.gbz, source.description, false, undefined, keptOf(source))
  return true
}

function keptOf(source: Source): Partial<Kept> {
  return {
    declared: source.declared,
    regionPath: source.regionPath,
    referencePath: state.referencePath,
    walks: state.walkLayers,
    recent: source.recent,
  }
}

// Cuts the region on screen again with the links `links` names. Not inside a
// popped bubble, which the cut would close.
export function setWalkLinks(links: WalkLinks) {
  const source = state.source
  if (
    source?.gbz &&
    state.stack.length === 0 &&
    walkLinksOf(source.gbz) !== links
  ) {
    void openGbz(
      { ...source.gbz, links },
      source.description,
      false,
      undefined,
      keptOf(source),
    )
  }
}

// Whether the graph on screen is a cut a click can make again. Not inside a
// popped bubble, which the cut would close.
export const cutsAgain = () => !!state.source?.gbz && state.stack.length === 0

// Cuts the region on screen again with what `change` makes of the haplotypes
// its spec asks for in full
function reask(
  change: (unabridged: Unabridged | undefined) => Unabridged | undefined,
  asked: Asked,
) {
  const source = state.source
  if (source?.gbz && cutsAgain()) {
    void openGbz(
      { ...source.gbz, unabridged: change(source.gbz.unabridged) },
      source.description,
      false,
      undefined,
      keptOf(source),
      { asked },
    )
  }
}

// Asks for `haplotype` in full after those the spec already names
export function loadInFull(haplotype: string) {
  const first = loadsFirst(abridged(), haplotype)
  reask(unabridged => withAsked(unabridged, haplotype, first), {
    load: haplotype,
  })
}

export function loadAllInFull() {
  reask(() => EVERY_HAPLOTYPE, { loadAll: true })
}

// Takes `name` off the haplotypes the spec asks for in full, or with none
// goes back from every haplotype to as many as fit
export function forgetInFull(name?: string) {
  reask(unabridged => withoutAsked(unabridged, name), { relist: true })
}

// Reads walks just lifted in full for the cut on screen, which the spec does
// not come to name, where a load of them can work
export function readLiftedWalks(names: string[]) {
  const source = state.source
  const load = liftLoad(abridged(), names)
  if (source?.gbz && load && cutsAgain()) {
    void openGbz(
      source.gbz,
      source.description,
      false,
      undefined,
      keptOf(source),
      {
        asked: load === 'several' ? { relist: true } : { load: load.haplotype },
      },
    )
  }
}

// Saves the graph on screen to the Open dialog's recent list, with the
// assemblies declared for it, where it was opened to be remembered
export function rememberSource() {
  const s = state.source
  if (s?.recent) {
    void remember({ ...s.recent, declared: s.declared })
  }
}

// Re-reads the graph on screen along the path `along`, its walks still lifted
export function reparse(along: string) {
  const { gfa, ...src } = state.source!
  openGFA(
    gfa,
    { ...src, walks: state.walkLayers, along },
    () => {
      writeLink()
    },
    Infinity,
  )
}

function cancel() {
  const drawing = !!state.layout
  openAbort?.abort()
  liveOpen++
  loaded()
  stopLayout()
  idle()
  if (state.graph && !drawing) {
    rebuild()
    notify('Layout cancelled. Pick a faster one from the Layout menu.', false)
  }
}

ui.cancel.addEventListener('click', cancel)

export type Example = {
  name: string
  description: string
  layout?: LayoutModeValue
} & (
  | { file: string; region?: string }
  | { walks: string; region: string; haplotypes?: string[] }
)

export let examples: Example[] = []

const isExampleList = (list: unknown): list is Example[] => Array.isArray(list)

export async function loadExamples() {
  examples = await fetch('examples/index.json')
    .then(async res => {
      const list: unknown = await res.json()
      return isExampleList(list) ? list : []
    })
    .catch(() => [])
}

export function openExample(x: Example) {
  const mode = x.layout
  if (mode) {
    updateSpec(s => withLayout(s, { mode }))
  }
  if ('file' in x) {
    const url = `examples/${x.file}`
    void openUrl(url, {
      description: x.description,
      region: x.region ? parseRegion(x.region) : undefined,
    })
  } else {
    void openGbz(
      {
        db: x.walks === 'hprc' ? HPRC_WALKS : x.walks,
        region: x.region,
        haplotypes: x.haplotypes,
      },
      x.description,
    )
  }
}

function openFirstExample() {
  if (examples[0]) {
    openExample(examples[0])
  }
}

// The graph a spec names, read and drawn as the spec states
function openLinked(linked: GraphSpec) {
  const { data, walks, ...drawn } = linked
  const { data: genes, ...geneSettings } = drawn.genes ?? {}
  followSpec({ ...drawn, genes: geneSettings })
  askWalks(walks)
  askedAlong = drawn.layout?.along ?? ''
  nodeLimit = data?.limits?.nodes ?? NODE_LIMIT
  linkHubs(
    (genes?.hubs ?? []).flatMap(
      url => URL.parse(url, location.href)?.href ?? [],
    ),
  )
  const declare = declarationOf(genes)
  const gbz = data && gbzOfData(data)
  const gfa = data?.format?.type === 'gfa' ? data.url : undefined
  if (gbz) {
    void openGbz(gbz, undefined, true, declare)
  } else if (gfa) {
    const example = examples.find(
      x => 'file' in x && `examples/${x.file}` === gfa,
    )
    void openUrl(gfa, {
      remember: !example,
      description: example?.description,
      region:
        example && 'file' in example && example.region
          ? parseRegion(example.region)
          : undefined,
      declare,
    })
  } else {
    openFirstExample()
  }
}

// The graph the page's address names, with the settings it states, else the
// first example
export function openFromAddress(hash: string) {
  const { spec: linked, view, node, problems } = readAddress(hash)
  if (problems.length) {
    notify(`The link does not read: ${problems.join('; ')}`)
  }
  askView({ view, node })
  if (linked) {
    openLinked(linked)
  } else {
    openFirstExample()
  }
}

onBindingChange(writeLink)
onSpecChange(writeLink)
onWalksChange(writeLink)
