import { describe, expect, test } from 'bun:test'
import {
  AndroidFastDriver,
  decodeProtoFields,
  encodeInt,
  encodeString,
  findMatchingNodes,
  FlowRunner,
  grpcFrame,
  isSamePage,
  parseHierarchy,
  parsePercentPoint,
  pickNode,
  rawScreenToPng,
  screenSignature,
} from './fast-runner'

describe('fast-runner protobuf framing', () => {
  test('encodes and decodes varint and string fields inside a gRPC frame', () => {
    const payload = Buffer.concat([encodeInt(1, 1080), encodeInt(2, 2400), encodeString(3, 'hello')])
    const framed = grpcFrame(payload)
    const fields = decodeProtoFields(framed)
    expect(fields.get(1)?.[0]).toBe(1080)
    expect(fields.get(2)?.[0]).toBe(2400)
    expect((fields.get(3)?.[0] as Buffer).toString('utf8')).toBe('hello')
  })
})

describe('fast-runner XML hierarchy & selectors', () => {
  const sampleXml = `
    <hierarchy rotation="0">
      <node text="" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]" clickable="false">
        <node text="ABONNEMENT" class="android.widget.TextView" bounds="[40,200][400,260]" clickable="false"/>
        <node text="Tout" class="android.widget.TextView" bounds="[40,320][180,380]" clickable="false"/>
        <node text="Tout" class="android.widget.Button" bounds="[40,520][220,600]" clickable="true"/>
        <node text="Déc. 2026" class="android.widget.TextView" bounds="[40,700][260,750]" clickable="false"/>
        <node text="Décembre 2026" class="android.widget.TextView" bounds="[40,860][420,920]" clickable="false"/>
        <node text="" content-desc="Bel-Ami, Guy de Maupassant" class="android.view.View" bounds="[40,940][340,1360]" clickable="true"/>
        <node text="Où &amp; quand" class="android.widget.TextView" bounds="[40,1420][340,1480]" clickable="false"/>
      </node>
    </hierarchy>
  `

  test('unescapes XML entities and parses bounds', () => {
    const nodes = parseHierarchy(sampleXml)
    const target = pickNode(nodes, 'Où & quand', 1080, 2400)
    expect(target).not.toBeNull()
    expect(target?.bounds.cx).toBe(190)
    expect(target?.bounds.cy).toBe(1450)
  })

  test('matches text regex case-insensitively like Maestro', () => {
    const nodes = parseHierarchy(sampleXml)
    expect(pickNode(nodes, 'Abonnement', 1080, 2400)?.text).toBe('ABONNEMENT')
    expect(pickNode(nodes, '(?i)abonnement', 1080, 2400)?.text).toBe('ABONNEMENT')
  })

  test('prefers clickable without index, preserves top-to-bottom order with explicit index', () => {
    const nodes = parseHierarchy(sampleXml)
    const defaultPick = pickNode(nodes, 'Tout', 1080, 2400)
    expect(defaultPick?.clickable).toBe(true)
    expect(defaultPick?.bounds.y1).toBe(520)

    const indexedZero = pickNode(nodes, { text: 'Tout', index: 0 }, 1080, 2400)
    expect(indexedZero?.bounds.y1).toBe(320)
    const indexedOne = pickNode(nodes, { text: 'Tout', index: 1 }, 1080, 2400)
    expect(indexedOne?.bounds.y1).toBe(520)
  })

  test('resolves relative below selector preferring clickable element below full month header', () => {
    const nodes = parseHierarchy(sampleXml)
    const cover = pickNode(nodes, { below: '[A-Za-zÀ-ÿ]{4,} 20\\d\\d' }, 1080, 2400)
    expect(cover?.contentDesc).toBe('Bel-Ami, Guy de Maupassant')
    // Full-month regex must not match abbreviated "Déc. 2026"
    const headers = findMatchingNodes(nodes, '[A-Za-zÀ-ÿ]{4,} 20\\d\\d', 1080, 2400)
    expect(headers.map((n) => n.text)).toEqual(['Décembre 2026'])
  })
})

