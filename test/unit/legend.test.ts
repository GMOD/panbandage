import {
  axisScaleOf,
  buildGeometry,
  deletionDrawing,
  deletionEdges,
  drawingBounds,
  drawnMarks,
  fitTransform,
  graphKey,
  layoutGeometryInputs,
  layoutModeByValue,
  loadGraph,
  UNIFORM_COLOR,
  resolveGraphSpec,
  walkLift,
} from '@jbrowse/bandage-core'
import { foldThreads } from '@jbrowse/bandage-core/threadFold'
import { expect, test } from '@playwright/test'

import { legendsHtml, walkAt, walkRowsKeyHtml } from '../../src/overlays'

import type {
  ColorChannel,
  Graph,
  GraphSpec,
  NodeField,
  WalkSpec,
} from '@jbrowse/bandage-core'

const resolvedOn = (spec: GraphSpec, graph: Graph) =>
  resolveGraphSpec(spec, graph).spec

// the walks lifted alone, each in its own lane
const liftOf = (graph: Graph, walks: WalkSpec[]) =>
  walkLift(graph, resolvedOn({ walks }, graph))

// the reference walks 0, 1, 2; `a` skips 1 and takes the arched link
const SKIP = [
  ...[100, 10, 100].map((n, id) => `S\t${id}\t${'A'.repeat(n)}`),
  'P\tref#0#chr\t0+,1+,2+\t*',
  'P\ta#1#c\t0+,2+\t*',
  ...['0 1', '1 2', '0 2'].map(pair => {
    const [from, to] = pair.split(' ')
    return `L\t${from}\t+\t${to}\t+\t0M`
  }),
].join('\n')

// R walks three reference nodes; A leaves it for a 75 kb loop the cut did not
// load, a placeholder, and comes back
const UNLOADED = [
  'S\tr1\t*\tLN:i:20000',
  'S\tr2\t*\tLN:i:30000',
  'S\tr3\t*\tLN:i:25000',
  'S\tp1\t*\tLN:i:75000\tnl:i:1',
  'L\tr1\t+\tr2\t+\t0M',
  'L\tr2\t+\tr3\t+\t0M',
  'L\tr1\t+\tp1\t+\t0M',
  'L\tp1\t+\tr3\t+\t0M',
  'W\tR\t0\tchr\t0\t75000\t>r1>r2>r3',
  'W\tA\t1\tchr\t0\t120000\t>r1>p1>r3',
].join('\n')

// ref steps a 1 bp node and alt another between two 1 kb reference nodes
const SNP = [
  'S\tr1\t*\tLN:i:1000',
  'S\tx\tA',
  'S\ty\tC',
  'S\tr2\t*\tLN:i:1000',
  'L\tr1\t+\tx\t+\t0M',
  'L\tx\t+\tr2\t+\t0M',
  'L\tr1\t+\ty\t+\t0M',
  'L\ty\t+\tr2\t+\t0M',
  'W\tref\t0\tchr\t0\t2001\t>r1>x>r2',
  'W\talt\t1\tchr\t0\t2001\t>r1>y>r2',
].join('\n')

// alt goes round a and b twice
const REPEAT = [
  'S\tr1\t*\tLN:i:100',
  'S\ta\t*\tLN:i:50',
  'S\tb\t*\tLN:i:50',
  'S\tr2\t*\tLN:i:100',
  'L\tr1\t+\ta\t+\t0M',
  'L\ta\t+\tb\t+\t0M',
  'L\tb\t+\ta\t+\t0M',
  'L\tb\t+\tr2\t+\t0M',
  'W\tref\t0\tchr\t0\t300\t>r1>a>b>r2',
  'W\talt\t1\tchr\t0\t400\t>r1>a>b>a>b>r2',
].join('\n')

// The legend of the ordered layout fit to `width`, drawn at `zoom` times the
// fit's scale
function legendAt(
  width: number,
  walks: (string | WalkSpec)[] = [],
  gfa = SKIP,
  reference = 'ref#0#chr',
  smallSites = false,
  zoom = 1,
  color: ColorChannel<NodeField> = { value: UNIFORM_COLOR },
) {
  const graph = loadGraph(gfa, 'cut', { referencePath: reference })
  const layout = layoutModeByValue('ordered').run(graph, undefined)!
  const fit = fitTransform(drawingBounds(layout, {}), width, 300, false)!
  const lifted = walks.map(walk =>
    typeof walk === 'string' ? { name: walk } : walk,
  )
  const spec = resolvedOn(
    {
      layout: { mode: 'ordered' },
      nodes: {
        encoding: {
          color,
          strokeWidth: { field: 'depth', scale: { type: 'sqrt' } },
        },
      },
      sites: { small: { show: smallSites } },
      ...(lifted.length ? { walks: lifted } : {}),
    },
    graph,
  )
  const lift = lifted.length ? walkLift(graph, spec) : undefined
  const batch = buildGeometry({
    ...layoutGeometryInputs(
      layout,
      deletionDrawing(graph, deletionEdges(graph), true),
      { drawsRows: false },
    ),
    graph,
    nodeById: new Map(graph.nodes.map(n => [n.id, n])),
    spec,
    highlight: lift,
    axis: axisScaleOf(fit.scale * zoom, false),
  })
  return legendsHtml({
    key: graphKey(graph, layout, { spec, lift, marks: drawnMarks([batch]) }),
    at: () => undefined,
    paths: [],
    walkBars: undefined,
    referenceName: 'the reference',
    rowGenes: undefined,
    walkRamp: undefined,
    overlaps: graph.walkOverlaps,
  })
}

