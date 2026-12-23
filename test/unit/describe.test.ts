import {
  deletionEdges,
  loadGraph,
  placeholderHoverText,
  referenceLabel,
  skipAt,
} from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import {
  ago,
  edgeHtml,
  geneText,
  genesOn,
  hollowLead,
  nodeHtml,
  nodeText,
  recentDetail,
  rowHtml,
} from '../../src/describe'
import { transformed } from '../../src/transform'

import type { AbridgedCut, AbridgedWalk, WalkRow } from '@jbrowse/bandage-core'

test('a recent graph says where it came from and the assembly declared for it', () => {
  const now = Date.UTC(2026, 0, 10)
  const r = {
    kind: 'url' as const,
    url: 'https://example.org/graphs/bare.gfa',
    name: 'bare.gfa',
    at: now - 10_000,
    declared: { chr6: { assembly: 'hg38' } },
  }
  expect(recentDetail(r, 'https://page.example/', now)).toBe(
    'example.org on hg38 · just now',
  )
  expect(
    recentDetail({ ...r, declared: undefined }, 'https://page.example/', now),
  ).toBe('example.org · just now')
})

test('ago says just now under a minute, else the nearest unit', () => {
  const now = Date.UTC(2026, 0, 10)
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  const minute = 60_000
  expect(ago(now - 30_000, now)).toBe('just now')
  expect(ago(now - 5 * minute, now)).toBe(rtf.format(-5, 'minute'))
  expect(ago(now - 3 * 60 * minute, now)).toBe(rtf.format(-3, 'hour'))
  expect(ago(now - 2 * 24 * 60 * minute, now)).toBe(rtf.format(-2, 'day'))
})

test('geneText gives the span 1-based with the strand, and says when it runs past the cut', () => {
  const gene = {
    name: 'LPA',
    refName: 'chr6',
    start: 160_531_481,
    end: 160_664_275,
    strand: -1,
    exons: [],
  }
  expect(geneText(gene)).toBe(
    `LPA\nchr6:${(160_531_482).toLocaleString()}-${(160_664_275).toLocaleString()}, − strand`,
  )
  expect(geneText({ ...gene, strand: 0 }, 0.5)).toBe(
    `LPA\nchr6:${(160_531_482).toLocaleString()}-${(160_664_275).toLocaleString()}\nRuns past the cut`,
  )
})

test('genesOn names the genes over a backbone node and its exons in them', () => {
  const refName = 'GRCh38#0#chr6'
  const lpa = {
    name: 'LPA',
    refName,
    start: 100,
    end: 900,
    strand: -1,
    exons: [
      { start: 100, end: 150 },
      { start: 400, end: 450 },
      { start: 480, end: 520 },
    ],
  }
  const node = (start: number, length: number, rank = 0) => ({
    id: 'n',
    name: 'n',
    length,
    depth: 1,
    stable: { refName, start, rank },
  })
  expect(genesOn(node(390, 100), [lpa])).toEqual([
    { name: 'LPA', here: '2 exons here' },
  ])
  expect(genesOn(node(200, 100), [lpa])).toEqual([
    { name: 'LPA', here: 'intron here' },
  ])
  expect(genesOn(node(900, 100), [lpa])).toEqual([])
  expect(genesOn(node(390, 100, 1), [lpa])).toEqual([])
})

test('nodeHtml lists three genes over a node and counts the rest', () => {
  const refName = 'chr'
  const gene = (name: string, exons: { start: number; end: number }[]) => ({
    name,
    refName,
    start: 0,
    end: 100,
    strand: 1,
    exons,
  })
  const html = nodeHtml(
    {
      id: 'n',
      name: 'n',
      length: 100,
      depth: 1,
      stable: { refName, start: 0, rank: 0 },
    },
    undefined,
    [
      gene('aaa', [{ start: 0, end: 100 }]),
      gene('bbb', [
        { start: 0, end: 10 },
        { start: 50, end: 60 },
      ]),
      gene('ccc', []),
      gene('ddd', [{ start: 0, end: 100 }]),
      gene('eee', [{ start: 0, end: 100 }]),
    ],
  )
  expect(html).toContain('<em>aaa</em><br>')
  expect(html).toContain('<em>bbb</em>: 2 exons here')
  expect(html).toContain('<em>ccc</em>: intron here')
  expect(html).not.toContain('ddd')
  expect(html).toContain('+2 more genes')
})

