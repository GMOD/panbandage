import {
  ABRIDGED_WALKS,
  K12_HUB,
  cut,
  expect,
  gfa,
  haplotypesMenu,
  linkSpec,
  menuButton,
  openMenu,
  openPage,
  test,
  viewMenu,
  waitForDrawing,
} from './fixtures'

import type { GraphSpec } from '@jbrowse/bandage-core'
import type { Locator, Page } from '@playwright/test'

const genes = (page: Page) => page.locator('#overlay-svg .gene')
const exons = (page: Page) =>
  page.locator('#overlay-svg #exon-outline path[stroke="#000"]')

async function viewItem(page: Page, name: RegExp | string) {
  return (await viewMenu(page)).getByRole('menuitemcheckbox', { name })
}

async function chooseLayout(page: Page, name: RegExp) {
  await (
    await openMenu(page, 'Layout')
  )
    .getByRole('menuitemradio', { name })
    .click()
  await page.keyboard.press('Escape')
}

async function drawAlong(page: Page, path: string) {
  await haplotypesMenu(page, /^Reference haplotype/)
  await page
    .locator('#menu-popup')
    .getByRole('menuitemradio', { name: path })
    .click()
}

async function openGenesFile(page: Page, name: string, bed: string) {
  await openMenu(page, 'File')
  const chooser = page.waitForEvent('filechooser')
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: /^Open genes/ })
    .click()
  await (
    await chooser
  ).setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(bed) })
}

// opened as a bundled example, which can name the region it was cut for
async function openExampleText(
  page: Page,
  file: string,
  lines: string[],
  region?: string,
  spec: GraphSpec = {},
) {
  await page.route(`**/examples/${file}`, route =>
    route.fulfill({ body: lines.map(l => l.replaceAll(' ', '\t')).join('\n') }),
  )
  await page.route('**/examples/index.json', route =>
    route.fulfill({ json: [{ file, name: file, description: '', region }] }),
  )
  await openPage(page, gfa(file, spec))
}

const MYGENE_BED =
  'chr6\t160560000\t160640000\tMYGENE\t0\t+\t160560000\t160640000\t0\t2\t5000,5000,\t0,75000,\n'

// K-12's coordinates on NCBI's NC_000913.3, over ycbF, under a sample name no
// hub knows
const KAY12_WINDOW = [
  'S k1 AAAAAAAAAA SN:Z:Kay12#1#chr SO:i:1004500 SR:i:0',
  'S k2 CCCCCCCCCC SN:Z:Kay12#1#chr SO:i:1004510 SR:i:0',
  'S k3 GGGGGGGGGG SN:Z:Kay12#1#chr SO:i:1004520 SR:i:0',
  'S k4 TTTTT SN:Z:Sakai#1#chr SO:i:0 SR:i:1',
  'L k1 + k2 + 0M',
  'L k2 + k3 + 0M',
  'L k1 + k4 + 0M',
  'L k4 + k3 + 0M',
]

const BARE = [
  'S s1 AAAAAAAAAA SN:Z:chr6 SO:i:160560000 SR:i:0',
  'S s2 CCCCCCCCCC SN:Z:chr6 SO:i:160560010 SR:i:0',
  'S s3 GGGGGGGGGG SN:Z:chr6 SO:i:160560020 SR:i:0',
  'S s4 TTTTT SN:Z:HG1#1#ctg SO:i:0 SR:i:1',
  'L s1 + s2 + 0M',
  'L s2 + s3 + 0M',
  'L s1 + s4 + 0M',
  'L s4 + s3 + 0M',
]

function referenceMenu(page: Page) {
  return openMenu(page, 'File')
}

function title(page: Page, gene: string) {
  return genes(page).filter({ hasText: gene }).locator('title')
}

// CHM13 and GRCh38 both call their contig chr6, and here their walks share its
// coordinates, as the two assemblies' chr6 overlap over most of their length
const TWO_REFERENCES = [
  'S 1 AAAAAAAAAA',
  'S 2 CCCCCCCCCC',
  'S 3 GGGGGGGGGG',
  'S 4 TTTTTTTTTT',
  'L 1 + 2 + 0M',
  'L 2 + 3 + 0M',
  'L 1 + 4 + 0M',
  'L 4 + 3 + 0M',
  'W CHM13 0 chr6 160560000 160560030 >1>2>3',
  'W GRCh38 0 chr6 160560000 160560030 >1>4>3',
]

test('RefSeq genes pin to the backbone of the LPA graph', async ({
  page,
  geneRequests,
}) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  expect(await exons(page).count()).toBeGreaterThan(0)
  await expect(
    genes(page).filter({ hasText: 'LPA' }).locator('title'),
  ).toHaveText(/^LPA\nchr6:160,531,482-160,664,275, − strand/)
  expect(geneRequests.some(u => u.endsWith('.csi'))).toBe(true)
  await expect(page.locator('#legends')).toContainText(
    'exon, from NCBI RefSeq genes (hg38)',
  )
  await expect(page.locator('#legends')).toContainText(
    'position on GRCh38 chr6',
  )
})

