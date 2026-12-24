import {
  PLACEMENT_CHOICE_TEXT,
  deletionHoverText,
  edgeHoverText,
  formatBp,
  inversionHoverText,
  loadingText,
  nodeDepthText,
  panSNContig,
  rowSpan,
  statedLocus,
  swapHoverText,
  turnedStretch,
  walkRowReadout,
  walkedBp,
} from '@jbrowse/bandage-core'
import {
  linkEventLines,
  linkShareText,
  nodeEventLines,
  nodeShareText,
} from '@jbrowse/bandage-core/foldedHover'

import { HPRC, HPRC_WALKS } from './gbz'
import { hollowDetails, hollowHover } from './hollow'
import { esc } from './overlays'

import type { Recent } from './recent'
import type {
  AbridgedCut,
  DeletionEdge,
  GeneModel,
  Graph,
  GraphNode,
  PaddedFoot,
  WalkRow,
} from '@jbrowse/bandage-core'

// `Force-directed` for `Force-directed layout`, where the context says layout
export const layoutName = (label: string) => label.replace(/ layout$/, '')

export function ago(at: number, now = Date.now()) {
  const minutes = (now - at) / 60_000
  if (minutes < 1) {
    return 'just now'
  }
  const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
    minutes < 60
      ? [minutes, 'minute']
      : minutes < 60 * 24
        ? [minutes / 60, 'hour']
        : [minutes / (60 * 24), 'day']
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(
    -Math.round(value),
    unit,
  )
}

// Where a recent graph came from, the assemblies declared for it, and when,
// with `base` resolving a relative url
export function recentDetail(r: Recent, base: string, now = Date.now()) {
  const host = (url: string) => new URL(url, base).host
  const where =
    r.kind === 'file'
      ? 'File on this computer'
      : r.kind === 'url'
        ? host(r.url)
        : `${r.gbz.db === HPRC.db || r.gbz.db === HPRC_WALKS ? 'HPRC' : host(r.gbz.db)} cut${
            r.gbz.haplotypes?.length
              ? `, ${r.gbz.haplotypes.length} haplotypes`
              : ''
          }`
  const on = [...new Set(Object.values(r.declared ?? {}).map(d => d.assembly))]
  return `${where}${on.length ? ` on ${on.join(', ')}` : ''} · ${ago(r.at, now)}`
}

// The genes a backbone node overlaps, with `here` set to 'intron here' where
// the node overlaps none of a gene's exons, else to the count of exons it
// overlaps in a gene of several
export const lengthText = ({ length, lengthSpan }: GraphNode) =>
  lengthSpan
    ? `${lengthSpan.least.toLocaleString()}\u2013${lengthSpan.most.toLocaleString()} bp`
    : `${length.toLocaleString()} bp`

export function genesOn(node: GraphNode, genes: GeneModel[] = []) {
  const s = node.stable
  if (s?.rank !== 0) {
    return []
  }
  const end = s.start + node.length
  const over = (r: { start: number; end: number }) =>
    r.start < end && r.end > s.start
  return genes
    .filter(g => g.refName === s.refName && over(g))
    .map(g => {
      const exons = g.exons.filter(over).length
      return {
        name: g.name,
        here: !exons
          ? 'intron here'
          : g.exons.length > 1
            ? `${exons} exon${exons > 1 ? 's' : ''} here`
            : '',
      }
    })
}

const MAX_HOVER_GENES = 3

// A hollow node says whose sequence it stands for in the cut's `abridged`,
// and with `loads` that a click leads to its load, where one can work
export function nodeHtml(
  node: GraphNode,
  graph: Graph | undefined,
  genes?: GeneModel[],
  abridged?: AbridgedCut,
  loads = false,
) {
  const hollow = hollowHover(node, abridged, loads)
  return hollow
    ? hollow.map(line => esc(line)).join('<br>')
    : graphNodeHtml(node, graph, genes)
}

const locusText = (node: GraphNode) => {
  const locus = statedLocus(node)
  return locus
    ? `${locus.refName}:${(locus.start + 1).toLocaleString()}`
    : undefined
}

function graphNodeHtml(
  node: GraphNode,
  graph: Graph | undefined,
  genes?: GeneModel[],
) {
  const lines = [
    ...(graph ? nodeEventLines(graph, graph.threadEvents, node.id) : []),
    graph && nodeShareText(graph, node),
    locusText(node),
  ].filter(line => line !== undefined)
  let html = `<strong>${esc(node.name)}</strong> — ${[lengthText(node), nodeDepthText(graph, node)].filter(Boolean).join(', ')}`
  for (const line of lines) {
    html += `<br>${esc(line)}`
  }
  const over = genesOn(node, genes)
  for (const g of over.slice(0, MAX_HOVER_GENES)) {
    html += `<br><em>${esc(g.name)}</em>${g.here ? `: ${g.here}` : ''}`
  }
  if (over.length > MAX_HOVER_GENES) {
    html += `<br>+${over.length - MAX_HOVER_GENES} more genes`
  }
  return html
}

