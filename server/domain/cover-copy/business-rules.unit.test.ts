import { describe, expect, test } from 'bun:test'
import type { CoverUrl } from '~/domain/book/types'
import {
  afterUse,
  copyAddressOf,
  copyBehind,
  copyIdOf,
  copyPathOf,
  drawFromCopies,
  imageTypeOf,
  isAskedSlowly,
  isLost,
} from '~/domain/cover-copy/business-rules'
import type { CoverCopy } from '~/domain/cover-copy/types'

const server = 'https://server.example'
const url = 'https://m.media-amazon.com/images/P/2070368229.jpg' as CoverUrl
const id = copyIdOf(url)
const at = (day: number, hour = 5) => new Date(Date.UTC(2026, 11, day, hour))
const copy: CoverCopy = { id, url, path: copyPathOf(id), copiedAt: at(1) }

describe('an image whose source fails', () => {
  test('is lost at the third night in a row, not before', () => {
    expect(isLost({}, at(3))).toBe(false)
    expect(isLost({ failingSince: at(1) }, at(1))).toBe(false)
    expect(isLost({ failingSince: at(1) }, at(2))).toBe(false)
    expect(isLost({ failingSince: at(1) }, at(3))).toBe(true)
  })
})

describe('a source asked for one image at a time', () => {
  test('is Wikimedia, on any of its hosts, and no other', () => {
    expect(isAskedSlowly('https://upload.wikimedia.org/a.jpg')).toBe(true)
    expect(isAskedSlowly('https://commons.wikimedia.org/a.jpg')).toBe(true)
    expect(isAskedSlowly(url)).toBe(false)
    expect(isAskedSlowly('https://notwikimedia.org/a.jpg')).toBe(false)
  })
})

describe('a copy', () => {
  test('stays as it is while something draws it', () => {
    expect(afterUse(copy, true, at(2))).toBe(copy)
  })

  test('is marked unused, then expires a month later', () => {
    const unused = afterUse(copy, false, at(2)) as CoverCopy
    expect(unused.unusedSince).toEqual(at(2))
    expect(afterUse(unused, false, at(31))).toBe(unused)
    expect(afterUse(unused, false, at(32))).toBe('expired')
  })

  test('drawn again is no longer unused', () => {
    const back = afterUse({ ...copy, unusedSince: at(2) }, true, at(20)) as CoverCopy
    expect(back.unusedSince).toBeUndefined()
  })

  test('is found behind the server own address, and behind no other', () => {
    expect(copyBehind(server, copyAddressOf(server, id))).toBe(id)
    expect(copyBehind(server, url)).toBeUndefined()
    expect(copyBehind(server, `${server}/covers/other`)).toBeUndefined()
    expect(copyBehind(server, `https://elsewhere.example/covers/${id}`)).toBeUndefined()
  })
})

describe('the type of an image', () => {
  test('is read from its bytes', () => {
    const typed = (start: string) => imageTypeOf(Buffer.from(start.padEnd(20, '\0'), 'latin1'))
    expect(typed('\xff\xd8\xff\xe0')).toBe('image/jpeg')
    expect(typed('\x89PNG')).toBe('image/png')
    expect(typed('GIF89a')).toBe('image/gif')
    expect(typed('RIFF\0\0\0\0WEBP')).toBe('image/webp')
    expect(typed('\0\0\0 ftypavif')).toBe('image/avif')
    expect(typed('<!doctype html>')).toBeUndefined()
    expect(imageTypeOf(Buffer.alloc(0))).toBeUndefined()
  })
})

describe('an answer', () => {
  test('draws its lost images from their copies, however deep, and leaves the rest', () => {
    const other = 'https://covers.openlibrary.org/b/id/1-L.jpg'
    const answer: Record<string, unknown> = {
      home: { books: [{ title: 'Dune', coverUrl: url, note: null }, { coverUrl: other }] },
      covers: [url, other],
      count: 2,
    }

    drawFromCopies(answer, new Set([id]), server)

    const drawn = copyAddressOf(server, id)
    expect(answer).toEqual({
      home: { books: [{ title: 'Dune', coverUrl: drawn, note: null }, { coverUrl: other }] },
      covers: [drawn, other],
      count: 2,
    })
  })

  test('may hold nothing', () => {
    expect(() => drawFromCopies(null, new Set([id]), server)).not.toThrow()
  })
})
