import {
  BOX_MODES,
  FACET_FIELDS,
  LAYOUT_MODES,
  LENGTH_ONLY_HEADER_TEXT,
  NODE_COLOR_PRESETS,
  loadAllInFullText,
  pathColorsLegible,
  presetOf,
} from '@jbrowse/bandage-core'

import { linkable } from './address'
import { layoutName } from './describe'
import { showAbout, showGuide, showOpenDialog } from './dialogs'
import { exportBlocked, exportSvg } from './figure'
import { WALK_LINKS, isWalksUrl, walkLinksOf } from './gbz'
import {
  closeGenes,
  genesFile,
  loadGenes,
  noGenesReason,
  openGenes,
} from './genes'
import { showHighlightDialog } from './highlightDialog'
import { loadOffers, readsEvery } from './hollow'
import { jbrowseItems } from './jbrowseItems'
import { rerunLayout } from './layout'
import { applySettings, showLayoutDialog } from './layoutDialog'
import { copyLink } from './linkView'
import { backboneOf, binding, referenceAssembly } from './reference'
import { choiceLabel, showReferenceDialog } from './referenceDialog'
import {
  nodeColorPreset,
  withLayout,
  withNodeColor,
  withShown,
} from './settings'
import {
  cutsAgain,
  examples,
  loadAllInFull,
  loadInFull,
  openExample,
  recut,
  reparse,
  setWalkLinks,
} from './sources'
import {
  abridged,
  drawnMode,
  effectiveEngine,
  facetOf,
  facts,
  resolvedDefaults,
  shown,
  spec,
  state,
  tube,
  updateSpec,
} from './state'
import { stepOf, withStep } from './transform'
import { rebuild, scheduleDraw } from './view'
import { liftWalks, setFacet, toggleWalk } from './walks'

import type { MenuItem } from './menus'
import type { ShownPart } from './settings'
import type { Example } from './sources'
import type {
  FoldStep,
  GraphSpec,
  Graph,
  LayoutEngineKind,
  LayoutModeValue,
  TransformStep,
} from '@jbrowse/bandage-core'

function toggle(
  label: string,
  part: ShownPart,
  disabled?: string,
  applied = () => {
    applySettings('geometry')
  },
): MenuItem {
  return {
    label,
    checked: shown(part),
    disabled: disabled !== undefined,
    detail: disabled,
    onClick: () => {
      const show = !shown(part)
      updateSpec(s => withShown(s, part, show))
      applied()
    },
  }
}

const ENGINE_NAMES: readonly (readonly [LayoutEngineKind, string])[] = [
  ['fmmm', 'FMMM'],
  ['stress', 'stress'],
]

function chooseLayout(mode: LayoutModeValue, engine?: LayoutEngineKind) {
  if (state.stack.length > 0) {
    state.modeOverride = mode
    state.engineOverride = engine ?? state.engineOverride
  } else {
    updateSpec(s => withLayout(s, { mode, ...(engine ? { engine } : {}) }))
    state.modeOverride = undefined
  }
  loadGenes()
  applySettings('layout')
}

function setStep(type: TransformStep['type'], step: TransformStep | undefined) {
  updateSpec(s => withStep(s, type, step))
  applySettings('layout')
}

const FOLDS: readonly { threshold: FoldStep['threshold']; label: string }[] = [
  { threshold: 'auto', label: 'Auto, by the drawing’s width' },
  { threshold: 3, label: 'Under 3 bp' },
  { threshold: 10, label: 'Under 10 bp' },
  { threshold: 50, label: 'Under 50 bp, leaving structural variants' },
  { threshold: 1000, label: 'Under 1 kb' },
]

// The fold thresholds the drawn layout takes: a tube map has no zoom to set
// `auto` from
function foldItems(): MenuItem[] {
  const mode = drawnMode().value
  const boxes = BOX_MODES.includes(mode)
  const fold = stepOf(spec(), 'fold')
  return [
    {
      label: 'None',
      radio: true,
      checked: !fold,
      onClick: () => {
        setStep('fold', undefined)
      },
    },
    ...FOLDS.filter(f => !boxes || f.threshold !== 'auto').map(
      (f): MenuItem => ({
        label: f.label,
        radio: true,
        checked: fold?.threshold === f.threshold,
        onClick: () => {
          setStep('fold', { ...fold, type: 'fold', threshold: f.threshold })
        },
      }),
    ),
  ]
}

