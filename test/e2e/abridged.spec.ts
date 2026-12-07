import {
  ABRIDGED_WALKS,
  CROWDED_WALKS,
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

// IAI39 and Sakai each carry a few bp the file stores apart. With its hollow
// marks the cut draws 55 nodes with both as length only, 56 with IAI39 read
// in full, 55 with Sakai and 54 with both, so under a limit of 55 IAI39 fits
// only beside Sakai
const cutOf = ({ data, ...spec }: GraphSpec = {}) =>
  cut(ABRIDGED_WALKS, 'K12#1#chr:1004500-1004961', {
    layout: { mode: 'force' },
    ...spec,
    data: { unabridged: 'none', ...data },
  })
const LENGTH_ONLY = 'length only: sequence not read yet'
const TOO_LARGE = 'length only: too large to read here'
// a cut whose length-only haplotypes do not share one reason
const MIXED = /length only: sequence not read(?! yet)/
const LOAD_IAI39 = 'Load IAI39#1 in full'
const LOAD_SAKAI = 'Load Sakai#1 in full'
const ALWAYS = 'Always read in full:'
const IAI39_TOO_LARGE =
  'IAI39#1 is too large to read hereShow fewer haplotypes to read it.'
const IAI39_MISSED =
  'IAI39#1 is too large to read in full here, so it stays length only. Show fewer haplotypes to read it.'

const unabridged = (page: Page) => linkSpec(page).data?.unabridged

async function loads(page: Page) {
  return (await haplotypesMenu(page)).getByRole('menuitem', {
    name: / in full|too large/,
  })
}

const chips = (page: Page) =>
  page.locator('#legends .asked-chips').getByRole('button')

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
  await openPage(page, cutOf({ data: { unabridged: 'all' } }))
  await waitForDrawing(page, /5 paths/)
  await expect(key).not.toContainText('length only')
  await openPage(page, cutOf({ layout: { mode: 'walkrows' } }))
  await waitForDrawing(page, /5 paths/)
  await expect(key).not.toContainText(LENGTH_ONLY)
})

