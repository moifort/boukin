# Google Play declarations

What Boukin answers in Play Console > Policy and programs > App content, and in the store
settings. Checked against the code and entered in the Console on 2026-12-30; change this file
with the app.

## Store settings

| Field | Answer |
|---|---|
| App category | Books & Reference |
| Tags | Comics, Audiobooks, Books & Reference |
| Contact email | contact@polyforms.co |
| Trader status (EU) | Professional, declared on the developer account; confirm it for the app in App content |
| Website | https://boukin.polyforms.co |
| Privacy policy | https://boukin.polyforms.co/privacy.html |
| Account deletion URL | https://boukin.polyforms.co/delete-account.html |
| Listing text | `infra/play/listings/<locale>/` (fr-FR, en-US) |
| Icon, feature graphic | `infra/play/graphics/` (`swift scripts/play-graphics.swift`) |
| Phone screenshots, 8 per language | `infra/play/graphics/{fr-FR,en-US}/phone/` (`bun scripts/play-panels.ts`; the screens: `infra/play/capture/README.md`) |

## App access

Every feature sits behind Google sign-in. Google refuses "sign in with any account": the form
wants the address and password of an account that works for the reviewer. It is a dedicated Gmail
without two-step verification, granted Premium through the `PREMIUM_USER_EMAILS` secret, its
library filled. Its password is typed in the Console and kept nowhere in the repository. "Target
audience" stays locked until this form is saved, and "Data safety" until "Target audience" is.

## Ads

No ads. The advertising ID is not used: the manifest removes `AD_ID` and the AdServices
permissions that Firebase Analytics would add, and turns off its ad id collection.

## Content rating (IARC questionnaire)

Category "All other app types". No violence, fear, sexual content, gambling, drugs or crude
language in the app's own content. Users interact: yes, only with friends they invite (they see
each other's library and what they wrote about a book); no block, report or chat moderation.
Online content: yes (catalogue, covers, synopses, audiobooks). Shares location: no. Digital purchases: yes (Premium).

## Target audience

13 and over (13–15, 16–17, 18+). Not designed for children: choosing under 13 would bring the
Families policy, which the AI scan and the friend sharing are not built for.

## Data safety

Data is encrypted in transit (HTTPS only). Users can ask for deletion (in the app, Settings >
Profile > Delete my account, and the URL above). Nothing is sold, nothing is shared with third
parties: Google (Firebase, Gemini), Sentry and Anthropic act as service providers, which Play does
not count as sharing.

| Data type | Collected | Purpose | Optional |
|---|---|---|---|
| Name, email address | yes | Account management | name optional |
| User IDs (Firebase uid) | yes | Account management, app functionality | no |
| Photos (cover and shelf scans, stored covers, avatar) | yes | App functionality | yes |
| Other user-generated content (books, statuses, ratings, notes, wishlist) | yes | App functionality, personalization (suggestions) | yes |
| In-app search history | yes | App functionality | yes |
| Approximate location (Analytics derives it from the IP address) | yes | Analytics | no |
| Purchase history (Premium entitlement) | yes | App functionality | yes |
| App interactions | yes | Analytics | no |
| Crash logs, diagnostics | yes | App functionality (stability) | no |
| Device or other IDs (FCM token, Firebase installation id) | yes | App functionality (alerts), analytics | alerts optional |
| Other info: Kindle and Audible sign-in tokens, encrypted at rest | yes | App functionality | yes |

Not collected: precise location, the address book (the contact picker only copies the one name the
reader picks into a book's "recommended by", stored as their own content, with no permission), financial or payment info (Google Play
bills), health, messages, audio, files, calendar, web history.

## Foreground service

The bundle asks for `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (`PlaybackService`, the audiobook player):
use "Media playback", with a link to a video that shows it.

## Other declarations

Government app: no. Financial features: none. Health features: none. AI-made store assets: none.

## Subscriptions (Monetize > Products > Subscriptions)

Prices decided by the user on 2026-11-25, the same as the App Store's from 2026-11-26
(`scripts/appstore/prices.ts`).

| Product id | Base plan | Price (EUR) | Offer |
|---|---|---|---|
| `com.polyforms.shiori.app.premium.yearly` | `yearly`, auto-renewing, 1 year | 34.99 | `free-month`: free trial of 1 month, new customers only |
| `com.polyforms.shiori.app.premium.monthly` | `monthly`, auto-renewing, 1 month | 4.99 | none |

The free month is an **offer** on the yearly base plan, never a base plan priced at zero: the
server grants the Premium welcome credit at the first paid period only, reading
`lineItems[].offerPhase` of `purchases.subscriptionsv2.get` (a line item bought through an offer
with no `offerPhase` counts as a trial). Other countries take Play's converted prices from the
EUR ones. No real-time developer notifications yet: a renewal is seen at the app's next sync.