function stepToggle(label: string, type: 'merge' | 'unstrand'): MenuItem {
  const on = !!stepOf(spec(), type)
  return {
    label,
    checked: on,
    onClick: () => {
      setStep(type, on ? undefined : { type })
    },
  }
}

// The transform's steps, run on the graph read before it is laid out, while
// the graph read is on screen and not a bubble popped out of it. A layout of
// rows draws no nodes to fold, and a graph with reads aligned is not folded.
function transformItems(): MenuItem[] {
  const mode = drawnMode()
  const folds =
    !state.read?.reads && (mode.drawsNodes || BOX_MODES.includes(mode.value))
  return state.read && state.stack.length === 0
    ? [
        { divider: true },
        ...(folds ? [{ label: 'Fold variants', submenu: foldItems }] : []),
        stepToggle('Merge unbranched chains', 'merge'),
        stepToggle('Unstrand', 'unstrand'),
      ]
    : []
}

// The spec's tubes with the arrows on, the default, stated as nothing
function withTubeArrows(s: GraphSpec, on: boolean): GraphSpec {
  const { arrows: _replaced, ...tubes } = s.tubes ?? {}
  const { tubes: _tubes, ...rest } = s
  const next = on ? tubes : { ...tubes, arrows: { show: false } }
  return Object.keys(next).length > 0 ? { ...rest, tubes: next } : rest
}

// A tube map's heads where a walk runs a node backwards
function arrowItems(): MenuItem[] {
  const on = spec().tubes?.arrows?.show !== false
  return BOX_MODES.includes(drawnMode().value)
    ? [
        {
          label: 'Arrows where a walk runs backwards',
          checked: on,
          onClick: () => {
            updateSpec(s => withTubeArrows(s, !on))
            applySettings('layout')
          },
        },
      ]
    : []
}

// The layouts the graph can take; force-directed comes once per engine
export function layoutItems(): MenuItem[] {
  const graph = state.graph
  const modes = LAYOUT_MODES.filter(
    m => !graph || facts().drawable.has(m.value),
  )
  const drawn = drawnMode().value
  return [
    ...modes.flatMap((m): MenuItem[] =>
      m.value === 'force'
        ? ENGINE_NAMES.map(([engine, name]) => ({
            label: `${layoutName(m.label)} (${name})`,
            radio: true,
            checked: drawn === m.value && effectiveEngine() === engine,
            onClick: () => {
              chooseLayout(m.value, engine)
            },
          }))
        : [
            {
              label: layoutName(m.label),
              radio: true,
              checked: drawn === m.value,
              onClick: () => {
                chooseLayout(m.value)
              },
            },
          ],
    ),
    ...transformItems(),
    ...arrowItems(),
    { divider: true },
    { label: 'Rerun layout', onClick: rerunLayout, disabled: !graph },
    { label: 'Layout settings…', onClick: showLayoutDialog },
  ]
}

const NEEDS_REFERENCE = new Set(['position', 'rank'])

// A preset's name with what it means for this graph: Auto says what the graph
// resolves it to, the reference ramp names the assembly it runs along, and a
// colour no preset states, as a link may, is custom
function presetLabel(value: string): string {
  const assembly = referenceAssembly()
  return value === 'position'
    ? assembly
      ? `${assembly} position`
      : 'Reference position'
    : value === 'auto'
      ? `Auto (${presetLabel(
          presetOf(
            NODE_COLOR_PRESETS,
            resolvedDefaults().nodes?.encoding?.color,
          )?.value ?? '',
        )})`
      : (NODE_COLOR_PRESETS.find(p => p.value === value)?.label ?? 'Custom')
}