test('a load where the link reads none adds its haplotype to a list the link keeps and reads no other, and taking it off the list goes back to none', async ({
  page,
  consoleErrors,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  const items = await loads(page)
  await expect(items).toHaveText([
    'Load all 2 in full',
    `${LOAD_IAI39}11 bp not read yet across the region`,
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
  await items.filter({ hasText: LOAD_SAKAI }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['Sakai#1'] })
  await expect(page.locator('#toast-text')).toHaveText('Loaded Sakai#1 in full')
  const key = page.locator('#legends')
  await expect(key).toContainText(ALWAYS)
  await expect(key).toContainText('1 of 4 haplotypes')
  await expect(await loads(page)).toHaveText([
    `${LOAD_IAI39}11 bp not read yet across the region`,
  ])
  await page.keyboard.press('Escape')
  const chip = key.getByRole('button', { name: 'Sakai#1 ×' })
  await expect(chip).toHaveAttribute(
    'data-tip',
    'Show Sakai#1 as length only again',
  )
  const tipShown = () =>
    chip.evaluate(el => getComputedStyle(el, '::after').visibility)
  expect(await tipShown()).toBe('hidden')
  await chip.hover()
  expect(await tipShown()).toBe('visible')
  await page.mouse.move(0, 0)
  await chip.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  expect(await tipShown()).toBe('visible')
  await chip.click()
  await expect.poll(() => unabridged(page)).toBe('none')
  await expect(key).not.toContainText(ALWAYS)
  await expect(key).toContainText('2 of 4 haplotypes')
  expect(consoleErrors).toEqual([])
})

test('a second load keeps the first read in full, in the order asked, a list read with no others stays one in the link, and its last name off goes back to none', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /55 nodes/)
  await (await loads(page)).filter({ hasText: LOAD_IAI39 }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['IAI39#1'] })
  await waitForDrawing(page, /56 nodes/)
  await expect(await loads(page)).toHaveText([
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
  await (await loads(page)).filter({ hasText: LOAD_SAKAI }).click()
  await expect
    .poll(() => unabridged(page))
    .toEqual({ only: ['IAI39#1', 'Sakai#1'] })
  await waitForDrawing(page, /54 nodes/)
  await expect(chips(page)).toHaveText([/^IAI39#1 ×$/, /^Sakai#1 ×$/])
  await expect(await loads(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await chips(page).filter({ hasText: 'IAI39#1' }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['Sakai#1'] })
  await waitForDrawing(page, /55 nodes/)
  await expect(await loads(page)).toHaveText([
    `${LOAD_IAI39}11 bp not read yet across the region`,
  ])
  await page.keyboard.press('Escape')
  await chips(page).filter({ hasText: 'Sakai#1' }).click()
  await expect.poll(() => unabridged(page)).toBe('none')
  await expect(chips(page)).toHaveCount(0)
})

// A cut over the nodes the link lets the page draw, drawn anyway
async function drawAnyway(page: Page, over: RegExp) {
  await expect(page.locator('#toast-text')).toHaveText(over)
  await page
    .locator('#toast-actions')
    .getByRole('button', { name: 'Draw anyway' })
    .click()
}

test('a cut over the nodes and hollow marks the link lets the page draw is drawn on request, and a load from it reads past them', async ({
  page,
}) => {
  await openPage(page, cutOf({ data: { limits: { nodes: 54 } } }))
  await drawAnyway(page, /has 55 nodes, over the 54 this page draws by default/)
  await waitForDrawing(page, /55 nodes/)
  await (await loads(page)).filter({ hasText: LOAD_IAI39 }).click()
  await waitForDrawing(page, /56 nodes/)
  await expect(chips(page)).toHaveText([/^IAI39#1 ×$/])
})

test('a cut whose length-only haplotypes are over the limit is cut again in full and drawn where that fits, with no Draw anyway', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({ data: { unabridged: 'auto', limits: { nodes: 54 } } }),
  )
  await waitForDrawing(page, /54 nodes/)
  await expect(page.locator('#legends')).not.toContainText('length only')
  await expect(
    page.locator('#toast-actions').getByRole('button', { name: 'Draw anyway' }),
  ).toHaveCount(0)
})

test('a cut drawn past the limit reads what a load from it would, so a haplotype the limit left length only is read and no load says too large', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({
      data: { unabridged: { only: ['IAI39#1'] }, limits: { nodes: 54 } },
    }),
  )
  await drawAnyway(page, /has 56 nodes, over the 54 this page draws by default/)
  await waitForDrawing(page, /56 nodes/)
  const key = page.locator('#legends')
  await expect(chips(page)).toHaveText([/^IAI39#1 ×$/])
  await expect(key).toContainText(LENGTH_ONLY)
  await expect(key).toContainText('1 of 4 haplotypes')
  await expect(key).not.toContainText('too large')
  await expect(await loads(page)).toHaveText([
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
})

test('Load all asks for every haplotype, and its chip goes back to as many as fit', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /5 paths/)
  await (await loads(page)).filter({ hasText: 'Load all 2 in full' }).click()
  await expect.poll(() => unabridged(page)).toBe('all')
  await waitForDrawing(page, /54 nodes/)
  const chip = page
    .locator('#legends')
    .getByRole('button', { name: 'every haplotype ×' })
  await chip.click()
  await expect.poll(() => unabridged(page)).toBeUndefined()
  await expect(chip).toHaveCount(0)
})

test('a haplotype asked for that does not fit stays length only under a notice in the key, with its own advice where its load would be', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({
      data: { unabridged: { only: ['IAI39#1'] }, limits: { nodes: 55 } },
    }),
  )
  await waitForDrawing(page, /55 nodes/)
  const key = page.locator('#legends')
  await expect(key).toContainText(MIXED)
  await expect(key).not.toContainText(TOO_LARGE)
  await expect(key).toContainText('2 of 4 haplotypes')
  await expect(key.getByRole('button')).toHaveText([
    'IAI39#1 (too large here) ×',
  ])
  await expect(key).toContainText(IAI39_MISSED)
  await expect(key).not.toContainText('Zoom in')
  await expect(await loads(page)).toHaveText([
    IAI39_TOO_LARGE,
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
  await page.keyboard.press('Escape')
  const details = await selectHollow(page, 'IAI39#1#chr')
  await expect(details.locator('h2')).toHaveText(
    /^IAI39#1: \d+ bp too large to read in this region$/,
  )
  await expect(details).toContainText('IAI39#1 is too large to read here')
  await expect(details.getByRole('button', { name: /^Load / })).toHaveCount(0)
})

test('a load that does not fit leaves the drawing and its selection as they were, and says why with what would read it', async ({
  page,
}) => {
  await openPage(page, cutOf({ data: { limits: { nodes: 55 } } }))
  await waitForDrawing(page, /55 nodes/)
  await expect(page.locator('#legends')).toContainText(LENGTH_ONLY)
  const details = await selectHollow(page, 'IAI39#1#chr')
  await details.getByRole('button', { name: LOAD_IAI39 }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['IAI39#1'] })
  await expect(page.locator('#toast-text')).toHaveText(IAI39_MISSED)
  await expect(page.locator('#stats')).toContainText('55 nodes')
  await expect(details.locator('h2')).toHaveText(
    /^IAI39#1: \d+ bp too large to read in this region$/,
  )
  await expect(details).toContainText(
    'IAI39#1 is too large to read hereShow fewer haplotypes to read it.',
  )
  await expect(details.getByRole('button', { name: /^Load / })).toHaveCount(0)
  const key = page.locator('#legends')
  await expect(key).toContainText('IAI39#1 (too large here) ×')
  await expect(key).toContainText(IAI39_MISSED)
  await expect(await loads(page)).toHaveText([
    IAI39_TOO_LARGE,
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
})

test('lifting a length-only haplotype reads it in full for the cut and no other with it where the link reads none, and the link does not come to name it', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /55 nodes/)
  await expect(await loads(page)).toHaveCount(3)
  const popup = await haplotypesMenu(page)
  await popup.getByRole('menuitemcheckbox', { name: 'IAI39' }).click()
  await expect
    .poll(() => linkSpec(page).walks?.map(w => w.name))
    .toEqual(['IAI39#1#chr'])
  await waitForDrawing(page, /56 nodes/)
  await expect(await loads(page)).toHaveText([
    `${LOAD_SAKAI}6 bp not read yet across the region`,
  ])
  expect(unabridged(page)).toBe('none')
  const key = page.locator('#legends')
  await expect(key).not.toContainText(ALWAYS)
  await expect(key).toContainText(LENGTH_ONLY)
  await expect(key).toContainText('1 of 4 haplotypes')
})

test('a name in the list that matches no haplotype is marked in it, under one sentence, and comes off like any other', async ({
  page,
}) => {
  await openPage(
    page,
    cutOf({ data: { unabridged: ['Nope', 'Sakai#1', 'Y#2'] } }),
  )
  await waitForDrawing(page, /54 nodes/)
  const key = page.locator('#legends')
  await expect(chips(page)).toHaveText([
    'Nope (no match here) ×',
    'Sakai#1 ×',
    'Y#2 (no match here) ×',
  ])
  await expect(key).toContainText(
    'No haplotype here matches Nope or Y#2. Name a sample, such as IAI39, a haplotype, such as IAI39#1, or a sequence, such as IAI39#1#chr.',
  )
  await chips(page).filter({ hasText: 'Nope' }).click()
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1', 'Y#2'])
  await expect(key).toContainText('No haplotype here matches Y#2.')
  await chips(page).filter({ hasText: 'Y#2' }).click()
  await expect.poll(() => unabridged(page)).toEqual(['Sakai#1'])
  await expect(key).not.toContainText('No haplotype here matches')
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
    'Only the length of this stretch has been read so far.',
  )
  await expect(details).toContainText(/chr:[\d,]+/)
  await expect(page.locator('#stats')).toContainText('55 nodes')
  await details.getByRole('button', { name: LOAD_SAKAI }).click()
  await expect(page.locator('#loading-text')).toHaveText('Loading Sakai#1…')
  await expect.poll(() => unabridged(page)).toEqual({ only: ['Sakai#1'] })
  await expect(page.locator('#toast-text')).toHaveText('Loaded Sakai#1 in full')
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
  await expect(info).toContainText('6 bp not read yet across the region')
  await info.getByRole('button', { name: LOAD_SAKAI }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['Sakai#1'] })
})

interface Picture {
  loading: boolean
  stats: string
  key: string
  details: string
  disabled: boolean
}

declare global {
  interface Window {
    pictures?: Picture[]
  }
}

// Every state of the stats bar, the key and the details from now on, each
// with whether the page said it was loading
async function pictureStates(page: Page) {
  await page.evaluate(() => {
    const pictures: Picture[] = []
    window.pictures = pictures
    const note = () => {
      const details = document.getElementById('details')!
      const load = details.querySelector<HTMLButtonElement>('.load')
      pictures.push({
        loading: !document.getElementById('loading')!.hidden,
        stats: document.getElementById('stats')!.textContent,
        key: document.getElementById('legends')!.textContent,
        details: details.hidden ? '' : (load?.textContent ?? 'open'),
        disabled: load?.disabled ?? false,
      })
    }
    for (const id of ['stats', 'legends', 'details', 'loading']) {
      new MutationObserver(note).observe(document.getElementById(id)!, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
      })
    }
  })
  return () => page.evaluate(() => window.pictures ?? [])
}

