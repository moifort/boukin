import { describe, expect, test } from 'bun:test'
import { fcmMessageOf } from '~/system/fcm'

const volume = (title: string) =>
  fcmMessageOf('token', {
    title: 'Nouveau tome',
    body: `« ${title} » est sorti.`,
    threadId: 'translation',
    link: 'shiori://home',
  })

describe('fcmMessageOf', () => {
  test('names no tag, which would make an alert replace the last of its kind', () => {
    expect(volume('Fondation').android).toEqual({ priority: 'high' })
  })

  test('hands the app what a tap needs: the kind, the words and where to open', () => {
    expect(volume('Fondation').data).toEqual({
      kind: 'translation',
      body: '« Fondation » est sorti.',
      link: 'shiori://home',
    })
  })

  test('leaves out the kind and the link an alert has none of', () => {
    expect(fcmMessageOf('token', { title: 'Titre', body: 'Corps' }).data).toEqual({ body: 'Corps' })
  })
})
