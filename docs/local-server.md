# The local server

`bun run local` starts the whole of Boukin on the machine: the server of the checkout, compiled, its own
Auth and Firestore emulators, several accounts, a real library, and simulated models. Nothing reaches
production and nothing is billed. It takes about 450 MB, and refuses to start when the machine lacks the
memory.

| On pi6 | Until the first request is answered |
|---|---|
| A start | 8 to 9 seconds |
| A start with the server changed | 11 to 12 seconds |
| `--rebuild` | 7 seconds, 1 of them without an answer |
| The first start of the day, which writes its data | 22 seconds |
| The first start on a machine, which prepares the emulators | 1 minute |

The permanent site makes the day's first start just after midnight: the others then find its data.

How it is kept that fast: Bun compiles the server in place of Rollup (`scripts/local/build.ts`), the
emulators are started without the Firebase CLI (`scripts/local/emulators.ts`), everything starts at once,
and the compiled server, the emulators and the day's data are kept in `~/.cache/boukin-local`.

It runs natively, without Docker, on pi6 and on the Mac: `bun` and a JDK are all it needs. The real library
is an anonymised copy kept outside the repository, `~/.claude/taches-donnees/shiori-e2e-android/owner-library.json.gz`,
made on pi6 and copied to the Mac (mode 600, never committed). Without it, account c has no library.
A first start of the day takes about 17 seconds on the Mac.

## Using it

```sh
bun run local                      # until Ctrl-C, two hours at most (--hours 8 for longer)
bun run local '<command>'          # the command against it, then stops with the command's exit code
bun run local --rebuild            # this checkout's code in the running server, its data kept
bun run local:ask c '{ me { firstName } }'          # one GraphQL request as an account
bun scripts/e2e-check.ts shiori.e2e.c@gmail.com --pages   # as the command: every page of the library
```

Each start takes a free space of its own, ports and data: several sessions work side by side, and one that
deletes an account or runs a migration touches nobody else's. Everything is thrown away at the end.

| Account | What it is |
|---|---|
| `shiori.e2e.c@gmail.com` | the real library, Premium, friend of E2E-B |
| `shiori.e2e.b@gmail.com` | the seed's small library, Premium |
| `shiori.e2e.d@gmail.com` | E2E-B's books, no subscription: what the wall shows |
| `shiori.e2e.a@gmail.com` | nobody yet: the sign-up and the onboarding |

The password is `e2e-password`. A browser on the server's address opens Apollo Sandbox as the real
library's reader, without signing in. What the start prints also gives the two lines that point an
Android phone or an iOS simulator at it.

## The simulated models

Gemini and Claude are played by `scripts/local/ai.ts`, called through the server's own requests, retries
and parsing: every feature that asks a model runs to its end. The answer has the shape asked for, about
the book the prompt names, and says it is simulated. It proves the code and the screens, never the
quality of a real answer. How it behaves changes while the server runs:

```sh
curl -X POST http://127.0.0.1:<ai port>/mode/slow     # normal, slow, down, garbled, refused
```

`refused` is a spending cap reached: the server then asks nothing for fifteen minutes, as in production.
A new step needs nothing here unless its answer must be more than the shape's: `ai-answers.ts`.

The simulator's address and the browser's sign-in exist only in a development build, the one of
`scripts/local/build.ts` and `bun run dev`: a production build has neither. The free catalogues (BnF, Open Library, Amazon's covers) are the real
ones.

## What a change is tried on

1. The checks of CLAUDE.md, Workflow 1.
2. **A change to the server**: `bun run local 'bun scripts/e2e-check.ts shiori.e2e.c@gmail.com --pages'`
   before the commit. Every query of the apps and every page of a real library answer, or it says which do
   not. A migration is run there first. On a host without the library, the same as `shiori.e2e.b@gmail.com`.
3. **A change to a screen**: `scripts/local-app.sh` opens the app on the simulator, signed in on the
   checkout's own server, and that is what is checked and captured, a query not deployed yet included
   ([ios-guide.md](ios-guide.md#captures-the-simulator-on-the-local-server)). It leaves the server up, two
   hours at most: `bun run local --rebuild` puts a change of `server/` in it.
4. The night's end-to-end suites start their own stack on ports 3000, 8080 and 9099, which no space takes.

## The permanent site

`main` is always up on pi6, at `http://<pi6>:3100/graphql`, on the home network only: to look, never
to work, a session having its own space. It follows a merge within five minutes, its data kept, and starts
afresh every night, just after midnight. It is a service of the user's session, in a clone nobody edits:

```sh
git clone https://github.com/moifort/boukin.git ~/.local/share/boukin-local
cp ~/.local/share/boukin-local/scripts/local/boukin-local.service ~/.config/systemd/user/
systemctl --user enable --now boukin-local     # journalctl --user -u boukin-local -f
```

The emulators check nothing and the library is somebody's: these ports are never opened to the internet.