test('through a load the old picture stays whole until the new drawing lands: stats, key and details change together, and the Load says Loading and cannot be clicked', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /55 nodes/)
  const details = await selectHollow(page, 'Sakai#1#chr')
  const states = await pictureStates(page)
  await details.getByRole('button', { name: LOAD_SAKAI }).click()
  await expect(page.locator('#toast-text')).toHaveText('Loaded Sakai#1 in full')
  const seen = await states()
  const during = seen.filter(state => state.loading)
  // the frame after the click draws the button as loading
  const said = during.findIndex(state => state.details === 'Loading Sakai#1…')
  expect(said).toBeGreaterThanOrEqual(0)
  for (const state of during) {
    expect(state.stats).toContain('55 nodes')
    expect(state.key).toContain('2 of 4 haplotypes')
  }
  for (const state of during.slice(said)) {
    expect(state.details).toBe('Loading Sakai#1…')
    expect(state.disabled).toBe(true)
  }
  expect(seen.some(state => state.details === 'Loaded Sakai#1 in full')).toBe(
    false,
  )
  await expect(details).toBeHidden()
  await expect(page.locator('#legends')).toContainText('1 of 4 haplotypes')
})

test('a node selected through a load of another haplotype stays selected, its details as the new drawing has it', async ({
  page,
}) => {
  await openPage(page, cutOf())
  await waitForDrawing(page, /55 nodes/)
  const details = await selectHollow(page, 'IAI39#1#chr')
  const title = await details.locator('h2').textContent()
  await (await loads(page)).filter({ hasText: LOAD_SAKAI }).click()
  await expect(page.locator('#toast-text')).toHaveText('Loaded Sakai#1 in full')
  await expect(details).toBeVisible()
  await expect(details.locator('h2')).toHaveText(title!)
  await expect(details.getByRole('button', { name: LOAD_IAI39 })).toBeEnabled()
})

