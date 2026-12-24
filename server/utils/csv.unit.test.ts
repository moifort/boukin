import { describe, expect, test } from 'bun:test'
import { csvOf, csvRowsOf } from '~/utils/csv'

describe('writing a CSV', () => {
  test('quotes only what needs it', () => {
    expect(csvOf([['Dune', 'Herbert, Frank', 'a "classic"', '']])).toBe(
      'Dune,"Herbert, Frank","a ""classic""",\r\n',
    )
  })

  test('reads back what it wrote, line breaks and accents included', () => {
    const rows = [
      ['title', 'note'],
      ['L’Étranger', 'première ligne\ndeuxième, "citée"\r\n fin '],
      ['栞', '1;2'],
    ]

    expect(csvRowsOf(csvOf(rows), ',')).toEqual(rows)
  })
})
