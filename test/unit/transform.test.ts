import { readFileSync } from 'node:fs'

import { loadGraph, transformedGraph } from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import { stepOf, transformed, withStep } from '../../src/transform'

const ecoli = () =>
  loadGraph(
    readFileSync(
      new URL('../../examples/ecoli_pggb_subgraph.gfa', import.meta.url),
      'utf8',
    ),
    'ecoli',
  )

test('a step switched on takes its place in the order fold, merge, unstrand, and off leaves the rest as stated', () => {
  const unstranded = withStep({}, 'unstrand', { type: 'unstrand' })
  const both = withStep(unstranded, 'merge', { type: 'merge' })
  expect(both.transform).toEqual([{ type: 'merge' }, { type: 'unstrand' }])
  const folded = withStep(both, 'fold', { type: 'fold', threshold: 10 })
  expect(folded.transform?.map(t => t.type)).toEqual([
    'fold',
    'merge',
    'unstrand',
  ])
  expect(stepOf(folded, 'fold')?.threshold).toBe(10)
  expect(withStep(both, 'merge', undefined).transform).toEqual([
    { type: 'unstrand' },
  ])
  expect(withStep(unstranded, 'unstrand', undefined).transform).toBeUndefined()
})

test("the graph transformed is core's, and each node read is drawn by itself or the chain merged from it", () => {
  const read = ecoli()
  const spec = {
    transform: [{ type: 'merge' as const }, { type: 'unstrand' as const }],
  }
  const { graph, holder } = transformed(read, spec)
  const core = transformedGraph(read, spec)
  expect(graph.nodes).toEqual(core.nodes)
  expect(graph.edges).toEqual(core.edges)
  const drawn = new Set(graph.nodes.map(n => n.id))
  expect(read.nodes.every(n => drawn.has(holder.get(n.id) ?? ''))).toBe(true)
  expect(read.nodes.filter(n => holder.get(n.id) !== n.id)).toHaveLength(
    read.nodes.length - graph.nodes.length,
  )
})

test('a spec with no transform draws the graph read, each node by itself', () => {
  const read = ecoli()
  const { graph, holder } = transformed(read, {})
  expect(graph).toBe(read)
  expect(read.nodes.every(n => holder.get(n.id) === n.id)).toBe(true)
})

// one SNP both other walks carry
const SHARED_SNP = [
  'S\t1\tACGTACGTAC',
  'S\t2\tA',
  'S\t3\tG',
  'S\t4\tACGTACGTAC',
  ...['1\t+\t2', '1\t+\t3', '2\t+\t4', '3\t+\t4'].map(l => `L\t${l}\t+\t0M`),
  'W\tref\t0\tchr\t0\t21\t>1>2>4',
  'W\ta\t1\tchr\t0\t21\t>1>3>4',
  'W\tb\t1\tchr\t0\t21\t>1>3>4',
].join('\n')

test("a tube map's fold says how many variants it hid, each once however many walks carry it, and under what size", () => {
  const read = loadGraph(SHARED_SNP, 'snp', { referencePath: 'ref#0#chr' })
  const tubes = {
    layout: { mode: 'tubemap' as const },
    transform: [
      { type: 'fold' as const, threshold: 3 },
      { type: 'merge' as const },
    ],
  }
  expect(transformed(read, tubes).hidden).toEqual({ variants: 1, underBp: 3 })
  expect(
    transformed(read, { ...tubes, transform: [{ type: 'merge' }] }).hidden,
  ).toBeUndefined()
  expect(
    transformed(read, { ...tubes, layout: { mode: 'anchored' } }).hidden,
  ).toBeUndefined()
})

test('blocks read in swapped order are marked where the spec has no step', () => {
  const swapped = loadGraph(
    [
      ...['a', 'b', 'c', 'd'].map(n => `S\t${n}\t*\tLN:i:3000`),
      ...['a b', 'b c', 'c d', 'a c', 'c b', 'b d'].map(
        l => `L\t${l.replace(' ', '\t+\t')}\t+\t0M`,
      ),
      'W\tREF\t0\tchr1\t0\t12000\t>a>b>c>d',
      'W\tH1\t1\tchr1\t0\t12000\t>a>c>b>d',
    ].join('\n'),
    'swap',
  )
  const { graph, holder } = transformed(swapped, {})
  expect(
    graph.edges.filter(e => e.swapped).map(e => `${e.from} ${e.to}`),
  ).toEqual(['a+ c+', 'b+ d+'])
  expect([...holder.keys()]).toEqual(swapped.nodes.map(n => n.id))
})
