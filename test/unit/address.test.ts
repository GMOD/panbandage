import { expect, test } from '@playwright/test'

import { formatView, parseView, readAddress } from '../../src/address'

const hashOf = (entries: Record<string, string>) =>
  `#${new URLSearchParams(entries)}`

test('an address reads its spec whole, with the view and node beside it', () => {
  const spec = {
    data: { url: 'examples/hprc_kiv2.gfa', format: { type: 'gfa' as const } },
    layout: { mode: 'ordered' as const },
    nodes: { encoding: { color: { field: 'depth' as const } } },
  }
  expect(
    readAddress(
      hashOf({ spec: JSON.stringify(spec), view: '1,2,3', node: 's12' }),
    ),
  ).toEqual({
    spec,
    view: { x: 1, y: 2, scale: 3 },
    node: 's12',
    problems: [],
  })
})

test('an address without a spec asks nothing', () => {
  expect(readAddress('')).toEqual({
    spec: undefined,
    view: undefined,
    node: undefined,
    problems: [],
  })
})

test('a spec core refuses is not read, and each problem is named', () => {
  const bad = readAddress(
    hashOf({ spec: JSON.stringify({ colorScheme: 'depth' }) }),
  )
  expect(bad.spec).toBeUndefined()
  expect(bad.problems.join(' ')).toContain('colorScheme')
  expect(readAddress(hashOf({ spec: '{nope' })).problems).toEqual([
    'spec: not JSON',
  ])
})

test('a link stating the retired layout mode auto is refused, naming anchored', () => {
  const old = readAddress(
    hashOf({ spec: JSON.stringify({ layout: { mode: 'auto' } }) }),
  )
  expect(old.spec).toBeUndefined()
  expect(old.problems.join(' ')).toContain('anchored')
})

test('a spec region that ends at or before it starts is named a problem', () => {
  const spec = { data: { url: 'a.walks.gz', region: 'chr6:200-100' } }
  expect(readAddress(hashOf({ spec: JSON.stringify(spec) })).problems).toEqual([
    'data.region: takes a region like chr6:160,614,797-160,647,758, ending past its start, not "chr6:200-100"',
  ])
})

test('a view goes into a link short and comes back as it went', () => {
  const view = { x: 1234.56789, y: -0.000123456789, scale: 2.5 }
  expect(formatView(view)).toBe('1234.57,-0.000123457,2.5')
  expect(parseView(formatView(view))).toEqual({
    x: 1234.57,
    y: -0.000123457,
    scale: 2.5,
  })
})

test('a view that is not three finite numbers with a positive zoom is ignored', () => {
  expect(parseView(null)).toBeUndefined()
  expect(parseView('')).toBeUndefined()
  expect(parseView('1,2')).toBeUndefined()
  expect(parseView('1,2,0')).toBeUndefined()
  expect(parseView('1,2,-3')).toBeUndefined()
  expect(parseView('a,2,3')).toBeUndefined()
  expect(parseView('1,2,3')).toEqual({ x: 1, y: 2, scale: 3 })
})