// GRCh38 through LPA, and HG00099#1 through the one gene on its CTGX
const HAPLOTYPE_GFA = [
  'S 1 AAAAAAAAAA',
  'S 2 CCCCCCCCCC',
  'S 3 GGGGGGGGGG',
  'S 4 TTTTTTTTTTTTTTT',
  'L 1 + 2 + 0M',
  'L 2 + 3 + 0M',
  'L 1 + 4 + 0M',
  'L 4 + 3 + 0M',
  'W GRCh38 0 chr6 160560000 160560030 >1>2>3',
  'W HG00099 1 CTGX 1000 1035 >1>4>3',
]

test("walk rows draw each haplotype's genes from its own assembly", async ({
  page,
}) => {
  await openExampleText(page, 'haplotype.gfa', HAPLOTYPE_GFA, undefined, {
    layout: { mode: 'walkrows' },
  })
  await waitForDrawing(page, '4 nodes')
  const rowGenes = page.locator('#overlay-svg .row-gene')
  await expect(rowGenes.locator('title')).toHaveText(['LPA', 'HAPGENE'])
  await expect(
    page.locator('#legends').getByText('gene', { exact: true }),
  ).toBeVisible()
  await menuButton(page, 'File').click()
  const download = page.waitForEvent('download')
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: /^Export SVG/ })
    .click()
  const svg = (
    await (await (await download).createReadStream()).toArray()
  ).join('')
  expect(svg.match(/<g class="row-gene"/g)).toHaveLength(2)
  expect(svg).toContain('>HAPGENE</text>')
  expect(svg).toContain('>gene<')

  const box = (await rowGenes.last().boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const info = page.locator('#info')
  await expect(info).toContainText('HG00099#1')
  await expect(info).toContainText('CTGX:1,001-1,035')
  const href = decodeURIComponent(
    (await info.getByRole('link', { name: /JBrowse/ }).getAttribute('href'))!,
  )
  expect(href).toContain('"assembly":"HG00099.1"')
  expect(href).toContain('"loc":"CTGX:1001-1035"')
  expect(href).toContain('HG00099.1_cat_genes')
  await page.keyboard.press('Escape')
  await expect(info).toBeHidden()

  await (await viewItem(page, /Genes/)).click()
  await expect(rowGenes).toHaveCount(0)
})

test("walk rows under the graph box each haplotype's genes", async ({
  page,
}) => {
  await openExampleText(page, 'haplotype.gfa', HAPLOTYPE_GFA, undefined, {
    layout: { mode: 'force' },
  })
  await waitForDrawing(page, '4 nodes')
  await (
    await haplotypesMenu(page)
  )
    .getByRole('menuitemcheckbox', { name: /^Bars under the graph/ })
    .click()
  await page.keyboard.press('Escape')
  const rowGenes = page.locator('#strip-bars .row-gene')
  await expect(rowGenes.locator('title')).toHaveText(['LPA', 'HAPGENE'])
  await expect(
    page.locator('#strip-key').getByText('gene', { exact: true }),
  ).toBeVisible()
  await menuButton(page, 'File').click()
  const download = page.waitForEvent('download')
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: /^Export SVG/ })
    .click()
  const svg = (
    await (await (await download).createReadStream()).toArray()
  ).join('')
  expect(svg.match(/<g class="row-gene"/g)).toHaveLength(2)
  expect(svg).toContain('>HG00099#1</text>')
  // the backbone's gene, its name but no exons, as the window lies in an
  // intron
  expect(svg).not.toContain('<mask id="exons')
  expect(svg).toContain('>LPA</text>')

  await (await viewItem(page, /Genes/)).click()
  await expect(rowGenes).toHaveCount(0)
})

// HG00099#2's pieces overlap, which leaves its row no contig coordinates
test('a walk row with no contig coordinates counts as unplaced, not untracked', async ({
  page,
}) => {
  await openExampleText(
    page,
    'haplotype.gfa',
    [
      ...HAPLOTYPE_GFA,
      'W HG00099 2 CTGY 1000 1010 >1',
      'W HG00099 2 CTGY 1005 1020 >4',
    ],
    undefined,
    { layout: { mode: 'walkrows' } },
  )
  await waitForDrawing(page, '4 nodes')
  await expect(page.locator('#overlay-svg .row-gene title')).toHaveText([
    'LPA',
    'HAPGENE',
  ])
  const legends = page.locator('#legends')
  await expect(legends).toContainText('no contig coordinates for 1 row')
  await expect(legends).not.toContainText('no gene track')
})

