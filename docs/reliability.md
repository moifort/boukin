# Reliability Guide

Three rules for code that works in every test and fails on a slow service, a second request or a
closed screen. Each comes with what a reader would live without it, the code to avoid, the code
to write, and the test that proves it.

## Revise a document in a transaction, never from the copy read earlier

A read is memoized for the whole request. Writing the whole document back from it restores
everything as it stood when the request began, whatever was written since.

**What it prevents**

- 02:00:00, the nightly pass reads Léa's Audible connection, its sync on. 02:00:20, Léa turns the
  sync off. 02:00:40, the pass notes its import date and writes its copy back: the sync is on
  again, and Léa was told it was off. Had she disconnected the account, it would come back,
  credentials included.
- Switching an alert on also registers the phone, so two requests arrive together. Each writes the
  settings it read: either the alert is off again, or the phone is never reached.

```ts
// Avoid: `connection` may be a minute old.
const connection = await repository.findByUser(userId)
await repository.save({ ...connection, account: { ...connection.account, lastImportedAt: now } })

// Write: `current` is what is stored now; `undefined` leaves it alone.
await repository.revise(userId, (current) =>
  current?.account
    ? { ...current, account: { ...current.account, lastImportedAt: now } }
    : undefined,
)
```

`revise` comes with `oneDocumentPerUser` (`server/utils/user-documents.ts`); elsewhere, use
`transactionally`. It costs one more document read, which the read budgets count. Firestore may
run the function again: it calls no API and sends nothing.

**The test**: change or delete the document between the read and the write. The other change stays.

## Give every outgoing call a deadline

A service that refuses a connection raises an error. One that accepts it and stays silent raises
nothing, and the call waits as long as the function lives: 180 seconds (`infra/function.tf`).

**What it prevents**

- The morning pass sends the release alerts and Apple takes the connection for one phone without
  ever answering. Without a deadline the pass stops there, and the readers after that one hear
  nothing. With one, that push fails after 15 seconds, is logged, and the pass goes on.
- A subscriber opens the Android app while Google Play is silent, and the app waits for the server
  to check the purchase. Without a deadline that request hangs until the function is killed. With
  one, the check fails after 10 seconds.

```ts
// Avoid: nothing ends the wait.
const response = await fetch(url, { headers })

// Write: the wait has an end, chosen for this service.
const response = await fetch(url, { headers, signal: AbortSignal.timeout(REPORT_TIMEOUT_MS) })
```

Raw HTTP/2 takes no such signal: a timer rejects, and the session is destroyed whatever happens
(`server/system/apns/http2-post.ts`). Size each deadline to its service, well under the function's
own; too short, it fails a service that is only slow. The failure is logged or retried, never
swallowed.

**The test**: a local server that accepts the connection and never answers. The call settles.

## End a Swift wait when its task is cancelled

`try? await Task.sleep` hides the cancellation. Once the screen is closed every sleep returns at
once, and a loop that only looks at its own condition spins at full speed on the main actor.

**What it prevents**

- A new reader is on "preparing your library" while their import runs, and the view goes away
  before it ends. Without the check the loop no longer pauses 300 ms between two looks: it runs
  without a break until its deadline, up to 25 seconds, and competes with the next screen for the
  main actor, which draws and answers touches. With it, the loop ends at once.

```swift
// Avoid: once cancelled, the sleep no longer waits.
while isSyncing(), clock.now < deadline {
    try? await Task.sleep(for: .milliseconds(300))
}

// Write: a wait called off stops looking.
while isSyncing(), clock.now < deadline, !Task.isCancelled {
    try? await Task.sleep(for: .milliseconds(300))
}
```

**The test**: cancel the task and count the looks. A few, not thousands
(`ios/ShioriTests/Home/LibraryPreparationTests.swift`).
