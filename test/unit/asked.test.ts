import { walkLayerOf } from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import { asked, setAsideAsked } from '../../src/asked'

test('setting the asks aside empties them, and the restore gives them back', () => {
  asked.walks = [walkLayerOf({ name: 'HG00097#1#chr6' })]
  asked.link = { node: 's12', view: { x: 1, y: 2, scale: 3 } }
  const restore = setAsideAsked()
  expect(asked.walks).toEqual([])
  expect(asked.link).toBeUndefined()
  restore()
  expect(asked.walks.map(l => l.walk)).toEqual(['HG00097#1#chr6'])
  expect(asked.link.node).toBe('s12')
})
