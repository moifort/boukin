import { expect, test } from 'bun:test'
import { CoverCopyId } from '~/domain/cover-copy/primitives'

test('a copy id is the hash of an address and nothing else', () => {
  expect(String(CoverCopyId('0123456789abcdef0123456789abcdef'))).toHaveLength(32)
  for (const wrong of ['', '../secret', '0123', 'g'.repeat(32), 12])
    expect(() => CoverCopyId(wrong)).toThrow()
})