test('rowHtml gives a walk row the bp it walks and its contig span, and says where a departure is a placement choice', () => {
  const row: WalkRow = {
    name: 'HG00097#1#CM1',
    label: 'HG00097#1',
    sample: 'HG00097',
    haplotype: 1,
    bp: 12_300,
    offReferenceBp: 0,
    gapBp: 0,
    complete: true,
    runs: [],
  }
  expect(
    rowHtml({ ...row, axis: { contig: 'CM1', start: 100_000 } }, undefined),
  ).toBe(
    `<strong>HG00097#1</strong> 12.3 kb<br>CM1:${(100_001).toLocaleString()}-${(112_300).toLocaleString()}`,
  )
  // 4.2 kb of the bar are spent away from the window, drawn as a break
  const away = {
    ...row,
    runs: [
      { start: 0, bp: 8100, onReference: true },
      {
        start: 8100,
        bp: 120,
        onReference: false,
        gap: true as const,
        cause: 'away' as const,
        heldBp: 4200,
      },
    ],
    axis: { contig: 'CM1', start: 20_000 },
  }
  expect(rowHtml(away, undefined)).toBe(
    `<strong>HG00097#1</strong> 8.1 kb<br>CM1:${(20_001).toLocaleString()}-${(32_300).toLocaleString()}`,
  )
  expect(rowHtml({ ...row, placementChoice: true }, undefined)).toBe(
    '<strong>HG00097#1</strong> 12.3 kb · placement choice',
  )
})

// A cut that left 40 bp of IAI39#1 hollow
const hollowCut = (
  loadable: boolean,
  walk: Partial<AbridgedWalk> = {},
): AbridgedCut => ({
  walks: [
    {
      name: 'IAI39#1#chr',
      haplotype: 'IAI39#1',
      bp: 40,
      fragmentBp: 40,
      status: loadable ? 'loadable' : 'tooLarge',
      ...walk,
    },
  ],
  haplotypes: 4,
  requested: [],
  unmatched: [],
  region: {
    refName: 'K12#1#chr',
    start: 1004500,
    end: 1004961,
    context: 1000,
    contained: false,
    attachBp: 65536,
  },
  replay: { read: [], windowOnly: [] },
})

test("hovering a placeholder says bandage-core's placeholder text, as the plugin does", () => {
  const placeholder = {
    id: 'p',
    name: 'IAI39#1#chr:1004600-1004611',
    length: 11,
    depth: 1,
    placeholder: true as const,
    stable: { refName: 'IAI39#1#chr', start: 1004600, rank: 1 },
  }
  expect(nodeHtml(placeholder, undefined)).toBe(
    placeholderHoverText(placeholder, undefined, 'print'),
  )
  expect(nodeHtml(placeholder, undefined)).toBe('IAI39#1: 11 bp here, not read')
  expect(
    nodeHtml(placeholder, undefined, undefined, hollowCut(true), true),
  ).toBe(
    'IAI39#1: 11 bp here, not read yet<br>Click for details and Load IAI39#1 in full',
  )
  expect(nodeHtml(placeholder, undefined, undefined, hollowCut(true))).toBe(
    'IAI39#1: 11 bp here, not read yet',
  )
  expect(
    nodeHtml(placeholder, undefined, undefined, hollowCut(false), true),
  ).toBe('IAI39#1: 11 bp here, too large to read in this region')
})

const HOLLOW_NODE = {
  id: 'p',
  name: 'IAI39#1#chr:1004600-1004611',
  length: 11,
  depth: 1,
  placeholder: true as const,
  stable: { refName: 'IAI39#1#chr', start: 1004600, rank: 1 },
}
const WHERE = '<small>chr:1,004,601-1,004,611</small>'

test('the details of a stretch the cut chose not to read say only its length was read, where it lies and offer its load', () => {
  expect(hollowLead(HOLLOW_NODE, hollowCut(true), true)).toEqual({
    title: 'IAI39#1: 11 bp not read yet',
    body: `<p>Only the length of this stretch has been read so far.<br>${WHERE}</p>`,
    action:
      '<button type="button" class="load" data-full="IAI39#1">Load IAI39#1 in full</button>',
  })
  expect(hollowLead(HOLLOW_NODE, hollowCut(true), false)?.action).toBe('')
  expect(
    hollowLead(HOLLOW_NODE, hollowCut(true), true, 'IAI39#1')?.action,
  ).toBe(
    '<button type="button" class="load" disabled>Loading IAI39#1…</button>',
  )
  expect(
    hollowLead(HOLLOW_NODE, hollowCut(true), true, 'Sakai#1')?.action,
  ).toContain('Load IAI39#1 in full')
})

