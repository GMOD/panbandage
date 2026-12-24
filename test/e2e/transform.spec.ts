import { readFileSync } from 'node:fs'

import {
  figureSvg,
  laidOutGraph,
  loadGraph,
  readGraphSpec,
  specTubeMapFold,
  transformedGraph,
} from '@jbrowse/bandage-core'

import {
  CHRM_WALKS,
  cut,
  expect,
  gfa,
  haplotypesMenu,
  linkBeside,
  linkSpec,
  menuButton,
  openMenu,
  openPage,
  test,
  waitForDrawing,
} from './fixtures'

import type { GraphSpec, TransformStep } from '@jbrowse/bandage-core'
import type { Page } from '@playwright/test'

const exampleText = (file: string) =>
  readFileSync(new URL(`../../examples/${file}`, import.meta.url), 'utf8')

// What core's transformedGraph makes of an example under a spec, as the stats
// line counts it
function coreCounts(file: string, spec: GraphSpec) {
  const g = transformedGraph(loadGraph(exampleText(file), file), spec)
  return `${g.nodes.length} nodes · ${g.edges.length} edges`
}

async function svgExport(page: Page) {
  await menuButton(page, 'File').click()
  const download = page.waitForEvent('download')
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: /^Export SVG/ })
    .click()
  return (await (await (await download).createReadStream()).toArray()).join('')
}

// The spec an exported figure states it was drawn with
function figureSpecOf(svg: string) {
  const metadata = /<metadata>(.*?)<\/metadata>/.exec(svg)?.[1] ?? '{}'
  const value: unknown = JSON.parse(metadata.replaceAll('&quot;', '"'))
  const spec =
    value && typeof value === 'object' && 'spec' in value
      ? readGraphSpec(value.spec).spec
      : undefined
  expect(spec, 'the spec the figure states').toBeDefined()
  return spec!
}

// Core's own figure of the example, read and laid out from the spec the
// exported figure states
async function coreFigure(file: string, spec: GraphSpec) {
  const { graph, layout } = await laidOutGraph(exampleText(file), file, spec)
  return figureSvg(graph, layout, { spec })
}

const CASES: {
  file: string
  transform: TransformStep[]
  why: string
  walks?: GraphSpec['walks']
}[] = [
  {
    file: 'ecoli_pggb_subgraph.gfa',
    transform: [{ type: 'merge' }],
    why: 'merges two unbranched chains',
  },
  {
    file: 'hprc_amy1.gfa',
    transform: [{ type: 'unstrand' }],
    why: 'joins four links end to start',
  },
  {
    file: 'hprc_amy1.gfa',
    transform: [{ type: 'fold', threshold: 'auto' }],
    why: 'folds its small variants into the reference',
  },
  {
    file: 'hprc_mhc_class2.gfa',
    transform: [
      { type: 'fold', threshold: 'auto' },
      { type: 'merge' },
      { type: 'unstrand' },
    ],
    why: 'folds, then merges the chains the fold left',
  },
  {
    file: 'ecoli_pggb_subgraph.gfa',
    transform: [{ type: 'merge' }, { type: 'unstrand' }],
    why: 'turns IAI39 round, lifted beside K12',
    walks: [
      { name: 'K12#1#chr:1004500-1004961' },
      { name: 'IAI39#1#chr:2249412-2249872' },
    ],
  },
]

for (const { file, transform, why, walks } of CASES) {
  test(`a spec's ${transform.map(t => t.type).join(', ')} on ${file}, which ${why}, draws core's transformed graph and core's figure of it`, async ({
    page,
    consoleErrors,
  }) => {
    await openPage(
      page,
      gfa(file, {
        layout: { mode: 'anchored' },
        genes: { show: false },
        transform,
        walks,
      }),
    )
    await waitForDrawing(page, /Anchored/)
    const svg = await svgExport(page)
    const spec = figureSpecOf(svg)
    expect(spec.transform).toEqual(transform)
    expect(spec.walks?.map(w => w.name)).toEqual(walks?.map(w => w.name))
    await expect(page.locator('#stats')).toContainText(coreCounts(file, spec))
    const figure = await coreFigure(file, spec)
    expect(svg).toBe(figure)
    expect(figure).not.toBe(
      await coreFigure(file, { ...spec, transform: undefined }),
    )
    expect(consoleErrors).toEqual([])
  })
}