// 5 flanks the bubble 1..3, which in HAPLOTYPE_GFA is the whole graph and so
// opens to nothing
const FLANKED_GFA = [
  ...HAPLOTYPE_GFA.filter(l => !l.startsWith('W')),
  'S 5 AAAAA',
  'L 3 + 5 + 0M',
  'W GRCh38 0 chr6 160560000 160560035 >1>2>3>5',
  'W HG00099 1 CTGX 1000 1040 >1>4>3>5',
]

test('the strip reads its genes for a layout picked from walk rows, and keeps them through a popped bubble', async ({
  page,
}) => {
  await openExampleText(page, 'haplotype.gfa', FLANKED_GFA, undefined, {
    layout: { mode: 'walkrows' },
    rows: { show: true },
    bubbles: { show: true },
  })
  await waitForDrawing(page, '5 nodes')
  await chooseLayout(page, /^Force-directed \(FMMM\)/)
  const rowGenes = page.locator('#strip-bars .row-gene')
  await expect(rowGenes.locator('title')).toHaveText(['LPA', 'HAPGENE'])

  await page.locator('#overlay-svg [data-halo]').first().click()
  await expect(page.locator('#back')).toBeVisible()
  await (await viewItem(page, /Genes/)).click()
  await (await viewItem(page, /Genes/)).click()
  await page.keyboard.press('Escape')
  await page.locator('#back').click()
  await expect(rowGenes.locator('title')).toHaveText(['LPA', 'HAPGENE'])
})

test('genes follow the layouts that draw a backbone', async ({ page }) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  for (const layout of [/^Anchored/, /^Ordered/, /^Sample rows/]) {
    await chooseLayout(page, layout)
    await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  }
})

test('the Genes toggle hides them', async ({ page }) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(genes(page).first()).toBeVisible()
  await (await viewItem(page, /Genes/)).click()
  await expect(genes(page)).toHaveCount(0)
  await expect(exons(page)).toHaveCount(0)
  await (await viewItem(page, /Genes/)).click()
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
})

test('Open genes… draws a BED file in place of RefSeq', async ({ page }) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  await openGenesFile(page, 'mine.bed', `track name=mine\n${MYGENE_BED}`)
  await expect(genes(page).filter({ hasText: 'MYGENE' })).toHaveCount(1)
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(0)
  await expect(
    page.locator('#menu-popup').getByRole('menuitem', { name: /Open genes/ }),
  ).toBeHidden()
})

test('a genes file on another contig says so and changes nothing', async ({
  page,
}) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  await openGenesFile(page, 'chr1.bed', MYGENE_BED.replace('chr6', 'chr1'))
  await expect(page.locator('#toast')).toContainText(
    'chr1.bed has genes on chr1, none on the reference GRCh38#0#chr6',
  )
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
})

test('CHM13 reads hs1 genes under their NCBI names, GRCh38 hg38 genes', async ({
  page,
  geneRequests,
}) => {
  await openPage(page, gfa('chr1_chm13_grch38_paths.gfa'))
  await waitForDrawing(page, /nodes/)
  await expect(title(page, 'DENND1B')).toHaveText(
    /^DENND1B\nchr1:196,766,532-197,041,541, − strand/,
  )
  expect(geneRequests.some(u => u.includes('/hs1/hs1.gff.gz'))).toBe(true)
  expect(geneRequests.some(u => u.includes('/hg38/'))).toBe(false)
  await expect(await referenceMenu(page)).toContainText('hs1 (CHM13)')
  await page.keyboard.press('Escape')

  await drawAlong(page, 'GRCh38#0#chr1')
  await expect(title(page, 'DENND1B')).toHaveText(
    /^DENND1B\nchr1:197,504,748-197,782,150, − strand/,
  )
})

test('genes follow the reference a walk graph is drawn along', async ({
  page,
  geneRequests,
}) => {
  await openExampleText(
    page,
    'two_references.gfa',
    TWO_REFERENCES,
    'chr6:160,560,000-160,560,030',
  )
  await waitForDrawing(page, '4 nodes')
  await expect(await referenceMenu(page)).toContainText('hs1 (CHM13)')
  await page.keyboard.press('Escape')
  await expect(genes(page)).toHaveCount(0)
  expect(geneRequests.some(u => u.includes('/hg38/'))).toBe(false)

  await drawAlong(page, 'GRCh38#0#chr6')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)

  await drawAlong(page, 'CHM13#0#chr6')
  await expect(genes(page)).toHaveCount(0)
})

