import {
  ABRIDGED_WALKS,
  cut,
  expect,
  haplotypesMenu,
  linkSpec,
  openPage,
  test,
  waitForDrawing,
} from './fixtures'

import type { GraphSpec } from '@jbrowse/bandage-core'
import type { Page } from '@playwright/test'

// IAI39 and Sakai each carry a few bp the file stores apart. The cut holds 39
// nodes with neither read in full, 45 with Sakai and 54 with both, and 55
// drawn with both as length only
const cutOf = ({ data, ...spec }: GraphSpec = {}) =>
  cut(ABRIDGED_WALKS, 'K12#1#chr:1004500-1004961', {
    layout: { mode: 'force' },
    ...spec,
    data: { unabridged: false, ...data },
  })
const LENGTH_ONLY = 'length only: sequence not read yet'
const TOO_LARGE = 'length only: too large to read here'
const LOAD_IAI39 = 'Load IAI39#1 in full'
const LOAD_SAKAI = 'Load Sakai#1 in full'
const ALWAYS = 'Always read in full:'
const IAI39_MISSED =
  'IAI39#1 is too large to read in full here, so it stays length only. Show fewer haplotypes to read it.'

const unabridged = (page: Page) => linkSpec(page).data?.unabridged

async function loads(page: Page) {
  return (await haplotypesMenu(page)).getByRole('menuitem', {
    name: / in full|too large/,
  })
}

// A cut over the nodes the link lets the page draw, drawn anyway
async function drawAnyway(page: Page) {
  await page
    .locator('#toast-actions')
    .getByRole('button', { name: 'Draw anyway' })
    .click()
  await waitForDrawing(page, /5 paths/)
}

async function selectHollow(page: Page, walk: string) {
  await page.locator('#find').fill(`${walk}:`)
  await page.locator('#find').press('Enter')
  return page.locator('#details')
}

test('a cut reads every haplotype in full by default, and nothing on screen says length only', async ({
  page,
  consoleErrors,
}) => {
  await openPage(page, cutOf({ data: { unabridged: 'auto' } }))
  await waitForDrawing(page, /5 paths/)
  const key = page.locator('#legends')
  await expect(key).not.toContainText('length only')
  await expect(key).not.toContainText(ALWAYS)
  await expect(page.locator('#toast')).toBeHidden()
  const popup = await haplotypesMenu(page)
  await expect(popup).not.toContainText('Length only')
  await expect(await loads(page)).toHaveCount(0)
  expect(consoleErrors).toEqual([])
})

test('the key counts the haplotypes drawn as length only, while nodes draw them', async ({
  page,
}) => {
  const key = page.locator('#legends')
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  await expect(key).toContainText(LENGTH_ONLY)
  await expect(key).toContainText('2 of 4 haplotypes')
  await expect(page.locator('#toast')).toBeHidden()
  await openPage(page, cutOf({ data: { unabridged: true } }))
  await waitForDrawing(page, /5 paths/)
  await expect(key).not.toContainText('length only')
  await openPage(page, cutOf({ layout: { mode: 'walkrows' } }))
  await waitForDrawing(page, /5 paths/)
  await expect(key).not.toContainText(LENGTH_ONLY)
})

test('a load adds its haplotype to the list the link keeps, which reads the others that fit as well, and taking it off the list goes back to as many as fit', async ({
  page,
  consoleErrors,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  const items = await loads(page)
  await expect(items).toHaveText([
    'Load all 2 in full',
    `${LOAD_IAI39}11 bp not read yet`,
    `${LOAD_SAKAI}6 bp not read yet`,
  ])
  await items.filter({ hasText: LOAD_SAKAI }).click()
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1'])
  await waitForDrawing(page, /54 nodes/)
  await expect(page.locator('#toast-text')).toHaveText('Loaded Sakai#1 in full')
  const key = page.locator('#legends')
  await expect(key).toContainText(ALWAYS)
  await expect(key).not.toContainText('length only')
  const chip = key.getByRole('button', { name: 'Sakai#1 ×' })
  await expect(chip).toHaveAttribute(
    'title',
    'Show Sakai#1 as length only again',
  )
  await chip.click()
  await expect.poll(() => unabridged(page)).toBeUndefined()
  await expect(key).not.toContainText(ALWAYS)
  expect(consoleErrors).toEqual([])
})

test('a second load keeps the first read in full, in the order asked', async ({
  page,
}) => {
  await openPage(page, cutOf({ data: { limits: { nodes: 50 } } }))
  await drawAnyway(page)
  await (await loads(page)).filter({ hasText: LOAD_IAI39 }).click()
  await expect.poll(() => unabridged(page)).toEqual(['IAI39#1'])
  await waitForDrawing(page, /56 nodes/)
  await (await loads(page)).filter({ hasText: LOAD_SAKAI }).click()
  await expect.poll(() => unabridged(page)).toEqual(['IAI39#1', 'Sakai#1'])
  await expect(page.locator('#loading')).toBeHidden()
  await expect(
    page.locator('#legends .asked-chips').getByRole('button'),
  ).toHaveText([/^IAI39#1 ×$/, /^Sakai#1/])
  await expect(await loads(page)).not.toContainText(['IAI39#1'])
})

test('Load all asks for every haplotype, and its chip goes back to as many as fit', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  await (await loads(page)).filter({ hasText: 'Load all 2 in full' }).click()
  await expect.poll(() => unabridged(page)).toBe(true)
  await waitForDrawing(page, /54 nodes/)
  const chip = page
    .locator('#legends')
    .getByRole('button', { name: 'every haplotype ×' })
  await chip.click()
  await expect.poll(() => unabridged(page)).toBeUndefined()
  await expect(chip).toHaveCount(0)
})

test('a haplotype asked for that does not fit stays length only under a notice in the key, the others read as they would be without it', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({ data: { unabridged: ['IAI39#1'], limits: { nodes: 45 } } }),
  )
  await drawAnyway(page)
  const key = page.locator('#legends')
  await expect(key).toContainText(TOO_LARGE)
  await expect(key).toContainText('1 of 4 haplotypes')
  await expect(key.getByRole('button')).toHaveText([
    'IAI39#1 (too large here) ×',
  ])
  await expect(key).toContainText(IAI39_MISSED)
  await expect(key).not.toContainText('Zoom in')
  await expect(await loads(page)).toHaveText([
    'IAI39#1 is too large to read hereShow fewer haplotypes to read it.',
  ])
  await page.keyboard.press('Escape')
  const details = await selectHollow(page, 'IAI39#1#chr')
  await expect(details.locator('h2')).toHaveText(
    /^IAI39#1: \d+ bp too large to read in this region$/,
  )
  await expect(details).toContainText('IAI39#1 is too large to read here')
  await expect(details.getByRole('button', { name: /^Load / })).toHaveCount(0)
})

