import { readFileSync } from 'node:fs'

import {
  CUT_PRESETS,
  RegionTooLargeError,
  WalkFile,
  abridgedWalks,
} from '@gmod/gfa-tabix'
import { cutGbzRegion, openGbz } from '@jbrowse/bandage-core'
import {
  NOT_LOADED_CSS,
  abridgedKeyText,
  docsFirstMentionText,
  formatLocus,
  hollowWalks,
  loadGraph,
  missedWalks,
  parseRegion as coreParseRegion,
  serializeEl,
  walkRowsTree,
  walkStripFrame,
} from '@jbrowse/bandage-core'
import { GBZ_CUT_DEFAULTS } from '@jbrowse/bandage-core/gbzWindow'
import { graphTablesGFA } from '@jbrowse/bandage-core/gfa/graphTables'
import { expect, test } from '@playwright/test'
import { LocalFile } from 'generic-filehandle2'

import { labelledLengths, rowsOf, stripKey, stripTree } from '../../src/derived'
import { nodeHtml, rowHtml } from '../../src/describe'
import {
  askedChips,
  loadOffers,
  loadsFirst,
  missedNotice,
  readInFull,
  unmatchedNotice,
  withAsked,
  withoutAsked,
} from '../../src/hollow'
import { coreRegion, parseRegion } from '../../src/region'
import {
  cutWalksRegion,
  inPageWords,
  walkCutOptions,
} from '../../src/walkFiles'

import type { WalkCutSource } from '../../src/walkFiles'
import type { AbridgedCut } from '@jbrowse/bandage-core'

const DATA = 'test/e2e/data'
const walks = (file = 'hprc-chrM.GRCh38.walks.gz') =>
  new WalkFile({ walksPath: `${DATA}/${file}` })

async function cut(src: WalkCutSource, file?: string) {
  const { gfa, ...rest } = await cutWalksRegion(walks(file), src)
  return { text: graphTablesGFA(gfa), gfa, ...rest }
}

function lines(text: string, kind: string) {
  return text
    .split('\n')
    .filter(line => line.startsWith(`${kind}\t`))
    .map(line => line.split('\t'))
}

const walkNames = (text: string) =>
  lines(text, 'W')
    .map(w => `${w[1]}#${w[2]}#${w[3]}`)
    .toSorted()

test('a walk file cut names the walks the gbz-base cut names, over its nodes', async () => {
  const region = 'chrM:8,000-8,300'
  const fromWalks = await cut({ region })
  const gbz = await openGbz(
    new LocalFile(`${DATA}/hprc-chrM.gbz.db`),
    new LocalFile(`${DATA}/hprc-chrM.haplotype-index.db`),
  )
  const fromGbz = await cutGbzRegion(gbz, { region, referenceSample: 'GRCh38' })
  expect(fromWalks.sample).toBe('GRCh38')
  expect(fromWalks.region).toEqual(fromGbz.region)
  expect(walkNames(fromWalks.text)).toEqual(walkNames(fromGbz.text))
  expect(walkNames(fromWalks.text)).toHaveLength(44)
  const walkNodes = new Set(lines(fromWalks.text, 'S').map(s => s[1]))
  expect(lines(fromGbz.text, 'S').every(s => walkNodes.has(s[1]))).toBe(true)
})

test('a walk file cut keeps the reference and the haplotypes asked for', async () => {
  const { text } = await cut({
    region: 'chrM:100-300',
    haplotypes: ['HG00438', 'HG00621#2'],
  })
  expect(walkNames(text)).toEqual([
    'GRCh38#0#chrM',
    'HG00438#2#MT',
    'HG00621#2#MT',
  ])
})

test('a walk file cut places reference nodes by their coordinate', async () => {
  const { text } = await cut({ region: 'chrM:0-100' })
  const first = lines(text, 'S')[0]!
  expect(first).toContain('SN:Z:GRCh38#0#chrM')
  expect(first).toContain('SO:i:0')
  expect(first).toContain('SR:i:0')
})