test('the details of a stretch too large to read here say so with its own advice, and that this is why only its length was read', () => {
  const advice = { fitsBp: 12_000, zoomHelps: true }
  expect(hollowLead(HOLLOW_NODE, hollowCut(false, { advice }), true)).toEqual({
    title: 'IAI39#1: 11 bp too large to read in this region',
    body: `<p>Only the length of this stretch was read: it is too large to read in this region.<br>${WHERE}</p><p class="blocked">IAI39#1 is too large to read here<br><small>Open a region of about 12 kb or smaller to read it.</small></p>`,
    action: '',
  })
  expect(
    hollowLead(HOLLOW_NODE, hollowCut(false, { advice }), false)?.body,
  ).toContain('Open a region of about 12 kb or smaller to read it.')
})

test('the details of a stretch whose sequence could not be read say that with the error, and no more', () => {
  const failed = hollowCut(false, {
    status: 'failed',
    error: new Error('network down'),
  })
  expect(hollowLead(HOLLOW_NODE, failed, true)).toEqual({
    title: 'IAI39#1: 11 bp could not be read',
    body: `<p>Only the length of this stretch is drawn: its sequence could not be read.<br>${WHERE}</p><p class="blocked">IAI39#1's sequence could not be read<br><small>network down</small></p>`,
    action: '',
  })
})

test('the details of a stretch left out to make room for the others say so, and offer its load as one not read yet does', () => {
  const crowded = hollowCut(false, { status: 'crowded' })
  expect(hollowLead(HOLLOW_NODE, crowded, true)).toEqual({
    title: 'IAI39#1: 11 bp not read, to make room for the others',
    body: `<p>Only the length of this stretch was read, to make room for the haplotypes read in full. Read alone, this haplotype may fit here.<br>${WHERE}</p>`,
    action:
      '<button type="button" class="load" data-full="IAI39#1">Load IAI39#1 in full</button>',
  })
  expect(nodeHtml(HOLLOW_NODE, undefined, undefined, crowded, true)).toBe(
    'IAI39#1: 11 bp here, not read, to make room for the others<br>Click for details and Load IAI39#1 in full',
  )
})

test("a GFA file's length-only node, which no cut made, has no lead that says why", () => {
  expect(hollowLead(HOLLOW_NODE, undefined, false)).toBeUndefined()
})

// HG002 takes the 1 to 3 link past node 2, 50 bp of GRCh38 chr1
const SKIP_GFA = [
  'H\tVN:Z:1.1',
  `S\t1\t${'A'.repeat(100)}`,
  `S\t2\t${'C'.repeat(50)}`,
  `S\t3\t${'G'.repeat(100)}`,
  'L\t1\t+\t2\t+\t0M',
  'L\t2\t+\t3\t+\t0M',
  'L\t1\t+\t3\t+\t0M',
  'W\tGRCh38\t0\tchr1\t0\t250\t>1>2>3',
  'W\tHG002\t1\tchr1\t0\t200\t>1>3',
].join('\n')

test("a link skipping reference sequence says how many bp of the named reference it skips, in the key's words", () => {
  const graph = loadGraph(SKIP_GFA, 'skip', { referencePath: 'GRCh38#0#chr1' })
  const [skip] = deletionEdges(graph)
  const html = edgeHtml(
    graph,
    skip!.edgeIndex,
    skip,
    id => id,
    referenceLabel(graph),
  )
  expect(html).toBe(
    'skips 50 bp of GRCh38 chr1<br>GRCh38#0#chr1:101-150<br>50% of the 2 haplotypes drawn',
  )
})

test('a graph whose reference W line states no start names no place for a node or a skip', () => {
  const graph = loadGraph(
    SKIP_GFA.replace('chr1\t0\t250', 'chr1\t*\t*'),
    'starred',
    { referencePath: 'GRCh38#0#chr1' },
  )
  const node = graph.nodes.find(n => n.name === '2')!
  const [skip] = deletionEdges(graph)
  expect(nodeHtml(node, graph)).toBe(
    '<strong>2</strong> — 50 bp<br>50% of the 2 haplotypes drawn',
  )
  expect(nodeText(node, graph)).toBe('2, 50 bp')
  expect(
    edgeHtml(graph, skip!.edgeIndex, skip, id => id, referenceLabel(graph)),
  ).toBe('skips 50 bp of GRCh38 chr1<br>50% of the 2 haplotypes drawn')
})

