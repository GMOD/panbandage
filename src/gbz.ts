import { HPRC_GBZ, cutGbzRegion, openGbz } from '@jbrowse/bandage-core'
import { RemoteFile } from 'generic-filehandle2'

import { readOnce } from './read'
import { coreRegion, parseRegion } from './region'

import type { WalkFiles } from './walkFiles'
import type {
  GbzSource as CoreGbzSource,
  Unabridged,
} from '@jbrowse/bandage-core'

// A window of a gbz-base database read by range requests, the way the plugin's
// GbzBaseSyntenyAdapter reads one, so a 10 GB graph costs a few MB per cut.
// The cut itself is the core's; the page keeps each opened database for the
// next cut and says what it is waiting on. A gfa-to-tabix walk file set,
// `<prefix>.<sample>.walks.gz` with its `.walks.gz.idx`, takes the
// database's place in a cut: `walkFiles.ts` reads it.

export type WalkLinks = 'walked' | 'between'

export const WALK_LINKS: { value: WalkLinks; label: string }[] = [
  { value: 'walked', label: 'Walked by the haplotypes shown' },
  { value: 'between', label: 'Taken by any haplotype between the nodes shown' },
]

export interface GbzSource extends CoreGbzSource {
  // the haplotypes a walk file cut reads in full, as many as fit where unset
  // (walkFiles.ts)
  unabridged?: Unabridged
  // the links a walk file cut lists, gfa-tabix's default when unset
  links?: WalkLinks
}

export const walkLinksOf = (src: { links?: WalkLinks }) => src.links ?? 'walked'

export const HPRC: Omit<GbzSource, 'region'> = HPRC_GBZ

export const isHprc = (src: { db: string; index?: string }) =>
  src.db === HPRC.db && src.index === HPRC.index

export const HPRC_WALKS =
  'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz'

const opened = new Map<string, ReturnType<typeof openGbz>>()

// The database at `db`, with its haplotype index where there is one, opened
// once for every cut and probe
function openDb(db: string, index?: string) {
  return readOnce(opened, `${db}|${index ?? ''}`, () =>
    openGbz(new RemoteFile(db), index ? new RemoteFile(index) : undefined),
  )
}

const WALKS = /\.walks\.gz$/i

export function isWalksUrl(url: string) {
  try {
    return WALKS.test(new URL(url, 'http://host').pathname)
  } catch {
    return WALKS.test(url)
  }
}

const walkSets = new Map<string, Promise<WalkFiles>>()

function openWalks(url: string) {
  return readOnce(walkSets, url, () =>
    import('./walkFiles').then(async ({ openWalkFiles }) => {
      const files = openWalkFiles(url)
      await files.getHeader()
      return files
    }),
  )
}

// The reference samples a database or walk file set can be cut along
export async function referenceSamplesAt(db: string, index?: string) {
  return isWalksUrl(db)
    ? (await (await openWalks(db)).getHeader()).references
    : (await openDb(db, index)).referenceSamples
}

// A walk file cut that holds more nodes than the page draws by default, with
// no haplotype read in full
export class DrawLimitError extends Error {}

// `lifted` names walks a walk file cut reads in full for this cut, and
// `nodeLimit` is the most nodes it may hold, which bounds what it reads in
// full too
export async function cutGbz(
  src: GbzSource,
  status: (text: string) => void,
  signal: AbortSignal,
  { lifted = [], nodeLimit }: { lifted?: string[]; nodeLimit?: number } = {},
) {
  const cut = { ...src, region: coreRegion(parseRegion(src.region)) }
  if (isWalksUrl(src.db)) {
    status('Opening walk files')
    const files = await openWalks(src.db)
    signal.throwIfAborted()
    status(`Cutting ${src.region}`)
    const { cutWalksRegion, overNodeLimit } = await import('./walkFiles')
    return cutWalksRegion(files, { ...cut, lifted, nodeLimit }, signal).catch(
      (e: unknown) => {
        throw overNodeLimit(e, nodeLimit) ? new DrawLimitError() : e
      },
    )
  }
  status('Opening pangenome database')
  const gbz = await openDb(src.db, src.index)
  signal.throwIfAborted()
  status(`Cutting ${src.region}`)
  const { text, ...rest } = await cutGbzRegion(gbz, cut, signal)
  return { gfa: text, ...rest, abridged: undefined }
}
