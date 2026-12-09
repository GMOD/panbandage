import {
  LINK_PX,
  NODE_COLOR_PRESETS,
  NODE_WIDTH_PRESETS,
  statedSpec,
  withDefaults,
} from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import {
  THICKNESSES,
  nodeColorPreset,
  nodeStrokePx,
  nodeWidthPreset,
  persisted,
  readStored,
  shownIn,
  withFacet,
  withLayout,
  withNodeColor,
  withNodeStrokePx,
  withNodeWidth,
  withShown,
} from '../../src/settings'

import type { ShownPart } from '../../src/settings'
import type { GraphSpec } from '@jbrowse/bandage-core'

const SHOWN: [ShownPart, boolean, GraphSpec][] = [
  ['bubbles', false, { bubbles: { show: true } }],
  ['deletions', true, { deletions: { show: false } }],
  ['sites.small', false, { sites: { small: { show: true } } }],
  ['paths', false, { paths: { show: true } }],
  ['genes', true, { genes: { show: false } }],
  ['labels.lengths', true, { labels: { lengths: { show: false } } }],
  ['rows', false, { rows: { show: true } }],
  ['ends', true, { ends: { show: false } }],
]

test('the defaults are what the page drew before the spec', () => {
  const full = withDefaults({})
  for (const [part, byDefault] of SHOWN) {
    expect(shownIn(full, part)).toBe(byDefault)
  }
  expect(nodeColorPreset({})).toBe('auto')
  expect(nodeWidthPreset({})).toBe('walks')
  expect(nodeStrokePx({})).toBe(6)
})

test('each switch states only itself, and back off states nothing', () => {
  for (const [part, byDefault, expected] of SHOWN) {
    const flipped = statedSpec(withShown({}, part, !byDefault))
    expect(flipped).toEqual(expected)
    expect(shownIn(withDefaults(flipped), part)).toBe(!byDefault)
    expect(statedSpec(withShown(flipped, part, byDefault))).toEqual({})
  }
})

test('every colour the menu offers reads back as itself', () => {
  for (const { value } of NODE_COLOR_PRESETS) {
    expect(nodeColorPreset(statedSpec(withNodeColor({}, value)))).toBe(value)
  }
  expect(statedSpec(withNodeColor({}, 'auto'))).toEqual({})
  expect(statedSpec(withNodeColor({}, 'depth'))).toEqual({
    nodes: { encoding: { color: { field: 'depth' } } },
  })
})

test('node width and thickness each keep the other', () => {
  for (const { value: width } of NODE_WIDTH_PRESETS) {
    for (const { value: px } of THICKNESSES) {
      for (const s of [
        withNodeStrokePx(withNodeWidth({}, width), px),
        withNodeWidth(withNodeStrokePx({}, px), width),
      ]) {
        expect([nodeWidthPreset(s), nodeStrokePx(s)]).toEqual([width, px])
      }
    }
  }
  expect(statedSpec(withNodeWidth({}, 'uniform'))).toEqual({
    nodes: { encoding: { strokeWidth: { value: 6 } } },
    links: { encoding: { strokeWidth: { value: LINK_PX } } },
  })
  expect(
    statedSpec(withNodeWidth(withNodeWidth({}, 'uniform'), 'walks')),
  ).toEqual({})
})

test('the layout and the facet state what was set', () => {
  const layout = {
    mode: 'ordered',
    engine: 'stress',
    quality: 0,
    spread: 'open',
    spacing: 2,
    separation: 3,
  } as const
  const s = withFacet(withLayout({ layout: { along: 'a' } }, layout), 'sample')
  expect(statedSpec(s)).toEqual({
    layout: { ...layout, along: 'a' },
    facet: { field: 'sample' },
  })
  expect(withFacet(s, '').facet).toBeUndefined()
})

test('a visit keeps the settings, not the graph on screen', () => {
  expect(
    persisted({
      data: { url: 'examples/a.gfa', format: { type: 'gfa' } },
      walks: [{ name: 'GRCh38#0#chr6' }],
      layout: { mode: 'ordered', along: 'GRCh38#0#chr6' },
      rows: { show: true, kept: ['HG00097'] },
      genes: { show: false, data: { hubs: ['https://example.org/hub.json'] } },
    }),
  ).toEqual({
    layout: { mode: 'ordered' },
    rows: { show: true },
    genes: { show: false },
  })
})

test('a saved spec this build cannot read starts over from the defaults', () => {
  expect(readStored({ bubbles: { show: true } })).toEqual({
    bubbles: { show: true },
  })
  expect(readStored({ nodeColour: 'depth', format: 2 })).toEqual({})
  expect(readStored({ layout: { mode: 'auto' } })).toEqual({})
  expect(readStored({ bubbles: { show: 'yes' } })).toEqual({})
  for (const raw of [null, 'force', 3, []]) {
    expect(readStored(raw)).toEqual({})
  }
})
