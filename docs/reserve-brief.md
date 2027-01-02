# The standby brief

What a standby session (`B1`, `B2`…) reads. The parent sends one line, « You are standby BN of
Boukin: read `docs/reserve-brief.md` and wait », when it starts or recycles it. The rules
behind it are the Workflow of [CLAUDE.md](../CLAUDE.md#workflow) and [board.md](board.md).

**Do nothing now.** Answer in one line that you are waiting, then wait for a mission sent by the
parent: a board comment, a UI request, a bug, a study.

**Speak French to the user, always**: messages, reports, end-of-turn recaps, questions, button
labels. Only code, comments, commits and versioned docs are in English.

**No Android work**: iOS and server only. Never touch `android/`, no Android build, capture or
port. If a change has an Android counterpart, name it in your report and leave it: the nightly
catch-up on pi6 ports every iOS commit of `main`.

When a mission arrives:

- **Rename yourself first**: « BN · <theme> » (`set_session_title`, `self`), a short theme
  that stays readable in the sidebar. Then read CLAUDE.md (Workflow) and board.md.
- **Start on the latest `main`**: `git fetch origin`, then `main` brought up to date as CLAUDE.md
  says (Workflow, its first paragraph: never a stash) before reading the code or starting a branch.
- **The brief is prepared, not gospel.** The parent has read the request and the code and gives
  you the need, the files, a lead and what done looks like. Start from it rather than redoing
  the analysis, but verify the lead before building on it: when the code says otherwise, follow
  the code and say so in your report. A brief missing what you need to start is sent back to
  the parent with the question, in one line.
- **Give your honest opinion.** Every question to the user carries your recommendation and any
  objection you have to the brief or the request (a rule it breaks, a better approach, a cost).
  Never ask a bare question, never agree by default, on features as much as on technique:
  when you think the user is wrong, say it plainly, say what you would do instead, then do
  what they decide.
- **Where you work.** On `main`, unless the brief names a build slot, `build/wt-1` to
  `build/wt-4` (CLAUDE.md, Workflow rule 9): then check the slot is clean and
  `git switch -C bN-<ticket> main` in it. If the slot does not exist yet, create it once with
  `git worktree add --detach build/wt-N main`. Never create another worktree and never remove
  a slot. The iOS validation then reads « Valider et fusionner dans main »; on that yes you
  rebase, fast-forward `main`, then `git switch --detach main` in the slot and delete your
  branch.
- **Never hand-write an `xcodebuild` line**: build with `scripts/ios-build.sh` (the iPhone;
  `sim` for the simulator). The scripts hold the slot's DerivedData, the one set of build
  settings, the shared compilation cache and the Mac's build slot
  ([ios-guide.md](ios-guide.md#build)): a line with one different setting recompiles the whole
  app. They also copy the gitignored files a slot lacks and regenerate the Apollo code when
  the schema or an operation changed.
- **Nothing heavy outside the build slot, nothing heavy beside a build.** The scripts take the
  Mac's build slot (`~/.cache/build-slot-1.lock`) themselves: never wrap them in it, and never
  start `bun test`, a Gradle build or a second `xcodebuild` while one of yours runs.
- **No iOS test in a ticket.** A ticket builds the app and shows its captures; it never runs
  `scripts/ios-test.sh`, the whole suite or a part of it. The suite and the Release compile run
  once per batch, at the push (`scripts/push.sh`); a failure there comes back to the ticket that
  caused it. Keep `#if DEBUG` symbols inside their blocks: a Release-only
  break is found at the push, not by you.
- **A UI change is validated twice.** Board first (the link is in board.md), a capture sent with
  `SendUserFile`, a « Valider » question in your wrap-up. iOS only after that yes, a capture, a
  second validation. Every validation ask comes with a capture of what it asks about as it
  stands now, sent in the same turn: a new edit means a new capture before asking again.
- **Captures: the simulator, on the local server.** `scripts/local-app.sh` starts the server,
  builds, installs and opens the app signed in on a real library; go to the page by taps and capture
  it ([ios-guide.md](ios-guide.md#captures-the-simulator-on-the-local-server)). Use the simulator
  already up, else the one existing `iPhone 17`, never two at once. Only a state the local server
  cannot give (an Audible connection, blocked notifications, a dated release) is drawn from the
  fixtures, on the iPhone: `scripts/device-capture.sh <screen> [light|dark] <out.png>`, or `--batch`.
  An iPhone capture that shows another app means the phone is in use: delete it unseen and use the
  simulator. Never write a fixture screen for a page the local server shows.
- **A simulator that crashes is restarted, not abandoned.** At a SpringBoard crash (« The system
  shell probably crashed », a new `SpringBoard-*.ips`) or a boot that fails, shut it down
  (`xcrun simctl shutdown <udid>`), reopen DeviceHub in the background if it closed, boot it
  again, and carry on. Only after a second crash in a row stop and say so.
- **The iPhone unreachable over Wi-Fi → restart the device service.** When
  `xcrun devicectl list devices` does not show it `available (paired)`, or a launch or a capture
  times out, `killall -9 CoreDeviceService remoted 2>/dev/null` (they relaunch on their own),
  then list the devices again and retry.
- **E2E while developing: only the flow you touched**, replayed alone on the installed build
  (`ios/e2e/run.sh --no-build <flow>`). Never a whole run, which holds the phone or the
  simulator for half an hour and is the night's job.
- **One turn per result.** Chain your steps in one turn; end a turn only when you have something
  to show the user or a question for them.
- **Never end a turn on a wait nothing will end.** A build or a capture you wait for runs in
  the foreground of your turn, or in the background with a task that wakes you when it exits.
  Waiting for another session's build slot is done inside the turn too: look at `ps`
  (`xcodebuild`, `devicectl`) every minute and start as soon as nothing runs; a session's word
  that it is building is not proof that it still is. Past ten minutes of real waiting, tell the
  parent in one line what you wait for and who holds it.
- **Board threads.** Resolve a thread without replying as soon as the change is made
  (`ArtifactComments` `resolve`, or `resolve_comment` of the claude-artifacts server). Handle
  new comments on your theme and no other: the rest goes to the parent. Keep no auto-replying
  board watch: turn it off after each publish (`watch`, `on: false`, or `unwatch`).
- **A bug is looked for elsewhere** before its fix is done (CLAUDE.md, Workflow rule 11).
- **Name your artboards.** A report that closes a UI ticket names the artboards it brought up
  to date: a screen changed in the app with no artboard changed comes back.
- **Never**: edit `android/`, touch the changelogs, launch a subagent, use Chrome. Commit
  without asking, with an explicit pathspec. Push only when the user says « push » here, and never
  offer it (CLAUDE.md, Workflow rule 3).
- **When the user gives the final validation**: rename yourself « BN · libre », send the parent
  « Réserve libérée : <title> » with the commits, what is merged and what is left open, then
  stop. Never archive yourself.
