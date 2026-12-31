import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

// What a phone is not needed for: a flow that does not parse, asks the runner for a command it does
// not know, calls a missing file or is left out of the order fails here, not in the night's suite.

const FLOWS = join(import.meta.dir, 'flows')
const runner = readFileSync(join(import.meta.dir, 'fast-runner.ts'), 'utf8')
const known = new Set([...runner.matchAll(/^ {8}case "(\w+)": \{$/gm)].map(([, name]) => name))

const yamlIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => join(folder, file))

const files = yamlIn(FLOWS).filter((file) => !file.endsWith('config.yaml'))

type Command = string | Record<string, unknown>
type Header = { name?: string; onFlowStart?: Command[]; onFlowComplete?: Command[] }

const parse = (file: string) => {
  const documents = Bun.YAML.parse(readFileSync(file, 'utf8')) as unknown
  if (!Array.isArray(documents) || documents.length !== 2 || !Array.isArray(documents[1]))
    throw new Error(`${relative(FLOWS, file)}: a header, then a list of commands`)
  return { header: documents[0] as Header, commands: documents[1] as Command[] }
}

type Used = { name: string; value: unknown }

const everyCommand = (commands: Command[]): Used[] =>
  commands.flatMap((command) => {
    if (typeof command === 'string') return [{ name: command, value: undefined }]
    const [name, value] = Object.entries(command)[0] ?? ['(empty)', undefined]
    const nested = (value as { commands?: Command[] } | null)?.commands
    return [{ name, value }, ...(Array.isArray(nested) ? everyCommand(nested) : [])]
  })

const calledBy = ({ name, value }: Used) => {
  if (name !== 'runFlow') return undefined
  return typeof value === 'string' ? value : (value as { file?: string }).file
}

describe('the flows', () => {
  test('the commands the runner knows are read from its source', () => {
    expect(known.has('tapOn')).toBe(true)
    expect(known.has('runFlow')).toBe(true)
  })

  test.each(files.map((file) => [relative(FLOWS, file), file]))(
    '%s uses known commands and existing files',
    (_, file) => {
      const { header, commands } = parse(file)
      const used = everyCommand([
        ...(header.onFlowStart ?? []),
        ...commands,
        ...(header.onFlowComplete ?? []),
      ])
      expect(used.map(({ name }) => name).filter((name) => !known.has(name))).toEqual([])
      const called = used.flatMap((command) => calledBy(command) ?? [])
      expect(called.filter((path) => !existsSync(join(dirname(file), path)))).toEqual([])
    },
  )

  // A page still sliding in shows its menu's button before the button takes a tap.
  test.each(files.map((file) => [relative(FLOWS, file), file]))(
    "%s waits for what the page shows between a tap and its menu's",
    (_, file) => {
      const { header, commands } = parse(file)
      const steps = everyCommand([
        ...(header.onFlowStart ?? []),
        ...commands,
        ...(header.onFlowComplete ?? []),
      ]).filter(({ name }) => name !== 'takeScreenshot')
      const isMenu = ({ name, value }: Used) => name === 'tapOn' && value === "Plus d'actions"
      const unwaited = steps.filter((step, index) => {
        const before = steps[index - 1]
        return isMenu(step) && before && ['tapOn', 'back'].includes(before.name)
      })
      expect(unwaited).toEqual([])
    },
  )

  // The next journey may start with a "back", which closes an app still opening and uncovers
  // whatever lies under it, the owner's own Boukin included.
  test('no journey ends on a launch it does not wait for', () => {
    const last = (file: string) => everyCommand(parse(file).commands.slice(-1)).at(-1)?.name
    const unwaited = files.filter((file) => dirname(file) === FLOWS && last(file) === 'launchApp')
    expect(unwaited.map((file) => relative(FLOWS, file))).toEqual([])
  })

  // One red journey must not leave its book behind and turn the next ones red.
  test('every journey that scans Bel-Ami puts it away however it ends', () => {
    const calls = (commands: Command[] = []) =>
      everyCommand(commands).flatMap((command) => calledBy(command) ?? [])
    const scans = files.filter((file) => {
      const { commands } = parse(file)
      const picksPhoto = everyCommand(commands).some(({ value }) => value === 'Choisir une photo')
      return (
        dirname(file) === FLOWS &&
        (picksPhoto || calls(commands).includes('common/scan-bel-ami.yaml'))
      )
    })
    expect(scans.length).toBeGreaterThan(0)
    const leftBehind = scans.filter(
      (file) => !calls(parse(file).header.onFlowComplete).includes('common/forget-bel-ami.yaml'),
    )
    expect(leftBehind.map((file) => relative(FLOWS, file))).toEqual([])
  })

  test('every journey is in the order once, and the order names nothing else', () => {
    const config = Bun.YAML.parse(readFileSync(join(FLOWS, 'config.yaml'), 'utf8')) as {
      executionOrder: { flowsOrder: string[] }
    }
    const names = files
      .filter((file) => dirname(file) === FLOWS)
      .map((file) => parse(file).header.name ?? relative(FLOWS, file))
    expect([...config.executionOrder.flowsOrder].sort()).toEqual(names.sort())
  })
})
