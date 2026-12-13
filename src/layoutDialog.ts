import {
  BUBBLE_SPREADS,
  LAYOUT_ENGINES,
  LAYOUT_QUALITIES,
  modeUsesLayoutEngine,
} from '@jbrowse/bandage-core'

import { depthVaries } from './derived'
import { relayout } from './layout'
import { esc } from './overlays'
import {
  SEPARATIONS,
  SPACINGS,
  THICKNESSES,
  nodeStrokePx,
  nodeWidthPreset,
  withLayout,
  withNodeStrokePx,
  withNodeWidth,
} from './settings'
import { recut } from './sources'
import {
  effectiveEngine,
  effectiveMode,
  layoutOf,
  spec,
  state,
  updateSpec,
} from './state'
import { ui } from './ui'
import { rebuild } from './view'

import type { GraphSpec } from '@jbrowse/bandage-core'

type Effect = 'layout' | 'geometry'

export function applySettings(effect: Effect) {
  if (recut()) {
    return
  }
  if (effect === 'layout') {
    void relayout()
  } else {
    rebuild()
  }
}

// A number in the spec of a few ordered values, as a slider over them, keyed by
// its path
interface Slider {
  path: string
  label: string
  choices: readonly { value: number; label: string }[]
  effect: Effect
  value: () => number
  change: (s: GraphSpec, value: number) => GraphSpec
}

const THICKNESS: Slider = {
  path: 'nodes.encoding.strokeWidth',
  label: 'Node thickness',
  choices: THICKNESSES,
  effect: 'geometry',
  value: () => nodeStrokePx(spec()),
  change: withNodeStrokePx,
}

const FORCE: Slider[] = [
  {
    path: 'layout.quality',
    label: 'Quality',
    choices: LAYOUT_QUALITIES,
    effect: 'layout',
    value: () => layoutOf().quality,
    change: (s, value) =>
      withLayout(s, {
        quality: LAYOUT_QUALITIES.find(q => q.value === value)?.value,
      }),
  },
  {
    path: 'layout.spacing',
    label: 'Spacing',
    choices: SPACINGS,
    effect: 'layout',
    value: () => layoutOf().spacing,
    change: (s, spacing) => withLayout(s, { spacing }),
  },
  {
    path: 'layout.separation',
    label: 'Component separation',
    choices: SEPARATIONS,
    effect: 'layout',
    value: () => layoutOf().separation,
    change: (s, separation) => withLayout(s, { separation }),
  },
]

function sliderHtml(s: Slider) {
  return `<label class="slider">
    <span>${esc(s.label)} <output data-for="${s.path}"></output></span>
    <input type="range" data-key="${s.path}" min="0" max="${s.choices.length - 1}" step="1" />
  </label>`
}

const nodes = ui.layoutDialog.querySelector<HTMLElement>('#node-settings')!
const force = ui.layoutDialog.querySelector<HTMLElement>('#force-settings')!
const hint = ui.layoutDialog.querySelector<HTMLElement>('#force-hint')!

nodes.innerHTML = `${sliderHtml(THICKNESS)}
  <label class="check"><input type="checkbox" id="depth-width" /> Width by walks <small id="depth-note">· every node would draw one width</small></label>`
force.insertAdjacentHTML(
  'beforeend',
  `<label>Engine <select id="layout-engine">${LAYOUT_ENGINES.map(
    e =>
      `<option value="${e.value}" title="${esc(e.description)}">${esc(e.label)}</option>`,
  ).join('')}</select></label>
  ${sliderHtml(FORCE[0]!)}
  <label>Bubble spread <select id="bubble-spread">${BUBBLE_SPREADS.map(
    s =>
      `<option value="${s.value}" title="${esc(s.description)}">${esc(s.label)}</option>`,
  ).join('')}</select></label>
  ${FORCE.slice(1).map(sliderHtml).join('')}`,
)

const depth = nodes.querySelector<HTMLInputElement>('#depth-width')!
const spread = force.querySelector<HTMLSelectElement>('#bubble-spread')!
const engineSelect = force.querySelector<HTMLSelectElement>('#layout-engine')!
const sliders = [THICKNESS, ...FORCE]

const inputOf = (s: Slider) =>
  ui.layoutDialog.querySelector<HTMLInputElement>(
    `input[data-key="${s.path}"]`,
  )!
const outputOf = (s: Slider) =>
  ui.layoutDialog.querySelector(`output[data-for="${s.path}"]`)!

function draw() {
  for (const s of sliders) {
    const i = Math.max(
      0,
      s.choices.findIndex(c => c.value === s.value()),
    )
    inputOf(s).value = String(i)
    outputOf(s).textContent = s.choices[i]!.label
  }
  const layout = layoutOf()
  depth.checked = nodeWidthPreset(spec()) !== 'uniform'
  spread.value = layout.spread
  engineSelect.value = effectiveEngine()
  const graph = state.graph
  const uniform = !!graph && !depthVaries(graph)
  depth.disabled = uniform
  nodes.querySelector<HTMLElement>('#depth-note')!.hidden = !uniform
  const engine = !graph || modeUsesLayoutEngine(effectiveMode(), graph)
  force.hidden = !engine
  hint.hidden = engine
}

// A redraw follows a slider as it moves; a relayout waits for its release
for (const s of sliders) {
  const input = inputOf(s)
  const commit = () => {
    updateSpec(stated =>
      s.change(stated, s.choices[Number(input.value)]!.value),
    )
    applySettings(s.effect)
  }
  input.addEventListener('input', () => {
    outputOf(s).textContent = s.choices[Number(input.value)]!.label
    if (s.effect === 'geometry') {
      commit()
    }
  })
  if (s.effect === 'layout') {
    input.addEventListener('change', commit)
  }
}

depth.addEventListener('change', () => {
  updateSpec(s =>
    withNodeWidth(s, depth.checked ? nodeWidthPreset({}) : 'uniform'),
  )
  applySettings('geometry')
})

spread.addEventListener('change', () => {
  const choice = BUBBLE_SPREADS.find(c => c.value === spread.value)
  if (choice) {
    updateSpec(s => withLayout(s, { spread: choice.value }))
    applySettings('layout')
  }
})

engineSelect.addEventListener('change', () => {
  const choice = LAYOUT_ENGINES.find(c => c.value === engineSelect.value)
  if (choice) {
    if (state.stack.length > 0) {
      state.engineOverride = choice.value
    } else {
      updateSpec(s => withLayout(s, { engine: choice.value }))
    }
    applySettings('layout')
  }
})

ui.layoutReset.addEventListener('click', () => {
  const { mode: _mode, along: _along, ...tuned } = spec().layout ?? {}
  const relaid = Object.keys(tuned).length > 0
  updateSpec(s => ({
    ...s,
    layout: { mode: s.layout?.mode, along: s.layout?.along },
    nodes: {
      ...s.nodes,
      encoding: { ...s.nodes?.encoding, strokeWidth: undefined },
    },
  }))
  draw()
  applySettings(relaid ? 'layout' : 'geometry')
})

export function showLayoutDialog() {
  draw()
  ui.layoutDialog.showModal()
}