// Colours that need reference coordinates are left out for a graph without
function colourItems(): MenuItem[] {
  const referenced = !state.graph || !!state.graph.anchoredBy
  return NODE_COLOR_PRESETS.filter(
    p => referenced || !NEEDS_REFERENCE.has(p.value),
  ).map(p => ({
    label: presetLabel(p.value),
    radio: true,
    checked: p.value === nodeColorPreset(spec()),
    onClick: () => {
      updateSpec(s => withNodeColor(s, p.value))
      applySettings('geometry')
    },
  }))
}

const GENELESS_MODES = new Set(['tubemap', 'tubemapref'])

// What to draw. A row the graph can't use is left out; one the layout rules
// out stays, disabled, since another layout brings it back.
export function viewItems(): MenuItem[] {
  const mode = drawnMode()
  return [
    {
      label: `Colour: ${presetLabel(nodeColorPreset(spec()))}`,
      submenu: colourItems,
    },
    { divider: true },
    toggle('Bubbles', 'bubbles'),
    toggle('Deletion edges', 'deletions', undefined, () => {
      applySettings(state.layoutMode === 'force' ? 'layout' : 'geometry')
    }),
    toggle(
      'Small sites',
      'sites.small',
      mode.drawsNodes ? undefined : `Not drawn in the ${mode.label} layout`,
    ),
    ...(backboneOf(state.graph)
      ? [
          toggle(
            'Genes',
            'genes',
            GENELESS_MODES.has(mode.value)
              ? `Not drawn in the ${mode.label} layout`
              : noGenesReason(),
            () => {
              loadGenes()
              scheduleDraw()
            },
          ),
        ]
      : []),
    toggle(
      'Line end tips',
      'ends',
      mode.drawsNodes ? undefined : `Not drawn in the ${mode.label} layout`,
    ),
    toggle(
      'Node lengths',
      'labels.lengths',
      mode.drawsNodes ? undefined : `Not drawn in the ${mode.label} layout`,
      scheduleDraw,
    ),
  ]
}

// The reference's assembly and what it opens, for a graph with one
function referenceFileItems(): MenuItem[] {
  if (!backboneOf(state.graph)) {
    return []
  }
  const bound = binding()
  const file = genesFile()
  return [
    { divider: true },
    {
      label:
        bound.status === 'bound'
          ? `Reference genome: ${choiceLabel(bound)}…`
          : bound.status === 'pending'
            ? 'Finding the reference genome…'
            : 'Choose reference genome…',
      disabled: bound.status === 'pending',
      onClick: showReferenceDialog,
    },
    { label: 'Open genes…', onClick: openGenes },
    ...(file ? [{ label: `Close ${file}`, onClick: closeGenes }] : []),
    ...jbrowseItems(),
  ]
}

export function fileItems(): MenuItem[] {
  return [
    { label: 'Open…', onClick: showOpenDialog },
    { divider: true },
    {
      label: 'Export SVG',
      disabled: !!exportBlocked(),
      detail: exportBlocked(),
      onClick: exportSvg,
    },
    {
      label: 'Copy link',
      disabled: !linkable(),
      detail: linkable()
        ? undefined
        : 'Open the graph from a url or database to link to it',
      onClick: () => {
        void copyLink()
      },
    },
    ...referenceFileItems(),
  ]
}

// Each walk once, by name, however many fragments of it the graph holds
function fragmentsOf(graph: Graph | undefined) {
  const fragments = new Map<string, number>()
  for (const a of graph?.anchoredBy === 'paths'
    ? (graph.anchorPaths ?? [])
    : []) {
    fragments.set(a.name, (fragments.get(a.name) ?? 0) + 1)
  }
  return fragments
}

export const haplotypesShown = () => facts().walkChoices.length > 0

