import { serializeEl } from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import { walkRowsLayer } from '../../src/overlays'

import type { LabelLayout, WalkRow } from '@jbrowse/bandage-core'

const pane = {
  width: 800,
  height: 400,
  scaleX: 1,
  scaleY: 1,
  translateX: 0,
  translateY: 0,
  contigThickness: 6,
  halos: [],
  genePins: [],
  halfWidthPx: () => 3,
  notDrawn: new Set<string>(),
  rings: [],
  labels: {
    bubbles: [],
    ticks: [],
    genes: [],
    passes: [],
    names: [],
    sizes: [],
    loopNames: [],
  } satisfies LabelLayout,
  rowLabels: [],
  walkBars: undefined,
  rowGenes: undefined,
  walkRamp: undefined,
  regionEnd: undefined,
  highlight: undefined,
}

const walkRow = (name: string, reversed: boolean): WalkRow => ({
  name: `${name}#1#c`,
  label: `${name}#1`,
  sample: name,
  bp: 2000,
  offReferenceBp: 0,
  gapBp: 0,
  complete: true,
  runs: [
    {
      start: 0,
      bp: 2000,
      onReference: true,
      referenceStart: 1000,
      ...(reversed ? { reversed: true as const } : {}),
    },
  ],
})

// bandage-core from dd9eed7 drew no chevron where a host painted the bars
// itself, while its key and readouts said "reversed"
test('walk rows draw chevrons over a stretch walked against the reference, after its bar, and none on a forward row', () => {
  const drawn = (rows: WalkRow[]) =>
    serializeEl(
      walkRowsLayer({
        ...pane,
        scaleX: 0.2,
        translateX: -180,
        translateY: 20,
        walkBars: { origin: 1000, reference: walkRow('GRCh38', false), rows },
      })!,
    )
  const svg = drawn([walkRow('R', true)])
  const rowSvg = svg.slice(svg.lastIndexOf('data-testid="graph-walk-row"'))
  expect(rowSvg.match(/<polyline /g)?.length ?? 0).toBeGreaterThan(0)
  expect(rowSvg.indexOf('<polyline ')).toBeGreaterThan(
    rowSvg.lastIndexOf('<rect'),
  )
  expect(drawn([walkRow('F', false)])).not.toContain('<polyline ')
})