export function nodeText(
  node: GraphNode,
  graph: Pick<Graph, 'depthStated'> | undefined,
) {
  return [
    node.name,
    lengthText(node),
    nodeDepthText(graph, node),
    locusText(node),
  ]
    .filter(Boolean)
    .join(', ')
}

const onNextLine = (where: string | undefined) =>
  where ? `<br>${esc(where)}` : ''

// A link that skips reference sequence, or turns strand on it as an inversion
// does, says how much in the key's words, under
// the label of the fold's deletion it is, as the tube maps print it. One over
// a block its haplotypes read on the other side of its neighbour says the two
// are swapped, since they skip neither. The fold's label counts its haplotypes,
// `deletion 1 kb, 1 of 2 haplotypes`, so such a link gives no share of the
// haplotypes drawn, which would count them again among another total
export function edgeHtml(
  graph: Graph,
  edgeIndex: number,
  skip: DeletionEdge | PaddedFoot | undefined,
  nameOf: (id: string) => string,
  reference: string | undefined,
) {
  const edge = graph.edges[edgeIndex]!
  const text = edgeHoverText(
    edge,
    skip,
    nameOf,
    undefined,
    turnedStretch(graph, edge),
  )
  const events = linkEventLines(graph, graph.threadEvents, edgeIndex)
  const share = events.length > 0 ? undefined : linkShareText(graph, edge)
  const said = text.swap
    ? `${esc(swapHoverText(text.swap.bp, text.swap.other, text.swap.first, reference))}${onNextLine(text.swap.where)}`
    : text.deletion
      ? `${esc(deletionHoverText(text.deletion.bp, reference))}${onNextLine(text.deletion.where)}`
      : text.inversion
        ? `${esc(inversionHoverText(text.inversion.bp, reference))}${onNextLine(text.inversion.where)}`
        : `Edge: ${esc(text.ends)}`
  return [
    ...events.map(line => `<strong>${esc(line)}</strong>`),
    said,
    ...(share ? [esc(share)] : []),
  ].join('<br>')
}

// A gene's name, its span in 1-based closed coordinates and its strand, and
// whether it runs past the cut when the backbone covers less than `covered`
// of it
export function geneText(gene: GeneModel, covered = 1) {
  const strand =
    gene.strand > 0 ? ', + strand' : gene.strand < 0 ? ', − strand' : ''
  return `${gene.name}\n${panSNContig(gene.refName)}:${(gene.start + 1).toLocaleString()}-${gene.end.toLocaleString()}${strand}${
    covered < 0.98 ? '\nRuns past the cut' : ''
  }`
}

// A walk row's bar: its haplotype, the bp it walks, not those it spends away
// from the window, and the span of its own contig, or for a row with no step
// in the cut its departures, in the words of the bar's readout. A departure
// whose place the writer chose says so.
export function rowHtml(row: WalkRow, reference: WalkRow | undefined) {
  const span = row.axis && rowSpan(row.axis, row.bp)
  const length = row.stepless
    ? walkRowReadout(row, reference)
    : `${formatBp(walkedBp(row))}${row.placementChoice ? ` · ${PLACEMENT_CHOICE_TEXT}` : ''}`
  return `<strong>${esc(row.label)}</strong> ${esc(length)}${
    span && row.axis
      ? `<br>${esc(row.axis.contig)}:${(span.start + 1).toLocaleString()}-${span.end.toLocaleString()}`
      : ''
  }`
}

// A stretch of a contig as a reader types it, 1-based and closed
export function contigSpan(contig: string, start: number, end: number) {
  return end - start === 1
    ? `${contig}:${end.toLocaleString()}`
    : `${contig}:${(start + 1).toLocaleString()}-${end.toLocaleString()}`
}

// What a hollow node's details lead with: whose sequence it stands for and
// how much, why only its length was read where the cut chose that, where it
// lies on the haplotype's own contig, then with `loads` the Load, or why none
// can work here; while `loading` names its haplotype the Load says so and
// cannot be clicked. A GFA file's length-only node, which no cut made, has
// none.
export function hollowLead(
  node: GraphNode,
  abridged: AbridgedCut | undefined,
  loads: boolean,
  loading?: string,
) {
  const hollow = hollowDetails(node, abridged)
  const offer = hollow?.offer
  const s = node.stable
  const lines = [
    ...(hollow?.why ? [esc(hollow.why)] : []),
    ...(s
      ? [
          `<small>${esc(contigSpan(panSNContig(s.refName), s.start, s.start + node.length))}</small>`,
        ]
      : []),
  ]
  return hollow && offer
    ? {
        title: hollow.title,
        body: `${lines.length ? `<p>${lines.join('<br>')}</p>` : ''}${
          offer.blocked
            ? `<p class="blocked">${esc(offer.text)}${offer.detail ? `<br><small>${esc(offer.detail)}</small>` : ''}</p>`
            : ''
        }`,
        action:
          loads && !offer.blocked
            ? offer.haplotype === loading
              ? `<button type="button" class="load" disabled>${esc(loadingText(loading))}</button>`
              : `<button type="button" class="load" data-full="${esc(offer.haplotype)}">${esc(offer.text)}</button>`
            : '',
      }
    : undefined
}
