import { loadGraph, stripMarks, walkRows } from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import { heldMarks, heldNodes } from '../../src/heldMarks'
import {
  followSpec,
  showTransformed,
  spec,
  state,
  stripRows,
  stripRowsWanted,
} from '../../src/state'
import { transformed } from '../../src/transform'
import { FOLDED_WALKS } from '../foldedWalks'

const read = () =>
  loadGraph(FOLDED_WALKS, 'folded', { referencePath: 'GRCh38#0#chr6' })

test('walk rows under a graph folded to threads give each haplotype its row and whole length', () => {
  const was = spec()
  state.read = read()
  state.graph = state.read
  followSpec({
    layout: { mode: 'force' },
    rows: { show: true },
    transform: [{ type: 'fold', threshold: 100 }],
  })
  showTransformed()
  expect(state.graph.threadFold).toBeDefined()
  const rows = [
    ['HG1#1', 13900],
    ['HG2#1', 10000],
    ['HG3#1', 10000],
  ]
  expect(stripRows()?.rows.map(r => [r.label, r.bp])).toEqual(rows)
  expect(stripRowsWanted()?.rows.map(r => [r.label, r.bp])).toEqual(rows)
  state.read = undefined
  state.graph = undefined
  followSpec(was)
})

test('the walk rows layout, which draws no nodes to fold, keeps every haplotype under a spec that folds', () => {
  const was = spec()
  state.read = read()
  state.graph = state.read
  followSpec({
    layout: { mode: 'walkrows' },
    transform: [{ type: 'fold', threshold: 100 }],
  })
  showTransformed()
  expect(walkRows(state.graph)?.rows.map(r => [r.label, r.bp])).toEqual([
    ['HG1#1', 13900],
    ['HG2#1', 10000],
    ['HG3#1', 10000],
  ])
  state.read = undefined
  state.graph = undefined
  followSpec(was)
})

test('a folded node ticks the stretch of each row it stands for, and a node drawn as read the ticks core gives it', () => {
  const graph = read()
  const bars = walkRows(graph)!
  const rows = [bars.reference, ...bars.rows]
  const { holder } = transformed(graph, {
    transform: [{ type: 'fold', threshold: 100 }],
  })
  const drawn = holder.get('r7+')!
  expect(drawn).not.toBe('r7+')
  const nodes = heldNodes(graph, holder).get(drawn)!
  expect(nodes.map(n => n.name)).toEqual(
    expect.arrayContaining(['r5', 'r6', 'r7', 'r8', 'r9']),
  )
  const marks = heldMarks(graph, rows, nodes)
  expect(marks.map(m => m.row)).toEqual(rows.map(r => r.name))
  expect(marks.filter(m => m.row.startsWith('HG3'))).toEqual([
    { row: 'HG3#1#c3', start: 5000, bp: 5000 },
  ])
  const alone = graph.nodes.filter(n => n.name === 'r3')
  expect(heldMarks(graph, rows, alone)).toEqual(
    stripMarks(graph, rows, alone[0]!),
  )
})
