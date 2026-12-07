import { unzip } from '@gmod/bgzf-filehandle'

// A file's bytes, unzipped when its first bytes say it is gzip or bgzip, every
// member of it
export async function fileBytes(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? unzip(bytes) : bytes
}

export async function fileText(blob: Blob) {
  return new TextDecoder().decode(await fileBytes(blob))
}

// fetch's bare TypeError, as the likely reasons a url couldn't be read
export function readError(e: unknown, url: string) {
  return e instanceof TypeError
    ? new Error(
        `Couldn't read ${url}: the url may be wrong, or its server may not allow cross-origin requests.`,
      )
    : e
}

// fetch, with an HTTP error status thrown as an error
export async function fetchOk(url: string, init?: RequestInit) {
  const res = await fetch(url, init)
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`)
  }
  return res
}

// The promise `read` makes for `key`, kept in `cache` for every later call
// until it fails
export function readOnce<T>(
  cache: Map<string, Promise<T>>,
  key: string,
  read: () => Promise<T>,
) {
  let p = cache.get(key)
  if (!p) {
    p = read()
    cache.set(key, p)
    p.catch(() => cache.delete(key))
  }
  return p
}
