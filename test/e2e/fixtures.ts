import { readFileSync } from 'node:fs'

import { readGraphSpec } from '@jbrowse/bandage-core'
import { expect, test as base } from '@playwright/test'

import type { GraphSpec } from '@jbrowse/bandage-core'
import type { Locator, Page, Route } from '@playwright/test'

export { expect }

declare global {
  interface Window {
    said?: string[]
  }
}

const K12 = 'https://jbrowse.org/hubs/genark/GCF/000/005/845/GCF_000005845.2/'

// The files of the hubs the page reads, as test/e2e/data/fixtures.mjs cuts
// them down: the HPRC portal with hg38, UCSC's hs1 and GenArk's E. coli K-12
const HUB_FILES: Record<string, string> = {
  'https://genomes.jbrowse.org/searchIndex.json': 'searchIndex.json',
  'https://jbrowse.org/pangenome/hprc-grch38/config.json':
    'hprc-grch38.config.json',
  'https://jbrowse.org/ucsc/hg38/hg38.chromAlias.txt': 'hg38.chromAlias.txt',
  'https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz': 'ncbiRefSeq.gff.gz',
  'https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz.csi':
    'ncbiRefSeq.gff.gz.csi',
  'https://jbrowse.org/ucsc/hs1/config.json': 'hs1.config.json',
  'https://jbrowse.org/ucsc/hs1/hs1.chromAlias.txt': 'hs1.chromAlias.txt',
  'https://jbrowse.org/ucsc/hs1/hs1.gff.gz': 'hs1.gff.gz',
  'https://jbrowse.org/ucsc/hs1/hs1.gff.gz.csi': 'hs1.gff.gz.csi',
  [`${K12}config.json`]: 'GCF_000005845.2.config.json',
  [`${K12}GCF_000005845.2_ASM584v2_genomic.gff.gz`]: 'GCF_000005845.2.gff.gz',
  [`${K12}GCF_000005845.2_ASM584v2_genomic.gff.gz.csi`]:
    'GCF_000005845.2.gff.gz.csi',
  'https://hgdownload.soe.ucsc.edu/hubs/GCF/000/005/845/GCF_000005845.2/GCF_000005845.2.chromAlias.txt':
    'GCF_000005845.2.chromAlias.txt',
  // made by hand, one gene on a contig of no real assembly
  'https://jbrowse.org/pangenome/hprc-grch38/genes/HG00099.1.genes.bed.gz':
    'HG00099.1.genes.bed.gz',
  'https://jbrowse.org/pangenome/hprc-grch38/genes/HG00099.1.genes.bed.gz.tbi':
    'HG00099.1.genes.bed.gz.tbi',
  // gbwt-rs's 46-sample HPRC slice over MICB and KIR3DL1, as gbz-base builds
  // it, from the plugin's test data
  'https://gbz.test/micb-kir3dl1.gbz.db': 'micb-kir3dl1.gbz.db',
  // gfa-to-tabix --walks --refs GRCh38 of the HPRC chrM graph, as
  // test/e2e/data/build.sh builds it
  ...Object.fromEntries(
    ['walks.gz', 'walks.gz.idx'].map(kind => [
      `https://gbz.test/hprc-chrM.GRCh38.${kind}`,
      `hprc-chrM.GRCh38.${kind}`,
    ]),
  ),
  // gfa-to-tabix --walks --refs REF --abridge-steps 10 of crowded.REF.gfa,
  // which abridges A's 30 nodes of its own and B's 40
  ...Object.fromEntries(
    ['walks.gz', 'walks.gz.idx'].map(kind => [
      `https://gbz.test/crowded.REF.${kind}`,
      `crowded.REF.${kind}`,
    ]),
  ),
  // gfa-to-tabix --walks --refs K12 --abridge-steps 20 of the E. coli pggb
  // graph, which abridges IAI39 and Sakai at K12#1#chr:1004500-1004961
  ...Object.fromEntries(
    ['walks.gz', 'walks.gz.idx'].map(kind => [
      `https://gbz.test/ecoli_pggb_abridged.K12.${kind}`,
      `ecoli_pggb_abridged.K12.${kind}`,
    ]),
  ),
}

