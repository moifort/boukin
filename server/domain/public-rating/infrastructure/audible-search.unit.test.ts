import { describe, expect, test } from 'bun:test'
import { audibleOf, recordingsIn } from '~/domain/public-rating/infrastructure/audible-search'

const rated = (title: string, language: string, average: number, count: number) => ({
  title,
  language,
  rating: { overall_distribution: { average_rating: average, num_ratings: count } },
})

describe('an Audible search', () => {
  test('lists the rated recordings, to one decimal', () => {
    expect(recordingsIn([rated('Le Nom du Vent 1', 'french', 4.731, 1_301)], 'fr')).toEqual([
      { title: 'Le Nom du Vent 1', stars: 4.7, count: 1_301 },
    ])
  })

  test('leaves out a recording in another language, and one nobody rated', () => {
    expect(
      recordingsIn(
        [
          rated('Proyecto Hail Mary', 'spanish', 4.9, 1_605),
          rated('Project Hail Mary', 'english', 0, 0),
        ],
        'en',
      ),
    ).toEqual([])
  })

  test('asks the catalogue of the language, the American one for the rest', () => {
    expect(audibleOf('fr')).toBe('api.audible.fr')
    expect(audibleOf('en')).toBe('api.audible.com')
    expect(audibleOf('sv')).toBe('api.audible.com')
  })
})