// HG002 skips node 2 and HG003 reads node 4 in its place, each 100 bp of
// GRCh38 chr1 or more, which a fold to threads at 50 bp keeps as events
const EVENTS_GFA = [
  'H\tVN:Z:1.1',
  `S\t1\t${'A'.repeat(100)}`,
  `S\t2\t${'C'.repeat(100)}`,
  `S\t3\t${'G'.repeat(100)}`,
  `S\t4\t${'T'.repeat(300)}`,
  'L\t1\t+\t2\t+\t0M',
  'L\t2\t+\t3\t+\t0M',
  'L\t1\t+\t3\t+\t0M',
  'L\t1\t+\t4\t+\t0M',
  'L\t4\t+\t3\t+\t0M',
  'W\tGRCh38\t0\tchr1\t0\t300\t>1>2>3',
  'W\tHG002\t1\tchr1\t0\t200\t>1>3',
  'W\tHG003\t1\tchr1\t0\t500\t>1>4>3',
].join('\n')

test('a fold to threads hovers its nodes and its skips with the labels the tube maps print for their events', () => {
  const { graph } = transformed(
    loadGraph(EVENTS_GFA, 'events', { referencePath: 'GRCh38#0#chr1' }),
    { transform: [{ type: 'fold', threshold: 50 }] },
  )
  const inserted = graph.nodes.find(n => n.id.startsWith('ins:'))!
  expect(nodeHtml(inserted, graph).split('<br>')[1]).toBe(
    '300 bp in place of 100 bp, 1 haplotype',
  )
  const [skip] = deletionEdges(graph)
  const html = edgeHtml(
    graph,
    skip!.edgeIndex,
    skip,
    id => id,
    referenceLabel(graph),
  )
  expect(html.split('<br>')[0]).toBe(
    '<strong>deletion 100 bp, 1 haplotype</strong>',
  )
  // a graph read as it is has no events
  const read = loadGraph(EVENTS_GFA, 'events', {
    referencePath: 'GRCh38#0#chr1',
  })
  expect(
    nodeHtml(
      read.nodes.find(n => n.name === '4')!,
      read,
    ),
  ).not.toContain('in place of')
})

// HG002 reads the 3,000 bp of node 2 after the 4,000 bp of node 3, not before
test('a link over a block its haplotype reads on the other side of the next one says the two are swapped, not that it skips one', () => {
  const { graph } = transformed(
    loadGraph(
      [
        'H\tVN:Z:1.1',
        `S\t1\t${'A'.repeat(1000)}`,
        `S\t2\t${'C'.repeat(3000)}`,
        `S\t3\t${'G'.repeat(4000)}`,
        `S\t4\t${'T'.repeat(1000)}`,
        'L\t1\t+\t2\t+\t0M',
        'L\t2\t+\t3\t+\t0M',
        'L\t3\t+\t4\t+\t0M',
        'L\t1\t+\t3\t+\t0M',
        'L\t3\t+\t2\t+\t0M',
        'L\t2\t+\t4\t+\t0M',
        'W\tGRCh38\t0\tchr1\t0\t9000\t>1>2>3>4',
        'W\tHG002\t1\tchr1\t0\t9000\t>1>3>2>4',
      ].join('\n'),
      'swap',
      { referencePath: 'GRCh38#0#chr1' },
    ),
    { transform: [{ type: 'fold', threshold: 50 }] },
  )
  const said = deletionEdges(graph).map(skip =>
    edgeHtml(graph, skip.edgeIndex, skip, id => id, referenceLabel(graph)),
  )
  expect(said).toEqual([
    '<strong>3 kb swapped with the 4 kb after it, 1 haplotype</strong><br>3,000 bp of GRCh38 chr1, swapped with the 4,000 bp after it<br>GRCh38#0#chr1:1,001-4,000<br>50% of the 2 haplotypes drawn',
    '<strong>4 kb swapped with the 3 kb before it, 1 haplotype</strong><br>4,000 bp of GRCh38 chr1, swapped with the 3,000 bp before it<br>GRCh38#0#chr1:4,001-8,000<br>50% of the 2 haplotypes drawn',
  ])
})