export const CROWDED_WALKS = 'https://gbz.test/crowded.REF.walks.gz'
export const K12_HUB = `${K12}config.json`
export const MICB_DB = 'https://gbz.test/micb-kir3dl1.gbz.db'
export const CHRM_WALKS = 'https://gbz.test/hprc-chrM.GRCh38.walks.gz'
export const ABRIDGED_WALKS =
  'https://gbz.test/ecoli_pggb_abridged.K12.walks.gz'

const GENE_FILE = /\.(gff|bed)\.gz(\.csi|\.tbi)?$/

// A file served the way a static host serves one, answering a byte range
function serveRange(route: Route, body: Buffer) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'content-range',
  }
  const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '')
  if (!range) {
    return route.fulfill({ body, headers: cors })
  }
  const start = Number(range[1])
  const end = Math.min(range[2] ? Number(range[2]) : Infinity, body.length - 1)
  return route.fulfill({
    status: 206,
    body: body.subarray(start, end + 1),
    headers: {
      ...cors,
      'content-range': `bytes ${start}-${end}/${body.length}`,
    },
  })
}

export const test = base.extend<{
  consoleErrors: string[]
  blocked: string[]
  geneRequests: string[]
}>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = []
    page.on('console', m => {
      if (m.type() === 'error') {
        errors.push(m.text())
      }
    })
    page.on('pageerror', e => errors.push(e.message))
    await use(errors)
  },
  blocked: [
    async ({ page }, use) => {
      const urls: string[] = []
      await page.route(/amazonaws\.com|jbrowse\.org|ucsc\.edu/, route => {
        urls.push(route.request().url())
        return route.abort()
      })
      await use(urls)
    },
    { auto: true },
  ],
  // the gene files read, of the hubs served from test/e2e/data
  geneRequests: [
    async ({ page, blocked: _ }, use) => {
      const urls: string[] = []
      await page.route(
        url => url.href in HUB_FILES,
        route => {
          const url = route.request().url()
          if (GENE_FILE.test(url)) {
            urls.push(url)
          }
          return serveRange(
            route,
            readFileSync(new URL(`data/${HUB_FILES[url]}`, import.meta.url)),
          )
        },
      )
      await use(urls)
    },
    { auto: true },
  ],
})

// The graph an example file is, as a spec states it
export const gfa = (file: string, spec: GraphSpec = {}): GraphSpec => ({
  ...spec,
  data: { url: `examples/${file}`, format: { type: 'gfa' }, ...spec.data },
})

// A cut of a walk file or a gbz-base database, as a spec states it
export const cut = (
  url: string,
  region: string,
  spec: GraphSpec = {},
): GraphSpec => ({
  ...spec,
  data: {
    url,
    format: { type: url.endsWith('.walks.gz') ? 'walks' : 'gbz' },
    region,
    ...spec.data,
  },
})

export const addressOf = (
  spec: GraphSpec,
  beside: { view?: string; node?: string } = {},
) => `/#${new URLSearchParams({ spec: JSON.stringify(spec), ...beside })}`

export async function openPage(
  page: Page,
  spec?: GraphSpec,
  beside?: { view?: string; node?: string },
) {
  await page.goto(spec ? addressOf(spec, beside) : '/')
}

const hashOf = (page: Page) =>
  new URLSearchParams(new URL(page.url()).hash.slice(1))

// A spec the page wrote, read by core, which refuses one it would not read
function specOf(text: string) {
  const value: unknown = JSON.parse(text)
  const { spec, problems } = readGraphSpec(value)
  if (!spec) {
    throw new Error(
      `the page wrote a spec core refuses: ${JSON.stringify(problems)}`,
    )
  }
  return spec
}

// The spec the page's address states, {} where it states none
export function linkSpec(page: Page) {
  return specOf(hashOf(page).get('spec') ?? '{}')
}

// The view or the selected node beside the spec in the page's address
export const linkBeside = (page: Page, key: 'view' | 'node') =>
  hashOf(page).get(key)

// What the page saved for the next visit
export const savedSpec = async (page: Page) =>
  specOf(
    await page.evaluate(() => localStorage.getItem('panbandage-spec') ?? '{}'),
  )