test('a genes file stays with the reference it was opened on', async ({
  page,
}) => {
  await openExampleText(
    page,
    'two_references.gfa',
    TWO_REFERENCES,
    'chr6:160,560,000-160,560,030',
  )
  await waitForDrawing(page, '4 nodes')
  await openGenesFile(page, 'mine.bed', MYGENE_BED)
  await expect(genes(page).filter({ hasText: 'MYGENE' })).toHaveCount(1)

  await drawAlong(page, 'GRCh38#0#chr6')
  await expect(genes(page).filter({ hasText: 'MYGENE' })).toHaveCount(0)
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)

  await drawAlong(page, 'CHM13#0#chr6')
  await expect(genes(page).filter({ hasText: 'MYGENE' })).toHaveCount(1)
})

const K12_BED = [
  'K12#1#chr\t1004550\t1004700\tNEARGENE\t0\t+',
  'K12#1#chr\t1004800\t1004950\tFARGENE\t0\t+',
  '',
].join('\n')

const k12Cut = (region: string, spec: GraphSpec = {}) =>
  cut(ABRIDGED_WALKS, `chr:${region}`, {
    layout: { mode: 'force' },
    ...spec,
    data: { unabridged: 'none' },
  })

async function loadInFull(page: Page, walk: string) {
  await (
    await haplotypesMenu(page)
  )
    .getByRole('menuitem', { name: `Load ${walk} in full` })
    .click()
  await expect(page.locator('#toast-text')).toHaveText(`Loaded ${walk} in full`)
}

test('a genes file stays through a load and another region of its graph, and goes with the graph', async ({
  page,
}) => {
  const key = page.locator('#legends')
  const named = (name: string) => genes(page).filter({ hasText: name })
  await openPage(page, k12Cut('1004500-1004961'))
  await waitForDrawing(page, /5 paths/)
  await expect(named('ycbF')).toHaveCount(1)
  await openGenesFile(page, 'mine.bed', K12_BED)
  await expect(named('NEARGENE')).toHaveCount(1)
  await expect(named('FARGENE')).toHaveCount(1)
  await expect(named('ycbF')).toHaveCount(0)
  await expect(key).toContainText('from mine.bed')

  await loadInFull(page, 'Sakai#1')
  await expect(named('NEARGENE')).toHaveCount(1)
  await expect(named('FARGENE')).toHaveCount(1)
  await expect(named('ycbF')).toHaveCount(0)
  await expect(key).toContainText('from mine.bed')

  await openPage(page, k12Cut('1004750-1004961'))
  await expect(key).toContainText('1,004,751-1,004,961')
  await expect(named('FARGENE')).toHaveCount(1)
  await expect(named('ycbF')).toHaveCount(0)
  await expect(key).toContainText('from mine.bed')

  await openPage(page, gfa('ecoli_pggb_subgraph.gfa'))
  await expect(named('ycbF')).toHaveCount(1)
  await expect(named('FARGENE')).toHaveCount(0)
  await expect(key).not.toContainText('mine.bed')
  await expect(
    (await referenceMenu(page)).getByRole('menuitem', { name: /^Close/ }),
  ).toHaveCount(0)
})

test('closing a genes file goes back to the gene track', async ({ page }) => {
  await openPage(page, k12Cut('1004500-1004961'))
  await waitForDrawing(page, /5 paths/)
  await openGenesFile(page, 'mine.bed', K12_BED)
  await expect(genes(page).filter({ hasText: 'NEARGENE' })).toHaveCount(1)
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: 'Close mine.bed' })
    .click()
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  await expect(genes(page).filter({ hasText: 'NEARGENE' })).toHaveCount(0)
  await expect(page.locator('#legends')).not.toContainText('mine.bed')
})

test('walk rows keep a genes file through a load', async ({ page }) => {
  const key = page.locator('#legends')
  const rowGenes = page.locator('#overlay-svg .row-gene title')
  await openPage(
    page,
    k12Cut('1004500-1004961', { layout: { mode: 'walkrows' } }),
  )
  await waitForDrawing(page, /5 paths/)
  await openGenesFile(page, 'mine.bed', K12_BED)
  await expect(rowGenes).toHaveText(['NEARGENE', 'FARGENE'])
  const keyed = key.getByText('gene', { exact: true })
  await expect(keyed).toBeVisible()

  await loadInFull(page, 'Sakai#1')
  await expect(rowGenes).toHaveText(['NEARGENE', 'FARGENE'])
  await expect(keyed).toBeVisible()
  await expect(key).toContainText('Always read in full:')
})

