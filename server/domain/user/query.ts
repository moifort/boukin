import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import * as repository from '~/domain/user/infrastructure/repository'
import type { Avatar, MeView } from '~/domain/user/types'

export namespace UserQuery {
  // The signed-in user's identity and onboarding state. Returns nulls when no
  // profile exists yet — the app routes to onboarding on a missing timestamp.
  export const me = async (userId: UserId): Promise<MeView> => {
    const profile = await repository.findProfile(userId)
    return {
      userId,
      firstName: profile?.firstName,
      onboardingCompletedAt: profile?.onboardingCompletedAt,
      avatar: profile?.avatar,
      dismissedPrompts: profile?.dismissedPrompts ?? [],
      audibleOnly: profile?.audibleOnly ?? false,
    }
  }

  /** The language the app is shown in for this reader, as their profile says:
   *  one read, shared by the whole request. Undefined while the profile holds
   *  none. */
  export const languageOf = async (userId: UserId): Promise<Language | undefined> =>
    (await repository.findProfile(userId))?.language

  /** Whether the reader wants a recording said out only once Audible sells it.
   *  The profile's read, shared by the whole request. */
  export const isAudibleOnly = async (userId: UserId): Promise<boolean> =>
    (await repository.findProfile(userId))?.audibleOnly ?? false

  /** The language and the Audible choice of these readers, in one getAll, for a
   *  scheduled pass that needs both. */
  export const alertChoicesOf = async (
    userIds: readonly UserId[],
  ): Promise<Map<UserId, { language?: Language; audibleOnly: boolean }>> =>
    new Map(
      (await repository.findProfiles([...new Set(userIds)])).map((profile) => [
        profile.userId,
        {
          ...(profile.language ? { language: profile.language } : {}),
          audibleOnly: profile.audibleOnly ?? false,
        },
      ]),
    )

  /** The languages of these readers, in one getAll, by user: what a scheduled
   *  pass writes to each of them in. A reader whose profile holds none is
   *  absent. */
  export const languagesOf = async (userIds: readonly UserId[]): Promise<Map<UserId, Language>> =>
    new Map(
      (await repository.findProfiles([...new Set(userIds)])).flatMap((profile) =>
        profile.language ? [[profile.userId, profile.language] as const] : [],
      ),
    )

  /** The first names behind a set of ids, for a list that names people. An
   *  account with no profile yet is simply absent from the map: the app then
   *  draws the friend without a name rather than an empty row. */
  export const namesOf = async (userIds: readonly UserId[]): Promise<Map<UserId, string>> =>
    new Map(
      (await repository.findProfiles(userIds)).map((profile) => [
        profile.userId,
        String(profile.firstName),
      ]),
    )

  /** The profiles of these accounts, in one getAll, by user: a name and the
   *  avatar they chose. An account with no profile yet is absent. */
  export const profilesOf = async (
    userIds: readonly UserId[],
  ): Promise<Map<UserId, { firstName: string; avatar?: Avatar }>> =>
    new Map(
      (await repository.findProfiles(userIds)).map((profile) => [
        profile.userId,
        {
          firstName: String(profile.firstName),
          ...(profile.avatar ? { avatar: profile.avatar } : {}),
        },
      ]),
    )

  /** Every account with the language its profile holds, for the scheduled
   *  passes that write to each reader: one document per account, read once per run. */
  export const allLanguages = async (): Promise<Map<UserId, Language | undefined>> =>
    new Map(
      (await repository.findAllProfiles()).map((profile) => [profile.userId, profile.language]),
    )
}