describe('fast-runner utilities & conditional flow execution', () => {
  test('parses percent and pixel points', () => {
    expect(parsePercentPoint('50%, 25%', 1080, 2400)).toEqual([540, 600])
    expect(parsePercentPoint('100, 200', 1080, 2400, 10, 20)).toEqual([110, 220])
  })

  test('does not evaluate evalScript inside a skipped conditional runFlow', async () => {
    const emptyXml = `<hierarchy><node text="Accueil" bounds="[0,0][200,100]" clickable="true"/></hierarchy>`
    const nodes = parseHierarchy(emptyXml)
    const fakeDriver = {
      width: 1080,
      height: 2400,
      screen: async () => ({ nodes, rest: true }),
    }
    const runner = new FlowRunner(fakeDriver as never, '/tmp/fast-runner-test')
    await runner.runCommands(
      [
        { evalScript: '${output.readBefore = 0}' },
        {
          runFlow: {
            when: { visible: 'LUS EN .*' },
            commands: [{ evalScript: '${output.readBefore = parseInt(maestro.copiedText)}' }],
          },
        },
      ],
      '/tmp',
      {},
    )
    expect(runner.output.readBefore).toBe(0)
    expect(Number.isNaN(runner.output.readBefore)).toBe(false)
  })
})

describe('fast-runner waits for the screen instead of a fixed delay', () => {
  const screen = (y: number, clock = '10:00') =>
    parseHierarchy(`<hierarchy>
      <node text="${clock}" package="com.android.systemui" bounds="[0,0][100,50]"/>
      <node text="Compte A" package="app" bounds="[0,${y}][400,${y + 100}]" clickable="true"/>
    </hierarchy>`)

  test('the signature follows what moves in the app, never the status bar', () => {
    expect(screenSignature(screen(100))).not.toBe(screenSignature(screen(140)))
    expect(screenSignature(screen(100, '10:00'))).toBe(screenSignature(screen(100, '10:01')))
  })

  test('a tap lands where the element comes to rest, not where it was first read', async () => {
    const readings = [screen(900), screen(600), screen(300), screen(300)]
    const taps: [number, number][] = []
    const driver = {
      width: 1080,
      height: 2400,
      viewHierarchy: async () => readings.shift() ?? screen(300),
      screen: async () => ({ nodes: readings.shift() ?? screen(300), rest: false }),
      state: async () => '1 app/Main',
      waitForChange: async () => {},
      tap: async (x: number, y: number) => {
        taps.push([x, y])
      },
    }
    await new FlowRunner(driver as never, '/tmp/fast-runner-test').runCommands(
      [{ tapOn: 'Compte A' }],
      '/tmp',
      {},
    )
    expect(taps).toEqual([[200, 350]])
  })

  test('a name drawn before its link is tapped once it is a link', async () => {
    const name = (isLink: boolean) =>
      parseHierarchy(
        `<hierarchy><node text="Beth Brower" package="app" bounds="[0,0][200,50]" clickable="${isLink}"/></hierarchy>`,
      )
    let looks = 0
    let looksAtTap = 0
    const driver = {
      width: 1080,
      height: 2400,
      screen: async () => ({ nodes: name(++looks > 3), rest: true }),
      state: async () => '1 app/Main',
      waitForChange: async () => {},
      tap: async () => {
        looksAtTap = looks
      },
    }
    const runner = new FlowRunner(driver as never, '/tmp/fast-runner-test')
    await runner.runCommands([{ tapOn: 'Beth Brower' }], '/tmp', {})
    expect(looksAtTap).toBe(4)
  })

  const opening = async (lostTaps: number, tapOn: unknown) => {
    let taps = 0
    const driver = {
      width: 1080,
      height: 2400,
      viewHierarchy: async () => screen(300),
      screen: async () => ({ nodes: taps > lostTaps ? [] : screen(300), rest: true }),
      state: async () => '1 app/Main',
      waitForChange: async () => {},
      tap: async () => {
        taps++
      },
    }
    const runner = new FlowRunner(driver as never, '/tmp/fast-runner-test')
    runner.lostTapMs = 5
    await runner.runCommands([{ tapOn }], '/tmp', {})
    return taps
  }

  test('a lost tap is made again, twice at most, only where the flow allows it', async () => {
    const allowed = { text: 'Compte A', retryTapIfNoChange: true }
    expect(await opening(0, allowed)).toBe(1)
    expect(await opening(1, allowed)).toBe(2)
    expect(await opening(9, allowed)).toBe(3)
    expect(await opening(1, 'Compte A')).toBe(1)
  })

  test('a page that shows what was tapped at the same place is another page', () => {
    const at = (text: string, y: number) =>
      parseHierarchy(
        `<hierarchy><node text="${text}" package="app" bounds="[0,${y}][100,${y + 40}]" /></hierarchy>`,
      )
    const series = [...at('TOMES', 300), ...at('Tome 1', 1446), ...at('Tome 2', 1500), ...at('Trier', 1700)]
    const book = [...at('Lu', 812), ...at('Tome 2', 1500), ...at('Informations', 1618)]
    expect(isSamePage(series, book)).toBe(false)
    expect(isSamePage(series, series)).toBe(true)
    expect(isSamePage(series, series.slice(1))).toBe(true)
  })

  describe('a phone mirrored by another tool', () => {
    /** Answers `dumpsys window` as the phone does, through the very `grep` of the command. */
    const driverSeeing = (focuses: string[]) => {
      const driver = new AndroidFastDriver('serial')
      driver.appId = 'com.polyforms.shiori.app.e2e'
      driver.adbShellAsync = async (cmd) => {
        const wanted = /grep -m1 '?(mCurrentFocus[^';]*)'?/.exec(cmd)?.[1] ?? ''
        const line = focuses.find((focus) => focus.includes(wanted))
        return ['Total frames rendered: 42', line].filter(Boolean).join('\n')
      }
      return driver
    }
    const app = 'mCurrentFocus=Window{1a2b u0 com.polyforms.shiori.app.e2e/com.polyforms.shiori.MainActivity}'

    test('is at rest although the mirror, listed first, has no focus', async () => {
      const driver = driverSeeing(['mCurrentFocus=null', app])
      expect(await driver.quiet(50)).toEqual({
        rest: true,
        state: '42 1a2b u0 com.polyforms.shiori.app.e2e/com.polyforms.shiori.MainActivity',
      })
      expect(driver.blindLooks).toBe(0)
    })

    test('says so when no display has a focused window', async () => {
      const driver = driverSeeing(['mCurrentFocus=null'])
      expect((await driver.quiet(0)).rest).toBe(false)
      expect(driver.blindLooks).toBe(driver.looks)
    })
  })

  describe("the owner's own Boukin on the same phone", () => {
    const phone = (staysInFront = false) => {
      const driver = new AndroidFastDriver('test')
      driver.appId = 'com.polyforms.shiori.app.e2e'
      const launched: string[] = []
      driver.state = async () =>
        launched.length > 0 && !staysInFront
          ? '7 w u0 com.polyforms.shiori.app.e2e/com.polyforms.shiori.MainActivity'
          : '7 w u0 com.polyforms.shiori.app/com.polyforms.shiori.MainActivity'
      driver.launchApp = async (appId) => {
        launched.push(appId)
      }
      driver.viewHierarchy = async () =>
        parseHierarchy(`<hierarchy>
          <node text="Réglages" package="com.polyforms.shiori.app" bounds="[0,0][100,50]" clickable="true"/>
          <node text="Accueil" package="com.polyforms.shiori.app.e2e" bounds="[0,60][100,90]"/>
        </hierarchy>`)
      return { driver, launched }
    }

    test('is never read: the app under test comes back over it', async () => {
      const { driver, launched } = phone()
      const { nodes } = await driver.screen()
      expect(launched).toEqual(['com.polyforms.shiori.app.e2e'])
      expect(nodes.map(({ text }) => text)).toEqual(['Accueil'])
    })

    test('stops the journey when it stays in front', async () => {
      const { driver } = phone(true)
      expect(driver.screen()).rejects.toThrow("The owner's app stays in front")
    })
  })

  test('a raw capture becomes a valid PNG', async () => {
    const raw = Buffer.alloc(16 + 2 * 1 * 4, 0xff)
    raw.writeUInt32LE(2, 0)
    raw.writeUInt32LE(1, 4)
    raw.writeUInt32LE(1, 8)
    const png = await rawScreenToPng(raw)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2, 1])
    expect(rawScreenToPng(Buffer.alloc(20))).rejects.toThrow()
  })
})
