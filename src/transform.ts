import { specTubeMapFold, transformedGraph } from '@jbrowse/bandage-core'

import type { Graph, GraphSpec, TransformStep } from '@jbrowse/bandage-core'

// What a tube map's fold hides: how many variants, and the bp it hid them
// under, which an `auto` threshold took from the pane's width
export interface HiddenVariants {
  variants: number
  underBp: number
}

// A variant several walks carry counts once
function hiddenBy(
  fold: NonNullable<ReturnType<typeof specTubeMapFold>>,
): HiddenVariants | undefined {
  const variants = new Set(
    [...fold.deviations.values()].flatMap(carried =>
      carried.map(
        d => `${d.start}-${d.end}:${d.bp}${d.inverted ? ' inverted' : ''}`,
      ),
    ),
  ).size
  return variants > 0 ? { variants, underBp: fold.threshold } : undefined
}

const STEP_ORDER: readonly TransformStep['type'][] = [
  'fold',
  'merge',
  'unstrand',
]

// For each node of `before`, the node of `after` that draws it: itself, the
// chain a merge made it part of, or the fold's node that holds its name
function holders(before: Graph, after: Graph) {
  const idOfName = new Map(before.nodes.map(n => [n.name, n.id]))
  const kept = new Set(after.nodes.map(n => n.id))
  const held = new Map(
    after.nodes.flatMap(n =>
      (n.members ?? []).flatMap(name => {
        const id = idOfName.get(name)
        return id === undefined ? [] : [[id, n.id] as const]
      }),
    ),
  )
  return new Map(
    before.nodes.flatMap(n => {
      const to = kept.has(n.id) ? n.id : held.get(n.id)
      return to === undefined ? [] : [[n.id, to] as const]
    }),
  )
}

// The graph a spec's transform draws, by core's transformedGraph a step at a
// time, with the node on it that draws each node read, by id, and what a tube
// map's fold hid
export function transformed(read: Graph, spec: GraphSpec) {
  return (spec.transform ?? []).reduce<{
    graph: Graph
    holder: Map<string, string>
    hidden?: HiddenVariants
  }>(
    ({ graph, holder, hidden }, step) => {
      const stepSpec = { ...spec, transform: [step] }
      const fold = specTubeMapFold(graph, stepSpec)
      const next = fold?.graph ?? transformedGraph(graph, stepSpec)
      const held = holders(graph, next)
      return {
        graph: next,
        hidden: fold ? hiddenBy(fold) : hidden,
        holder: new Map(
          [...holder].flatMap(([id, at]) => {
            const to = held.get(at)
            return to === undefined ? [] : [[id, to] as const]
          }),
        ),
      }
    },
    {
      graph: read,
      holder: new Map(read.nodes.map(n => [n.id, n.id])),
    },
  )
}

// The spec with its `type` step `step`, or none where `step` is undefined,
// placed in the order fold, merge, unstrand among the steps it states
export function withStep(
  s: GraphSpec,
  type: TransformStep['type'],
  step: TransformStep | undefined,
): GraphSpec {
  const rest = (s.transform ?? []).filter(t => t.type !== type)
  const later = rest.findIndex(
    t => STEP_ORDER.indexOf(t.type) > STEP_ORDER.indexOf(type),
  )
  const steps = step
    ? rest.toSpliced(later < 0 ? rest.length : later, 0, step)
    : rest
  return { ...s, transform: steps.length ? steps : undefined }
}

export const stepOf = <T extends TransformStep['type']>(
  s: GraphSpec,
  type: T,
) =>
  s.transform?.find(
    (t): t is Extract<TransformStep, { type: T }> => t.type === type,
  )
