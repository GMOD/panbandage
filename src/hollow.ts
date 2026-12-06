import {
  askedForText,
  displacedSince,
  hollowDetailsTitleText,
  hollowHaplotypes,
  hollowHoverActionText,
  hollowWalkOf,
  loadInFullText,
  loadedInFullText,
  missedAdviceText,
  missedText,
  notReadYetText,
  panSNHaplotype,
  placeholderHoverText,
  placeholderWalk,
  removeAskedText,
  sequenceUnreadText,
  tooLargeHereText,
  unreadErrorText,
} from '@jbrowse/bandage-core'

import type { AbridgedCut, GraphNode, Unabridged } from '@jbrowse/bandage-core'

// What the page does with the haplotypes a walk file cut drew as length
// only: the names its spec asks for in full, what a Load offers for each
// hollow haplotype, and the notice for one asked for that stayed hollow.
// Every word is bandage-core's, and this is the one module that reads the
// reader's `unabridged` values and its cut's `abridged` fields: the rest of
// the page asks here.

const APP = 'panbandage'

export const EVERY_HAPLOTYPE_TEXT = 'every haplotype'
export const BACK_TO_AUTO_TEXT = 'Read as many haplotypes in full as fit'

export const askedNames = (unabridged: Unabridged | undefined) =>
  typeof unabridged === 'object' ? [...unabridged] : []

// The spec's value with `haplotype` asked for in full after those it names
export const withAsked = (
  unabridged: Unabridged | undefined,
  haplotype: string,
): Unabridged =>
  unabridged === true
    ? true
    : [...new Set([...askedNames(unabridged), haplotype])]

// The spec's value without `name`, unset once it names none
export function withoutAsked(
  unabridged: Unabridged | undefined,
  name: string,
): Unabridged | undefined {
  const rest = askedNames(unabridged).filter(n => n !== name)
  return rest.length ? rest : undefined
}

export interface AskedChip {
  // the name to take off the list, or `true` for every haplotype
  remove: string | true
  text: string
  title: string
}

// The removable list under "Always read in full:", a name the cut missed
// saying why
export const askedChips = (
  unabridged: Unabridged | undefined,
  abridged: Pick<AbridgedCut, 'missed'> | undefined,
): AskedChip[] =>
  unabridged === true
    ? [
        {
          remove: true,
          text: EVERY_HAPLOTYPE_TEXT,
          title: BACK_TO_AUTO_TEXT,
        },
      ]
    : askedNames(unabridged).map(name => ({
        remove: name,
        text: askedForText(
          name,
          abridged?.missed?.names.find(m => m.name === name)?.reason,
        ),
        title: removeAskedText(name),
      }))

type Missing = Pick<AbridgedCut, 'haplotypes' | 'missed' | 'unread'>

const adviceOf = (abridged: Missing) =>
  abridged.missed
    ? missedAdviceText({ ...abridged, missed: abridged.missed }, APP)
    : undefined

export interface LoadOffer {
  haplotype: string
  // the action's words, or with `blocked` why there is none
  text: string
  detail?: string
  blocked: boolean
}

// What stands where a hollow haplotype's Load goes: the action, or why it
// cannot work here with the advice or the read's error under it
export function loadOffer(
  walk: { haplotype: string; loadable: boolean; reason: 'size' | 'unread' },
  abridged: Missing,
  detail?: string,
): LoadOffer {
  const { haplotype } = walk
  return walk.loadable
    ? { haplotype, text: loadInFullText(haplotype), detail, blocked: false }
    : walk.reason === 'unread'
      ? {
          haplotype,
          text: sequenceUnreadText(haplotype),
          detail: unreadErrorText(
            abridged.unread.find(u => u.name.startsWith(haplotype))?.error,
          ),
          blocked: true,
        }
      : {
          haplotype,
          text: tooLargeHereText(haplotype),
          detail: adviceOf(abridged),
          blocked: true,
        }
}

// One offer per hollow haplotype, each loadable one saying how much of it is
// not read yet
export const loadOffers = (abridged: AbridgedCut) =>
  hollowHaplotypes(abridged).map(h =>
    loadOffer(h, abridged, notReadYetText(h.bp)),
  )

