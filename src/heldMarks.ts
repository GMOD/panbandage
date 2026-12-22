import { stripMarks } from '@jbrowse/bandage-core'
import { pathOrigin } from '@jbrowse/bandage-core/pathAnchoring'
import { PathVisits } from '@jbrowse/bandage-core/pathVisits'

import type { Graph, GraphNode, WalkRow } from '@jbrowse/bandage-core'

type Mark = ReturnType<typeof stripMarks>[number]
type Visit = NonNullable<ReturnType<PathVisits['get']>>[number]

// The nodes read that each node on screen draws, by its id
export function heldNodes(
  read: Graph | undefined,
  holder: ReadonlyMap<string, string>,
) {
  const held = new Map<string, GraphNode[]>()
  for (const node of read?.nodes ?? []) {
    const id = holder.get(node.id)
    if (id !== undefined) {
      const nodes = held.get(id)
      if (nodes) {
        nodes.push(node)
      } else {
        held.set(id, [node])
      }
    }
  }
  return held
}

// Marks that meet or overlap on a row, as one
function joined(marks: Mark[]) {
  const out: Mark[] = []
  for (const mark of marks.toSorted((a, b) => a.start - b.start)) {
    const last = out.at(-1)
    if (last && mark.start <= last.start + last.bp) {
      last.bp = Math.max(last.bp, mark.start + mark.bp - last.start)
    } else {
      out.push({ ...mark })
    }
  }
  return out
}

// Where each row's walk passes the nodes one node on screen draws. A fold's
// node can hold thousands, so the visits are sorted by walk once, where
// core's stripMarks scans every walk's for each row
export function heldMarks(
  graph: Graph,
  rows: WalkRow[],
  nodes: readonly GraphNode[],
) {
  const byPath = new Map<string, Map<string, Visit[]>>()
  for (const { name } of nodes) {
    for (const visit of graph.pathVisits?.get(name) ?? []) {
      const visits = byPath.get(visit.path) ?? new Map<string, Visit[]>()
      byPath.set(visit.path, visits)
      visits.set(name, [...(visits.get(name) ?? []), visit])
    }
  }
  return rows.flatMap(row => {
    const visits = byPath.get(pathOrigin(row.name).name)
    if (!visits) {
      return []
    }
    const own = { ...graph, pathVisits: PathVisits.from(visits) }
    const marks = nodes
      .filter(node => visits.has(node.name))
      .flatMap(node => stripMarks(own, [row], node))
    return nodes.length > 1 ? joined(marks) : marks
  })
}
