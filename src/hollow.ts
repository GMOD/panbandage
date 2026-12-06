import {
  ALL_ASKED_TEXT,
  CROWDED_ADVICE_TEXT,
  REMOVE_ALL_ASKED_TEXT,
  askedForText,
  crowdedHereText,
  displacedSince,
  hollowByHaplotype,
  hollowDetailsBodyText,
  hollowDetailsTitleText,
  hollowHoverActionText,
  hollowStatusOf,
  hollowTotalText,
  hollowWalks,
  hollowWalkOf,
  loadInFullText,
  loadedInFullText,
  missedText,
  missedWalks,
  panSNHaplotype,
  placeholderHoverText,
  placeholderWalk,
  removeAskedText,
  sequenceUnreadText,
  tooLargeAdviceText,
  tooLargeHereText,
  unmatchedText,
  unreadErrorText,
} from '@jbrowse/bandage-core'

import type {
  AbridgedCut,
  AbridgedWalk,
  GraphNode,
  HollowStatus,
  Unabridged,
} from '@jbrowse/bandage-core'

// What the page does with the haplotypes a walk file cut drew as length
// only: the names its spec asks for in full, what a Load offers for each
// hollow haplotype, and the notice for one asked for that stayed hollow.
// Every word is bandage-core's, and this is the one module that reads the
// reader's `unabridged` values and its cut's `abridged` fields: the rest of
// the page asks here.

const APP = 'panbandage'
const APP_MEDIUM = 'app'

const onlyOf = (unabridged: Unabridged | undefined) =>
  typeof unabridged === 'object' && 'only' in unabridged
    ? unabridged.only
    : undefined

export const askedNames = (unabridged: Unabridged | undefined) =>
  typeof unabridged === 'object'
    ? 'only' in unabridged
      ? [...unabridged.only]
      : [...unabridged]
    : []

// The spec's value with `haplotype` asked for in full: after those it names,
// or with `first` before them, where they fill the room it needs. One that
// reads none, or a list and no others, still reads no others, and one that
// reads every haplotype comes to read this one for certain and then as many
// others as fit.
export function withAsked(
  unabridged: Unabridged | undefined,
  haplotype: string,
  first = false,
): Unabridged {
  const others = askedNames(unabridged).filter(name => name !== haplotype)
  const names = first ? [haplotype, ...others] : [...others, haplotype]
  return unabridged === 'none' || onlyOf(unabridged) ? { only: names } : names
}

// The spec's value without `name`, or without every haplotype where none is
// given: unset once a list names none, and "none" once a list read with no
// others does
export function withoutAsked(
  unabridged: Unabridged | undefined,
  name?: string,
): Unabridged | undefined {
  const rest = askedNames(unabridged).filter(n => n !== name)
  return name === undefined
    ? undefined
    : onlyOf(unabridged)
      ? rest.length
        ? { only: rest }
        : 'none'
      : rest.length
        ? rest
        : undefined
}

// Whether the cut left any haplotype length only
export const anyHollow = (abridged: Pick<AbridgedCut, 'walks'> | undefined) =>
  abridged !== undefined && hollowWalks(abridged).length > 0

// The marks a key is drawn for, the hollow one among them wherever the cut
// left a haplotype length only, whatever is in view or highlighted
export const withHollowMark = <Marks extends { placeholder: boolean }>(
  marks: Marks,
  abridged: Pick<AbridgedCut, 'walks'> | undefined,
) => ({ ...marks, placeholder: marks.placeholder || anyHollow(abridged) })

export interface AskedChip {
  // the name to take off the list; the chip for every haplotype has none
  name?: string
  text: string
  title: string
}

type Asking = Pick<AbridgedCut, 'walks' | 'unmatched'>

// The names the spec asks for that match no haplotype of the cut
const unmatchedOf = (
  unabridged: Unabridged | undefined,
  abridged: Asking | undefined,
) => {
  const asked = new Set(askedNames(unabridged))
  return abridged?.unmatched.filter(name => asked.has(name)) ?? []
}