// what a cut's genes come to, however its region names the contig
async function k12Genes(page: Page, contig: string) {
  const region = `${contig}:1004500-1004961`
  const spec = (mode: 'force' | 'walkrows') =>
    cut(ABRIDGED_WALKS, region, {
      layout: { mode },
      data: { unabridged: 'none' },
    })
  await openPage(page, spec('force'))
  await waitForDrawing(page, /Force-directed/)
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  const drawn = await genes(page).locator('title').allTextContents()
  await expect(await viewItem(page, /Genes/)).toBeEnabled()
  await page.keyboard.press('Escape')

  await page.evaluate(() => {
    window.open = url => {
      document.body.dataset.opened = String(url)
      return null
    }
  })
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /Open this region/ })
    .click()
  const opened = await page.locator('body').getAttribute('data-opened')
  const session = new URLSearchParams(new URL(opened!).hash.slice(1)).get(
    'session',
  )

  // a gene that runs past the window is cut afresh, at its own span
  await page.locator('#locate').fill('pyrd')
  await page.locator('#locate').press('Enter')
  await expect(page.locator('#legends')).toContainText(
    '1.0048-1.0058 Mb (1 kb)',
  )
  await expect(genes(page).filter({ hasText: 'pyrD' })).toHaveCount(1)

  await openGenesFile(page, 'mine.bed', K12_BED)
  await expect(genes(page).filter({ hasText: 'NEARGENE' })).toHaveCount(1)
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: 'Close mine.bed' })
    .click()

  await openPage(page, spec('walkrows'))
  await waitForDrawing(page, /Walk rows/)
  const rowGenes = page.locator('#overlay-svg .row-gene title')
  await expect(rowGenes.first()).toHaveText('ycbF')
  const rows = await rowGenes.allTextContents()
  const note = await page.locator('#legends').innerText()
  return { drawn, session, rows, note }
}

test('a cut whose region names the sample reads the gene track as one that names the contig alone', async ({
  page,
}) => {
  const bare = await k12Genes(page, 'chr')
  expect(bare.drawn).toHaveLength(2)
  expect(bare.session).toContain('NC_000913.3:1004501-1004961')
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  expect(await k12Genes(page, 'K12#1#chr')).toEqual(bare)
})

test('bare contig names get a question with the likely assemblies', async ({
  page,
  geneRequests,
}) => {
  await openExampleText(page, 'bare.gfa', BARE)
  await waitForDrawing(page, '4 nodes')
  const toast = page.locator('#toast')
  await expect(toast).toContainText(
    'Which assembly is chr6 on? The graph names no sample.',
  )
  await expect(
    toast.getByRole('button', { name: 'hg38 (GRCh38)' }),
  ).toBeVisible()
  await expect(toast.getByRole('button', { name: 'hs1 (CHM13)' })).toBeVisible()
  expect(geneRequests).toEqual([])
  const item = await viewItem(page, /Genes/)
  await expect(item).toBeDisabled()
  await expect(item).toContainText('Needs the assembly the reference is on')
  await page.keyboard.press('Escape')

  await toast.getByRole('button', { name: 'hg38 (GRCh38)' }).click()
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  expect(linkSpec(page).genes?.data?.assembly).toBe('hg38')
  await expect(await referenceMenu(page)).toContainText('hg38')
})

test('a graph reopened from the recent list keeps the assembly chosen for it', async ({
  page,
}) => {
  await page.route('**/graphs/bare.gfa', route =>
    route.fulfill({ body: BARE.map(l => l.replaceAll(' ', '\t')).join('\n') }),
  )
  await openPage(page, {
    data: { url: 'graphs/bare.gfa', format: { type: 'gfa' } },
  })
  await waitForDrawing(page, '4 nodes')
  await page
    .locator('#toast')
    .getByRole('button', { name: 'hg38 (GRCh38)' })
    .click()
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)

  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await menuButton(page, 'File').click()
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: 'Open…' })
    .click()
  await page
    .locator('#recent-list')
    .getByRole('button', { name: /^bare/ })
    .click()
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  expect(linkSpec(page).genes?.data?.assembly).toBe('hg38')
})

test("gbz-base's generic reference counts as naming no sample", async ({
  page,
}) => {
  await openExampleText(page, 'generic.gfa', [
    'S 1 AAAAAAAAAA',
    'S 2 CCCCCCCCCC',
    'S 3 GGGGGGGGGG',
    'L 1 + 2 + 0M',
    'L 2 + 3 + 0M',
    'W _gbwt_ref 0 chr6 160560000 160560030 >1>2>3',
  ])
  await waitForDrawing(page, '3 nodes')
  const toast = page.locator('#toast')
  await expect(toast).toContainText('Which assembly is chr6 on?')
  await toast.getByRole('button', { name: 'hg38 (GRCh38)' }).click()
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
})

test('bare contig names take a genes file without an assembly', async ({
  page,
}) => {
  await openExampleText(page, 'bare.gfa', BARE)
  await waitForDrawing(page, '4 nodes')
  await openGenesFile(page, 'mine.bed', MYGENE_BED)
  await expect(genes(page).filter({ hasText: 'MYGENE' })).toHaveCount(1)
})

test('a link can say which assembly bare contig names are on', async ({
  page,
}) => {
  await openExampleText(page, 'bare.gfa', BARE, undefined, {
    genes: { data: { assembly: 'hg38' } },
  })
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  await expect(page.locator('#toast')).toBeHidden()
  expect(linkSpec(page).genes?.data?.assembly).toBe('hg38')
})