test('Layout › Merge unbranched chains and Unstrand add their steps to the spec, and the graph is drawn transformed', async ({
  page,
}) => {
  const file = 'ecoli_pggb_subgraph.gfa'
  await openPage(page, gfa(file, { layout: { mode: 'anchored' } }))
  await waitForDrawing(page, coreCounts(file, {}))
  const popup = await openMenu(page, 'Layout')
  const merge = popup.getByRole('menuitemcheckbox', {
    name: 'Merge unbranched chains',
  })
  await expect(merge).toHaveAttribute('aria-checked', 'false')
  await merge.click()
  await expect(merge).toHaveAttribute('aria-checked', 'true')
  await waitForDrawing(
    page,
    coreCounts(file, { transform: [{ type: 'merge' }] }),
  )
  await popup.getByRole('menuitemcheckbox', { name: 'Unstrand' }).click()
  await expect
    .poll(() => linkSpec(page).transform)
    .toEqual([{ type: 'merge' }, { type: 'unstrand' }])
  await merge.click()
  await waitForDrawing(
    page,
    coreCounts(file, { transform: [{ type: 'unstrand' }] }),
  )
  await expect
    .poll(() => linkSpec(page).transform)
    .toEqual([{ type: 'unstrand' }])
})

test('Layout › Fold variants › Auto folds a tube map as its pane needs: nothing where every column fits, small variants where they do not', async ({
  page,
}) => {
  const file = 'ecoli_pggb_subgraph.gfa'
  const tubes = gfa(file, { layout: { mode: 'tubemap' } })
  const auto: GraphSpec = {
    ...tubes,
    transform: [{ type: 'fold', threshold: 'auto' }],
  }
  const whole = coreCounts(file, tubes)
  await openPage(page, auto)
  await waitForDrawing(page, whole)
  const hidden = page.locator('#legends').getByText(/variants? under .* hidden/)
  await expect(hidden).toHaveCount(0)

  await page.setViewportSize({ width: 800, height: 720 })
  await openPage(page, tubes)
  await waitForDrawing(page, whole)
  const width = await page.locator('#pane').evaluate(pane => pane.clientWidth)
  const folded = coreCounts(file, { ...auto, width })
  expect(folded).not.toBe(whole)
  const autoBp = specTubeMapFold(loadGraph(exampleText(file), file), {
    ...auto,
    width,
  })!.threshold
  const fold = await openMenu(page, 'Layout', 'Fold variants')
  const item = fold.getByRole('menuitemradio', { name: /^Auto/ })
  await item.click()
  await waitForDrawing(page, folded)
  await expect(item).toHaveAttribute('aria-checked', 'true')
  await expect(hidden).toHaveText(
    new RegExp(`^\\d+ variants under ${autoBp} bp hidden$`),
  )
  await expect
    .poll(() => linkSpec(page).transform)
    .toEqual([{ type: 'fold', threshold: 'auto' }])
})

test('a graph folded under Auto is folded anew where the pane takes another width, as core folds it at that width', async ({
  page,
}) => {
  const file = 'hprc_mhc_class2.gfa'
  await openPage(
    page,
    gfa(file, {
      layout: { mode: 'anchored' },
      genes: { show: false },
      transform: [{ type: 'fold', threshold: 'auto' }],
    }),
  )
  await waitForDrawing(page, /Anchored/)
  const hidden = page.locator('#legends').getByText(/variants? under .* hidden/)
  const wide = await hidden.textContent()

  await page.setViewportSize({ width: 900, height: 720 })
  await expect(hidden).not.toHaveText(wide!)
  const svg = await svgExport(page)
  expect(svg).toBe(await coreFigure(file, figureSpecOf(svg)))
})