// The removable list under "Always read in full:", a name the cut missed or
// matched to no haplotype saying so
export function askedChips(
  unabridged: Unabridged | undefined,
  abridged: Asking | undefined,
): AskedChip[] {
  const unmatched = new Set(unmatchedOf(unabridged, abridged))
  return readsEvery(unabridged)
    ? [{ text: ALL_ASKED_TEXT, title: REMOVE_ALL_ASKED_TEXT }]
    : askedNames(unabridged).map(name => ({
        name,
        text: unmatched.has(name)
          ? unmatchedChipText(name)
          : askedForText(name, missedAs(abridged, name)),
        title: removeAskedText(name),
      }))
}

// What the list says of a name that matches no haplotype here. The reader has
// no text for it, and one it adds takes this literal's place.
const NO_MATCH_TEXT = 'no match here'

const unmatchedChipText = (name: string) => `${name} (${NO_MATCH_TEXT})`

// The sentence for the names the spec asks for that match no haplotype here
export const unmatchedNotice = (
  unabridged: Unabridged | undefined,
  abridged: Asking | undefined,
) =>
  abridged &&
  unmatchedText(
    { walks: abridged.walks, unmatched: unmatchedOf(unabridged, abridged) },
    APP_MEDIUM,
  )

// Why the walks the cut was asked for as `name` stayed hollow, where any
// did, merged as the reader merges a haplotype's walks
function missedAs(
  abridged: Pick<AbridgedCut, 'walks'> | undefined,
  name: string,
) {
  const status = hollowStatusOf(
    abridged && {
      walks: missedWalks(abridged).filter(walk => walk.requestedAs === name),
    },
  )
  return status === 'loadable' ? undefined : status
}

// Whether naming a hollow haplotype reads it here: one not read yet, and one
// left hollow to make room for the others
const canLoad = (status: HollowStatus) =>
  status === 'loadable' || status === 'crowded'

type Missing = Pick<
  AbridgedCut,
  'walks' | 'haplotypes' | 'requested' | 'advice'
>

interface Hollow {
  haplotype: string
  status: HollowStatus
  walks: readonly AbridgedWalk[]
}

type Requesting = Pick<AbridgedCut, 'walks' | 'requested'>

const alone = (walk: AbridgedWalk & { status: HollowStatus }): Hollow => ({
  haplotype: walk.haplotype,
  status: walk.status,
  walks: [walk],
})

// Whether the cut was asked for one of `walks` by name, and not as one of
// every haplotype
const named = ({ requested }: Requesting, walks: readonly AbridgedWalk[]) =>
  requested !== 'all' && walks.some(walk => walk.requestedAs !== undefined)

// Whether a Load of `haplotype` names it before the others, which it needs
// where the cut left it length only to make room for them
export const loadsFirst = (
  abridged: Pick<AbridgedCut, 'walks'> | undefined,
  haplotype: string,
) =>
  abridged !== undefined &&
  hollowByHaplotype(abridged).some(
    h => h.haplotype === haplotype && h.status === 'crowded',
  )

// The advice of the walk among `walks` that needs the narrowest region
const adviceOf = (walks: readonly AbridgedWalk[]) =>
  walks
    .flatMap(walk => walk.advice ?? [])
    .toSorted((a, b) => a.fitsBp - b.fitsBp)[0]

export interface LoadOffer {
  haplotype: string
  // the action's words, or with `blocked` why there is none
  text: string
  detail?: string
  blocked: boolean
}

// What stands where a hollow haplotype's Load goes: the action, or why it
// cannot work here with the advice or the read's error under it. One the cut
// was asked for by name and left out for room has no Load left to offer.
function loadOffer(
  { haplotype, status, walks }: Hollow,
  abridged: Requesting,
  detail?: string,
): LoadOffer {
  const advice = adviceOf(walks)
  return status === 'crowded' && named(abridged, walks)
    ? {
        haplotype,
        text: crowdedHereText(haplotype),
        detail: CROWDED_ADVICE_TEXT,
        blocked: true,
      }
    : canLoad(status)
      ? { haplotype, text: loadInFullText(haplotype), detail, blocked: false }
      : status === 'failed'
        ? {
            haplotype,
            text: sequenceUnreadText(haplotype),
            detail: unreadErrorText(
              walks.find(walk => walk.error !== undefined)?.error,
            ),
            blocked: true,
          }
        : {
            haplotype,
            text: tooLargeHereText(haplotype),
            detail: advice && tooLargeAdviceText(advice, APP),
            blocked: true,
          }
}