test('a walk file cut takes a region named as the file names it', async () => {
  const { text } = await cut({
    region: 'GRCh38#0#chrM:100-300',
    haplotypes: ['HG00438'],
  })
  expect(walkNames(text)).toEqual(['GRCh38#0#chrM', 'HG00438#2#MT'])
})

test('a walk file cut lists the links its walks take, and with links between those any haplotype takes between its nodes', async () => {
  const src = { region: 'chrM:0-16,569', haplotypes: ['HG00438'] }
  const linksOf = async (links?: 'walked' | 'between') =>
    lines((await cut({ ...src, links })).text, 'L').map(l => l.join('\t'))
  const walked = await linksOf()
  const between = await linksOf('between')
  expect(await linksOf('walked')).toEqual(walked)
  expect(between).toEqual(expect.arrayContaining(walked))
  expect(between.length).toBeGreaterThan(walked.length)
})

test('a walk file cut names the sequences it holds for one it lacks', async () => {
  await expect(
    cutWalksRegion(walks(), { region: 'chr1:0-100' }),
  ).rejects.toThrow(/no sequence chr1 on GRCh38; it holds GRCh38#0#chrM/)
})

test('a 1-based locus cuts the window it names', async () => {
  const { region } = await cutWalksRegion(walks(), {
    region: coreRegion(parseRegion('chrM:8,001-8,300')),
  })
  expect(region).toEqual({ refName: 'chrM', start: 8000, end: 8300 })
  expect(formatLocus(region)).toBe('chrM:8,001-8,300')
})

// gfa-to-tabix --walks --refs K12 --abridge-steps 20 of the E. coli pggb graph,
// which abridges IAI39 and Sakai here, and the same without abridging
const ABRIDGED = 'ecoli_pggb_abridged.K12.walks.gz'
const WHOLE = 'ecoli_pggb.K12.walks.gz'
const K12 = 'K12#1#chr:1004500-1004961'

function wLine(text: string, sample: string) {
  return lines(text, 'W').find(w => w[1] === sample)
}

const hollowNames = (made: { abridged: Pick<AbridgedCut, 'walks'> }) =>
  hollowWalks(made.abridged).map(walk => walk.name)

// The abridged cut under the reader's limit on nodes alone. Counted with its
// hollow marks, as the page counts, this cut shrinks as it reads walks in
// full: 55 with none, 56 with IAI39 alone and 54 with both, so only a list
// that reads IAI39 and no others can miss under the page's limit
async function cutUnderNodes(src: WalkCutSource, nodeLimit: number) {
  const { refName, start, end } = coreParseRegion(src.region)
  return walks(ABRIDGED).getGraphForRange(refName, start, end, {
    ...walkCutOptions(src),
    nodeLimit,
  })
}

// IAI39's ten placeholders hold 11 bp and Sakai's six 6 bp; each fragment and
// the departure off it hold the same placeholder, counted once
test('a walk file cut gives an abridged walk a placeholder for each run off the reference, and its bp', async () => {
  const { gfa } = await cut({ region: K12, unabridged: 'none' }, ABRIDGED)
  const placeholders = gfa.nodes.names.filter(
    (_, i) => gfa.nodes.placeholders?.[i] === 1,
  )
  expect(new Set(placeholders.map(name => name.split(':')[0]))).toEqual(
    new Set(['IAI39#1#chr', 'Sakai#1#chr']),
  )
  expect(abridgedWalks(gfa)).toStrictEqual([
    { name: 'IAI39#1#chr', bp: 11, fragmentBp: 11 },
    { name: 'Sakai#1#chr', bp: 6, fragmentBp: 6 },
  ])
})

test('a cut states each walk it left hollow, by haplotype, and every one offers its load with how much is not read yet', async () => {
  const { abridged } = await cut({ region: K12, unabridged: 'none' }, ABRIDGED)
  expect(abridged).toMatchObject({
    walks: [
      {
        name: 'IAI39#1#chr',
        haplotype: 'IAI39#1',
        bp: 11,
        status: 'loadable',
      },
      { name: 'Sakai#1#chr', haplotype: 'Sakai#1', bp: 6, status: 'loadable' },
    ],
    haplotypes: 4,
    replay: { read: [] },
  })
  expect(loadOffers(abridged)).toEqual([
    {
      haplotype: 'IAI39#1',
      text: 'Load IAI39#1 in full',
      detail: '11 bp not read yet across the region',
      blocked: false,
    },
    {
      haplotype: 'Sakai#1',
      text: 'Load Sakai#1 in full',
      detail: '6 bp not read yet across the region',
      blocked: false,
    },
  ])
})

test('a hovered hollow node says whose sequence it is, and where a click leads to a load that can work, that it does', async () => {
  const { gfa, abridged } = await cut(
    { region: K12, unabridged: 'none' },
    ABRIDGED,
  )
  const node = loadGraph(gfa, 'cut').nodes.find(
    n => n.placeholder && n.name.startsWith('Sakai'),
  )!
  const said = `Sakai#1: ${node.length} bp here, not read yet`
  expect(nodeHtml(node, undefined, abridged)).toBe(said)
  expect(nodeHtml(node, undefined, abridged, true)).toBe(
    `${said}<br>Click for details and Load Sakai#1 in full`,
  )
  const missed = await cutUnderNodes(
    { region: K12, unabridged: ['Sakai#1'] },
    40,
  )
  expect(nodeHtml(node, undefined, missed.abridged, true)).toBe(
    `Sakai#1: ${node.length} bp here, too large to read in this region`,
  )
})

test("a walk file cut takes the browser preset, with this viewer's node limit", () => {
  expect(walkCutOptions({ region: K12 })).toEqual({
    ...CUT_PRESETS.browser,
    haplotypes: undefined,
    referenceSample: undefined,
    unabridgedNodeLimit: GBZ_CUT_DEFAULTS.limit,
    unabridged: [],
  })
  expect(
    walkCutOptions({ region: K12, nodeLimit: 20_000 }).unabridgedNodeLimit,
  ).toBe(20_000)
  expect(walkCutOptions({ region: K12, context: 0 }).context).toBe(0)
})

test("a placeholder's length is labelled with node lengths off, and every node's but the reference's with them on", async () => {
  const { gfa } = await cut({ region: K12, unabridged: 'none' }, ABRIDGED)
  const graph = loadGraph(gfa, 'cut')
  const placeholders = graph.nodes.filter(n => n.placeholder)
  expect(placeholders.length).toBeGreaterThan(0)
  expect(labelledLengths(graph, false)).toEqual(
    new Map(placeholders.map(n => [n.id, n.length])),
  )
  // every length but the reference's, which the ruler and the ramp place
  expect(labelledLengths(graph, true)).toEqual(
    new Map(
      graph.nodes
        .filter(n => n.placeholder === true || n.stable?.rank !== 0)
        .map(n => [n.id, n.length]),
    ),
  )
})

test("the strip under a node layout draws an abridged walk's runs not loaded hollow, as the layout draws their placeholders, and keys them", async () => {
  const { gfa, region } = await cut(
    { region: K12, unabridged: 'none' },
    ABRIDGED,
  )
  const bars = rowsOf(loadGraph(gfa, 'cut'), region)!
  const frame = walkStripFrame(bars, { width: 800 })
  expect(
    bars.rows.filter(r => r.runs.some(run => run.unloaded)).map(r => r.name),
  ).toEqual(['IAI39#1#chr', 'Sakai#1#chr'])
  expect(serializeEl(walkRowsTree(bars, frame))).not.toContain(NOT_LOADED_CSS)
  expect(
    serializeEl(stripTree(bars, frame, undefined, undefined, [])),
  ).toContain(NOT_LOADED_CSS)
  expect(
    stripKey(bars, frame, undefined, undefined, []).map(e => e.label),
  ).toContain(abridgedKeyText())
})

test('a walk file cut reads in full the walks unabridged names, by full name, haplotype or sample, and then as many others as fit', async () => {
  const whole = await cut({ region: K12 }, WHOLE)
  for (const name of ['Sakai#1#chr', 'Sakai#1', 'Sakai']) {
    const named = await cut({ region: K12, unabridged: [name] }, ABRIDGED)
    expect(wLine(named.text, 'Sakai')).toEqual(wLine(whole.text, 'Sakai'))
    expect(hollowNames(named)).toEqual([])
    expect(missedWalks(named.abridged)).toEqual([])
  }
})

test('a walk file cut reads every walk in full by default, where they fit', async () => {
  const auto = await cut({ region: K12 }, ABRIDGED)
  expect(hollowNames(auto)).toEqual([])
  expect(auto.abridged.replay.read).toEqual(['IAI39#1#chr', 'Sakai#1#chr'])
  expect(
    hollowNames(await cut({ region: K12, unabridged: 'all' }, ABRIDGED)),
  ).toEqual([])
})

test('the cut is asked for the names the spec states, then the lifted walks, and under "none" for the lifted walks and no others', () => {
  expect(readInFull()).toEqual([])
  expect(readInFull('auto', ['Sakai#1#chr'])).toEqual(['Sakai#1#chr'])
  expect(readInFull(['IAI39#1'], ['Sakai#1#chr', 'IAI39#1'])).toEqual([
    'IAI39#1',
    'Sakai#1#chr',
  ])
  expect(readInFull('all', ['Sakai#1#chr'])).toBe('all')
  expect(readInFull('none')).toBe('none')
  expect(readInFull('none', ['Sakai#1#chr'])).toEqual({
    only: ['Sakai#1#chr'],
  })
  expect(readInFull({ only: ['IAI39#1'] }, ['Sakai#1#chr'])).toEqual({
    only: ['IAI39#1', 'Sakai#1#chr'],
  })
})

test('a load adds its haplotype after those the spec names, or before them where it was left out for room, with no others where the spec read none or a list alone and in place of every haplotype, and taking one off leaves the rest as they were asked', () => {
  expect(withAsked(undefined, 'Sakai#1')).toEqual(['Sakai#1'])
  expect(withAsked(['IAI39#1'], 'Sakai#1')).toEqual(['IAI39#1', 'Sakai#1'])
  expect(withAsked(['IAI39#1'], 'IAI39#1')).toEqual(['IAI39#1'])
  expect(withAsked('all', 'Sakai#1')).toEqual(['Sakai#1'])
  expect(withAsked(['IAI39#1'], 'Sakai#1', true)).toEqual([
    'Sakai#1',
    'IAI39#1',
  ])
  expect(withAsked({ only: ['IAI39#1'] }, 'Sakai#1', true)).toEqual({
    only: ['Sakai#1', 'IAI39#1'],
  })
  expect(withAsked({ only: ['IAI39#1'] }, 'Sakai#1')).toEqual({
    only: ['IAI39#1', 'Sakai#1'],
  })
  expect(withoutAsked(['IAI39#1', 'Sakai#1'], 'IAI39#1')).toEqual(['Sakai#1'])
  expect(withoutAsked(['Sakai#1'], 'Sakai#1')).toBeUndefined()
  expect(withAsked('none', 'Sakai#1')).toEqual({ only: ['Sakai#1'] })
  expect(withAsked('auto', 'Sakai#1')).toEqual(['Sakai#1'])
  expect(withoutAsked({ only: ['IAI39#1', 'Sakai#1'] }, 'IAI39#1')).toEqual({
    only: ['Sakai#1'],
  })
  expect(withoutAsked({ only: ['Sakai#1'] }, 'Sakai#1')).toBe('none')
  expect(withAsked({ only: [] }, 'Sakai#1')).toEqual({ only: ['Sakai#1'] })
  expect(withoutAsked('all')).toBeUndefined()
})

// the cut holds 39 nodes with no walk in full, and 54 with both
test('a walk file cut under a node limit that does not fit every walk fails nothing and misses nothing by default', async () => {
  const { abridged } = await cutUnderNodes({ region: K12 }, 45)
  expect(missedWalks(abridged)).toEqual([])
  expect(missedNotice(abridged)).toBeUndefined()
  expect(hollowWalks(abridged).every(walk => walk.status !== 'failed')).toBe(
    true,
  )
})

test('a lifted walk is read in full for the cut where it fits, and others after it', async () => {
  const lifted = await cutUnderNodes(
    { region: K12, lifted: ['IAI39#1#chr'] },
    50,
  )
  expect(lifted.abridged.replay.read).toEqual(['IAI39#1#chr'])
  expect(hollowNames(lifted)).toEqual(['Sakai#1#chr'])
  expect(missedWalks(lifted.abridged)).toEqual([])
})

test('a walk lifted over a cut that reads none in full is read in full, and no other with it', async () => {
  const lifted = await cut(
    { region: K12, unabridged: 'none', lifted: ['IAI39#1#chr'] },
    ABRIDGED,
  )
  expect(lifted.abridged.replay.read).toEqual(['IAI39#1#chr'])
  expect(hollowWalks(lifted.abridged)).toMatchObject([
    { name: 'Sakai#1#chr', status: 'loadable' },
  ])
  expect(missedWalks(lifted.abridged)).toEqual([])
})

test('a list read with no others misses the haplotype that does not fit the nodes and hollow marks the page draws', async () => {
  for (const asked of [
    { unabridged: 'none' as const, lifted: ['IAI39#1#chr'] },
    { unabridged: { only: ['IAI39#1'] } },
  ]) {
    const { abridged } = await cut(
      { region: K12, nodeLimit: 55, ...asked },
      ABRIDGED,
    )
    expect(abridged.replay.read).toEqual([])
    expect(missedWalks(abridged).map(walk => walk.haplotype)).toEqual([
      'IAI39#1',
    ])
    expect(missedNotice(abridged)).toBe(
      'IAI39#1 is too large to read in full here, so it stays length only. Show fewer haplotypes to read it.',
    )
  }
})

test('a name asked for in full that matches no haplotype is marked in the list and named in one sentence, the others read as asked', async () => {
  const unabridged = ['Nope', 'Sakai#1', 'Y#2']
  const { abridged } = await cut({ region: K12, unabridged }, ABRIDGED)
  expect(abridged.unmatched).toEqual(['Nope', 'Y#2'])
  expect(askedChips(unabridged, abridged).map(chip => chip.text)).toEqual([
    'Nope (no match here)',
    'Sakai#1',
    'Y#2 (no match here)',
  ])
  expect(unmatchedNotice(unabridged, abridged)).toBe(
    'No haplotype here matches Nope or Y#2. Name a sample, such as IAI39, a haplotype, such as IAI39#1, or a sequence, such as IAI39#1#chr.',
  )
  expect(unmatchedNotice(['Sakai#1'], abridged)).toBeUndefined()
  expect(unmatchedNotice(undefined, undefined)).toBeUndefined()
})

test('a haplotype asked for in full that does not fit stays hollow and is missed, every other walk left as it would be without it, with advice this page can act on', async () => {
  for (const asked of [
    { lifted: ['IAI39#1#chr'] },
    { unabridged: ['IAI39#1'] },
  ]) {
    const { abridged } = await cutUnderNodes({ region: K12, ...asked }, 45)
    expect(abridged.replay.read).toEqual(['Sakai#1#chr'])
    expect(hollowWalks(abridged)).toMatchObject([
      {
        name: 'IAI39#1#chr',
        haplotype: 'IAI39#1',
        bp: 11,
        status: 'tooLarge',
      },
    ])
    expect(missedNotice(abridged)).toBe(
      'IAI39#1 is too large to read in full here, so it stays length only. Show fewer haplotypes to read it.',
    )
    expect(loadOffers(abridged)).toEqual([
      {
        haplotype: 'IAI39#1',
        text: 'IAI39#1 is too large to read here',
        detail: 'Show fewer haplotypes to read it.',
        blocked: true,
      },
    ])
  }
})

test('the list of haplotypes asked for in full marks the one the cut missed, and every haplotype is one chip that goes back to as many as fit', async () => {
  const unabridged = ['Sakai#1', 'IAI39#1']
  const { abridged } = await cutUnderNodes({ region: K12, unabridged }, 45)
  expect(askedChips(unabridged, abridged)).toEqual([
    {
      name: 'Sakai#1',
      text: 'Sakai#1',
      title: 'Show Sakai#1 as length only again',
    },
    {
      name: 'IAI39#1',
      text: 'IAI39#1 (no room beside the others)',
      title: 'Show IAI39#1 as length only again',
    },
  ])
  expect(askedChips('all', abridged)).toEqual([
    {
      text: 'every haplotype',
      title: 'Read as many haplotypes in full as fit',
    },
  ])
  expect(
    askedChips({ only: unabridged }, abridged).map(chip => chip.text),
  ).toEqual(['Sakai#1', 'IAI39#1 (no room beside the others)'])
  expect(askedChips(undefined, abridged)).toEqual([])
  expect(askedChips('auto', abridged)).toEqual([])
})

test('a walk file cut asked for every haplotype in full says how many stay length only where they do not fit', async () => {
  const { abridged } = await cutUnderNodes(
    { region: K12, unabridged: 'all' },
    45,
  )
  expect(hollowNames({ abridged })).toEqual(['IAI39#1#chr'])
  expect(missedNotice(abridged)).toBe(
    'Not every haplotype can be read in full here: 1 of 4 stay length only. Show fewer haplotypes to read it.',
  )
})

test('a walk file cut over the nodes and hollow marks the page draws with no walk read in full is still cut, for the page to offer to draw', async () => {
  const { gfa, abridged } = await cut({ region: K12, nodeLimit: 10 }, ABRIDGED)
  expect(gfa.nodes.names).toHaveLength(55)
  expect(abridged.replay.read).toEqual([])
  expect(missedWalks(abridged)).toEqual([])
})

test("a cut refused for its size says to open a smaller region, in place of the reader's own words", () => {
  const over = new RegionTooLargeError('Zoom in to about 12Kbp', 4e6, 5e4, 12e3)
  expect(inPageWords(over)).toMatchObject({
    message: 'Open a region of about 12 kb or smaller to see the graph.',
    cause: over,
  })
  const other = new Error('network down')
  expect(inPageWords(other)).toBe(other)
})

// test/e2e/data/stepless.REF.gfa: REF walks seven 1 kb nodes, chr1:0-7000;
// JUMP#1 leaves after node 1 and rejoins at node 6, with nothing of its own
// between, and OWN#1 takes a 400 bp node of its own in place of node 4, so
// neither has a step on chr1:3,201-3,800
test('a haplotype with no step in the window draws its departure under the reference, stating its facts', async () => {
  const { gfa, region } = await cutWalksRegion(walks('stepless.REF.walks.gz'), {
    region: 'chr1:3,201-3,800',
    context: 0,
  })
  const bars = rowsOf(loadGraph(gfa, 'cut'), region)!
  const row = (label: string) => bars.rows.find(r => r.label === label)!
  expect(bars.rows.map(r => r.label).toSorted()).toEqual(['JUMP#1', 'OWN#1'])
  expect(row('JUMP#1')).toMatchObject({
    stepless: true,
    bp: 0,
    offReferenceBp: 0,
    gapBp: bars.reference.bp,
    departures: [
      expect.objectContaining({ leavePos: 1000, rejoinPos: 5000, ownBp: 0 }),
    ],
  })
  expect(row('OWN#1')).toMatchObject({
    stepless: true,
    offReferenceBp: 400,
    departures: [
      expect.objectContaining({ leavePos: 3000, rejoinPos: 4000, ownBp: 400 }),
    ],
  })
  for (const r of bars.rows) {
    expect(r.placementChoice).toBeUndefined()
    expect(r.runs).toEqual([
      expect.objectContaining({ start: 0, gap: true, cause: 'departure' }),
    ])
  }
  expect(rowHtml(row('JUMP#1'), bars.reference)).toBe(
    '<strong>JUMP#1</strong> no step on REF across 4.0 kb',
  )
  expect(rowHtml(row('OWN#1'), bars.reference)).toBe(
    '<strong>OWN#1</strong> no step on REF across 1.0 kb · 400 bp of its own',
  )
})

// With context, the cut holds JUMP#1's steps on the flanks, nodes 1 and 6, and
// nothing between, and OWN#1's own node
test('a walk whose steps in the cut are the flanks of its departure reads as a stepless row at any context', async () => {
  for (const context of [500, undefined]) {
    const { gfa, region } = await cutWalksRegion(
      walks('stepless.REF.walks.gz'),
      { region: 'chr1:3,201-3,800', context },
    )
    const bars = rowsOf(loadGraph(gfa, 'cut'), region)!
    const row = (label: string) => bars.rows.find(r => r.label === label)!
    expect(gfa.walks.names).toContain('OWN#1#chr1')
    expect(gfa.walks.names).not.toContain('JUMP#1#chr1')
    expect(rowHtml(row('JUMP#1'), bars.reference)).toBe(
      '<strong>JUMP#1</strong> no step on REF across 4.0 kb',
    )
    expect(rowHtml(row('OWN#1'), bars.reference)).toBe(
      '<strong>OWN#1</strong> 400 bp<br>chr1:3,001-3,400',
    )
  }
})

test('the walk file docs introduce a length-only haplotype in the shared plain words, and never by the words kept off the screen', () => {
  const page = readFileSync('docs/walk-files.md', 'utf8')
  const section = page
    .slice(page.indexOf('## Length-only haplotypes'), page.indexOf('## Links'))
    .replaceAll(/\s+/g, ' ')
  expect(section).toContain(docsFirstMentionText('HG00133#1'))
  expect(
    section
      .replaceAll('unabridged', '')
      .match(
        /abridged|expand|\bsteps?\b|not loaded|nodes not shown|skipped|\btiles?\b|budget|zoom in/gi,
      ),
  ).toBeNull()
})

// crowded.REF.gfa: A#1 has 30 nodes of its own and B#1 has 40, so with their
// hollow marks the cut holds 8 nodes with neither read in full, 37 with A,
// 47 with B and 76 with both
const CROWDED = 'crowded.REF.walks.gz'
const CROWDED_REGION = 'chr1:0-6000'

test('a haplotype left length only to make room for the others is offered its load, named before them, until the list names it, when it says no room and what to do', async () => {
  const room = { region: CROWDED_REGION, nodeLimit: 50 }
  const all = await cut({ ...room, unabridged: 'all' }, CROWDED)
  expect(all.abridged.replay.read).toEqual(['A#1#chr1'])
  expect(loadOffers(all.abridged)).toEqual([
    {
      haplotype: 'B#1',
      text: 'Load B#1 in full',
      detail: '400 bp not read across the region, to make room for the others',
      blocked: false,
    },
  ])
  expect(loadsFirst(all.abridged, 'B#1')).toBe(true)
  expect(loadsFirst(all.abridged, 'A#1')).toBe(false)
  const unabridged = withAsked(['A#1'], 'B#1', true)
  const first = await cut({ ...room, unabridged }, CROWDED)
  expect(first.abridged.replay.read).toEqual(['B#1#chr1'])
  expect(loadOffers(first.abridged)).toEqual([
    {
      haplotype: 'A#1',
      text: 'A#1 was not read here, to make room for the others',
      detail: 'Read fewer haplotypes in full to read it.',
      blocked: true,
    },
  ])
  expect(askedChips(unabridged, first.abridged).map(chip => chip.text)).toEqual(
    ['B#1', 'A#1 (no room beside the others)'],
  )
})