// The page as a reader who saved `spec` on an earlier visit finds it
export async function withSaved(page: Page, spec: GraphSpec) {
  await page.addInitScript(saved => {
    try {
      localStorage.setItem('panbandage-spec', JSON.stringify(saved))
    } catch {}
  }, spec)
}

// Bubble chips are off by default, so a test that reads them asks for them
// first, the way a reader does under View, Bubbles.
export async function withBubbles(page: Page) {
  await withSaved(page, { bubbles: { show: true } })
}

// Every line the spinner shows from now on
export async function spinnerLines(page: Page) {
  await page.evaluate(() => {
    const text = document.getElementById('loading-text')!
    window.said = []
    new MutationObserver(() => {
      window.said!.push(text.textContent)
    }).observe(text, { childList: true, characterData: true, subtree: true })
  })
  return () => page.evaluate(() => window.said!)
}

export async function waitForDrawing(page: Page, stats: RegExp | string) {
  await expect(page.locator('#stats')).toContainText(stats, { timeout: 20_000 })
  await expect(page.locator('#loading')).toBeHidden({ timeout: 20_000 })
}

export function menuButton(page: Page, name: RegExp | string) {
  return page.locator('#menus').getByRole('button', { name })
}

// Opens a menu, and its submenu of that name when given one. The popup holds
// the submenu's panel, and Escape there closes only the submenu.
export async function openMenu(
  page: Page,
  menu: string,
  submenu?: RegExp | string,
) {
  const button = menuButton(page, menu)
  if ((await button.getAttribute('aria-expanded')) === 'true') {
    await button.click()
  }
  await button.click()
  const popup = page.locator('#menu-popup')
  if (submenu !== undefined) {
    await popup.getByRole('menuitem', { name: submenu, exact: true }).click()
  }
  return popup
}

export const viewMenu = (page: Page, submenu?: RegExp | string) =>
  openMenu(page, 'View', submenu)

export const haplotypesMenu = (page: Page, submenu?: RegExp | string) =>
  openMenu(page, 'Haplotypes', submenu)

export async function inkedPixels(canvas: Locator) {
  return canvas.evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    let n = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! > 0 && data[i]! + data[i + 1]! + data[i + 2]! < 600) {
        n++
      }
    }
    return n
  })
}

// A viewport point over a node: the first inked canvas pixel whose hover the
// info box describes as a node. The hover is left cleared.
export async function findNode(page: Page) {
  const point = await page
    .locator('#graph')
    .evaluate(async (c: HTMLCanvasElement) => {
      const dpr = c.width / c.clientWidth
      const { data, width, height } = c
        .getContext('2d')!
        .getImageData(0, 0, c.width, c.height)
      const rect = c.getBoundingClientRect()
      const onCanvas = (p: { x: number; y: number }) =>
        document.elementFromPoint(p.x, p.y) === c
      const info = document.getElementById('info')!
      const step = Math.max(1, Math.round(4 * dpr))
      const candidates: { x: number; y: number }[] = []
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          const i = (y * width + x) * 4
          if (
            data[i + 3]! > 0 &&
            data[i]! + data[i + 1]! + data[i + 2]! < 600
          ) {
            candidates.push({ x: rect.left + x / dpr, y: rect.top + y / dpr })
          }
        }
      }
      const stride = Math.max(1, Math.floor(candidates.length / 400))
      let found: { x: number; y: number } | undefined
      for (let k = 0; k < candidates.length; k += stride) {
        const p = candidates[k]!
        if (!onCanvas(p)) {
          continue
        }
        c.dispatchEvent(
          new PointerEvent('pointermove', {
            clientX: p.x,
            clientY: p.y,
            pointerType: 'mouse',
            bubbles: true,
          }),
        )
        await new Promise(r => requestAnimationFrame(r))
        await new Promise(r => requestAnimationFrame(r))
        if (!info.hidden && /— [\d,\u2013]+ bp/.test(info.textContent)) {
          found = p
          break
        }
      }
      c.dispatchEvent(
        new PointerEvent('pointerleave', { pointerType: 'mouse' }),
      )
      return found
    })
  expect(point, 'a point over a node').toBeDefined()
  return point!
}

export async function chipBoxes(page: Page) {
  return page.locator('#overlay-svg [data-halo]').evaluateAll(chips =>
    chips.map(c => {
      const r = c.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }),
  )
}