test('the E. coli example binds K-12 through the site config', async ({
  page,
}) => {
  await openPage(page, gfa('ecoli_pggb_subgraph.gfa'))
  await waitForDrawing(page, /nodes/)
  await expect(title(page, 'ycbF')).toHaveText(
    /^ycbF\nchr:1,003,947-1,004,657, \+ strand/,
  )
  await expect(genes(page).filter({ hasText: 'pyrD' })).toHaveCount(1)
  await expect(await referenceMenu(page)).toContainText('GCF_000005845.2 (K12)')
  expect(linkSpec(page).genes?.data?.assembly).toBeUndefined()
})

test('a site config can name assemblies for its own samples', async ({
  page,
}) => {
  await page.route(
    url => url.pathname === '/config.json' && url.hostname === 'localhost',
    route =>
      route.fulfill({
        json: {
          hubs: [
            {
              url: K12_HUB,
              aliases: { 'GCF_000005845.2': ['Kay12'] },
              refNameAliases: { 'GCF_000005845.2': { chr: 'NC_000913.3' } },
            },
          ],
        },
      }),
  )
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  await expect(page.locator('#toast')).toBeHidden()
})

test('an unknown sample is found by search and remembered', async ({
  page,
  geneRequests,
}) => {
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  await expect(
    (await referenceMenu(page)).getByRole('menuitem', {
      name: /Open this region/,
    }),
  ).toHaveCount(0)
  await expect(await viewItem(page, /Genes/)).toBeDisabled()
  await page.keyboard.press('Escape')
  expect(geneRequests).toEqual([])

  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /Choose reference genome/ })
    .click()
  const dialog = page.locator('#reference-dialog')
  await expect(dialog.locator('#reference-status')).toContainText(
    'No hub has an assembly for Kay12',
  )
  await dialog.getByRole('searchbox').fill('coli')
  await dialog
    .locator('#genome-results')
    .getByRole('button', { name: /GCF_000005845\.2/ })
    .click()
  await expect(dialog.locator('#reference-contigs select')).toHaveValue(
    'NC_000913.3',
  )
  await expect(dialog.locator('#reference-remember')).toBeChecked()
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  const { data } = linkSpec(page).genes ?? {}
  expect(data?.assembly).toBe('GCF_000005845.2')
  expect(data?.contigs).toEqual({ chr: 'NC_000913.3' })

  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  await expect(await referenceMenu(page)).toContainText('GCF_000005845.2')
})

test('an assembly remembered for a sample wins over the hub that names it', async ({
  page,
}) => {
  const grch38 = BARE.map(l => l.replace('SN:Z:chr6', 'SN:Z:GRCh38#0#chr6'))
  const dialog = page.locator('#reference-dialog')
  await openExampleText(page, 'grch38.gfa', grch38)
  await waitForDrawing(page, '4 nodes')
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /^Reference genome/ })
    .click()
  await expect(dialog.locator('#reference-status')).toContainText(
    'found by its sample name',
  )
  await dialog.getByRole('searchbox').fill('hs1')
  await dialog
    .locator('#genome-results')
    .getByRole('button', { name: /hs1/ })
    .first()
    .click()
  await expect(dialog.locator('#reference-remember')).toBeChecked()
  await dialog.getByRole('button', { name: 'Use hs1' }).click()
  await expect(dialog).toBeHidden()

  await openExampleText(page, 'grch38.gfa', grch38)
  await waitForDrawing(page, '4 nodes')
  await expect(await referenceMenu(page)).toContainText('Reference genome: hs1')
})

async function showReferenceDialog(page: Page) {
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /reference genome/i })
    .click()
  return page.locator('#reference-dialog')
}

async function pickGenome(dialog: Locator, query: string, name: RegExp) {
  await dialog.getByRole('searchbox').fill(query)
  await dialog
    .locator('#genome-results')
    .getByRole('button', { name })
    .first()
    .click()
}

test('the remember box is ticked again each time the reference dialog opens', async ({
  page,
}) => {
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  const dialog = await showReferenceDialog(page)
  await pickGenome(dialog, 'coli', /GCF_000005845\.2/)
  await dialog.locator('#reference-remember').uncheck()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await showReferenceDialog(page)
  await pickGenome(dialog, 'coli', /GCF_000005845\.2/)
  await expect(dialog.locator('#reference-remember')).toBeChecked()
})