// Highlighting walks, how highlighted walks are drawn, and what else draws
// them. A tube map draws every walk as a tube, so it highlights none.
function highlightItems(): MenuItem[] {
  const walks = facts().walkLabels
  const lifted = state.walkLayers.map(l => l.walk)
  return [
    ...(walks.size > 10 ? [{ search: 'Filter haplotypes' } as MenuItem] : []),
    { header: 'Highlight' },
    ...[...walks].map(([name, label]): MenuItem => ({
      label,
      checked: lifted.includes(name),
      onClick: () => {
        toggleWalk(name)
      },
    })),
    {
      label: 'Clear highlights',
      disabled: lifted.length === 0,
      onClick: () => {
        liftWalks([])
      },
    },
    ...(lifted.length > 1
      ? [
          { divider: true } as const,
          ...FACET_FIELDS.map((f): MenuItem => ({
            label: f.label,
            radio: true,
            checked: facetOf().field === f.value,
            onClick: () => {
              setFacet(f.value)
            },
          })),
        ]
      : []),
    ...(lifted.length > 0
      ? [{ label: 'Colour highlighted…', onClick: showHighlightDialog }]
      : []),
  ]
}

export function haplotypeItems(): MenuItem[] {
  const graph = state.graph
  const paths = graph?.paths?.length ?? 0
  const mode = drawnMode()
  const fragments = fragmentsOf(graph)
  const cut = state.source?.gbz
  const others = [
    ...(!tube() && pathColorsLegible(paths)
      ? [toggle('Colour every haplotype', 'paths')]
      : []),
    ...(paths > 1
      ? [
          toggle(
            'Bars under the graph',
            'rows',
            mode.drawsNodes
              ? undefined
              : `Not drawn under the ${mode.label} layout`,
            () => {
              if (!recut()) {
                loadGenes()
                rebuild()
              }
            },
          ),
        ]
      : []),
    ...(fragments.size > 1
      ? [
          {
            label: graph?.referencePath
              ? `Reference haplotype: ${graph.referencePath}`
              : 'Reference haplotype',
            submenu: () =>
              [...fragments].map(([name, n]): MenuItem => ({
                label: n > 1 ? `${name}, ${n} fragments` : name,
                radio: true,
                checked: graph?.referencePath === name,
                onClick: () => {
                  reparse(name)
                },
              })),
          },
        ]
      : []),
  ]
  const links =
    cut && isWalksUrl(cut.db) && state.stack.length === 0
      ? [
          {
            label: 'Links drawn',
            submenu: () =>
              WALK_LINKS.map(({ value, label }): MenuItem => ({
                label,
                radio: true,
                checked: walkLinksOf(cut) === value,
                onClick: () => {
                  setWalkLinks(value)
                },
              })),
          },
        ]
      : []
  return [tube() ? [] : highlightItems(), lengthOnlyItems(), others, links]
    .filter(group => group.length > 0)
    .flatMap((group, i) => (i ? [{ divider: true } as const, ...group] : group))
}

// A row per haplotype the cut drew as length only, which loads it in full
// or says why that cannot work here, under one that loads them all
function lengthOnlyItems(): MenuItem[] {
  const cut = abridged()
  const offers = cut && cutsAgain() ? loadOffers(cut) : []
  const loadable = offers.filter(offer => !offer.blocked).length
  return offers.length === 0
    ? []
    : [
        { header: LENGTH_ONLY_HEADER_TEXT },
        ...(loadable > 1 && !readsEvery(state.source?.gbz?.unabridged)
          ? [
              {
                label: loadAllInFullText(loadable),
                onClick: loadAllInFull,
              },
            ]
          : []),
        ...offers.map((offer): MenuItem => ({
          label: offer.text,
          detail: offer.detail,
          disabled: offer.blocked,
          onClick: () => {
            loadInFull(offer.haplotype)
          },
        })),
      ]
}

export function helpItems(): MenuItem[] {
  return [
    { label: 'User guide', onClick: showGuide },
    { label: 'About', onClick: showAbout },
  ]
}

function exampleItem(x: Example): MenuItem {
  return {
    label: x.name,
    onClick: () => {
      openExample(x)
    },
  }
}

export function examplesItems(): MenuItem[] {
  return [
    { header: 'Cut live from the HPRC walk file, a few seconds each' },
    ...examples.filter(x => 'walks' in x).map(exampleItem),
    { header: 'Bundled GFA files' },
    ...examples.filter(x => 'file' in x).map(exampleItem),
  ]
}