test('a zoomed graph folded anew for a narrower pane keeps its zoom', async ({
  page,
}) => {
  await openPage(
    page,
    gfa('hprc_mhc_class2.gfa', {
      layout: { mode: 'anchored' },
      genes: { show: false },
      transform: [{ type: 'fold', threshold: 'auto' }],
    }),
  )
  await waitForDrawing(page, /Anchored/)
  const hidden = page.locator('#legends').getByText(/variants? under .* hidden/)
  const wide = await hidden.textContent()
  await page.locator('#zoom-in').click()
  await page.locator('#zoom-in').click()
  const zoom = () => linkBeside(page, 'view')?.split(',')[2]
  await expect.poll(zoom).toBeDefined()
  const zoomed = zoom()

  await page.setViewportSize({ width: 900, height: 720 })
  await expect(hidden).not.toHaveText(wide!)
  // longer than the address waits to write a view that moved
  await page.waitForTimeout(1000)
  expect(zoom()).toBe(zoomed)
})

test('find, and a link naming a node, select the merged chain a node read was merged into', async ({
  page,
}) => {
  const file = 'hprc_mhc_class2.gfa'
  const read = loadGraph(exampleText(file), file)
  const chain = transformedGraph(read, {
    transform: [{ type: 'merge' }],
  }).nodes.find(n => (n.members?.length ?? 0) > 1)
  const headName = chain!.name
  const member = chain!.members!.at(-1)!
  const merged = gfa(file, {
    layout: { mode: 'anchored' },
    transform: [{ type: 'merge' }],
  })
  const selected = new RegExp(`^Selected ${headName}\\b`, 'i')
  await openPage(page, merged)
  await waitForDrawing(page, coreCounts(file, merged))
  await page.locator('#find').fill(member)
  await page.locator('#find').press('Enter')
  await expect(page.locator('#announce')).toHaveText(selected)
  await openPage(page, merged, { node: member })
  await waitForDrawing(page, coreCounts(file, merged))
  await expect(page.locator('#announce')).toHaveText(selected)
})

test('a fold step folds a walk-file cut into threads, and Haplotypes still lists each haplotype read to highlight', async ({
  page,
  consoleErrors,
}) => {
  const region = cut(CHRM_WALKS, 'chrM:2000-6000', {
    layout: { mode: 'anchored' },
  })
  await openPage(page, region)
  await waitForDrawing(page, '395 nodes · 532 edges · 44 paths')
  await openPage(page, {
    ...region,
    transform: [{ type: 'fold', threshold: 100 }],
  })
  await waitForDrawing(page, /^1 nodes · 0 edges · 2 paths/)
  const popup = await haplotypesMenu(page)
  await expect(
    popup.getByRole('menuitemcheckbox', { name: /^HG00621/ }),
  ).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('Layout › Arrows where a walk runs backwards is on by default under a tube map, and switched off is stated in the spec', async ({
  page,
}) => {
  const file = 'ecoli_pggb_subgraph.gfa'
  await openPage(page, gfa(file, { layout: { mode: 'tubemap' } }))
  await waitForDrawing(page, /Tube map/)
  const popup = await openMenu(page, 'Layout')
  const arrows = popup.getByRole('menuitemcheckbox', {
    name: 'Arrows where a walk runs backwards',
  })
  await expect(arrows).toHaveAttribute('aria-checked', 'true')
  await arrows.click()
  await expect(arrows).toHaveAttribute('aria-checked', 'false')
  await expect
    .poll(() => linkSpec(page).tubes)
    .toEqual({ arrows: { show: false } })
  await arrows.click()
  await expect.poll(() => linkSpec(page).tubes).toBeUndefined()
})
