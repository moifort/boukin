#!/usr/bin/env bun
/** Saves the seeded emulators as a reusable snapshot for the rest of the day (`scripts/local.ts`). */
import { saveSnapshot } from './cache'

const [hubPortArg, targetDir] = process.argv.slice(2)
const hubPort = Number(hubPortArg)
if (!hubPort || !targetDir) throw new Error('usage: save-snapshot.ts <hubPort> <targetDir>')
await saveSnapshot(hubPort, targetDir)
