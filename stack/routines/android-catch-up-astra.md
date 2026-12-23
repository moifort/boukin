---
id: android-catch-up-astra
scope: project
runtime: server
cadence: "0 4 * * *"
title: "Boukin Android catch-up by Astra (nightly)"
---

Nightly Android catch-up of Boukin (repository `/Users/thibaut/Code/boukin`), ported by
Astra. The [android-catch-up](android-catch-up.md) routine with one change: the Kotlin is written
by Astra (OpenAI's `gpt-6.3-astra`, in the `holyastra` container), not by this session. This
session runs on Claude and orchestrates: it picks the iOS commits to port, briefs Astra, checks
every port against its iOS commit, regenerates what needs Bun, opens the pull request, has Astra
fix a red check, merges once every check is green and watches `main`. Report in the person's
language.

Requires `templates/pi6/holyastra/` installed and signed in on a ChatGPT plan, its clone of the
repository, and its client script `astra.sh` in the Claude container. Without it, report that,
write the end-to-end marker (step 6) and stop.

The routine runs on a server (a Docker host with Claude Code and Remote Control, no Xcode, no
Android SDK, no emulator): Android is built, linted and tested by CI only. Never try to install
the SDK, here or in `holyastra`.

## Standing authorisation
The person authorised this routine to have Astra push branches named `astra/android-<date>` (and
`astra/android-<date>-fix`), to push to those branches from this session, to open pull requests
from them, to **merge such a pull request once every one of its checks is green**, and to watch
`main` after. Nothing else: never push to `main` directly, never merge a red, pending or partial
pull request, never tag, never release, never deploy by hand. This routine is the one place
Android code is written outside a release; feature and fix sessions still leave `android/` alone.
A release still waits for the person's test on their own phone
([19-android](../rules/19-android.md)). Every other rule of the project's `CLAUDE.md` and of the
stack rules applies.

## Talking to Astra
`/opt/taches/astra.sh run --model gpt-6.3-astra --effort high --mode accept-edits --timeout 120m --json < brief.md`
writes in Astra's own clone (`/workspace/boukin` of `holyastra`), never in this one; its
hook lets it push `astra/*` branches only. `/opt/taches/astra.sh sync` puts its clone back on a
clean `origin/main` and erases anything unpushed; `/opt/taches/astra.sh usage` reads the quota;
`/opt/taches/astra.sh free` says whether Astra may run without billing credits;
`/opt/taches/astra.sh models` lists the exact model names (take the latest `*-astra` if
`gpt-6.3-astra` is gone). Runs wait for any Neon run (one runner at a time). Each run is a fresh
conversation: every brief carries the whole context it needs. The answer is the last
`agent_message` of the JSON lines; `turn.completed` carries the tokens, noted in the state file.
`holyastra` has no Bun: Astra cannot run the project's scripts, this session does.

## State between nights
`<data dir>/state.md` (persistent across runs) holds the last iOS commit ported (`ported-up-to:
<sha>`), the pull requests opened with their outcome, the iOS commits skipped with why, and the
tokens and quota of each Astra run. On the first run, start from the `ported-up-to` of the
[android-catch-up](android-catch-up.md) state if there is one, else from the last commit of
`main` that touched `android/` (`git log -1 --format=%H origin/main -- android`). Read it first;
rewrite it last.

## 1. Last night's pull request
- `git fetch origin`. The previous `astra/android-*` or `claude/android-*` pull request: merged
  and green on `main`, still open (its session still running in `tmux ls` is left alone), or red
  with its session gone, in which case tonight picks it up on the same branch rather than opening
  a new one (step 4.1).
- **One open Android catch-up pull request at a time.** While one is open and not picked up, no
  new one.

## 2. What to port
`git log --reverse --format='%H %s' <ported-up-to>..origin/main -- ios shared`. Keep the commits
that change the app's behaviour, screens, strings or GraphQL operations. Skip, and list with
why: iOS only plumbing (Xcode project, signing, iOS CI, previews, snapshot fixtures), docs,
commits already ported by hand (their Android counterpart already on `main`), and features the
Android guide says Android does not have. Nothing to port: report it in one line, write the
marker (step 6) and stop.

Quota first: `/opt/taches/astra.sh free`. Astra never works on credits. A non-zero exit (a window
at 95 % or more, a limit reached, or the quota unreadable) means tonight this session ports
itself, as the [android-catch-up](android-catch-up.md) routine does, on the same
`astra/android-<date>` branch and through the same steps; say so in the report and the pull
request. The check is repeated before every later run (a retry, a fix round): spent, this
session takes the step over.

## 3. Port
1. **Brief** (`<data dir>/brief-<date>.md`, rewritten each night): the repository and its
   `CLAUDE.md`, `docs/android-guide.md` (mapping table, conventions) and the stack rule
   `19-android` to read first; the branch to create from `origin/main`,
   `astra/android-<date>`; the kept commits, oldest first, each with its sha, subject and what to
   port, to be read with `git show <sha> -- ios shared`; the mirror rule (the Kotlin file of the
   same name, the guide's conventions; a moved or renamed shared GraphQL fragment needs its
   Kotlin users updated); **one commit per ported iOS commit** (conventional commit, English,
   scope of the iOS one, body saying what was ported, trailers `Ports <short sha>` and
   `Co-Authored-By: Astra (gpt-6.3-astra) <noreply@openai.com>`); what not to touch (anything
   outside `android/`, the strings asset `android/…/assets/strings.json` which this session
   regenerates, the changelogs, `main`); push the branch at the end, open no pull request; the
   answer to give: each commit ported with its port's sha, each one not ported with why, and
   anything uncertain.
2. `/opt/taches/astra.sh sync`, then the run above with the brief. A run that fails or times out
   is retried once with a brief narrowed to what is left; failing again, report and stop
   (`ported-up-to` unchanged).
3. **Check every port here**, in a worktree on Astra's branch:
   `git -C /Users/thibaut/Code/boukin fetch origin astra/android-<date>` then
   `git -C /Users/thibaut/Code/boukin worktree add build/wt-android-<date> origin/astra/android-<date> -B astra/android-<date>`;
   `bun install`. Every kept commit has its port commit (`Ports <sha>`), nothing outside
   `android/` changed, each port does what its iOS commit does (read both diffs side by side).
   Regenerate the strings (`bun scripts/android-strings.ts`) and commit them if they changed
   (`chore(android): strings`), run `bun scripts/check-android-components.ts`, and the server
   checks if a shared file changed. A port that is wrong or missing goes back to Astra with what
   is wrong (step 3.2, same branch), at most twice; still wrong, drop its commit
   (`git revert` or leave it unported), list it, and do not move `ported-up-to` past it.
   Work inline, never a subagent; never write the Kotlin yourself, unless `astra.sh free` refused
   Astra (step 2).
4. Push the branch, open the pull request (`gh pr create`, title `feat(android): catch up with
   iOS up to <short sha>`, body listing each iOS commit ported and each one skipped with why, and
   saying the port is Astra's).

## 4. CI, merge, main
1. Every check starts by itself on the pull request (Build Android: components check, lint, unit
   tests, debug build). `gh pr checks <number> --watch`. A red check: `gh run view <id>
   --log-failed`, and a brief to Astra on the same branch: the failing log, the fix to make at
   its cause (a lint error at its cause, never a baseline), `git pull` first since this session
   may have pushed. Then step 3.3 for the new commits, push, watch again. At most **8 rounds**;
   still red after that, leave the pull request open with the last error in a comment, keep
   `ported-up-to` unchanged, and stop.
2. **All green: merge.** Every check passed, none pending or failed. `main` moved meanwhile:
   rebase on `origin/main` here, push (`--force-with-lease`, this branch only), watch again; a
   conflicting rebase is aborted and reported, never forced. Then
   `gh pr merge <number> --squash --delete-branch`.
3. **Watch `main` to the end**: the runs of the merge commit (find them by `headSha` in
   `gh run list --branch main --json databaseId,headSha,name,status,conclusion`), each to its
   conclusion. A red caused by the port is fixed forward by Astra on `astra/android-<date>-fix`
   through the same steps, or reverted by a pull request if not green within 2 rounds. A red
   unrelated to the port is reported, not touched.
4. Set `ported-up-to` to the last iOS commit ported, remove the worktree, `astra.sh sync`,
   rewrite the state file.

## 5. Report
Short, in the person's language: the iOS commits ported and skipped (with why), what Astra got
wrong and had to redo, the pull request and its outcome (merged and green on `main`, red,
reverted), the tokens of tonight's runs and the quota left, how far Android now lags (`git log
--oneline <ported-up-to>..origin/main -- ios shared | wc -l`), and anything that failed. Android
screens changed tonight are listed: the person tests them on their phone before the next release.

## 6. Hand over to the end-to-end tests
As in [android-catch-up](android-catch-up.md#6-hand-over-to-the-end-to-end-tests): last of all,
every night, whatever happened above, when the project runs the [e2e-nightly](e2e-nightly.md)
routine, write `<data dir>/done` (today's date, then how the night ended), once Build Android of
the merge commit on `main` is green when a pull request was merged.

## Back to Claude
The project's task copies [android-catch-up](android-catch-up.md) again in place of this
routine; the state file is read as is (`ported-up-to` carries over). An open
`astra/android-*` pull request is finished by this routine first, or closed.