// One offer per hollow haplotype, each that a Load can read saying how much
// of it is not read across the region, and why
export const loadOffers = (abridged: Requesting) =>
  hollowByHaplotype(abridged).map(h =>
    loadOffer(h, abridged, hollowTotalText(h.bp, h.status, APP_MEDIUM)),
  )

// The notice for the haplotypes asked for in full that the cut left hollow,
// a lifted walk named by its haplotype as every other is
export const missedNotice = (abridged: Missing | undefined) =>
  abridged && missedText(abridged, APP, name => panSNHaplotype(name) ?? name)

// Whether the cut missed `haplotype`, asked for by name or among every one
const missedHaplotype = (
  abridged: Pick<AbridgedCut, 'walks'>,
  haplotype: string,
) => missedWalks(abridged).some(walk => walk.haplotype === haplotype)

// Whether two cuts read the same walks in full, so the second draws as the
// first did
export function sameInFull(
  a: Pick<AbridgedCut, 'replay'>,
  b: Pick<AbridgedCut, 'replay'>,
) {
  const read = a.replay.read
  return (
    read.length === b.replay.read.length &&
    new Set([...read, ...b.replay.read]).size === read.length
  )
}

// What the cut is asked to read in full: the spec's own value, with the
// lifted walks after the names it states. "none" reads the lifted walks and
// no others.
export function readInFull(
  unabridged: Unabridged = 'auto',
  lifted: readonly string[] = [],
): Unabridged {
  const names = [...new Set([...askedNames(unabridged), ...lifted])]
  return unabridged === 'all'
    ? unabridged
    : unabridged === 'none'
      ? lifted.length
        ? { only: names }
        : unabridged
      : onlyOf(unabridged)
        ? { only: names }
        : names
}

export const EVERY_HAPLOTYPE: Unabridged = 'all'

export const readsEvery = (unabridged: Unabridged | undefined) =>
  unabridged === EVERY_HAPLOTYPE

// The hollow stretch of the walk `name`, with how much of its haplotype is
// not read and what stands where its Load goes
export function hollowOf(abridged: AbridgedCut | undefined, name: string) {
  const walk = hollowWalkOf(abridged, name)
  return walk
    ? {
        haplotype: walk.haplotype,
        unread: hollowTotalText(walk.bp, walk.status, APP_MEDIUM),
        offer: abridged && loadOffer(alone(walk), abridged),
      }
    : undefined
}

const hollowAt = (node: GraphNode, abridged: AbridgedCut | undefined) => {
  const walk = placeholderWalk(node)
  return walk === undefined ? undefined : hollowWalkOf(abridged, walk)
}

// A hovered hollow node's lines: whose sequence it stands for, and with
// `loads`, where a click leads to a Load that can work, that it does
export function hollowHover(
  node: GraphNode,
  abridged: AbridgedCut | undefined,
  loads: boolean,
) {
  const said = placeholderHoverText(node, abridged, abridged ? 'app' : 'print')
  const walk = hollowAt(node, abridged)
  return said === undefined
    ? undefined
    : [
        said,
        ...(loads && walk && canLoad(walk.status)
          ? [hollowHoverActionText(walk.haplotype, APP)]
          : []),
      ]
}

// What a selected hollow node's details lead with: its title, why only its
// length was read, and what stands where its Load goes
export function hollowDetails(
  node: GraphNode,
  abridged: AbridgedCut | undefined,
) {
  const walk = hollowAt(node, abridged)
  return walk
    ? {
        title: hollowDetailsTitleText(walk.haplotype, node.length, walk.status),
        why: hollowDetailsBodyText(walk.status),
        offer: abridged && loadOffer(alone(walk), abridged),
      }
    : undefined
}

// The haplotype a lift of `names` reads in full for the cut, where a load of
// one can work: `several` where the lift holds more hollow walks than one
export function liftLoad(
  abridged: AbridgedCut | undefined,
  names: readonly string[],
) {
  const hollow = names.flatMap(name => hollowWalkOf(abridged, name) ?? [])
  const [first] = hollow.filter(walk => canLoad(walk.status))
  return first
    ? hollow.length === 1
      ? { haplotype: first.haplotype }
      : 'several'
    : undefined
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
