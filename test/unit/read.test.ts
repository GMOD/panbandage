import { gzipSync } from 'node:zlib'

import { loadGraph } from '@jbrowse/bandage-core'
import { expect, test } from '@playwright/test'

import { fileBytes, fileText } from '../../src/read.ts'

const head = 'H\tVN:Z:1.0\nS\ta\tACGT\nS\tb\tGG\n'
const tail = 'L\ta\t+\tb\t+\t0M\nP\tp\ta+,b+\t*\n'
const gfa = head + tail
const encode = (text: string) => new TextEncoder().encode(text)

test('a GFA in one gzip member reads as its text', async () => {
  expect(await fileText(new Blob([gzipSync(gfa)]))).toBe(gfa)
})

test('a GFA in several gzip members, as bgzip writes one, reads whole', async () => {
  const blob = new Blob([gzipSync(head), gzipSync(tail)])
  expect(await fileText(blob)).toBe(gfa)
  const graph = loadGraph(await fileBytes(blob), 'members.gfa.gz')
  expect(graph.nodes.map(node => node.id)).toEqual(['a+', 'b+'])
})

test('a plain GFA reads as its own bytes', async () => {
  expect(await fileBytes(new Blob([encode(gfa)]))).toEqual(encode(gfa))
})
