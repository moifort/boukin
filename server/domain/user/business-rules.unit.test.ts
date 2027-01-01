import { describe, expect, test } from 'bun:test'
import { promptsToShow, randomHero } from '~/domain/user/business-rules'
import { AVATAR_HEROES } from '~/domain/user/types'

const nothingSetUp = {
  audibleConnected: false,
  kindleConnected: false,
  hasFriend: false,
  hasMetAnInfluencer: false,
  dismissed: [],
}

describe('the prompts the home hero shows', () => {
  test('asks for everything, Audible first, then Kindle, a friend and a screenshot', () => {
    expect(promptsToShow(nothingSetUp)).toEqual(['audible', 'kindle', 'friends', 'screenshot'])
  })

  test('stops asking for what is set up', () => {
    expect(promptsToShow({ ...nothingSetUp, audibleConnected: true, hasFriend: true })).toEqual([
      'kindle',
      'screenshot',
    ])
  })

  test('stops asking for a screenshot once one named its account', () => {
    expect(promptsToShow({ ...nothingSetUp, hasMetAnInfluencer: true })).not.toContain('screenshot')
  })

  test('stops asking for what the reader turned down', () => {
    expect(promptsToShow({ ...nothingSetUp, dismissed: ['kindle', 'audible'] })).toEqual([
      'friends',
      'screenshot',
    ])
  })

  test('asks for nothing once all is done', () => {
    expect(
      promptsToShow({
        audibleConnected: true,
        kindleConnected: true,
        hasFriend: true,
        hasMetAnInfluencer: true,
        dismissed: [],
      }),
    ).toEqual([])
  })
})

test('the random portrait comes from the full catalogue', () => {
  expect(AVATAR_HEROES).toHaveLength(112)
  expect(AVATAR_HEROES).toContain(randomHero())
})
