import {
  addressOf,
  expect,
  gfa,
  haplotypesMenu,
  linkBeside,
  linkSpec,
  menuButton,
  openPage,
  savedSpec,
  test,
  viewMenu,
  waitForDrawing,
  withBubbles,
} from './fixtures'

import type { Page } from '@playwright/test'

function overlayPositions(page: Page) {
  return page.locator('#overlay-svg [data-halo]').evaluateAll(els =>
    els.map(e => {
      const r = e.getBoundingClientRect()
      return `${Math.round(r.x)},${Math.round(r.y)}`
    }),
  )
}

async function fileMenuItem(page: Page, name: string) {
  await menuButton(page, 'File').click()
  return page.locator('#menu-popup').getByRole('menuitem', { name })
}

test.beforeEach(async ({ page }) => {
  await withBubbles(page)
  await openPage(page)
  await waitForDrawing(page, '58 nodes')
  await expect(page.locator('#overlay-svg [data-halo]').first()).toBeVisible()
})

test('the selected node goes into the address, and a link selects it', async ({
  page,
}) => {
  await page.locator('#find').fill('S338852')
  await page.locator('#find').press('Enter')
  await expect(page.locator('#details')).toContainText('s338852')
  await expect.poll(() => linkBeside(page, 'node')).toBe('s338852')

  await page.reload()
  await waitForDrawing(page, '58 nodes')
  await expect(page.locator('#details')).toContainText('s338852')

  await page.keyboard.press('Escape')
  await expect(page.locator('#details')).toBeHidden()
  await expect.poll(() => linkBeside(page, 'node')).toBeNull()
})

test('a link followed as the page rewrites its address opens the link, not the graph it left', async ({
  page,
}) => {
  await page.evaluate(
    link => {
      const left = location.href
      location.hash = link
      // a redraw of the graph it leaves, before the page hears of the link
      history.replaceState(null, '', left)
    },
    addressOf(gfa('hprc_kiv2.gfa', { layout: { engine: 'stress' } })).slice(1),
  )
  await expect
    .poll(() => linkSpec(page))
    .toMatchObject({ layout: { engine: 'stress' } })
})

test('a link naming no such node says so', async ({ page }) => {
  await openPage(page, gfa('hprc_kiv2.gfa'), { node: 'nosuchnode' })
  await waitForDrawing(page, '58 nodes')
  await expect(page.locator('#toast')).toContainText('No node named nosuchnode')
})

test('a zoomed view goes into the address, and a link lands on it', async ({
  page,
}) => {
  const fitted = await overlayPositions(page)
  expect(linkBeside(page, 'view')).toBeNull()
  await page.locator('#zoom-in').click()
  await expect
    .poll(() => linkBeside(page, 'view'))
    .toMatch(/^[-\d.e]+,[-\d.e]+,[\d.e]+$/)
  const zoomed = await overlayPositions(page)
  expect(zoomed).not.toEqual(fitted)

  await page.reload()
  await waitForDrawing(page, '58 nodes')
  await expect.poll(() => overlayPositions(page)).toEqual(zoomed)

  await page.locator('#zoom-fit').click()
  await expect.poll(() => overlayPositions(page)).toEqual(fitted)
  await expect.poll(() => linkBeside(page, 'view')).toBeNull()
})

test('a link states the colour and what is drawn, and a change updates it', async ({
  page,
}) => {
  await openPage(
    page,
    gfa('hprc_kiv2.gfa', {
      nodes: { encoding: { color: { field: 'depth' } } },
      bubbles: { show: true },
    }),
  )
  await waitForDrawing(page, '58 nodes')
  const popup = await viewMenu(page)
  await expect(
    popup.getByRole('menuitem', { name: 'Colour: Depth' }),
  ).toBeVisible()
  const bubbles = popup.getByRole('menuitemcheckbox', { name: 'Bubbles' })
  await expect(bubbles).toHaveAttribute('aria-checked', 'true')
  await bubbles.click()
  await expect(bubbles).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => linkSpec(page).bubbles).toBeUndefined()
  expect(linkSpec(page).nodes).toEqual({
    encoding: { color: { field: 'depth' } },
  })
})

