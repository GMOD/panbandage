import type { View } from './address'
import type { WalkLayer } from '@jbrowse/bandage-core'

export const asked: {
  walks: WalkLayer[]
  link?: { node?: string; view?: View }
} = { walks: [] }

export function setAsideAsked() {
  const { walks, link } = asked
  asked.walks = []
  asked.link = undefined
  return () => {
    asked.walks = walks
    asked.link = link
  }
}