test('an untick left on a remember box since hidden keeps a remembered sample remembered', async ({
  page,
}) => {
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  const dialog = await showReferenceDialog(page)
  await pickGenome(dialog, 'coli', /GCF_000005845\.2/)
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)

  await showReferenceDialog(page)
  await expect(dialog.locator('#reference-status')).toContainText(
    'as you chose for Kay12',
  )
  await pickGenome(dialog, 'hs1', /hs1/)
  await dialog.locator('#reference-remember').uncheck()
  await pickGenome(dialog, 'coli', /GCF_000005845\.2/)
  await expect(dialog.locator('#reference-remember')).toBeHidden()
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(dialog).toBeHidden()

  await showReferenceDialog(page)
  await expect(dialog.locator('#reference-status')).toContainText(
    'as you chose for Kay12',
  )
})

test('a genome picked in the reference dialog stays picked when a hub is removed', async ({
  page,
}) => {
  await page.route(
    url => url.pathname === '/config.json' && url.hostname === 'localhost',
    route => route.fulfill({ json: { hubs: [K12_HUB] } }),
  )
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  const dialog = await showReferenceDialog(page)
  await dialog.locator('#reference-hubs summary').click()
  await dialog
    .locator('#hub-url')
    .fill('https://jbrowse.org/ucsc/hs1/config.json')
  await dialog.locator('#hub-add').click()
  const remove = dialog.getByRole('button', { name: /^Remove / })
  await expect(remove).toBeVisible()
  await pickGenome(dialog, 'coli', /GCF_000005845\.2/)
  const use = dialog.getByRole('button', { name: 'Use GCF_000005845.2' })
  await expect(use).toBeVisible()
  await remove.click()
  await expect(remove).toBeHidden()
  await expect(use).toBeVisible()
})

test('removing the hub of the genome picked in the reference dialog drops the pick', async ({
  page,
}) => {
  await page.route(
    url => url.pathname === '/config.json' && url.hostname === 'localhost',
    route => route.fulfill({ json: { hubs: [K12_HUB] } }),
  )
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  const dialog = await showReferenceDialog(page)
  await dialog.locator('#reference-hubs summary').click()
  await dialog
    .locator('#hub-url')
    .fill('https://jbrowse.org/ucsc/hs1/config.json')
  await dialog.locator('#hub-add').click()
  const remove = dialog.getByRole('button', { name: /^Remove / })
  await expect(remove).toBeVisible()
  await pickGenome(dialog, 'hs1', /hs1/)
  const use = dialog.getByRole('button', { name: 'Use hs1' })
  await expect(use).toBeVisible()
  await remove.click()
  await expect(remove).toBeHidden()
  await expect(use).toBeHidden()
  await expect(dialog.locator('#reference-apply')).toBeDisabled()
})

test('the reference dialog offers no assembly from a hub the user removed, though the graph is still bound to it', async ({
  page,
}) => {
  await page.route(
    url => url.pathname === '/config.json' && url.hostname === 'localhost',
    route =>
      route.fulfill({
        json: {
          hubs: [],
          genomes: { genark: 'https://jbrowse.org/hubs/genark/' },
        },
      }),
  )
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  const dialog = await showReferenceDialog(page)
  await pickGenome(dialog, 'GCF_000005845.2', /GCF_000005845\.2/)
  await dialog.locator('#reference-remember').uncheck()
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)

  await showReferenceDialog(page)
  await dialog.locator('#reference-hubs summary').click()
  const remove = dialog.getByRole('button', { name: /^Remove / })
  await expect(remove).toHaveCount(1)
  await remove.click()
  await expect(remove).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await showReferenceDialog(page)
  await expect(dialog.locator('#reference-status')).toContainText(
    'as chosen for this graph',
  )
  await expect(
    dialog.getByRole('button', { name: 'Use GCF_000005845.2' }),
  ).toBeHidden()
  await expect(dialog.locator('#reference-apply')).toBeDisabled()
})

test('an assembly a link names goes to every graph of its sample once ticked', async ({
  page,
}) => {
  const window = KAY12_WINDOW.map(l => l.replace('#chr', '#NC_000913.3'))
  const dialog = page.locator('#reference-dialog')
  const showDialog = async () => {
    await (
      await referenceMenu(page)
    )
      .getByRole('menuitem', { name: /^Reference genome/ })
      .click()
    await expect(
      dialog.getByRole('button', { name: 'Use GCF_000005845.2' }),
    ).toBeEnabled()
  }

  await openExampleText(page, 'kay12.gfa', window, undefined, {
    genes: { data: { assembly: 'GCF_000005845.2' } },
  })
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  await showDialog()
  await expect(dialog.locator('#reference-status')).toContainText(
    'as chosen for this graph',
  )
  await expect(dialog.locator('#reference-remember')).toBeVisible()
  await expect(dialog.locator('#reference-remember')).toBeChecked()
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(dialog).toBeHidden()

  await openExampleText(page, 'kay12.gfa', window)
  await waitForDrawing(page, '4 nodes')
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  await showDialog()
  await expect(dialog.locator('#reference-status')).toContainText(
    'as you chose for Kay12',
  )
  await expect(dialog.locator('#reference-remember')).toBeHidden()
})