test('a link states its spec as written, and opens to it again', async ({
  page,
}) => {
  const spec = gfa('ecoli_pggb_subgraph.gfa', {
    layout: { mode: 'ordered' },
    deletions: { show: false },
    walks: [{ name: 'K12#1#chr:1004500-1004961' }],
  })
  await openPage(page, spec)
  await waitForDrawing(page, /nodes/)
  await expect.poll(() => linkSpec(page)).toEqual(spec)
  await page.reload()
  await waitForDrawing(page, /nodes/)
  await expect.poll(() => linkSpec(page)).toEqual(spec)
})

test("a lifted walk's colour goes into the link, and a link colours it", async ({
  page,
}) => {
  const walk = 'IAI39#1#chr:2249412-2249872'
  await openPage(
    page,
    gfa('ecoli_pggb_subgraph.gfa', { walks: [{ name: walk }] }),
  )
  await waitForDrawing(page, /nodes/)
  await (
    await haplotypesMenu(page)
  )
    .getByRole('menuitem', { name: 'Colour highlighted…' })
    .click()
  const dialog = page.locator('#highlight-dialog')
  await dialog
    .getByRole('combobox', { name: 'Colour IAI39 by' })
    .selectOption('progress')
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect
    .poll(() => linkSpec(page).walks)
    .toEqual([{ name: walk, encoding: { color: { field: 'progress' } } }])

  await page.reload()
  await waitForDrawing(page, /nodes/)
  await (
    await haplotypesMenu(page)
  )
    .getByRole('menuitem', { name: 'Colour highlighted…' })
    .click()
  await expect(
    dialog.getByRole('combobox', { name: 'Colour IAI39 by' }),
  ).toHaveValue('progress')
})

test("following a link draws its settings without saving them over the reader's", async ({
  page,
}) => {
  await openPage(page, gfa('hprc_cfh.gfa', { layout: { mode: 'ordered' } }))
  await waitForDrawing(page, /nodes/)
  expect(await savedSpec(page)).toEqual({ bubbles: { show: true } })
  const popup = await viewMenu(page)
  await popup.getByRole('menuitemcheckbox', { name: 'Bubbles' }).click()
  expect(await savedSpec(page)).toEqual({
    layout: { mode: 'ordered' },
    bubbles: { show: true },
  })
})

test('Copy link is offered for a graph with an address, not for a dropped file', async ({
  page,
}) => {
  await expect(await fileMenuItem(page, 'Copy link')).toBeEnabled()
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.items.add(
      new File(['H\tVN:Z:1.0\nS\t1\tACGT\n'], 'dropped.gfa', {
        type: 'text/plain',
      }),
    )
    window.dispatchEvent(
      new DragEvent('drop', { dataTransfer: data, cancelable: true }),
    )
  })
  await waitForDrawing(page, '1 node')
  expect(new URL(page.url()).hash).toBe('')
  await expect(await fileMenuItem(page, 'Copy link')).toBeDisabled()
})

test('the legend keys the solid skips of a graph without walks as skipping part of the reference, only when some draw', async ({
  page,
}) => {
  await openPage(page, gfa('hprc_cfh.gfa'))
  await waitForDrawing(page, /nodes/)
  await expect(page.locator('#legends')).toContainText(/skips part of \S/)
  await expect(page.locator('#legends .key-skips path').first()).toBeVisible()
  // no dashed lines: the skip's arch is solid
  await expect(page.locator('#legends [stroke-dasharray]')).toHaveCount(0)
  await openPage(page, gfa('assembly_graph.gfa'))
  await waitForDrawing(page, /nodes/)
  await expect(page.locator('#legends')).not.toContainText(/skips part of \S/)
})

test("a link whose graph fails to open leaves its view and walks out of the next graph's", async ({
  page,
}) => {
  await page.route('**/missing.gfa', route => route.fulfill({ status: 404 }))
  await openPage(
    page,
    {
      data: { url: 'missing.gfa', format: { type: 'gfa' } },
      walks: [{ name: 'K12#1#chr:1004500-1004961' }],
    },
    { view: '0,0,5' },
  )
  await expect(page.locator('#toast')).toContainText('missing.gfa')

  await menuButton(page, 'Examples').click()
  await page
    .locator('#menu-popup')
    .getByRole('menuitem', { name: /^E\. coli pggb subgraph/ })
    .click()
  await waitForDrawing(page, /nodes/)
  await expect.poll(() => linkSpec(page).data?.url).toContain('ecoli')
  expect(linkSpec(page).walks).toBeUndefined()
  await expect.poll(() => linkBeside(page, 'view')).toBeNull()
})