// At the 150 px fit the skip's 10 bp come to 2.9 px at the reference's px a
// bp, so it folds however long the ordered layout draws its link, which no
// key line counts; drawn as nodes it is one solid arch
test("the legend is bandage-core's graph key: each skip row only where its mark is drawn, the arch alone with walks", () => {
  const wide = legendAt(1200)
  expect(wide).toContain('<path d="M0,3C4,-6 14,-6 18,3" fill="none"')
  expect(wide).not.toMatch(/<rect x="\d+" y="0" width="7" height="6"/)
  expect(wide).not.toContain('stroke-dasharray')
  expect(wide).not.toContain('--swatch-column')
  expect(wide).toMatch(/skips part of [^<]+/)
  const narrow = legendAt(150)
  expect(narrow).not.toMatch(/skips part of [^<]+/)
  expect(narrow).not.toMatch(/not drawn/)
  const asNodes = legendAt(150, [], SKIP, 'ref#0#chr', true)
  expect(asNodes).toMatch(/skips part of [^<]+/)
  expect(asNodes).not.toContain('solid where too short')
})

test('the legend says that walks over overlapping links count the shared sequence twice', () => {
  expect(legendAt(1200)).not.toContain('overlap')
  expect(legendAt(1200, [], SKIP.replaceAll('0M', '7M'))).toContain(
    '2 walks cross links whose segments overlap by up to 7 bp',
  )
})

test('the legend keys the node thickness ends and a lifted walk with what it fades and the skip it takes', () => {
  const lifted = legendAt(1200, ['a#1#c'])
  expect(lifted).toContain('<div class="legend-title">Node thickness</div>')
  expect(lifted).toContain('<strong>a#1#c</strong>')
  expect(lifted).toContain('<span>other haplotypes</span>')
  expect(lifted).toMatch(/skips part of [^<]+/)
})

test('the legend keys skipped sequence only where a hollow node is drawn', () => {
  expect(legendAt(1200, [], UNLOADED, 'R')).toContain('not read yet')
  expect(legendAt(1200, ['R#0#chr'], UNLOADED, 'R')).not.toContain(
    'not read yet',
  )
  expect(legendAt(1200, ['A#1#chr'], UNLOADED, 'R')).toContain('not read yet')
})

test('a lifted walk beside a skip it does not take keys the faded arch', () => {
  expect(legendAt(1200, ['ref#0#chr'])).toMatch(/skips part of [^<]+/)
})

// The 1 bp allele y for the reference's 1 bp x is 2 bp, 1.2 px at the
// 1200 px fit's 0.6 px a bp, and folds there however much room the ordered
// layout gives it; zoomed in ten times it comes to 12 px and is drawn
test('no key line names the nodes the drawing folds as too small to draw', () => {
  expect(legendAt(1200, [], SNP, 'ref')).not.toContain('not drawn')
  expect(legendAt(1200, [], SNP, 'ref', true)).not.toContain('not drawn')
})

test("a walk lifted by pass keys its threads' heads with core's heads swatch", () => {
  const html = legendAt(
    1200,
    [{ name: 'alt#1#chr', encoding: { color: { field: 'pass' } } }],
    REPEAT,
    'ref',
  )
  const row = html
    .split('<div class="legend-row">')
    .find(r => r.includes('<span>the way the walk runs</span>'))
  expect(row).toBeDefined()
  expect(row).toContain('stroke="#ffffff"')
  expect(row!.match(/<path /g)).toHaveLength(2)
})

test("the walk rows key draws the rows' chevrons on the swatch for a stretch walked against the reference", () => {
  const html = walkRowsKeyHtml([
    {
      swatch: { kind: 'bar', fill: '#9e9e9e', chevrons: true },
      label: "walked against GRCh38#0's direction",
    },
    { swatch: { kind: 'bar', fill: '#3c4148' }, label: 'off the path' },
  ])
  expect(html.match(/<polyline /g)?.length).toBeGreaterThan(0)
  expect(html.split('off the path')[0]).toContain('<polyline ')
  expect(html.split('walked against')[1]).not.toContain('<polyline ')
})

test("a hovered node on a lifted walk reads as its stretch of the walk's contig, one off the walk as not on it, and one on a thread of a folded graph as nothing", () => {
  const graph = loadGraph(SNP, 'snp', { referencePath: 'ref#0#chr' })
  const nodeNamed = (name: string) =>
    graph.nodes.find(node => node.name === name)!
  const alt = liftOf(graph, [{ name: 'alt#1#chr' }])!.walks[0]!
  expect(walkAt(alt, nodeNamed('y'))).toBe('chr:1,001-1,001')
  expect(walkAt(alt, nodeNamed('x'))).toBe('not on this walk')
  const fold = foldThreads(graph, 50)
  const folded = fold.folded ? fold.graph : graph
  const thread = liftOf(folded, [{ name: folded.paths![0]!.name }])!.walks[0]!
  expect(thread.members).toEqual(['ref#0#chr'])
  const on = folded.nodes.find(node => thread.nodeIds.has(node.id))!
  expect(walkAt(thread, on)).toBeUndefined()
})

test('the legend keys nodes coloured by depth as a bar of their colours, named by the field and its range', () => {
  const legend = legendAt(1200, [], SKIP, 'ref#0#chr', false, 1, {
    field: 'depth',
  })
  expect(legend).toMatch(
    /<div class="legend key-node-color"[^>]*>.*?<div class="swatch walk scale" style="background:linear-gradient.*?<span>nodes by depth<\/span><\/div><div class="walk-at">1 to 2<\/div>/,
  )
  expect(legendAt(1200)).not.toContain('key-node-color')
})

test("a lifted walk's coordinates under its key row may break after the colon and the hyphen", () => {
  const legend = legendAt(1200, ['ref#0#chr'])
  expect(legend).toMatch(/<div class="walk-at">[^<]*:<wbr>[^<]*-<wbr>[^<]*</)
})