// A#1 has 30 nodes of its own and B#1 has 40: under a limit of 50 either fits
// and both do not
const crowdedCut = (asked: NonNullable<GraphSpec['data']>['unabridged']) =>
  cut(CROWDED_WALKS, 'chr1:0-6000', {
    layout: { mode: 'force' },
    data: { unabridged: asked, limits: { nodes: 50 } },
  })
const CROWDED_KEY = 'length only: not read, to make room for the others'

test('a haplotype left length only to make room for the others offers its load, which takes the place of every haplotype and reads it; one left out for a haplotype the list names loads before it, and then that one says it has no room', async ({
  page,
}) => {
  await openPage(page, crowdedCut('all'))
  await waitForDrawing(page, /37 nodes/)
  const key = page.locator('#legends')
  await expect(key).toContainText(CROWDED_KEY)
  await expect(key).toContainText('1 of 3 haplotypes')
  await expect(key).not.toContainText('too large')
  await expect(await loads(page)).toHaveText([
    'Load B#1 in full400 bp not read across the region, to make room for the others',
  ])
  await page.keyboard.press('Escape')
  const details = await selectHollow(page, 'B#1#chr1')
  await expect(details.locator('h2')).toHaveText(
    'B#1: 400 bp not read, to make room for the others',
  )
  await expect(details).toContainText(
    'Only the length of this stretch was read, to make room for the haplotypes read in full. Read alone, this haplotype may fit here.',
  )
  await details.getByRole('button', { name: 'Load B#1 in full' }).click()
  await expect.poll(() => unabridged(page)).toEqual(['B#1'])
  await waitForDrawing(page, /47 nodes/)
  await expect(page.locator('#toast-text')).toHaveText(/^Loaded B#1 in full/)
  await expect(chips(page)).toHaveText(['B#1 ×'])
  await (await loads(page)).filter({ hasText: 'Load A#1 in full' }).click()
  await expect.poll(() => unabridged(page)).toEqual(['A#1', 'B#1'])
  await waitForDrawing(page, /37 nodes/)
  await expect(chips(page)).toHaveText([
    'A#1 ×',
    'B#1 (no room beside the others) ×',
  ])
  await expect(await loads(page)).toHaveText([
    'B#1 was not read here, to make room for the othersRead fewer haplotypes in full to read it.',
  ])
  await page.keyboard.press('Escape')
  const blocked = await selectHollow(page, 'B#1#chr1')
  await expect(blocked).toContainText(
    'B#1 was not read here, to make room for the others',
  )
  await expect(blocked.getByRole('button', { name: /^Load / })).toHaveCount(0)
})

test('a haplotype left out for room under a list read with no others loads before the names that fill the room', async ({
  page,
}) => {
  await openPage(page, crowdedCut({ only: ['A#1'] }))
  await waitForDrawing(page, /37 nodes/)
  await (await loads(page)).filter({ hasText: 'Load B#1 in full' }).click()
  await expect.poll(() => unabridged(page)).toEqual({ only: ['B#1', 'A#1'] })
  await waitForDrawing(page, /47 nodes/)
  await expect(chips(page)).toHaveText([
    'B#1 ×',
    'A#1 (no room beside the others) ×',
  ])
})
