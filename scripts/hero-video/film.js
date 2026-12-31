/** Draws the ending: the phone hops, lights up on the library, rises, and the heroes look out. */
import {
  CAT_AT,
  COVER_FALL,
  COVER_STEP,
  COVERS,
  COVERS_AT,
  ENDING,
  FPS,
  HEIGHT,
  HEROES,
  HOPS,
  LIFT,
  LIGHT_UP,
  NAME_AT,
  RUMBLE,
  SETTLE,
  WIDTH,
  WORDS,
} from './timeline.js'

const clamp = (x) => Math.min(1, Math.max(0, x))
const progress = (t, at, length) => clamp((t - at) / length)
const mix = (a, b, k) => a + (b - a) * k
const easeOut = (x) => 1 - (1 - x) ** 3
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const overshoot = (x, s = 1.5) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2

const canvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width, height })
const image = async (src) => {
  const picture = new Image()
  picture.src = src
  await picture.decode()
  return picture
}
const [table, phone, heroes, catHead, library, icon] = await Promise.all(
  ['table.jpg', 'phone.jpg', 'heroes.png', 'cat-head.png', 'library.png', 'icon.png'].map((n) =>
    image(`/media/${n}`),
  ),
)

// The photographs are 1536x2752: the frame shows their full width.
const PLATE = WIDTH / 1536
const PLATE_TOP = (HEIGHT - 2752 * PLATE) / 2
const onFrame = ([x, y]) => [x * PLATE, y * PLATE + PLATE_TOP]
const LYING = [
  [644, 1747],
  [891, 1747],
  [964, 2307],
  [564, 2307],
].map(onFrame)

const blurred = (radius) => {
  const copy = canvasOf(WIDTH, HEIGHT)
  const c = copy.getContext('2d')
  c.filter = `blur(${radius}px)`
  c.drawImage(table, -40, PLATE_TOP - 70, WIDTH + 80, 2752 * PLATE + 140)
  return copy
}
const softRoom = blurred(9)
const dimRoom = blurred(26)

const phoneCutout = (() => {
  const cut = canvasOf(1536, 2752)
  const c = cut.getContext('2d')
  c.filter = 'blur(1.2px)'
  c.translate(420, 1650)
  c.fill(
    new Path2D(
      'M240 90 H462 Q486 92 490 125 L553 620 Q552 660 535 680 Q510 700 480 701 H205 Q160 698 142 668 Q130 650 134 605 L208 125 Q214 92 240 90Z',
    ),
  )
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.filter = 'none'
  c.globalCompositeOperation = 'source-in'
  c.drawImage(phone, 0, 0)
  return cut
})()

// The phone seen face-on, as a flat picture: the capture inside its bezel.
const BEZEL = 44
const SCREEN = { width: 1206, height: 2622 }
const face = canvasOf(SCREEN.width + 2 * BEZEL, SCREEN.height + 2 * BEZEL)
const faceContext = face.getContext('2d')
const COLUMN = 242.4
const CELL = { width: 237, height: 354.5 }

const drawFace = (t) => {
  const c = faceContext
  c.clearRect(0, 0, face.width, face.height)
  const metal = c.createLinearGradient(0, 0, face.width, 0)
  metal.addColorStop(0, '#8b8f98')
  metal.addColorStop(0.03, '#3b3d43')
  metal.addColorStop(0.97, '#3b3d43')
  metal.addColorStop(1, '#a0a4ad')
  c.fillStyle = metal
  c.beginPath()
  c.roundRect(0, 0, face.width, face.height, 205)
  c.fill()
  c.fillStyle = '#050506'
  c.beginPath()
  c.roundRect(11, 11, face.width - 22, face.height - 22, 194)
  c.fill()
  c.save()
  c.beginPath()
  c.roundRect(BEZEL, BEZEL, SCREEN.width, SCREEN.height, 162)
  c.clip()
  c.translate(BEZEL, BEZEL)
  c.fillStyle = '#000'
  c.fillRect(0, 0, SCREEN.width, SCREEN.height)
  const part = (y, height, alpha) => {
    c.globalAlpha = alpha
    c.drawImage(library, 0, y, SCREEN.width, height, 0, y, SCREEN.width, height)
    c.globalAlpha = 1
  }
  const lit = easeOut(progress(t, LIGHT_UP, 0.35))
  part(0, 588, lit)
  part(2050, SCREEN.height - 2050, lit * mix(0.35, 1, progress(t, COVERS_AT + 0.7, 0.5)))
  COVERS.forEach(({ column, y }, index) => {
    const k = progress(t, COVERS_AT + index * COVER_STEP, COVER_FALL)
    if (k === 0) return
    const x = column * COLUMN
    const landed = overshoot(k, 1.1)
    c.save()
    c.globalAlpha = clamp(k * 4)
    c.translate(x + CELL.width / 2, mix(y - 1500, y, landed) + CELL.height / 2)
    c.rotate((1 - landed) * (column - 2) * 0.12)
    const scale = mix(1.5, 1, landed)
    c.scale(scale, scale)
    c.drawImage(
      library,
      x,
      y,
      CELL.width,
      CELL.height,
      -CELL.width / 2,
      -CELL.height / 2,
      CELL.width,
      CELL.height,
    )
    c.restore()
  })
  // A wash of light as the screen wakes.
  const flash = Math.sin(Math.PI * progress(t, LIGHT_UP, 0.45)) * 0.85
  if (flash > 0) {
    const glow = c.createRadialGradient(603, 1200, 60, 603, 1200, 1700)
    glow.addColorStop(0, `rgba(255, 250, 238, ${flash})`)
    glow.addColorStop(1, `rgba(255, 196, 110, ${flash * 0.25})`)
    c.fillStyle = glow
    c.fillRect(0, 0, SCREEN.width, SCREEN.height)
  }
  c.restore()
}

