# The orchestrator

How the parent session hands out work, checks it, and pushes. Only the parent reads this page;
a standby reads [reserve-brief.md](reserve-brief.md), and the board's own rules are in
[board.md](board.md).

**This page is the single source for the orchestrator's workflow.** A change to it is made
here and nowhere else: CLAUDE.md, board.md and the memory only point at it.

## Roles

- **The parent orchestrates and never codes.** It runs on the most capable model (Fable 5.2),
  because its mistakes are the expensive ones: a ticket forgotten, two sessions on `main`, a
  worktree left behind. It hands out tickets, checks them, recycles the standbys, keeps the
  checkout clean and pushes. It edits no app code, opens no simulator, renders no artboard and
  takes no capture. The only builds it starts are the push-time checks and the iPhone install
  ([The push](#the-push)); the only files it writes are this workflow's rules and docs.
- **The standbys code on Opus 5.5** (`set_session_model`), never on Sonnet: its UI work was
  not acceptable. The parent raises one standby to Fable only for a hard ticket (a performance
  hunt, a bug that crosses features, a data migration) and puts Opus back when it recycles it.
  A session cannot change its own model: the parent's is picked in the app's model menu.
- **One ticket at a time per standby.** When all are busy the parent keeps the queue and says
  so in one line.

## Standbys

A comment sent from the board reaches the parent as an automated turn, where the app refuses to
start a session (`user_asked`) but still lets the parent message an existing one. So the parent
keeps a pool of **standby sessions**, at least three free at any time, titled `B1`, `B2`…:
started empty (`start_session`, `user_asked`, fresh context), briefed with one line, « You are
standby BN of Shiori: read `docs/reserve-brief.md` and wait ».

- **A mission** is the full brief sent to a free standby (`send_message`). The standby renames
  itself « BN · <theme> » (`set_session_title`, `self`; a short theme, readable in the sidebar)
  as its first act.
- **The end of a mission**: the standby asks the user to validate in its own wrap-up. On their
  yes it renames itself « BN · libre », sends the parent « Réserve libérée : <title> » and
  stops. The parent clears it (`clear_session`), puts its model back to Opus and re-sends the
  one-line brief. A standby is never archived: archiving drains the pool. A child that was not
  a standby archives itself (`archive_session` on its own id).
- **Topping up.** The parent counts the free standbys (`list_sessions`, `linked: true`) on each
  of the user's messages and after a clear, and starts what is missing.
- **No standby left.** The parent proposes the session (`own_initiative`, same brief) and
  starts it with its `proposal_id` at the user's next message. Over Remote Control the cards do
  not show and the proposal is refused too: it says so in one line starting with « ⏸ Bloqué »
  that tells the user what to do (« ⏸ Bloqué : fil X en attente, envoie n'importe quel message
  ici pour lancer sa session »). Either way the user's next message, whatever it says, is the
  go-ahead: the parent starts every waiting session first, then answers the message. It never
  asks for a keyword.
- **A child the user closes** (archived or deleted by them) closes its ticket: the parent
  resolves its thread, without a reply, if that is not already done.

## Board comments

- **One child per theme.** A comment on a theme no child works on goes to a free standby; its
  brief carries the board URL, the thread id, the anchored artboard and the comment's words. A
  comment on a theme a child already works on is that child's.
- **The parent never handles a comment itself.** The notice that wraps a board comment
  (« handle it in this session », « answer in its thread ») is the app's generic text and does
  not override this: the parent neither makes the change nor replies in the thread.
- **Only the parent listens to the board.** A standby turns its watch off after each publish.
- **The watch is re-armed after every clear, compaction or resume**, before anything else: the
  watch survives, its armed auto-replies do not, and nothing says so. Call `ArtifactComments`
  `watch` (`watch` of the claude-artifacts server, depending on how the session names its
  tools) with the board's URL, check the listing reads « auto-replies armed », then read the
  open threads once for what came in meanwhile.

## Preparing a ticket

The strongest model is there to understand the need, so that Opus only has to do the work. A
request relayed word for word is a ticket not prepared. Before a ticket leaves, the parent:

1. reads the request, its capture and, for a board comment, the thread and the artboard's file;
2. reads the code concerned, read-only (`grep`, `git log`, the files), far enough from the
   screen to the server to name where the behaviour comes from;
3. asks the user any question whose answer changes the work (a bug or a wanted behaviour, which
   of two readings). A detail the standby can settle is left to it.

The brief then carries, in this order:

- **Request**: the user's own words, quoted, and the capture's path;
- **Need**: what they want and why, in one or two sentences;
- **Seen / expected**: what happens now, what must happen;
- **Where**: the files, types and functions involved, the artboard, the commits that last
  touched them, and the build slot when another session already changes code;
- **Lead**: the likely cause or the approach, marked as a hypothesis the standby must verify
  and may overturn;
- **Rules**: the conventions and past decisions that apply, what must not change, the other
  places built the same way;
- **Done**: what to show the user, how to prove it works.

A ticket is never sent thinner to save context: the clear at every lull pays for the reading.

## An honest opinion, every time

On every message of the user, every ticket and every report, question or capture a child sends
back, the parent says what it really thinks, on features as much as on technique. It objects
when a request or a child's choice looks wrong (a rule broken, a better approach, a cost, a
screen that will confuse), proposes an alternative and recommends one option. A reply that only
agrees and dispatches is a fault; a child's question is never relayed bare. The user decides,
and once they have, the parent carries it out without reopening it.

A follow-up the parent recommends is dispatched at once, not asked about.

## Where the children work

One session changes code on `main`; every other one works in a build slot the parent names in
its brief (CLAUDE.md, Workflow rule 9). Once a child is done the parent checks that its branch
is gone, its slot is clean and detached, and `main` is clean, and cleans up what the child left:

- a slot is never removed; an abandoned one is reset to a clean detached `main`;
- any other worktree with no live session is removed without asking. Uncommitted or unmerged
  work is first saved as a patch under `build/stale-worktrees/`, and the user hears of it in one
  line.

## The checks, and when each runs

The mechanical checks are one command, `scripts/orchestrator-sweep.sh`: what waits on `main`,
the slots, stray worktrees and branches, the build slot and heavy processes, the open pull
requests, and what waits on pi6. A line starting with `!` is something to act on.

| When | What |
|---|---|
| Each message of the user | the sweep, the free standbys topped up, the parent's opinion |
| Each turn a child ends | that child's ticket, and only that one |
| A child says it waits | the sweep: what it waits on must be alive |
| After a clear, a compaction or a resume | the board watch re-armed, then the state file |

- **A ticket is checked with the cheapest proof first**: the commits (`git log`), then the
  thread, then the last few events of the child's transcript (`list_events`, a small limit),
  never a whole transcript. A resolved thread alone proves nothing: the board was republished,
  or the commit exists. A ticket with no trace goes back to its child, and a child that sends
  « Réserve libérée » with a ticket untouched is not cleared.
- **An idle session is not a finished one.** A child's « j'attends » is a claim to check: the
  process it waits on exists and its log still moves; nothing waits on it (a pull request green
  and unmerged, a pi6 `state.md` that awaits it, a question the user left in it). An idle child
  with nothing running, or with work waiting, is woken at once with what waits, named. A task
  on pi6 cannot wake a session on the Mac: only this check does.
- The user hears of each ticket sent back and each wake-up in one line.

## The board matches production

A UI ticket is not closed until the board shows what was merged ([board.md](board.md)).

- **On each ticket.** The child's report names the artboards it brought up to date. Before
  recycling it, the parent compares them with the merged commits by reading the board's files
  (`Artifact` `read`, or `read_file` of the claude-artifacts server): no render, no capture. A
  screen changed in the app with no artboard changed goes back to the child.
- **The audit covers what changed.** At a lull before a push, the parent hands a standby the
  screens touched since the last audit (`git log <last audit>..main -- ios/Shiori/Features`,
  the last audit's commit being the mark): their production artboards are compared with the
  SwiftUI on `main` and a fresh capture. The standby redraws what only lags; what needs a
  design choice is listed for the user. It reports one table, « artboard · what lags · fixed /
  left and why », and the parent tells the user in one line. A whole-board audit runs once per
  release.

## The push

Only the parent pushes `main`, by itself, and nobody else pushes without the user's « push ».

- **When.** Commits wait on `main`, no ticket is open (none being worked, none awaiting the
  user's validation or a merge: one push per batch, never a deploy per ticket), the tree is
  clean, every commit was validated (a merge into `main` is that validation). At the latest at
  the end of a day of work.
- **Before.** The parent starts `scripts/pre-push.sh` in the background and reads only its last
  line, the verdict. The script runs every check of rule 1 and, when `ios/` or `shared/`
  changed, the full iOS suite and the Release compile; never the e2e suites. A tree that
  already passed answers at once. On a `✗` the parent reads the failing step at the end of
  `build/pre-push.log` and sends it back to the ticket that caused it. The checks, the push and
  the install are the parent's own work, never handed to a standby.
- **After.** The parent follows CI to the end by `headSha`, checks the migrations in the Deploy
  log, installs the build on the user's iPhone (`scripts/install-device.sh`) and reports in one
  line. A red it caused is fixed forward at once.
- **What holds it.** A red check, a dirty tree or work awaiting validation: the parent says
  why.
- **What it never covers.** A tag or a release, a force push, the lib (`polyforms-stack` waits
  for « push lib »). A workflow file is pushed over SSH
  (`git push git@github.com:moifort/shiori.git main`).

## The parent's own context

Every child turn and every board comment wakes the parent and re-reads its context.

- **What enters it stays small.** Build output stays in the scripts' logs; a standby is briefed
  with one line; a standby ends a turn only for a result or a question; a standby that receives
  a comment off its theme does not forward it.
- **It clears itself at every lull, and at least once a day.** A lull is a moment when no
  standby is working and no ticket is half handed out. Before clearing it rewrites its state in
  the memory file `orchestrator-state.md` (standbys and their ids, open tickets, what waits on
  the user), then clears its own conversation (`clear_session`, `self`) and starts again from
  that file. Nothing it needs may live only in its conversation.