test('a common name finds any genome on genomes.jbrowse.org', async ({
  page,
}) => {
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /Choose reference genome/ })
    .click()
  const dialog = page.locator('#reference-dialog')
  const results = dialog.locator('#genome-results')
  await dialog.getByRole('searchbox').fill('thale cress')
  await expect(results).toContainText(
    'GCF_000001735.4thale cress (tair10.1 Columbia 2018), TAIR10.1',
  )
  // K-12's hub is already read, so the index doesn't list it again
  await dialog.getByRole('searchbox').fill('K-12')
  await expect(results.getByRole('button')).toHaveCount(1)
})

test('an accession finds a genome the hubs lack', async ({ page }) => {
  await page.route(
    url => url.pathname === '/config.json' && url.hostname === 'localhost',
    route =>
      route.fulfill({
        json: {
          hubs: [],
          genomes: { genark: 'https://jbrowse.org/hubs/genark/' },
        },
      }),
  )
  await openExampleText(page, 'kay12.gfa', KAY12_WINDOW)
  await waitForDrawing(page, '4 nodes')
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /Choose reference genome/ })
    .click()
  const dialog = page.locator('#reference-dialog')
  await dialog.getByRole('searchbox').fill('GCF_000005845.2')
  await dialog
    .locator('#genome-results')
    .getByRole('button', { name: /GCF_000005845\.2/ })
    .click()
  await dialog.getByRole('button', { name: 'Use GCF_000005845.2' }).click()
  await expect(genes(page).filter({ hasText: 'ycbF' })).toHaveCount(1)
  expect(linkSpec(page).genes?.data?.hubs).toEqual([K12_HUB])
})

test('the region link opens the hub with its gene and graph tracks', async ({
  page,
}) => {
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(genes(page).filter({ hasText: 'LPA' })).toHaveCount(1)
  await page.evaluate(() => {
    window.open = url => {
      document.body.dataset.opened = String(url)
      return null
    }
  })
  const item = (await referenceMenu(page)).getByRole('menuitem', {
    name: /Open this region/,
  })
  await item.click()
  const opened = await page.locator('body').getAttribute('data-opened')
  const hash = new URLSearchParams(new URL(opened!).hash.slice(1))
  expect(hash.get('config')).toBe(
    'https://jbrowse.org/pangenome/hprc-grch38/config.json',
  )
  const session: unknown = JSON.parse(
    hash.get('session')!.replace(/^spec-/, ''),
  )
  expect(session).toHaveProperty(['views', '0', 'assembly'], 'hg38')
  expect(session).toHaveProperty(
    ['views', '0', 'tracks'],
    expect.arrayContaining(['hg38_ncbiRefSeq_ucsc', 'hprc_minigraph_segments']),
  )
})

test('a graph with no reference fetches no genes and offers neither genes nor a reference genome', async ({
  page,
  geneRequests,
}) => {
  await openPage(page, gfa('assembly_graph.gfa'))
  await waitForDrawing(page, '64 nodes')
  await expect(await viewItem(page, /Genes/)).toHaveCount(0)
  await expect(
    (await referenceMenu(page)).getByRole('menuitem', { name: /genome|genes/ }),
  ).toHaveCount(0)
  expect(geneRequests).toEqual([])
})

test('an unreadable hub leaves the graph drawn and says so', async ({
  page,
}) => {
  await page.route(/hprc-grch38\/config\.json/, route => route.abort())
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await (
    await referenceMenu(page)
  )
    .getByRole('menuitem', { name: /Choose reference genome/ })
    .click()
  await expect(page.locator('#reference-status')).toContainText(
    "No hub has an assembly for GRCh38 (couldn't read jbrowse.org/pangenome/hprc-grch38)",
  )
})

test('a failed RefSeq read leaves the graph drawn with a notice', async ({
  page,
}) => {
  await page.route(/ncbiRefSeq/, route => route.abort())
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(page.locator('#toast')).toContainText(
    "Couldn't read NCBI RefSeq genes (hg38)",
  )
  await expect(page.locator('#toast')).not.toHaveClass(/error/)
  await expect(genes(page)).toHaveCount(0)
})

test('a second gene track that fails says so too', async ({ page }) => {
  await page.route(/ncbiRefSeq|hs1\.gff/, route => route.abort())
  await openPage(page, gfa('chr1_chm13_grch38_paths.gfa'))
  await waitForDrawing(page, /nodes/)
  await expect(page.locator('#toast')).toContainText(
    "Couldn't read NCBI RefSeq - RefSeq All (GFF)",
  )
  await drawAlong(page, 'GRCh38#0#chr1')
  await expect(page.locator('#toast')).toContainText(
    "Couldn't read NCBI RefSeq genes (hg38)",
  )
})