// A picture laid on any four corners: one shader reads it through the inverse projection.
const lens = canvasOf(WIDTH, HEIGHT)
const gl = lens.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true })
const program = gl.createProgram()
for (const [type, source] of [
  [
    gl.VERTEX_SHADER,
    `#version 300 es
    in vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`,
  ],
  [
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float; uniform mat3 inverse; uniform sampler2D picture; out vec4 color;
    void main() {
      vec3 p = inverse * vec3(gl_FragCoord.x, ${HEIGHT}. - gl_FragCoord.y, 1.);
      vec2 uv = p.xy / p.z; vec2 edge = fwidth(uv);
      vec2 inside = smoothstep(-edge, edge, uv) * smoothstep(-edge, edge, 1. - uv);
      color = texture(picture, uv) * inside.x * inside.y * step(0., p.z);
    }`,
  ],
]) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program, shader)
}
gl.linkProgram(program)
gl.useProgram(program)
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
gl.enableVertexAttribArray(0)
gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0)
gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic')
if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 16)

/** The projection of the unit square onto four corners (clockwise from the top left), row major. */
const projection = ([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) => {
  const [dx1, dy1, dx2, dy2] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2]
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3]
  const d = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / d
  const h = (dx1 * sy - sx * dy1) / d
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]
}
const project = ([a, b, c, d, e, f, g, h, i], [x, y]) => {
  const w = g * x + h * y + i
  return [(a * x + b * y + c) / w, (d * x + e * y + f) / w]
}
const inverted = ([a, b, c, d, e, f, g, h, i]) => {
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g]
  const det = a * A + b * B + c * C
  return [
    A,
    c * h - b * i,
    b * f - c * e,
    B,
    a * i - c * g,
    c * d - a * f,
    C,
    b * g - a * h,
    a * e - b * d,
  ].map((v) => v / det)
}
const warpFace = (corners) => {
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniformMatrix3fv(
    gl.getUniformLocation(program, 'inverse'),
    true,
    inverted(projection(corners)),
  )
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

const faceOn = (top, width) => {
  const [left, height] = [(WIDTH - width) / 2, (width * face.height) / face.width]
  return [
    [left, top],
    [left + width, top],
    [left + width, top + height],
    [left, top + height],
  ]
}
// The lying phone's outer corners: the photograph gives its screen, the bezel follows.
const [u, v] = [BEZEL / SCREEN.width, BEZEL / SCREEN.height]
const lyingScreen = projection(LYING)
const TABLE = [
  [-u, -v],
  [1 + u, -v],
  [1 + u, 1 + v],
  [-u, 1 + v],
].map((p) => project(lyingScreen, p))
const CLOSE = { top: 120, width: 900 }
const LAST = { top: 701, width: 662 }

const hopAt = (t) => {
  const hop = HOPS.find(({ at, length }) => t >= at && t < at + length)
  if (!hop) {
    const shake =
      t > RUMBLE - 0.15 && t < HOPS[0].at
        ? Math.sin(t * 95) * 4 * progress(t, RUMBLE - 0.15, 0.3)
        : 0
    return { height: 0, turn: shake * 0.0012, shake }
  }
  const x = (t - hop.at) / hop.length
  return { height: 4 * x * (1 - x) * hop.height, turn: Math.sin(Math.PI * x) * hop.turn, shake: 0 }
}

const phoneAt = (t) => {
  const settled = easeInOut(progress(t, SETTLE.at, SETTLE.length))
  const drift = 1 + 0.012 * progress(t, LIFT.at + LIFT.length, SETTLE.at - LIFT.at - LIFT.length)
  const front = faceOn(
    mix(CLOSE.top, LAST.top, settled),
    mix(CLOSE.width * drift, LAST.width, settled),
  )
  const lifted = progress(t, LIFT.at, LIFT.length)
  // The far edge leads and the near one follows, so the phone stands up before it comes closer.
  return TABLE.map(([x, y], corner) => {
    const k = easeInOut(clamp(corner < 2 ? lifted * 1.12 : (lifted - 0.1) / 0.9))
    return [mix(x, front[corner][0], k), mix(y, front[corner][1], k)]
  })
}

const film = document.querySelector('#film')
const screen = film.getContext('2d', { alpha: false })
const layer = canvasOf(WIDTH, HEIGHT)
const FONT = 'ui-rounded, system-ui'

const drawRoom = (c, t) => {
  c.drawImage(table, 0, PLATE_TOP, WIDTH, 2752 * PLATE)
  const away = easeInOut(progress(t, LIFT.at, 0.8))
  c.globalAlpha = clamp(away * 2)
  if (away > 0) c.drawImage(softRoom, 0, 0)
  c.globalAlpha = clamp(away * 2 - 1)
  if (away > 0.5) c.drawImage(dimRoom, 0, 0)
  c.globalAlpha = 1
  c.fillStyle = `rgba(14, 9, 22, ${0.45 * away})`
  c.fillRect(0, 0, WIDTH, HEIGHT)
}

const drawLyingPhone = (c, t) => {
  const { height, turn, shake } = hopAt(t)
  if (height === 0) {
    c.save()
    c.translate(shake, 0)
    // At rest the photograph's own contact shadow is the right one.
    c.beginPath()
    c.rect(320, 1160, 440, 540)
    c.clip()
    c.drawImage(phone, 0, PLATE_TOP, WIDTH, 2752 * PLATE)
    c.restore()
    return
  }
  const up = height / HOPS[0].height
  c.save()
  c.filter = `blur(${mix(8, 34, up)}px)`
  c.globalAlpha = mix(0.75, 0.32, up)
  c.fillStyle = '#1a0d04'
  c.beginPath()
  const spread = mix(0, 26, up)
  c.roundRect(405 - spread, 1240 - spread, 290 + 2 * spread, 400 + 2 * spread, 50)
  c.fill()
  c.restore()
  c.save()
  c.translate(540, 1420 - height)
  c.rotate(turn)
  c.scale(1 + up * 0.09, 1 + up * 0.09)
  c.translate(-540, -1420)
  c.drawImage(phoneCutout, 0, PLATE_TOP, WIDTH, 2752 * PLATE)
  c.restore()
}

const drawHeroes = (c, t) => {
  const scale = 1536 / WIDTH
  const strip = 3
  for (const { at, side } of HEROES) {
    if (t < at) continue
    const [from, width] = side === 'left' ? [0, 204] : [874, 206]
    const inward = side === 'left' ? 1 : -1
    for (let y = 712; y < HEIGHT; y += strip) {
      const late = ((y - 712) / 1200) * 0.35
      const k = progress(t, at + late, 0.55)
      if (k === 0) continue
      const sway = Math.sin(t * 2.4 + y / 260) * 3.5 * k
      const x = from + inward * ((1 - overshoot(k, 1.3)) * 235 + sway + 3)
      c.drawImage(
        heroes,
        from * scale,
        (y - PLATE_TOP) * scale,
        width * scale,
        strip * scale,
        x,
        y,
        width,
        strip + 0.6,
      )
    }
  }
}

const drawCat = (c, t, top) => {
  if (t < CAT_AT) return
  const width = 344
  const scale = width / 1536
  const ledge = 1744 * scale
  const k = overshoot(progress(t, CAT_AT, 0.45), 1.6)
  const breath = Math.sin((t - CAT_AT) * 3) * 2
  c.save()
  c.beginPath()
  c.rect(0, 0, WIDTH, top + 34)
  c.clip()
  c.drawImage(
    catHead,
    540 - width / 2,
    top + 6 - ledge + (1 - k) * 290 + breath * (k > 0.99 ? 1 : 0),
    width,
    2752 * scale,
  )
  c.restore()
}

const drawWords = (c, t) => {
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.shadowColor = 'rgba(0, 0, 0, .35)'
  c.shadowBlur = 18
  WORDS.forEach(({ at, text }, line) => {
    const k = progress(t, at, 0.4)
    if (k === 0) return
    c.save()
    c.globalAlpha = clamp(k * 2.5)
    c.translate(540, [362, 448][line] + (1 - overshoot(k)) * 46)
    c.font = `800 ${[84, 76][line]}px ${FONT}`
    c.fillStyle = '#fff'
    c.fillText(text, 0, 0)
    c.restore()
  })
  const k = progress(t, NAME_AT, 0.45)
  if (k === 0) return
  c.save()
  c.globalAlpha = clamp(k * 2.5)
  c.translate(540, 186)
  const scale = mix(0.7, 1, overshoot(k, 2))
  c.scale(scale, scale)
  c.save()
  c.beginPath()
  c.roundRect(-215, -64, 128, 128, 30)
  c.clip()
  c.shadowBlur = 0
  c.drawImage(icon, -215, -64, 128, 128)
  c.restore()
  c.textAlign = 'left'
  c.fillStyle = '#fff'
  c.font = `800 82px ${FONT}`
  c.fillText('Boukin', -60, 12)
  c.font = `600 36px ${FONT}`
  c.fillText('Sur l’App Store', -56, 60)
  c.restore()
}

const drawMoment = (c, t) => {
  drawRoom(c, t)
  if (t < LIFT.at) drawLyingPhone(c, t)
  const lit = progress(t, LIGHT_UP, 0.14)
  if (lit > 0) {
    const corners = phoneAt(t)
    const top = corners[0][1]
    drawHeroes(c, t)
    drawFace(t)
    warpFace(corners)
    c.save()
    c.globalAlpha = lit
    c.shadowColor = `rgba(0, 0, 0, ${0.6 * progress(t, LIFT.at, 0.3)})`
    c.shadowBlur = 60
    c.shadowOffsetY = 24
    c.drawImage(lens, 0, 0)
    c.restore()
    drawCat(c, t, top)
  }
  c.save()
  drawWords(c, t)
  c.restore()
}

const MOVING = [
  [HOPS[0].at - 0.05, 1.45],
  [LIFT.at - 0.05, 3.3],
  [SETTLE.at - 0.05, NAME_AT + 0.45],
]

const drawFrame = (t) => {
  // Half a frame of open shutter, as a camera has: fast moves leave a trail.
  const moments = MOVING.some(([from, to]) => t >= from && t < to) ? 10 : 2
  const c = layer.getContext('2d', { alpha: false })
  for (let index = 0; index < moments; index++) {
    drawMoment(c, Math.max(0, t + (index / moments) * (0.5 / FPS)))
    screen.globalAlpha = 1 / (index + 1)
    screen.drawImage(layer, 0, 0)
  }
  screen.globalAlpha = 1
}

const blobOf = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality))
const query = new URLSearchParams(location.search)
try {
  if (query.has('at')) {
    const times = query.get('at').split(',').map(Number)
    const [columns, width] = [Number(query.get('columns')), Number(query.get('width'))]
    const height = (width * HEIGHT) / WIDTH
    const sheet = canvasOf(columns * width, Math.ceil(times.length / columns) * height)
    times.forEach((t, index) => {
      drawFrame(t)
      sheet
        .getContext('2d')
        .drawImage(
          film,
          (index % columns) * width,
          Math.floor(index / columns) * height,
          width,
          height,
        )
    })
    await fetch('/stills', { method: 'POST', body: await blobOf(sheet, 'image/png') })
    await fetch('/done', { method: 'POST' })
  } else if (query.has('render')) {
    for (let frame = 0; frame < Math.round(ENDING * FPS); frame++) {
      drawFrame(frame / FPS)
      await fetch(`/frame/${frame}`, {
        method: 'POST',
        body: await blobOf(film, 'image/jpeg', 0.97),
      })
    }
    await fetch('/done', { method: 'POST' })
  } else {
    const start = performance.now()
    const play = () => {
      drawFrame(((performance.now() - start) / 1000) % ENDING)
      requestAnimationFrame(play)
    }
    play()
  }
} catch (error) {
  await fetch('/failed', { method: 'POST', body: `${error.stack}` })
}
