import { CUT_PRESETS, RegionTooLargeError, WalkFile } from '@gmod/gfa-tabix'
import { parseRegion, regionTooLargeText } from '@jbrowse/bandage-core'
import { GBZ_CUT_DEFAULTS } from '@jbrowse/bandage-core/gbzWindow'

import { readInFull } from './hollow'

import type { WalkLinks } from './gbz'
import type { Unabridged } from '@gmod/gfa-tabix'

// A `gfa-to-tabix --walks` file, `<prefix>.<ref>.walks.gz` with its directory
// `.walks.gz.idx` beside it, read by range requests and cut by
// @gmod/gfa-tabix, the reader the JBrowse graph plugin uses.
// `gbz.ts` imports this module on first use, so the walk reader stays out of
// the page's first download.

export type WalkFiles = WalkFile

export const openWalkFiles = (url: string) => new WalkFile({ walksUrl: url })

export interface WalkCutSource {
  region: string
  haplotypes?: string[]
  referenceSample?: string
  context?: number
  // the walks to read in full: as many as fit by default
  unabridged?: Unabridged
  // walks lifted on screen, read in full for this cut beside those named
  lifted?: string[]
  nodeLimit?: number
  links?: WalkLinks
}

// The reader's limits for a cut drawn with at most `drawn` nodes and hollow
// marks together: it reads fewer haplotypes in full to keep to them, and
// still returns a cut that is over them with none read in full
const drawLimits = (drawn: number) => ({ unabridgedNodeLimit: drawn })

export const walkCutOptions = (src: WalkCutSource) => ({
  ...CUT_PRESETS.browser,
  ...drawLimits(src.nodeLimit ?? GBZ_CUT_DEFAULTS.limit),
  haplotypes: src.haplotypes,
  referenceSample: src.referenceSample,
  context: src.context ?? CUT_PRESETS.browser.context,
  links: src.links,
  unabridged: readInFull(src.unabridged, src.lifted),
})

// A cut refused for its size says what this page can do about it
export const inPageWords = (e: unknown) =>
  e instanceof RegionTooLargeError
    ? new Error(regionTooLargeText(e, 'panbandage'), { cause: e })
    : e

/**
 * A window of a walk file set as graph tables, cut by the browser's rules:
 * the reference sample's path over the region with `context` bp either
 * side, and the walks of the haplotypes asked for, every one when none are.
 * It lists the links those walks take, or with `links: 'between'` the links
 * any haplotype of the file takes between their nodes.
 * `abridged` states what the cut left hollow, and which of the walks asked
 * for in full it missed.
 */
export async function cutWalksRegion(
  walks: WalkFiles,
  src: WalkCutSource,
  signal?: AbortSignal,
) {
  const region = parseRegion(src.region)
  const { tables, sample, abridged } = await walks.getGraphForRange(
    region.refName,
    region.start,
    region.end,
    { ...walkCutOptions(src), signal },
  )
  return { gfa: tables, region, sample, abridged }
}
