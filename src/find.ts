import { axisScaleOf, clampZoom, layoutExtent } from '@jbrowse/bandage-core'

import { memo } from './derived'
import { notify } from './feedback'
import { esc } from './overlays'
import { findNodes, frameScale, unfoldScale } from './search'
import { facts, pixelRows, selectedNode, state, tube } from './state'
import { ui } from './ui'
import {
  drawnFold,
  fitted,
  grid,
  onDraw,
  scheduleDraw,
  tubeFrame,
  viewBox,
  viewportMoved,
} from './view'

import type { Bounds, Graph, PaneTransform } from '@jbrowse/bandage-core'

const SUGGESTIONS = 20
const SUGGEST_DEBOUNCE_MS = 120

// Where node `id` lands on screen under `t`: its box in the tube map, else
// the bounds of its segments
function screenBox(id: string, t: PaneTransform): Bounds | undefined {
  const drawing = tube()
  if (drawing) {
    const { nodes, nodeMap } = drawing.layout
    const node = nodes[nodeMap.get(id) ?? -1]
    const frame = tubeFrame(t)
    return node && node.order >= 0 && frame
      ? {
          minX: frame.x(node.x),
          maxX: frame.x(node.x + node.pixelWidth),
          minY: frame.y(node.y),
          maxY: frame.y(node.y + node.contentHeight),
        }
      : undefined
  }
  const segments = state.layout?.nodePositions[id]
  if (!segments?.length) {
    return undefined
  }
  const b = layoutExtent({ [id]: segments })
  const { scaleX, scaleY } = axisScaleOf(t.scale, pixelRows())
  return {
    minX: b.minX * scaleX + t.translateX,
    maxX: b.maxX * scaleX + t.translateX,
    minY: b.minY * scaleY + t.translateY,
    maxY: b.maxY * scaleY + t.translateY,
  }
}

// The selected node's details cover the pane's right, or on a narrow screen
// its lower half: --details-width and the 720px breakpoint in style.css
const DETAILS_PX = 300
const NARROW_PX = 720

// The part of the pane the details leave clear, or while side by side one
// facet panel, since every panel draws the transform
function uncovered() {
  const { width, height } = state
  return grid()
    ? viewBox()
    : !selectedNode()
      ? { width, height }
      : width > NARROW_PX
        ? { width: width - Math.min(DETAILS_PX, width - 16) - 16, height }
        : { width, height: height * 0.45 }
}

// The box round every node of `ids` the layout draws, on screen under `t`
function screenBoxes(ids: string[], t: PaneTransform): Bounds | undefined {
  let box: Bounds | undefined
  for (const id of ids) {
    const b = screenBox(id, t)
    if (b) {
      box = box
        ? {
            minX: Math.min(box.minX, b.minX),
            maxX: Math.max(box.maxX, b.maxX),
            minY: Math.min(box.minY, b.minY),
            maxY: Math.max(box.maxY, b.maxY),
          }
        : b
    }
  }
  return box
}

// Centres the nodes `ids` with room around them in the part of the pane the
// details leave clear, as the zoom buttons would, and zoomed in far enough
// that the drawing draws any it folded as too small: the view is the user's
// from then on. False where the layout draws none of them.
export function frameNodes(ids: string[]) {
  const at = (scale: number) =>
    screenBoxes(ids, { scale, translateX: 0, translateY: 0 })
  const unit = at(1)
  if (!unit) {
    return false
  }
  const { width, height } = uncovered()
  const scale = clampZoom(
    Math.max(
      frameScale(
        { w: unit.maxX - unit.minX, h: unit.maxY - unit.minY },
        width,
        height,
        pixelRows(),
        fitted()?.scale,
      ),
      unfoldScale(
        ids,
        drawnFold(),
        state.built?.scale ?? state.scale,
        id => facts().nodeById.get(id)?.length ?? 0,
      ),
    ),
  )
  const box = at(scale)!
  state.owner = 'user'
  state.scale = scale
  state.translateX = width / 2 - (box.minX + box.maxX) / 2
  state.translateY = height / 2 - (box.minY + box.maxY) / 2
  viewportMoved()
  return true
}

// Selects node `id` and frames it, saying so where the layout doesn't draw it
export function selectNode(id: string) {
  state.selectedNode = id
  state.hoveredNode = null
  state.hoveredEdge = null
  if (!frameNodes([id])) {
    notify(
      `${facts().nodeById.get(id)?.name ?? id} isn't drawn in this layout`,
      false,
    )
  }
  scheduleDraw()
}

// Pans a node the details would cover into the part of the pane they leave
// clear, as far as fits, without zooming
export function revealNode(id: string) {
  const box = screenBox(id, state)
  const { width, height } = uncovered()
  if (!box) {
    return
  }
  const dx = Math.min(Math.max(width - 8 - box.maxX, 8 - box.minX), 0)
  const dy = Math.min(Math.max(height - 8 - box.maxY, 8 - box.minY), 0)
  if (dx || dy) {
    state.owner = 'user'
    state.translateX += dx
    state.translateY += dy
    viewportMoved()
  }
}

// The nodes find names: those on screen, then each node read that a
// transform drew as part of one on screen, by its own name and id under the
// id of the node that draws it
const findableOf = memo(
  (
    graph: Graph | undefined,
    read: Graph | undefined,
    holder: ReadonlyMap<string, string>,
  ) => {
    const onScreen = new Set(graph?.nodes.map(n => n.id))
    const named = new Set(graph?.nodes.map(n => n.name))
    return [
      ...(graph?.nodes.map(n => ({ name: n.name, id: n.id, readId: n.id })) ??
        []),
      ...(read?.nodes ?? []).flatMap(n => {
        const id = holder.get(n.id)
        return id !== undefined && onScreen.has(id) && !named.has(n.name)
          ? [{ name: n.name, id, readId: n.id }]
          : []
      }),
    ]
  },
)

export const findable = () => findableOf(state.graph, state.read, state.holder)

function find(query: string) {
  const node = findNodes(findable(), query, 1)[0]
  if (node) {
    selectNode(node.id)
  } else {
    notify(`No node named ${query.trim()}`, false)
  }
}

let suggestTimer: ReturnType<typeof setTimeout> | undefined

function suggest() {
  const matches = findNodes(findable(), ui.find.value, SUGGESTIONS)
  ui.findList.innerHTML = matches
    .map(n => `<option value="${esc(n.name)}"></option>`)
    .join('')
}

export function focusFind() {
  if (!ui.findForm.hidden) {
    ui.find.focus()
    ui.find.select()
  }
}

ui.findForm.addEventListener('submit', e => {
  e.preventDefault()
  clearTimeout(suggestTimer)
  if (ui.find.value.trim() !== '') {
    find(ui.find.value)
  }
})

ui.find.addEventListener('input', e => {
  clearTimeout(suggestTimer)
  if (e.inputType === 'insertReplacementText') {
    find(ui.find.value)
  } else {
    suggestTimer = setTimeout(suggest, SUGGEST_DEBOUNCE_MS)
  }
})

ui.find.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.preventDefault()
    ui.find.value = ''
    ui.findList.replaceChildren()
    ui.find.blur()
  }
})

let shownGraph: Graph | undefined

onDraw(() => {
  ui.findForm.hidden = !state.graph
  if (state.graph !== shownGraph) {
    shownGraph = state.graph
    ui.findList.replaceChildren()
  }
})
