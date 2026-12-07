#!/usr/bin/env node
//
// Reshoots the README and gallery figures in img/ from a fresh build, cutting
// the HPRC figures live from the hosted HPRC walk file.
//
// Usage:
//   node scripts/shoot-readme.mjs              # every figure, into img/
//   node scripts/shoot-readme.mjs cfh_facet    # one figure
//
// CHROME=/path/to/chrome overrides the browser.
import { execFileSync } from 'node:child_process'

import * as esbuild from 'esbuild'
import { launch } from 'puppeteer-core'

const TIMEOUT = 120_000

const HPRC_WALKS =
  'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz'

const example = (file, spec = {}) => ({
  ...spec,
  data: { url: `examples/${file}`, format: { type: 'gfa' } },
})

const hprc = (region, haplotypes, spec = {}) => ({
  ...spec,
  data: { url: HPRC_WALKS, format: { type: 'walks' }, region, haplotypes },
})

const lifted = (...names) => names.map(name => ({ name }))

const KIV2 = 'chr6:160614797-160647758'
const CFH = 'chr1:196639999-196900000'

const AMY1 = 'chr1:103539999-103780000'

const FIGURES = {
  amy1_threads: {
    spec: hprc(AMY1, ['HG00099#2', 'HG002#2', 'HG02258#1'], {
      walks: lifted(
        'GRCh38#0#chr1',
        'HG00099#2#JBHDWP010000057.1',
        'HG002#2#chr1',
        'HG02258#1#CM085822.1',
      ),
    }),
    size: [1000, 760],
    scale: 2,
  },
  kiv2_force: {
    spec: example('hprc_kiv2.gfa'),
    size: [1400, 800],
  },
  kiv2_facet: {
    spec: hprc(KIV2, ['HG00097', 'HG00133'], {
      walks: lifted(
        'GRCh38#0#chr6',
        'HG00097#1#JBIRDD010000043.1',
        'HG00133#1#CM090050.1',
      ),
      facet: { field: 'walk', columns: 3 },
    }),
    size: [1400, 800],
  },
  kiv2_overlay: {
    spec: hprc(KIV2, ['HG00097', 'HG00133'], {
      walks: lifted(
        'GRCh38#0#chr6',
        'HG00097#1#JBIRDD010000043.1',
        'HG00133#1#CM090050.1',
      ),
    }),
    size: [1400, 800],
  },
  amy1_rows: {
    spec: hprc(AMY1, ['HG00097', 'HG00133', 'HG01123', 'HG02055'], {
      layout: { mode: 'walkrows' },
    }),
    size: [1400, 460],
  },
  kiv2_strip: {
    spec: hprc(
      KIV2,
      [
        'HG00097',
        'HG00128',
        'HG01123',
        'HG00099',
        'HG01960',
        'HG02055',
        'HG00133',
        'HG01109',
      ],
      { rows: { show: true } },
    ),
    size: [1400, 900],
    strip: { row: 1, along: 0.3 },
  },
  cfh_force: {
    spec: hprc(CFH, ['HG00097', 'HG02055', 'HG01123']),
    size: [1400, 800],
  },
  cfh_facet: {
    spec: hprc(CFH, ['HG00097', 'HG02055'], {
      walks: lifted(
        'GRCh38#0#chr1',
        'HG00097#1#CM094060.1',
        'HG02055#1#CM092205.1',
      ),
      facet: { field: 'walk', columns: 3 },
    }),
    size: [1400, 420],
  },
  mhc_force: {
    spec: example('hprc_mhc_class2.gfa'),
    size: [1400, 800],
  },
  ecoli_genes: {
    spec: example('ecoli_rgfa_slice.gfa'),
    size: [1400, 800],
  },
  ecoli_no_genes: {
    spec: example('ecoli_rgfa_slice.gfa', { genes: { show: false } }),
    size: [1400, 800],
  },
  // a gene file opened with File → Open genes…, then one of its genes found
  // by name and the node under it selected
  ecoli_own_genes: {
    spec: example('ecoli_rgfa_slice.gfa'),
    size: [1400, 800],
    genes: 'examples/ecoli_hya_operon.gff3',
    gene: 'hyaB',
  },
  assembly_graph: {
    spec: example('assembly_graph.gfa', {
      nodes: {
        encoding: {
          color: {
            field: 'node',
            scale: { type: 'ordinal', scheme: 'random' },
          },
        },
      },
    }),
    size: [1400, 900],
  },
  tube_map: {
    spec: example('ecoli_pggb_subgraph.gfa', { layout: { mode: 'tubemap' } }),
    size: [1400, 520],
  },
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const names = process.argv.slice(2)
for (const name of names) {
  if (!(name in FIGURES)) {
    throw new Error(
      `no figure ${name}; one of ${Object.keys(FIGURES).join(',')}`,
    )
  }
}

execFileSync('node', ['build.mjs'], { stdio: 'inherit' })
const ctx = await esbuild.context({})
const { port } = await ctx.serve({ servedir: 'dist', port: 0 })
const browser = await launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  headless: true,
})
try {
  for (const [
    name,
    { spec, size, scale = 1, strip, genes, gene },
  ] of Object.entries(FIGURES)) {
    if (names.length && !names.includes(name)) {
      continue
    }
    const page = await browser.newPage()
    page.setDefaultTimeout(TIMEOUT)
    await page.setViewport({
      width: size[0],
      height: size[1],
      deviceScaleFactor: scale,
    })
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('panbandage-hint-dismissed', 'true')
    })
    await page.goto(
      `http://localhost:${port}/#${new URLSearchParams({ spec: JSON.stringify(spec) })}`,
    )
    await page.waitForFunction(() =>
      (document.querySelector('#stats')?.textContent ?? '').includes('nodes'),
    )
    await page.waitForSelector('#loading', { hidden: true })
    // genes arrive after the drawing
    await page.waitForNetworkIdle({ idleTime: 500 })
    // the force layout settles over a few frames after the worker returns
    await sleep(3000)
    await page.mouse.move(0, size[1] - 1)
    if (strip) {
      const box = await (await page.$('#strip-svg')).boundingBox()
      const rows = await page.$$eval(
        '#strip-bars [data-testid^="graph-walk-r"] > rect',
        rects =>
          [
            ...new Set(
              rects.map(r => r.y.baseVal.value + r.height.baseVal.value / 2),
            ),
          ].toSorted((a, b) => a - b),
      )
      await page.mouse.move(
        box.x + box.width * strip.along,
        box.y + rows[strip.row],
      )
      await sleep(300)
    }
    if (genes) {
      const picker = await page.$('input[aria-label="Genes file"]')
      await picker.uploadFile(genes)
      await page.waitForFunction(
        file => document.querySelector('#legends')?.textContent.includes(file),
        {},
        genes.slice(genes.lastIndexOf('/') + 1),
      )
    }
    if (gene) {
      await page.keyboard.press('g')
      await page.keyboard.type(gene)
      await page.keyboard.press('Enter')
      await sleep(1500)
      const pane = await (await page.$('#pane')).boundingBox()
      await page.mouse.click(pane.x + pane.width / 2, pane.y + pane.height / 2)
      await sleep(800)
      await page.mouse.move(0, size[1] - 1)
      await sleep(300)
    }
    await page.screenshot({ path: `img/${name}.png` })
    console.log(`img/${name}.png`)
    await page.close()
  }
} finally {
  await browser.close()
  await ctx.dispose()
}