// The notice for the haplotypes asked for in full that the cut left hollow,
// a lifted walk named by its haplotype as every other is
export const missedNotice = (abridged: Missing | undefined) =>
  abridged && missedText(abridged, APP, name => panSNHaplotype(name) ?? name)

// Whether the cut missed `haplotype`, asked for by name or among every one
const missedHaplotype = (
  abridged: Pick<AbridgedCut, 'missed'>,
  haplotype: string,
) => !!abridged.missed?.names.some(m => m.haplotypes.includes(haplotype))

// Whether two cuts read the same walks in full, so the second draws as the
// first did
export const sameInFull = (
  a: Pick<AbridgedCut, 'inFull'>,
  b: Pick<AbridgedCut, 'inFull'>,
) =>
  a.inFull.length === b.inFull.length &&
  new Set([...a.inFull, ...b.inFull]).size === a.inFull.length

// What the cut is asked to read in full: the spec's own value, with the
// lifted walks after the names it states. `false` reads none, lifted or not.
export const readInFull = (
  unabridged: Unabridged = 'auto',
  lifted: readonly string[] = [],
): Unabridged =>
  typeof unabridged === 'boolean'
    ? unabridged
    : [...new Set([...(unabridged === 'auto' ? [] : unabridged), ...lifted])]

export const readsEvery = (unabridged: Unabridged | undefined) =>
  unabridged === true

// The hollow stretch of the walk `name`, with how much of its haplotype is
// not read and what stands where its Load goes
export function hollowOf(abridged: AbridgedCut | undefined, name: string) {
  const walk = hollowWalkOf(abridged?.hollow, name)
  return walk && abridged
    ? {
        haplotype: walk.haplotype,
        unread: notReadYetText(walk.bp),
        offer: loadOffer(walk, abridged),
      }
    : undefined
}

const hollowAt = (node: GraphNode, abridged: AbridgedCut | undefined) => {
  const walk = placeholderWalk(node)
  return walk === undefined ? undefined : hollowWalkOf(abridged?.hollow, walk)
}

// A hovered hollow node's lines: whose sequence it stands for, and with
// `loads`, where a click leads to a Load that can work, that it does
export function hollowHover(
  node: GraphNode,
  abridged: AbridgedCut | undefined,
  loads: boolean,
) {
  const said = placeholderHoverText(node, abridged?.hollow)
  const walk = hollowAt(node, abridged)
  return said === undefined
    ? undefined
    : [
        said,
        ...(loads && walk?.loadable
          ? [hollowHoverActionText(walk.haplotype, APP)]
          : []),
      ]
}

// What a selected hollow node's details lead with: its title, and what
// stands where its Load goes
export function hollowDetails(
  node: GraphNode,
  abridged: AbridgedCut | undefined,
) {
  const walk = hollowAt(node, abridged)
  return walk && abridged
    ? {
        title: hollowDetailsTitleText(
          walk.haplotype,
          node.length,
          walk.loadable,
          walk.reason,
        ),
        offer: loadOffer(walk, abridged),
      }
    : undefined
}

// The haplotype a lift of `names` reads in full for the cut, where a load of
// one can work: `several` where the lift holds more hollow walks than one
export function liftLoad(
  abridged: AbridgedCut | undefined,
  unabridged: Unabridged | undefined,
  names: readonly string[],
) {
  const hollow = names.flatMap(
    name => hollowWalkOf(abridged?.hollow, name) ?? [],
  )
  const [first] = hollow.filter(walk => walk.loadable)
  return unabridged === false || !first
    ? undefined
    : hollow.length === 1
      ? { haplotype: first.haplotype }
      : 'several'
}

// What a click asked of the cut on screen: one haplotype in full, every one,
// or another list of them
export type Asked = { load: string } | { loadAll: true } | { relist: true }

// What to say once a click's cut is on screen: the haplotype it loaded and
// how many it pushed out, or the notice for what it could not read
export const landedText = (
  asked: Asked,
  previous: AbridgedCut | undefined,
  next: AbridgedCut,
) =>
  'load' in asked
    ? missedHaplotype(next, asked.load)
      ? missedNotice(next)
      : loadedInFullText(
          asked.load,
          previous
            ? displacedSince(previous, next).filter(h => h !== asked.load)
                .length
            : 0,
        )
    : 'loadAll' in asked
      ? missedNotice(next)
      : undefined