// SV-rep-1k-10k: HG01109's 2 bp in place of 1,839 bp of GRCh38, whose routed
// feet draw in a skip's ink, hovered as "Edge: r1 → x"
test("a padded foot a force layout routed says what its walk's run skips, as the plugin does", () => {
  const graph = loadGraph(
    [
      `S\tr1\t${'A'.repeat(2000)}`,
      `S\tr2\t${'C'.repeat(1839)}`,
      `S\tr3\t${'G'.repeat(2000)}`,
      'S\tx\tTT',
      'L\tr1\t+\tr2\t+\t0M',
      'L\tr2\t+\tr3\t+\t0M',
      'L\tr1\t+\tx\t+\t0M',
      'L\tx\t+\tr3\t+\t0M',
      'W\tGRCh38\t0\tchr5\t0\t5839\t>r1>r2>r3',
      'W\tHG01109\t1\tc\t0\t4002\t>r1>x>r3',
    ].join('\n'),
    'replacement',
    { referencePath: 'GRCh38#0#chr5' },
  )
  const id = (name: string) => graph.nodes.find(n => n.name === name)!.id
  const foot = graph.edges.findIndex(
    e => e.from === id('r1') && e.to === id('x'),
  )
  const html = (routes: Record<number, { x: number; y: number }[]>) =>
    edgeHtml(
      graph,
      foot,
      skipAt(graph, foot, deletionEdges(graph), routes),
      name => name,
      referenceLabel(graph),
    )
  expect(html({ [foot]: [{ x: 0, y: 0 }] })).toBe(
    'skips 1,839 bp of GRCh38 chr5<br>GRCh38#0#chr5:2,001-3,839<br>50% of the 2 haplotypes drawn',
  )
  expect(html({})).toMatch(/^Edge: /)
})

// walks >r1>x>r3 and >r1>x>y>r4 share r1→x but skip different stretches
test('a padded foot whose walks skip different stretches says only that it skips part of the reference, as the key does', () => {
  const graph = loadGraph(
    [
      `S\tr1\t${'A'.repeat(2000)}`,
      `S\tr2\t${'C'.repeat(1839)}`,
      `S\tr3\t${'G'.repeat(2000)}`,
      `S\tr4\t${'G'.repeat(2000)}`,
      'S\tx\tTT',
      `S\ty\t${'T'.repeat(500)}`,
      'L\tr1\t+\tr2\t+\t0M',
      'L\tr2\t+\tr3\t+\t0M',
      'L\tr3\t+\tr4\t+\t0M',
      'L\tr1\t+\tx\t+\t0M',
      'L\tx\t+\tr3\t+\t0M',
      'L\tx\t+\ty\t+\t0M',
      'L\ty\t+\tr4\t+\t0M',
      'W\tGRCh38\t0\tchr5\t0\t7839\t>r1>r2>r3>r4',
      'W\tHG01109\t1\tc\t0\t6002\t>r1>x>r3>r4',
      'W\tHG002\t1\tc\t0\t4502\t>r1>x>y>r4',
    ].join('\n'),
    'replacements',
    { referencePath: 'GRCh38#0#chr5' },
  )
  const id = (name: string) => graph.nodes.find(n => n.name === name)!.id
  const foot = graph.edges.findIndex(
    e => e.from === id('r1') && e.to === id('x'),
  )
  expect(
    edgeHtml(
      graph,
      foot,
      skipAt(graph, foot, deletionEdges(graph), { [foot]: [{ x: 0, y: 0 }] }),
      name => name,
      referenceLabel(graph),
    ),
  ).toBe('skips part of GRCh38 chr5<br>67% of the 3 haplotypes drawn')
})

test("a box whose carriers' copies differ in length gives their range in its hover", () => {
  const node = {
    id: 'r0+',
    name: 'r0',
    length: 32_739,
    lengthSpan: { least: 32_737, most: 32_739 },
    depth: 6,
  }
  const stated = { depthStated: true }
  expect(nodeText(node, stated)).toBe('r0, 32,737\u201332,739 bp, depth 6')
  expect(nodeText({ ...node, lengthSpan: undefined }, stated)).toBe(
    'r0, 32,739 bp, depth 6',
  )
  expect(nodeText(node, {})).toBe('r0, 32,737\u201332,739 bp')
})

const segment = (name: string, start: number, length: number) =>
  `S\t${name}\t*\tLN:i:${length}\tSN:Z:GRCh38#0#chr8\tSO:i:${start}\tSR:i:0`

test('a link that turns strand on the reference reads as an inversion, with its size and place', () => {
  const graph = loadGraph(
    [
      segment('a', 0, 2000),
      segment('b', 2000, 5000),
      segment('c', 7000, 2000),
      'L\ta\t+\tb\t+\t0M',
      'L\tb\t+\tc\t+\t0M',
      'L\ta\t+\tb\t-\t0M',
      'L\tb\t-\tc\t+\t0M',
    ].join('\n'),
    'inversion',
  )
  const html = (edge: number) =>
    edgeHtml(graph, edge, undefined, id => id, referenceLabel(graph))
  const said = 'inversion, 5,000 bp of GRCh38 chr8<br>GRCh38#0#chr8:2,001-7,000'
  expect(html(2)).toBe(said)
  expect(html(3)).toBe(said)
  expect(html(0)).toMatch(/^Edge: /)
})