test('a load that does not fit leaves the drawing and its selection as they were, and says why', async ({
  page,
}) => {
  await openPage(page, cutOf({ data: { limits: { nodes: 40 } } }))
  await drawAnyway(page)
  const details = await selectHollow(page, 'IAI39#1#chr')
  await details.getByRole('button', { name: LOAD_IAI39 }).click()
  await expect.poll(() => unabridged(page)).toEqual(['IAI39#1'])
  await expect(page.locator('#toast-text')).toHaveText(
    /^IAI39#1 is too large to read in full here, so it stays length only\. /,
  )
  await expect(page.locator('#stats')).toContainText('55 nodes')
  await expect(details.locator('h2')).toHaveText(
    /^IAI39#1: \d+ bp too large to read in this region$/,
  )
  await expect(page.locator('#legends')).toContainText(
    'IAI39#1 (too large here) ×',
  )
})

test('lifting a length-only haplotype reads it in full for the cut, and the link does not come to name it', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({ data: { unabridged: 'auto', limits: { nodes: 50 } } }),
  )
  await drawAnyway(page)
  await expect(await loads(page)).toHaveCount(3)
  const popup = await haplotypesMenu(page)
  await popup.getByRole('menuitemcheckbox', { name: 'IAI39' }).click()
  await expect
    .poll(() => linkSpec(page).walks?.map(w => w.name))
    .toEqual(['IAI39#1#chr'])
  await waitForDrawing(page, /56 nodes/)
  await expect(await loads(page)).toHaveText([`${LOAD_SAKAI}6 bp not read yet`])
  expect(unabridged(page)).toBe('auto')
  await expect(page.locator('#legends')).not.toContainText(ALWAYS)
})

test("a link's lifted walk is read in full beside the haplotypes it names", async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({
      walks: [{ name: 'IAI39#1#chr' }],
      data: { unabridged: ['Sakai#1#chr'] },
    }),
  )
  await waitForDrawing(page, /5 paths/)
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1#chr'])
  await expect(await loads(page)).toHaveCount(0)
})

test('a hollow node hovers as whose sequence it is, and its details lead with that, why only its length was read and the load', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  const details = await selectHollow(page, 'Sakai#1#chr')
  await expect(details.locator('h2')).toHaveText(
    /^Sakai#1: \d+ bp not read yet$/,
  )
  await expect(details).toContainText(
    'Only the length of this stretch was read, to keep the region quick to open.',
  )
  await expect(details).toContainText(/chr:[\d,]+/)
  await expect(page.locator('#stats')).toContainText('55 nodes')
  await details.getByRole('button', { name: LOAD_SAKAI }).click()
  await expect(page.locator('#loading-text')).toHaveText('Loading Sakai#1…')
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1'])
  await waitForDrawing(page, /54 nodes/)
  await expect(details).toBeHidden()
})

test('a selected walk row offers to load its haplotype in full', async ({
  page,
}) => {
  await openPage(page, cutOf({ layout: { mode: 'walkrows' } }))
  await waitForDrawing(page, /Walk rows/)
  const sakai = page.locator('#overlay-html .row-label', { hasText: 'Sakai' })
  const label = (await sakai.boundingBox())!
  await page.mouse.click(600, label.y + label.height / 2)
  const info = page.locator('#info')
  await expect(info).toContainText('6 bp not read yet')
  await info.getByRole('button', { name: LOAD_SAKAI }).click()
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1'])
})
