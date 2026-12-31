#!/usr/bin/env bun
/**
 * Fast Android E2E runner for Maestro YAML flows.
 *
 * Talks directly to Maestro's on-device gRPC driver (dev.mobile.maestro.test) and to adb, and waits
 * on the frames the app draws rather than on fixed delays (see README.md, "Running"). Keeps Maestro's
 * YAML semantics, JUnit XML, commands.json (video chapters and masking) and screenshots.
 */
import http2 from "node:http2";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// ---------- Protobuf helpers (minimal wire encoder/decoder for maestro_android.proto) ----------

function encodeVarint(n: number): number[] {
  const out: number[] = [];
  let v = n >>> 0;
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}

export function encodeInt(field: number, n: number): Buffer {
  return Buffer.from([...encodeVarint((field << 3) | 0), ...encodeVarint(n)]);
}

export function encodeString(field: number, s: string): Buffer {
  const b = Buffer.from(s, "utf8");
  return Buffer.concat([
    Buffer.from(encodeVarint((field << 3) | 2)),
    Buffer.from(encodeVarint(b.length)),
    b,
  ]);
}

export function grpcFrame(payload: Uint8Array): Buffer {
  const buf = Buffer.alloc(5 + payload.length);
  buf[0] = 0;
  buf.writeUInt32BE(payload.length, 1);
  Buffer.from(payload).copy(buf, 5);
  return buf;
}

function readVarint(buf: Buffer, offset: number): [number, number] {
  let val = 0;
  let shift = 0;
  let i = offset;
  while (i < buf.length) {
    const b = buf[i++];
    val |= (b & 0x7f) << shift;
    if (!(b & 0x80)) break;
    shift += 7;
  }
  return [val >>> 0, i];
}

export function decodeProtoFields(buf: Buffer): Map<number, (Buffer | number)[]> {
  const fields = new Map<number, (Buffer | number)[]>();
  if (buf.length < 5) return fields;
  const len = buf.readUInt32BE(1);
  let i = 5;
  const end = Math.min(buf.length, 5 + len);
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const field = tag >>> 3;
    const wire = tag & 7;
    if (wire === 0) {
      const [val, n2] = readVarint(buf, i);
      i = n2;
      const arr = fields.get(field) ?? [];
      arr.push(val);
      fields.set(field, arr);
    } else if (wire === 2) {
      const [l, n2] = readVarint(buf, i);
      i = n2;
      const slice = buf.subarray(i, i + l);
      i += l;
      const arr = fields.get(field) ?? [];
      arr.push(slice);
      fields.set(field, arr);
    } else if (wire === 5) {
      i += 4;
    } else if (wire === 1) {
      i += 8;
    } else {
      break;
    }
  }
  return fields;
}

// ---------- XML hierarchy parser ----------

export interface Bounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export interface UiNode {
  text: string;
  contentDesc: string;
  hintText: string;
  resourceId: string;
  packageName: string;
  className: string;
  clickable: boolean;
  enabled: boolean;
  checked: boolean;
  focused: boolean;
  scrollable: boolean;
  bounds: Bounds;
  depth: number;
  order: number;
  parent: UiNode | null;
  children: UiNode[];
}

function unescapeXml(s: string): string {
  if (!s.includes("&")) return s;
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

function parseBounds(raw: string): Bounds {
  const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(raw);
  if (!m) return { x1: 0, y1: 0, x2: 0, y2: 0, cx: 0, cy: 0, w: 0, h: 0 };
  const x1 = Number(m[1]);
  const y1 = Number(m[2]);
  const x2 = Number(m[3]);
  const y2 = Number(m[4]);
  const w = Math.max(0, x2 - x1);
  const h = Math.max(0, y2 - y1);
  return { x1, y1, x2, y2, cx: Math.round((x1 + x2) / 2), cy: Math.round((y1 + y2) / 2), w, h };
}

export function parseHierarchy(xml: string): UiNode[] {
  const nodes: UiNode[] = [];
  const stack: UiNode[] = [];
  const tagRe = /<(\/?)node\b([^>]*?)(\/?)>/g;
  const attrRe = /([a-zA-Z0-9_:-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  let order = 0;

  while ((m = tagRe.exec(xml)) !== null) {
    const isClose = m[1] === "/";
    if (isClose) {
      stack.pop();
      continue;
    }
    const attrStr = m[2];
    const selfClosing = m[3] === "/";
    let text = "";
    let contentDesc = "";
    let hintText = "";
    let resourceId = "";
    let packageName = "";
    let className = "";
    let clickable = false;
    let enabled = true;
    let checked = false;
    let focused = false;
    let scrollable = false;
    let boundsRaw = "";

    attrRe.lastIndex = 0;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrStr)) !== null) {
      const k = am[1];
      const v = am[2];
      switch (k) {
        case "text": text = unescapeXml(v); break;
        case "content-desc": contentDesc = unescapeXml(v); break;
        case "hintText": hintText = unescapeXml(v); break;
        case "resource-id": resourceId = unescapeXml(v); break;
        case "package": packageName = v; break;
        case "class": className = v; break;
        case "clickable": clickable = v === "true"; break;
        case "enabled": enabled = v !== "false"; break;
        case "checked": checked = v === "true"; break;
        case "focused": focused = v === "true"; break;
        case "scrollable": scrollable = v === "true"; break;
        case "bounds": boundsRaw = v; break;
      }
    }

    const parent = stack.length > 0 ? stack[stack.length - 1] : null;
    const node: UiNode = {
      text,
      contentDesc,
      hintText,
      resourceId,
      packageName,
      className,
      clickable,
      enabled,
      checked,
      focused,
      scrollable,
      bounds: parseBounds(boundsRaw),
      depth: stack.length,
      order: order++,
      parent,
      children: [],
    };
    if (parent) parent.children.push(node);
    nodes.push(node);
    if (!selfClosing) stack.push(node);
  }
  return nodes;
}

// ---------- Selector matching (Maestro-compatible) ----------

function compileFullRegex(pattern: string): RegExp | null {
  try {
    // Maestro matches text regexes case-insensitively with DOT_MATCHES_ALL.
    let body = pattern;
    if (body.startsWith("(?i)")) body = body.slice(4);
    return new RegExp(`^(?:${body})$`, "si");
  } catch {
    return null;
  }
}

function matchesRegex(value: string, pattern: string): boolean {
  if (!value) return false;
  if (value.toLowerCase() === pattern.toLowerCase()) return true;
  const re = compileFullRegex(pattern);
  if (re) return re.test(value);
  return value.toLowerCase() === pattern.toLowerCase();
}

function isDescendant(ancestor: UiNode, maybeChild: UiNode): boolean {
  let cur: UiNode | null = maybeChild.parent;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function isVisibleNode(n: UiNode, screenW: number, screenH: number): boolean {
  const b = n.bounds;
  return b.w > 0 && b.h > 0 && b.x2 > 0 && b.y2 > 0 && b.x1 < screenW && b.y1 < screenH;
}

function hasEffectiveClickable(n: UiNode): boolean {
  let cur: UiNode | null = n;
  for (let i = 0; i < 3 && cur; i++) {
    if (cur.clickable) return true;
    cur = cur.parent;
  }
  return false;
}

export interface SelectorObj {
  text?: string;
  id?: string;
  checked?: boolean;
  enabled?: boolean;
  below?: string | SelectorObj;
  above?: string | SelectorObj;
  leftOf?: string | SelectorObj;
  rightOf?: string | SelectorObj;
  index?: number;
  point?: string;
  optional?: boolean;
}

function normalizeSelector(sel: string | SelectorObj): SelectorObj {
  if (typeof sel === "string") return { text: sel };
  return sel;
}

export function findMatchingNodes(
  nodes: UiNode[],
  rawSel: string | SelectorObj,
  screenW: number,
  screenH: number,
): UiNode[] {
  const sel = normalizeSelector(rawSel);
  let candidates = nodes.filter((n) => isVisibleNode(n, screenW, screenH));

  if (sel.text !== undefined) {
    const pat = String(sel.text);
    candidates = candidates.filter(
      (n) =>
        matchesRegex(n.text, pat) ||
        matchesRegex(n.contentDesc, pat) ||
        matchesRegex(n.hintText, pat),
    );
  }

  if (sel.id !== undefined) {
    const pat = String(sel.id);
    candidates = candidates.filter((n) => {
      if (!n.resourceId) return false;
      if (matchesRegex(n.resourceId, pat)) return true;
      const idx = n.resourceId.indexOf(":id/");
      if (idx >= 0 && matchesRegex(n.resourceId.slice(idx + 4), pat)) return true;
      return false;
    });
  }

  if (sel.checked !== undefined) {
    candidates = candidates.filter((n) => n.checked === Boolean(sel.checked));
  }

  if (sel.enabled !== undefined) {
    candidates = candidates.filter((n) => n.enabled === Boolean(sel.enabled));
  }

  const hasIntrinsic = sel.text !== undefined || sel.id !== undefined || sel.checked !== undefined;

  // Relative positional filters
  const relFilters: Array<{
    dir: "below" | "above" | "leftOf" | "rightOf";
    anchors: UiNode[];
  }> = [];

  for (const dir of ["below", "above", "leftOf", "rightOf"] as const) {
    const sub = sel[dir];
    if (sub !== undefined) {
      const anchors = findMatchingNodes(nodes, sub, screenW, screenH);
      if (anchors.length === 0) return [];
      // Match relative to the primary (first/topmost) anchor, matching Maestro's relative filter
      relFilters.push({ dir, anchors: [anchors[0]] });
    }
  }

  if (relFilters.length > 0) {
    const scored: Array<{ node: UiNode; score: number }> = [];
    for (const c of candidates) {
      // Skip giant full-screen wrappers when no intrinsic text/id/checked is specified
      if (!hasIntrinsic) {
        const area = c.bounds.w * c.bounds.h;
        if (area > screenW * screenH * 0.45) continue;
        // Skip empty non-clickable layout wrappers that just duplicate a single child
        if (!c.clickable && !c.text && !c.contentDesc && !c.resourceId && c.children.length > 0) {
          // Keep editable inputs or leaf containers that might be form fields
          const isEdit = c.className.includes("EditText");
          if (!isEdit && c.bounds.h > screenH * 0.25) continue;
        }
      }

      let totalDist = 0;
      let okAll = true;

      for (const { dir, anchors } of relFilters) {
        let bestDist = Infinity;
        for (const a of anchors) {
          if (c === a || isDescendant(c, a) || isDescendant(a, c)) continue;
          const cb = c.bounds;
          const ab = a.bounds;
          let fits = false;
          let dist = Infinity;

          if (dir === "below") {
            if (cb.y1 >= ab.y2 - 8 || (cb.cy > ab.cy && cb.y1 >= ab.y1 + 4)) {
              fits = true;
              const dy = Math.max(0, cb.y1 - ab.y2);
              const dx = Math.abs(cb.cx - ab.cx);
              // Prefer elements that overlap horizontally or are close vertically
              dist = dy * 2 + dx * 0.35;
            }
          } else if (dir === "above") {
            if (cb.y2 <= ab.y1 + 8 || (cb.cy < ab.cy && cb.y2 <= ab.y2 - 4)) {
              fits = true;
              const dy = Math.max(0, ab.y1 - cb.y2);
              const dx = Math.abs(cb.cx - ab.cx);
              dist = dy * 2 + dx * 0.35;
            }
          } else if (dir === "rightOf") {
            const vOverlap = Math.min(cb.y2, ab.y2) - Math.max(cb.y1, ab.y1);
            const minH = Math.max(1, Math.min(cb.h, ab.h));
            if ((cb.x1 >= ab.x2 - 8 || cb.cx > ab.cx) && (vOverlap > -10 || Math.abs(cb.cy - ab.cy) < Math.max(minH, 60))) {
              fits = true;
              const dx = Math.max(0, cb.x1 - ab.x2);
              const dy = Math.abs(cb.cy - ab.cy);
              dist = dy * 3 + dx;
            }
          } else if (dir === "leftOf") {
            const vOverlap = Math.min(cb.y2, ab.y2) - Math.max(cb.y1, ab.y1);
            const minH = Math.max(1, Math.min(cb.h, ab.h));
            if ((cb.x2 <= ab.x1 + 8 || cb.cx < ab.cx) && (vOverlap > -10 || Math.abs(cb.cy - ab.cy) < Math.max(minH, 60))) {
              fits = true;
              const dx = Math.max(0, ab.x1 - cb.x2);
              const dy = Math.abs(cb.cy - ab.cy);
              dist = dy * 3 + dx;
            }
          }

          if (fits && dist < bestDist) {
            bestDist = dist;
          }
        }
        if (!Number.isFinite(bestDist)) {
          okAll = false;
          break;
        }
        totalDist += bestDist;
      }

      if (okAll) {
        // When no intrinsic selector (e.g. tapOn: { below: "\\S+ 20\\d\\d" } or form field),
        // strongly prefer clickable / EditText elements over passive wrappers or labels.
        let bonus = 0;
        if (!hasIntrinsic) {
          if (c.className.includes("EditText")) bonus -= 600;
          else if (c.clickable) bonus -= 400;
          bonus -= Math.min(c.depth * 2, 30);
        }
        scored.push({ node: c, score: totalDist + bonus });
      }
    }

    scored.sort((a, b) => a.score - b.score || b.node.depth - a.node.depth);
    candidates = scored.map((s) => s.node);
  } else if (sel.index !== undefined) {
    // Explicit index: preserve natural top-to-bottom document order (never reorder by clickableFirst)
    candidates.sort((a, b) => a.bounds.y1 - b.bounds.y1 || a.bounds.x1 - b.bounds.x1 || a.order - b.order);
  } else {
    // Maestro prefers clickable elements first, then document order
    candidates.sort((a, b) => {
      const ca = hasEffectiveClickable(a) ? 1 : 0;
      const cb = hasEffectiveClickable(b) ? 1 : 0;
      if (ca !== cb) return cb - ca;
      return a.order - b.order;
    });
  }

  return candidates;
}

export function pickNode(
  nodes: UiNode[],
  rawSel: string | SelectorObj,
  screenW: number,
  screenH: number,
): UiNode | null {
  const sel = normalizeSelector(rawSel);
  const matches = findMatchingNodes(nodes, sel, screenW, screenH);
  if (matches.length === 0) return null;
  const idx = sel.index ?? 0;
  return matches[idx] ?? null;
}

/**
 * What the screen shows and where, as one string: two equal signatures in a row mean nothing moves
 * any more. The system bars are left out, their clock and icons change on their own.
 */
export function screenSignature(nodes: UiNode[]): string {
  const parts: string[] = [];
  for (const n of nodes) {
    if (n.packageName === "com.android.systemui") continue;
    const b = n.bounds;
    if (b.w <= 0 || b.h <= 0) continue;
    parts.push(`${n.text}|${n.contentDesc}|${n.checked ? 1 : 0}${n.focused ? 1 : 0}|${b.x1},${b.y1},${b.x2},${b.y2}`);
  }
  return parts.join("\n");
}

const isStillThere = (node: UiNode, now: UiNode[]) =>
  now.some((n) => n.text === node.text && n.contentDesc === node.contentDesc && sameBounds(n, node));

/** Whether at least half of what was named on the screen is still at its place. */
export function isSamePage(before: UiNode[], now: UiNode[]): boolean {
  const named = before.filter((n) => n.text || n.contentDesc);
  return named.filter((n) => isStillThere(n, now)).length * 2 >= named.length;
}

function sameBounds(a: UiNode | null, b: UiNode | null): boolean {
  if (!a || !b) return false;
  return (
    a.bounds.x1 === b.bounds.x1 && a.bounds.y1 === b.bounds.y1 && a.bounds.x2 === b.bounds.x2 && a.bounds.y2 === b.bounds.y2
  );
}

const PNG_CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) crc = PNG_CRC[(crc ^ out[i]) & 0xff] ^ (crc >>> 8);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return out;
}

/** `screencap`'s raw output (a 16-byte header, then RGBA rows) as a PNG file. */
export async function rawScreenToPng(raw: Buffer): Promise<Buffer> {
  const w = raw.readUInt32LE(0);
  const h = raw.readUInt32LE(4);
  const format = raw.readUInt32LE(8);
  if (format !== 1 || raw.length !== 16 + w * h * 4) throw new Error(`Unexpected raw screen ${w}x${h}, format ${format}`);
  const stride = w * 4;
  const rows = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) raw.copy(rows, y * (stride + 1) + 1, 16 + y * stride, 16 + (y + 1) * stride);
  const packed = await new Promise<Buffer>((resolve, reject) =>
    zlib.deflate(rows, { level: 3 }, (error, out) => (error ? reject(error) : resolve(out))),
  );
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", head),
    pngChunk("IDAT", packed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- ADB & gRPC Driver ----------

export class AndroidFastDriver {
  serial: string;
  port: number;
  client: http2.ClientHttp2Session | null = null;
  instProc: ReturnType<typeof Bun.spawn> | null = null;
  ownsServer = false;
  width = 1080;
  height = 2400;
  defaultIme = "";
  maestroImeEnabled = false;
  private lastLook = "";
  /** How often the phone was asked what it shows, and how often it named no window: a blind run waits every rest out. */
  looks = 0;
  blindLooks = 0;

  /** Where the run's time goes, by kind of wait, printed at its end. */
  readonly spent: Record<string, { times: number; ms: number }> = {};

  private async timed<T>(kind: string, work: () => Promise<T>): Promise<T> {
    const start = performance.now();
    try {
      return await work();
    } finally {
      this.spent[kind] ??= { times: 0, ms: 0 };
      this.spent[kind].times++;
      this.spent[kind].ms += performance.now() - start;
    }
  }

  /** The app under test, whose drawn frames tell when its screen changes. */
  appId = "";
  private seen: { nodes: UiNode[]; state: string; rest: boolean; at: number } | null = null;
  private shellProc: ReturnType<typeof Bun.spawn> | null = null;
  private shellReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private shellBuf = "";
  private shellSeq = 0;

  invalidateCache(): void {
    this.seen = null;
    this.lastLook = "";
  }

  private async ensureShell(): Promise<void> {
    if (this.shellProc && this.shellProc.exitCode === null) return;
    this.shellProc = Bun.spawn(["adb", "-s", this.serial, "shell"], {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
    });
    this.shellReader = (this.shellProc.stdout as ReadableStream<Uint8Array>).getReader();
    this.shellBuf = "";
  }

  private shellTurn: Promise<unknown> = Promise.resolve();

  /** One command at a time: a capture saved in the background shares this shell with the steps. */
  adbShellAsync(cmd: string): Promise<string> {
    const turn = this.shellTurn.then(() => this.shellCommand(cmd));
    this.shellTurn = turn.catch(() => {});
    return turn;
  }

  private async shellCommand(cmd: string): Promise<string> {
    try {
      await this.ensureShell();
      const marker = `__E2E_END_${++this.shellSeq}__`;
      const sink = this.shellProc!.stdin as import("bun").FileSink;
      sink.write(`${cmd}\necho ${marker}\n`);
      sink.flush();
      const dec = new TextDecoder();
      while (true) {
        const idx = this.shellBuf.indexOf(marker);
        if (idx >= 0) {
          const out = this.shellBuf.slice(0, idx).replace(/\r/g, "").trim();
          const nl = this.shellBuf.indexOf("\n", idx);
          this.shellBuf = nl >= 0 ? this.shellBuf.slice(nl + 1) : "";
          return out;
        }
        const { value, done } = await this.shellReader!.read();
        if (done) {
          this.shellProc = null;
          this.shellReader = null;
          return this.adbShell(cmd);
        }
        this.shellBuf += dec.decode(value, { stream: true });
      }
    } catch {
      this.shellProc = null;
      this.shellReader = null;
      return this.adbShell(cmd);
    }
  }

  constructor(serial: string, port = 7001) {
    this.serial = serial;
    this.port = port;
  }

  adb(args: string[]): { stdout: string; stderr: string; exitCode: number | null } {
    const res = Bun.spawnSync(["adb", "-s", this.serial, ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });
    return {
      stdout: res.stdout.toString("utf8"),
      stderr: res.stderr.toString("utf8"),
      exitCode: res.exitCode,
    };
  }

  adbShell(cmd: string): string {
    return this.adb(["shell", cmd]).stdout.trim();
  }

  private async grpcCall(method: string, payload: Uint8Array = new Uint8Array(), timeoutMs = 15000): Promise<Buffer> {
    if (!this.client || this.client.closed || this.client.destroyed) {
      this.client = http2.connect(`http://127.0.0.1:${this.port}`);
      this.client.on("error", () => {});
    }
    const client = this.client;
    return new Promise((resolve, reject) => {
      const req = client.request({
        ":method": "POST",
        ":path": `/maestro_android.MaestroDriver/${method}`,
        "content-type": "application/grpc",
        te: "trailers",
      });
      const timer = setTimeout(() => {
        req.close();
        reject(new Error(`gRPC ${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      const chunks: Buffer[] = [];
      let grpcStatus = "0";
      let grpcMessage = "";
      req.on("response", (headers) => {
        if (headers["grpc-status"]) grpcStatus = String(headers["grpc-status"]);
        if (headers["grpc-message"]) grpcMessage = String(headers["grpc-message"]);
      });
      req.on("trailers", (headers) => {
        if (headers["grpc-status"]) grpcStatus = String(headers["grpc-status"]);
        if (headers["grpc-message"]) grpcMessage = String(headers["grpc-message"]);
      });
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        clearTimeout(timer);
        if (grpcStatus !== "0") {
          reject(new Error(`gRPC ${method} status=${grpcStatus}: ${decodeURIComponent(grpcMessage)}`));
        } else {
          resolve(Buffer.concat(chunks));
        }
      });
      req.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      req.end(grpcFrame(payload));
    });
  }

  async connect(reuseExisting = true): Promise<void> {
    this.adb(["forward", `tcp:${this.port}`, `tcp:${this.port}`]);
    this.defaultIme = this.adbShell("settings get secure default_input_method");
    // Displays are counted, never named: a window's title may be another app's.
    const focuses = this.adbShell("dumpsys window 2>/dev/null | grep -o 'mCurrentFocus=[A-Za-z]*'").split("\n").filter(Boolean);
    if (focuses.length > 1) {
      console.log(`The phone has ${focuses.length} displays, a mirror is open: ${focuses.map((line) => line.trim().split("=")[1]).join(", ")}`);
    }

    if (reuseExisting) {
      try {
        const res = await this.grpcCall("deviceInfo", new Uint8Array(), 1500);
        const f = decodeProtoFields(res);
        const w = f.get(1)?.[0];
        const h = f.get(2)?.[0];
        if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) {
          this.width = w;
          this.height = h;
          return;
        }
      } catch {
        this.client?.close();
        this.client = null;
      }
    }

    // Start Maestro's on-device gRPC instrumentation server
    this.adbShell("am force-stop dev.mobile.maestro; am force-stop dev.mobile.maestro.test");
    this.adb(["forward", `tcp:${this.port}`, `tcp:${this.port}`]);
    this.instProc = Bun.spawn(
      [
        "adb", "-s", this.serial, "shell",
        `am instrument -w -e port ${this.port} -e class 'dev.mobile.maestro.MaestroDriverService#grpcServer' dev.mobile.maestro.test/androidx.test.runner.AndroidJUnitRunner`,
      ],
      { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    );
    this.ownsServer = true;

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try {
        this.client?.close();
        this.client = null;
        const res = await this.grpcCall("deviceInfo", new Uint8Array(), 1500);
        const f = decodeProtoFields(res);
        const w = f.get(1)?.[0];
        const h = f.get(2)?.[0];
        if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) {
          this.width = w;
          this.height = h;
          return;
        }
      } catch {
        await Bun.sleep(100);
      }
    }
    throw new Error("Timed out starting dev.mobile.maestro.test gRPC server");
  }

  async ensureConnected(): Promise<void> {
    try {
      await this.grpcCall("deviceInfo", new Uint8Array(), 2000);
    } catch {
      this.client?.close();
      this.client = null;
      await this.connect(false);
    }
  }

  /** The accessibility tree, read now: 0.4 to 1 s on a full page. `screen()` reads it only when needed. */
  async viewHierarchy(): Promise<UiNode[]> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await this.grpcCall("viewHierarchy", new Uint8Array(), 10000);
        const f = decodeProtoFields(res);
        const raw = f.get(1)?.[0];
        const xml = Buffer.isBuffer(raw) ? raw.toString("utf8") : "";
        return parseHierarchy(xml);
      } catch (e) {
        if (attempt === 2) throw e;
        await this.ensureConnected();
        await Bun.sleep(100);
      }
    }
    return [];
  }

  /**
   * The frames the app has drawn and the window that has the focus (~0.1 s). While neither moves the
   * screen is the same, so a tree read before still holds. Empty while no window has the focus.
   * Each display has its own line: a mirror of the phone (scrcpy) adds one, `mCurrentFocus=null`,
   * which can come first. Only a line that names a window counts.
   */
  async state(): Promise<string> {
    const out = await this.adbShellAsync(
      `dumpsys gfxinfo ${this.appId} 2>/dev/null | grep -m1 'Total frames' & dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus=Window'; wait`,
    );
    const focus = /mCurrentFocus=Window\{([^}]*)\}/.exec(out)?.[1];
    this.looks++;
    if (!focus) this.blindLooks++;
    return focus ? `${/frames rendered: (\d+)/.exec(out)?.[1] ?? "-"} ${focus}` : "";
  }

  /**
   * The owner's own Boukin on the same phone, with the same words on its screens. A `back` too many
   * uncovers it, and the journey would go on in the owner's library.
   */
  get ownersApp(): string | null {
    return this.appId.endsWith(".e2e") ? this.appId.slice(0, -".e2e".length) : null;
  }

  /**
   * Waits until nothing is drawn between two looks. False when it never rests within `maxMs`. Never
   * rests on the owner's app: the app under test is brought back over it first.
   */
  async quiet(maxMs = 1500): Promise<{ rest: boolean; state: string }> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const looked = await this.settled(maxMs);
      if (!this.ownersApp || !looked.state.includes(` ${this.ownersApp}/`)) return looked;
      console.log("The owner's app was in front: the app under test is brought back over it");
      await this.launchApp(this.appId, { stopApp: false });
    }
    throw new Error("The owner's app stays in front of the app under test");
  }

  private async settled(maxMs: number): Promise<{ rest: boolean; state: string }> {
    const deadline = Date.now() + maxMs;
    // What the last action's answer was read as counts for the first look.
    let state = this.lastLook || (await this.state());
    this.lastLook = "";
    while (true) {
      const next = await this.state();
      if (next && next === state) return { rest: true, state };
      state = next;
      if (Date.now() >= deadline) return { rest: false, state };
    }
  }

  /**
   * What is on screen once it rests. `rest` is false when it cannot be told: the app keeps drawing,
   * or the window is a system one (account chooser, pickers, share sheet), whose frames are not
   * counted. The caller then reads twice before it trusts a position.
   */
  async screen(): Promise<{ nodes: UiNode[]; rest: boolean }> {
    const { seen } = this;
    if (seen?.rest && Date.now() - seen.at < 2500 && (await this.state()) === seen.state) return seen;
    const { rest, state } = await this.timed("waiting for the screen to rest", () => this.quiet(450));
    // The state is taken before the reading: whatever is drawn during it makes the next look read again.
    const read = await this.timed("reading the screen", () => this.viewHierarchy());
    const nodes = read.filter((node) => node.packageName !== this.ownersApp);
    this.seen = { nodes, state, rest: rest && state.includes(`${this.appId}/`), at: Date.now() };
    return this.seen;
  }

  /** After an action, waits for the screen to answer it, or `maxMs` when it changes nothing. */
  async waitForChange(before: string, maxMs: number): Promise<void> {
    await this.timed("waiting for an answer to an action", async () => {
      const deadline = Date.now() + maxMs;
      while (Date.now() < deadline) {
        this.lastLook = await this.state();
        if (this.lastLook !== before) return;
      }
    });
  }

  async tap(x: number, y: number): Promise<void> {
    this.invalidateCache();
    const rx = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    const ry = Math.max(0, Math.min(this.height - 1, Math.round(y)));
    await this.timed("tapping", () => this.adbShellAsync(`input tap ${rx} ${ry}`));
  }

  async longPress(x: number, y: number): Promise<void> {
    this.invalidateCache();
    const rx = Math.round(x);
    const ry = Math.round(y);
    await this.adbShellAsync(`input swipe ${rx} ${ry} ${rx} ${ry} 900`);
  }

  async swipe(x1: number, y1: number, x2: number, y2: number, durationMs = 250): Promise<void> {
    this.invalidateCache();
    await this.adbShellAsync(
      `input swipe ${Math.round(x1)} ${Math.round(y1)} ${Math.round(x2)} ${Math.round(y2)} ${Math.round(durationMs)}`,
    );
  }

  private shots = 0;
  private pulls: Promise<unknown> = Promise.resolve();

  /**
   * Captures the screen on the phone (~0.3 s, against 1.5 s for a PNG made there) and returns;
   * the pull and the compression go on behind the next steps, one capture at a time.
   */
  async screenshotTo(outPath: string): Promise<{ saved: Promise<void> }> {
    const onPhone = `/data/local/tmp/e2e-shot-${process.pid}-${++this.shots}.raw`;
    await this.adbShellAsync(`screencap ${onPhone}`);
    const saved = this.pulls.then(async () => {
      const local = `${outPath}.raw`;
      await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
      const pull = Bun.spawn(["adb", "-s", this.serial, "pull", onPhone, local], {
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
      });
      await pull.exited;
      try {
        await fs.promises.writeFile(outPath, await rawScreenToPng(await fs.promises.readFile(local)));
      } finally {
        await fs.promises.rm(local, { force: true });
        await this.adbShellAsync(`rm -f ${onPhone}`);
      }
    });
    this.pulls = saved.catch(() => {});
    return { saved };
  }

  async inputText(text: string): Promise<void> {
    this.invalidateCache();
    // Plain ASCII is typed as keys, which keeps the phone's own keyboard up (76-sheet-keyboard).
    if (/^[\x20-\x7e]+$/.test(text) && !text.includes("%")) {
      await this.adbShellAsync(`input text '${text.replace(/ /g, "%s").replace(/'/g, "'\\''")}'`);
      return;
    }
    // Accents: committed at once by Maestro's own keyboard, which must be bound to the field first.
    if (!this.maestroImeEnabled) {
      await this.adbShellAsync("ime enable dev.mobile.maestro/.input.MaestroInputMethodService >/dev/null 2>&1");
      this.maestroImeEnabled = true;
    }
    const prev = (await this.adbShellAsync("settings get secure default_input_method")) || this.defaultIme;
    await this.adbShellAsync("ime set dev.mobile.maestro/.input.MaestroInputMethodService >/dev/null 2>&1");
    await Bun.sleep(350);
    const b64 = Buffer.from(text, "utf8").toString("base64");
    await this.adbShellAsync(
      `am broadcast -a dev.mobile.maestro.ime.commitText -n dev.mobile.maestro/.receivers.UnicodeInputReceiver --es textBase64 '${b64}' >/dev/null 2>&1`,
    );
    await Bun.sleep(100);
    if (prev && prev !== "dev.mobile.maestro/.input.MaestroInputMethodService") {
      await this.adbShellAsync(`ime set '${prev}' >/dev/null 2>&1`);
    }
  }

  async eraseText(count: number): Promise<void> {
    this.invalidateCache();
    // Fast path: select-all (Ctrl+A) + DEL clears arbitrarily long fields (e.g. 1200-char synopsis) in ~100ms
    if (count > 25) {
      await this.adbShellAsync("input keycombination 113 29 && input keyevent 67");
      await Bun.sleep(80);
      // Safety tail erase in case a custom input ignored Ctrl+A
      const { nodes } = await this.screen();
      const focused = nodes.find((n) => n.focused);
      if (!focused || focused.text.length === 0) return;
      // Fallback: move to end and erase exact remaining length
      const rem = Math.min(count, focused.text.length + 5);
      await this.adbShellAsync("input keyevent 123"); // KEYCODE_MOVE_END
      await this.grpcCall("eraseAllText", encodeInt(1, rem), 30000);
      return;
    }
    await this.grpcCall("eraseAllText", encodeInt(1, count), 15000);
  }

  async launchApp(
    appId: string,
    opts: { stopApp?: boolean; permissions?: Record<string, string>; arguments?: Record<string, unknown> } = {},
  ): Promise<void> {
    this.invalidateCache();
    // Collapse any shade a launcher swipe (e.g. home.yaml after back-to-launcher) may have opened
    const cmds: string[] = ["cmd statusbar collapse >/dev/null 2>&1 || true"];
    if (opts.stopApp !== false) {
      cmds.push(`am force-stop ${appId}`);
    }
    if (opts.permissions?.all === "allow") {
      for (const perm of [
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.CAMERA",
        "android.permission.READ_MEDIA_IMAGES",
      ]) {
        cmds.push(`pm grant ${appId} ${perm} 2>/dev/null || true`);
      }
    }
    const args = opts.arguments ?? {};
    const extraParts: string[] = [];
    for (const [k, v] of Object.entries(args)) {
      if (typeof v === "boolean") extraParts.push(`--ez '${k}' ${v}`);
      else if (typeof v === "number" && Number.isInteger(v)) extraParts.push(`--ei '${k}' ${v}`);
      else extraParts.push(`--es '${k}' '${String(v).replace(/'/g, "'\\''")}'`);
    }
    const activity = this.resolveLauncherActivity(appId);
    cmds.push(`am start -W -n ${activity} ${extraParts.join(" ")} >/dev/null 2>&1`);
    await this.adbShellAsync(cmds.join("; "));
    // Brief settle so the launched activity has input focus before the next tap
    await Bun.sleep(250);
  }

  private launcherCache = new Map<string, string>();
  private resolveLauncherActivity(appId: string): string {
    const cached = this.launcherCache.get(appId);
    if (cached) return cached;
    const out = this.adbShell(`cmd package resolve-activity --brief -c android.intent.category.LAUNCHER ${appId} | tail -1`);
    const resolved = out && out.includes("/") ? out : `${appId}/com.polyforms.shiori.MainActivity`;
    this.launcherCache.set(appId, resolved);
    return resolved;
  }

  async clearState(appId: string): Promise<void> {
    this.invalidateCache();
    await this.adbShellAsync(`pm clear ${appId}`);
  }

  async back(): Promise<void> {
    this.invalidateCache();
    await this.adbShellAsync("input keyevent 4");
  }

  async openLink(url: string): Promise<void> {
    this.invalidateCache();
    const safe = url.replace(/'/g, "'\\''");
    await this.adbShellAsync(`am start -W -a android.intent.action.VIEW -d '${safe}' >/dev/null 2>&1`);
  }

  async setAirplaneMode(enabled: boolean): Promise<void> {
    this.invalidateCache();
    if (enabled) {
      await this.adbShellAsync("cmd connectivity airplane-mode enable && svc wifi disable");
    } else {
      await this.adbShellAsync("cmd connectivity airplane-mode disable && svc wifi enable");
    }
  }

  close(): void {
    try { this.shellProc?.kill(); } catch {}
    if (this.defaultIme && this.maestroImeEnabled) {
      this.adbShell(`ime set '${this.defaultIme}' >/dev/null 2>&1 || true`);
    }
    try { this.client?.close(); } catch {}
    if (this.ownsServer) {
      try { this.instProc?.kill(); } catch {}
      this.adbShell("am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true");
    }
  }
}

// ---------- Flow execution engine ----------

interface RecordedCommand {
  command: Record<string, unknown>;
  metadata: {
    status: "COMPLETED" | "FAILED" | "SKIPPED";
    timestamp: number;
    duration: number;
    sequenceNumber: number;
    depth: number;
  };
}

export function parsePercentPoint(point: string, w: number, h: number, baseX = 0, baseY = 0): [number, number] {
  const [px, py] = point.split(",").map((s) => s.trim());
  const x = px.endsWith("%") ? baseX + (parseFloat(px) / 100) * w : baseX + parseFloat(px);
  const y = py.endsWith("%") ? baseY + (parseFloat(py) / 100) * h : baseY + parseFloat(py);
  return [Math.round(x), Math.round(y)];
}

function parseYamlFlow(filePath: string): { header: Record<string, any>; commands: any[] } {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = Bun.YAML.parse(raw);
  if (Array.isArray(parsed) && parsed.length === 2 && !Array.isArray(parsed[0]) && Array.isArray(parsed[1])) {
    return { header: (parsed[0] ?? {}) as Record<string, any>, commands: parsed[1] as any[] };
  }
  if (Array.isArray(parsed)) {
    return { header: {}, commands: parsed };
  }
  return { header: (parsed ?? {}) as Record<string, any>, commands: [] };
}

export class FlowRunner {
  driver: AndroidFastDriver;
  output: Record<string, any> = {};
  maestro = { copiedText: "" };
  records: RecordedCommand[] = [];
  seq = 0;
  flowArtifactDir: string;
  pendingWrites: Promise<void>[] = [];
  /** When a share sheet's Copy was last tapped: Android then floats a card over the screen's bottom. */
  copiedAt = 0;
  /** How long what was tapped may stay before the tap is held to be lost. */
  lostTapMs = 3000;

  constructor(driver: AndroidFastDriver, flowArtifactDir: string) {
    this.driver = driver;
    this.flowArtifactDir = flowArtifactDir;
  }

  interpolate(val: any, env: Record<string, string>): any {
    if (typeof val === "string") {
      if (!val.includes("${")) return val;
      return val.replace(/\$\{([^}]+)\}/g, (_, exprRaw: string) => {
        const expr = exprRaw.trim();
        if (Object.prototype.hasOwnProperty.call(env, expr)) return env[expr];
        try {
          const fn = new Function("output", "maestro", ...Object.keys(env), `return (${expr});`);
          const res = fn(this.output, this.maestro, ...Object.values(env));
          return res === undefined || res === null ? "" : String(res);
        } catch {
          return `\${${exprRaw}}`;
        }
      });
    }
    if (Array.isArray(val)) return val.map((x) => this.interpolate(x, env));
    if (val && typeof val === "object") {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) out[k] = this.interpolate(v, env);
      return out;
    }
    return val;
  }

  private evalConditionJs(expr: string, env: Record<string, string>): boolean {
    const clean = expr.trim().replace(/^\$\{([\s\S]*)\}$/, "$1").trim();
    const fn = new Function("output", "maestro", ...Object.keys(env), `return Boolean(${clean});`);
    return Boolean(fn(this.output, this.maestro, ...Object.values(env)));
  }

  private runEvalScript(script: string, env: Record<string, string>): void {
    const clean = script.trim().replace(/^\$\{([\s\S]*)\}$/, "$1").trim();
    const fn = new Function("output", "maestro", ...Object.keys(env), clean);
    fn(this.output, this.maestro, ...Object.values(env));
  }

  private async checkCondition(cond: Record<string, any>, env: Record<string, string>): Promise<boolean> {
    const c = this.interpolate(cond, env);
    if (c.true !== undefined) {
      if (typeof c.true === "boolean") return c.true;
      if (c.true === "true") return true;
      if (c.true === "false" || c.true === "") return false;
      return this.evalConditionJs(String(c.true), env);
    }
    // A dialog or a page still coming in would be taken for absent.
    const { nodes } = await this.driver.screen();
    if (c.visible !== undefined) {
      return pickNode(nodes, c.visible, this.driver.width, this.driver.height) !== null;
    }
    if (c.notVisible !== undefined) {
      return pickNode(nodes, c.notVisible, this.driver.width, this.driver.height) === null;
    }
    return true;
  }

  private async waitForSelector(
    sel: string | SelectorObj,
    wantVisible: boolean,
    timeoutMs: number,
  ): Promise<{ ok: boolean; node: UiNode | null }> {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const { nodes } = await this.driver.screen();
      const node = pickNode(nodes, sel, this.driver.width, this.driver.height);
      if (wantVisible ? node !== null : node === null) return { ok: true, node };
      if (Date.now() >= deadline) return { ok: false, node };
    }
  }

  /**
   * Waits for an element that no longer moves, on a screen at rest: a tap on a position read during
   * a transition lands on whatever comes there (the other Google account, the next menu row).
   */
  private async restingElement(sel: string | SelectorObj, timeoutMs: number): Promise<UiNode | null> {
    const { width, height } = this.driver;
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const { nodes, rest } = await this.driver.screen();
      const node = pickNode(nodes, sel, width, height);
      if (node && rest) return node;
      if (node) {
        const again = pickNode(await this.driver.viewHierarchy(), sel, width, height);
        if (again && (sameBounds(node, again) || Date.now() >= deadline)) return again;
      } else if (Date.now() >= deadline) return null;
    }
  }

  /**
   * What to tap, once it takes a tap: a page draws a name before its record is there, and the link
   * under it only comes with the record. What never says it can be tapped is tapped all the same.
   */
  private async elementToTap(sel: string | SelectorObj, optional: boolean): Promise<UiNode | null> {
    const deadline = Date.now() + (optional ? 0 : this.lostTapMs);
    let target = await this.restingElement(sel, optional ? 1000 : 17000);
    while (target && !hasEffectiveClickable(target) && Date.now() < deadline) {
      target = (await this.restingElement(sel, 1000)) ?? target;
    }
    if (target && !optional && !hasEffectiveClickable(target)) {
      console.log(`Tapped though not said to be clickable: ${this.formatSelectorForLog(sel)}`);
    }
    return target;
  }

  /**
   * A list that reloads as it is tapped can lose the tap: a cover still at its place seconds after
   * the tap that opens it is tapped again. Asked for by the flow (Maestro's `retryTapIfNoChange`),
   * only where a second tap can do no harm: what opens a page, never a switch nor a button that sends.
   * A volume's page shows « Tome 2 » where the series' page did: the rest of the screen has to be there too.
   */
  private async tapAgainWhileThere(tapped: UiNode, before: UiNode[], x: number, y: number): Promise<void> {
    for (let again = 0; again < 2; again++) {
      const deadline = Date.now() + this.lostTapMs;
      while (true) {
        const { nodes } = await this.driver.screen();
        if (!isStillThere(tapped, nodes) || !isSamePage(before, nodes)) return;
        if (Date.now() >= deadline) break;
      }
      // Shows whether the page was still there or only said to be.
      await this.keepScreen(`step-${String(this.seq).padStart(3, "0")}-lost-tap-${again + 1}`).catch(() => {});
      console.log(`Tapped again, the first tap was lost: "${tapped.text || tapped.contentDesc}"`);
      await this.driver.tap(x, y);
    }
  }

  /** Keeps the screen, and what the app shows on it as text (its own nodes only: a system sheet lists the phone's contacts and accounts). */
  async keepScreen(name: string): Promise<void> {
    const file = path.join(this.flowArtifactDir, "screenshots", name);
    await this.driver.quiet();
    this.pendingWrites.push((await this.driver.screenshotTo(`${file}.png`)).saved);
    const shown = (await this.driver.viewHierarchy())
      .filter((n) => n.packageName === this.driver.appId && (n.text || n.contentDesc || n.resourceId))
      .map((n) => `${n.bounds.x1},${n.bounds.y1} ${n.bounds.w}x${n.bounds.h} ${n.text || n.contentDesc || n.resourceId}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.txt`, `${shown.join("\n")}\n`);
  }

  /** Waits for a text field to hold the focus: text sent before it is lost, or lands in the previous one. */
  private async waitForField(): Promise<UiNode | null> {
    const deadline = Date.now() + 2500;
    while (true) {
      const { nodes } = await this.driver.screen();
      const field = nodes.find((n) => n.focused && n.className.includes("EditText")) ?? null;
      if (field || Date.now() >= deadline) return field;
    }
  }

  /** Types, and types again when the field shows nothing new: a keyboard just bound can drop it all. */
  private async typeInField(text: string): Promise<void> {
    const before = await this.waitForField();
    for (let attempt = 0; attempt < 3; attempt++) {
      await this.driver.inputText(text);
      if (!before) return;
      const deadline = Date.now() + 2000;
      while (Date.now() < deadline) {
        const { nodes } = await this.driver.screen();
        const field = nodes.find((n) => n.focused && n.className.includes("EditText"));
        if (!field || field.text !== before.text) return;
      }
    }
    throw new Error(`The field did not take the text: "${text}"`);
  }

  private record(
    cmdObj: Record<string, unknown>,
    status: "COMPLETED" | "FAILED" | "SKIPPED",
    timestamp: number,
    depth: number,
  ): void {
    this.records.push({
      command: cmdObj,
      metadata: {
        status,
        timestamp,
        duration: Date.now() - timestamp,
        sequenceNumber: this.seq++,
        depth,
      },
    });
  }

  private formatSelectorForLog(sel: string | SelectorObj): string {
    if (typeof sel === "string") return `"${sel}"`;
    const parts: string[] = [];
    if (sel.text) parts.push(`"${sel.text}"`);
    if (sel.id) parts.push(`id="${sel.id}"`);
    if (sel.point) parts.push(`point=${sel.point}`);
    if (sel.below) parts.push(`below=${JSON.stringify(sel.below)}`);
    if (sel.above) parts.push(`above=${JSON.stringify(sel.above)}`);
    if (sel.rightOf) parts.push(`rightOf=${JSON.stringify(sel.rightOf)}`);
    if (sel.leftOf) parts.push(`leftOf=${JSON.stringify(sel.leftOf)}`);
    if (sel.checked !== undefined) parts.push(`checked=${sel.checked}`);
    return parts.join(", ");
  }

  private toVideoMaskCommand(name: string, arg: any): Record<string, unknown> {
    if (name === "tapOn") {
      const sel = normalizeSelector(arg);
      return {
        tapOnElement: {
          selector: {
            textRegex: sel.text ?? null,
            idRegex: sel.id ?? null,
            optional: Boolean(sel.optional),
          },
        },
      };
    }
    return { [name]: arg };
  }

  async runCommands(commands: any[], baseDir: string, env: Record<string, string>, depth = 0): Promise<void> {
    for (const rawCmd of commands) {
      if (typeof rawCmd === "string") {
        await this.execSingle(rawCmd, undefined, baseDir, env, depth);
      } else if (rawCmd && typeof rawCmd === "object") {
        const entries = Object.entries(rawCmd);
        if (entries.length > 0) {
          const [name, arg] = entries[0];
          await this.execSingle(name, arg, baseDir, env, depth);
        }
      }
    }
  }

  private async execSingle(
    name: string,
    rawArg: any,
    baseDir: string,
    env: Record<string, string>,
    depth: number,
  ): Promise<void> {
    const ts = Date.now();
    const arg =
      name === "evalScript" || name === "runFlow" || name === "repeat"
        ? rawArg
        : this.interpolate(rawArg, env);

    try {
      switch (name) {
        case "tapOn": {
          const sel = normalizeSelector(arg);
          const hasOnlyPoint =
            sel.point !== undefined &&
            sel.text === undefined &&
            sel.id === undefined &&
            sel.below === undefined &&
            sel.above === undefined &&
            sel.leftOf === undefined &&
            sel.rightOf === undefined &&
            sel.checked === undefined;

          let x: number;
          let y: number;
          let tapped: UiNode | null = null;
          if (hasOnlyPoint) {
            [x, y] = parsePercentPoint(sel.point!, this.driver.width, this.driver.height);
          } else {
            let target = await this.elementToTap(sel, Boolean(sel.optional));
            if (!target) {
              if (sel.optional) {
                this.record(this.toVideoMaskCommand(name, arg), "SKIPPED", ts, depth);
                return;
              }
              throw new Error(`Element not found: ${this.formatSelectorForLog(sel)}`);
            }
            // Android's floating clipboard card (after Share > Copy) covers a bottom button such as
            // "Continuer avec Google": it is waited out.
            if (Date.now() - this.copiedAt < 15000 && target.bounds.y2 > this.driver.height * 0.82) {
              const clipDeadline = Date.now() + 8000;
              const covered = (nodes: UiNode[]) =>
                nodes.some(
                  (n) => n.resourceId.includes("clipboard") && isVisibleNode(n, this.driver.width, this.driver.height),
                );
              if (covered(await this.driver.viewHierarchy())) {
                while (Date.now() < clipDeadline && covered(await this.driver.viewHierarchy()));
                target = (await this.restingElement(sel, 3000)) ?? target;
              }
            }
            tapped = target;
            x = target.bounds.cx;
            y = target.bounds.cy;
            if (sel.point) {
              [x, y] = parsePercentPoint(sel.point, target.bounds.w, target.bounds.h, target.bounds.x1, target.bounds.y1);
            }
          }
          const { state } = hasOnlyPoint ? await this.driver.quiet(2000) : { state: await this.driver.state() };
          const before = arg?.retryTapIfNoChange ? (await this.driver.screen()).nodes : [];
          await this.driver.tap(x, y);
          // The next step must not read the screen this tap is about to replace. An optional tap (a
          // tab tapped again) often changes nothing.
          await this.driver.waitForChange(state, sel.optional ? 250 : 1000);
          if (tapped && arg?.retryTapIfNoChange) await this.tapAgainWhileThere(tapped, before, x, y);
          // Android's share sheet writes the clipboard on its own time before it closes.
          if (sel.id?.includes("intentresolver:id/copy")) {
            await Bun.sleep(450);
            this.copiedAt = Date.now();
          }
          this.record(this.toVideoMaskCommand(name, arg), "COMPLETED", ts, depth);
          break;
        }

        case "longPressOn": {
          const sel = normalizeSelector(arg);
          const node = await this.restingElement(sel, 17000);
          if (!node) throw new Error(`Element not found for longPressOn: ${this.formatSelectorForLog(sel)}`);
          await this.driver.longPress(node.bounds.cx, node.bounds.cy);
          await Bun.sleep(150);
          this.record({ longPressOn: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "assertVisible": {
          const sel = normalizeSelector(arg);
          const { ok } = await this.waitForSelector(sel, true, 10000);
          if (!ok) {
            if (sel.optional) {
              this.record({ assertVisible: arg }, "SKIPPED", ts, depth);
              return;
            }
            throw new Error(`Assertion is false: ${this.formatSelectorForLog(sel)} is visible`);
          }
          this.record({ assertVisible: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "assertNotVisible": {
          const sel = normalizeSelector(arg);
          const { ok } = await this.waitForSelector(sel, false, 5000);
          if (!ok) {
            if (sel.optional) {
              this.record({ assertNotVisible: arg }, "SKIPPED", ts, depth);
              return;
            }
            throw new Error(`Assertion is false: ${this.formatSelectorForLog(sel)} is not visible`);
          }
          this.record({ assertNotVisible: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "extendedWaitUntil": {
          const timeout = Number(arg.timeout ?? 15000);
          const wantVisible = arg.visible !== undefined;
          const target = wantVisible ? arg.visible : arg.notVisible;
          const { ok } = await this.waitForSelector(target, wantVisible, timeout);
          if (!ok) {
            if (arg.optional) {
              this.record({ extendedWaitUntil: arg }, "SKIPPED", ts, depth);
              return;
            }
            throw new Error(
              `Assertion is false: ${this.formatSelectorForLog(target)} is ${wantVisible ? "visible" : "not visible"}`,
            );
          }
          this.record({ extendedWaitUntil: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "scrollUntilVisible": {
          const element = arg.element;
          const dir = String(arg.direction ?? "DOWN").toUpperCase();
          const timeout = Number(arg.timeout ?? 20000);
          const centerElement = Boolean(arg.centerElement);
          const deadline = Date.now() + timeout;
          const W = this.driver.width;
          const H = this.driver.height;
          let prevFoundCy: number | null = null;
          let prevSignature = "";
          let way = dir;
          let turns = 0;

          while (true) {
            // Each look is at a list at rest: a fling still running would move what is found.
            const { nodes } = await this.driver.screen();
            const found = pickNode(nodes, element, W, H);
            const inSafeBand = found && found.bounds.cy >= H * 0.08 && found.bounds.cy <= H * 0.84;
            if (found && inSafeBand) {
              if (centerElement && (found.bounds.cy > H * 0.74 || found.bounds.cy < H * 0.16)) {
                const dy = found.bounds.cy > H * 0.74 ? -Math.round(H * 0.24) : Math.round(H * 0.24);
                await this.driver.swipe(W * 0.5, H * 0.5, W * 0.5, H * 0.5 + dy, 300);
              }
              break;
            }
            // Visible but the last swipe did not move it: the end of the page, it is as good as it gets.
            if (found && prevFoundCy !== null && Math.abs(found.bounds.cy - prevFoundCy) < 12) break;
            prevFoundCy = found ? found.bounds.cy : null;
            if (Date.now() >= deadline) {
              if (found) break;
              throw new Error(`Element not found after scrolling ${dir}: ${this.formatSelectorForLog(element)}`);
            }
            // The end of the page without it: a block that loaded late may have come in behind, so
            // the page is read back the other way.
            const signature = screenSignature(nodes);
            if (!found && signature === prevSignature && turns < 3) {
              way = { DOWN: "UP", UP: "DOWN", LEFT: "RIGHT", RIGHT: "LEFT" }[way] ?? way;
              turns++;
            }
            prevSignature = signature;
            // Controlled 310ms swipe: keeps tall fields (e.g. RÉSUMÉ..PUBLICATION) in view without fling
            if (way === "DOWN") await this.driver.swipe(W * 0.5, H * 0.72, W * 0.5, H * 0.34, 310);
            else if (way === "UP") await this.driver.swipe(W * 0.5, H * 0.30, W * 0.5, H * 0.68, 310);
            else if (way === "RIGHT") await this.driver.swipe(W * 0.82, H * 0.5, W * 0.18, H * 0.5, 300);
            else if (way === "LEFT") await this.driver.swipe(W * 0.18, H * 0.5, W * 0.82, H * 0.5, 300);
          }
          this.record({ scrollUntilVisible: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "scroll": {
          const W = this.driver.width;
          const H = this.driver.height;
          await this.driver.quiet();
          await this.driver.swipe(W * 0.5, H * 0.76, W * 0.5, H * 0.24, 240);
          this.record({ scroll: true }, "COMPLETED", ts, depth);
          break;
        }

        case "swipe": {
          const W = this.driver.width;
          const H = this.driver.height;
          const dur = Number(arg.duration ?? 250);
          await this.driver.quiet();
          if (arg.start && arg.end) {
            const [x1, y1] = parsePercentPoint(String(arg.start), W, H);
            const [x2, y2] = parsePercentPoint(String(arg.end), W, H);
            await this.driver.swipe(x1, y1, x2, y2, dur);
          } else {
            const dir = String(arg.direction ?? "DOWN").toUpperCase();
            // Maestro swipe direction = finger movement direction
            if (dir === "DOWN") await this.driver.swipe(W * 0.5, H * 0.25, W * 0.5, H * 0.75, dur);
            else if (dir === "UP") await this.driver.swipe(W * 0.5, H * 0.75, W * 0.5, H * 0.25, dur);
            else if (dir === "LEFT") await this.driver.swipe(W * 0.85, H * 0.5, W * 0.15, H * 0.5, dur);
            else if (dir === "RIGHT") await this.driver.swipe(W * 0.15, H * 0.5, W * 0.85, H * 0.5, dur);
          }
          this.record({ swipe: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "back": {
          const { state } = await this.driver.quiet();
          await this.driver.back();
          await this.driver.waitForChange(state, 1000);
          this.record({ back: true }, "COMPLETED", ts, depth);
          break;
        }

        case "inputText": {
          await this.typeInField(String(arg));
          this.record({ inputText: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "eraseText": {
          const count = Number(arg ?? 50);
          await this.waitForField();
          await this.driver.eraseText(count);
          this.record({ eraseText: count }, "COMPLETED", ts, depth);
          break;
        }

        case "copyTextFrom": {
          const sel = normalizeSelector(arg);
          const { ok, node } = await this.waitForSelector(sel, true, 8000);
          if (!ok || !node) throw new Error(`Element not found for copyTextFrom: ${this.formatSelectorForLog(sel)}`);
          this.maestro.copiedText = node.text || node.contentDesc || node.hintText || "";
          this.record({ copyTextFrom: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "evalScript": {
          this.runEvalScript(String(rawArg), env);
          this.record({ evalScript: rawArg }, "COMPLETED", ts, depth);
          break;
        }

        case "launchApp": {
          const opts = typeof arg === "object" && arg !== null ? arg : {};
          const appId = String(opts.appId ?? env.APP_ID);
          await this.driver.launchApp(appId, opts);
          this.record({ launchApp: opts }, "COMPLETED", ts, depth);
          break;
        }

        case "clearState": {
          const appId = typeof arg === "string" && arg ? arg : env.APP_ID;
          await this.driver.clearState(appId);
          await Bun.sleep(120);
          this.record({ clearState: appId }, "COMPLETED", ts, depth);
          break;
        }

        case "openLink": {
          await this.driver.openLink(String(arg));
          await Bun.sleep(280);
          this.record({ openLink: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "setAirplaneMode": {
          const enabled = String(arg).toLowerCase() === "enabled";
          await this.driver.setAirplaneMode(enabled);
          await Bun.sleep(280);
          this.record({ setAirplaneMode: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "waitForAnimationToEnd": {
          await this.driver.quiet(Math.min(Number(arg?.timeout ?? 1500), 2000));
          this.record({ waitForAnimationToEnd: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "takeScreenshot": {
          const relPath = String(arg).replace(/^\/+/, "");
          const outPath = path.join(
            this.flowArtifactDir,
            "takeScreenshot",
            relPath.endsWith(".png") ? relPath : `${relPath}.png`,
          );
          await this.driver.quiet(1000);
          this.pendingWrites.push((await this.driver.screenshotTo(outPath)).saved);
          this.record({ takeScreenshot: relPath }, "COMPLETED", ts, depth);
          break;
        }

        case "runFlow": {
          if (typeof rawArg === "string") {
            const subPath = path.resolve(baseDir, this.interpolate(rawArg, env));
            const sub = parseYamlFlow(subPath);
            const subEnv = { ...(sub.header.env ?? {}), ...env };
            await this.runCommands(sub.commands, path.dirname(subPath), subEnv, depth + 1);
            this.record({ runFlow: rawArg }, "COMPLETED", ts, depth);
          } else if (rawArg && typeof rawArg === "object") {
            if (rawArg.when) {
              const condOk = await this.checkCondition(rawArg.when, env);
              if (!condOk) {
                this.record({ runFlow: "skipped" }, "SKIPPED", ts, depth);
                return;
              }
            }
            const extraEnv: Record<string, string> = {};
            if (rawArg.env && typeof rawArg.env === "object") {
              for (const [k, v] of Object.entries(rawArg.env)) {
                extraEnv[k] = String(this.interpolate(v, env));
              }
            }
            if (rawArg.file) {
              const subPath = path.resolve(baseDir, this.interpolate(rawArg.file, env));
              const sub = parseYamlFlow(subPath);
              const subEnv = { ...(sub.header.env ?? {}), ...env, ...extraEnv };
              await this.runCommands(sub.commands, path.dirname(subPath), subEnv, depth + 1);
            } else if (Array.isArray(rawArg.commands)) {
              await this.runCommands(rawArg.commands, baseDir, { ...env, ...extraEnv }, depth + 1);
            }
            this.record({ runFlow: rawArg.file ?? "inline" }, "COMPLETED", ts, depth);
          }
          break;
        }

        case "repeat": {
          const maxTimes = Number(this.interpolate(rawArg.times ?? 1, env));
          let ran = 0;
          for (let i = 0; i < maxTimes; i++) {
            if (rawArg.while) {
              const condOk = await this.checkCondition(rawArg.while, env);
              if (!condOk) break;
            }
            ran++;
            await this.runCommands(rawArg.commands ?? [], baseDir, env, depth + 1);
          }
          this.record({ repeat: maxTimes }, ran > 0 ? "COMPLETED" : "SKIPPED", ts, depth);
          break;
        }

        default:
          throw new Error(`Unsupported command: ${name}`);
      }
    } catch (err) {
      this.record(this.toVideoMaskCommand(name, arg), "FAILED", ts, depth);
      throw err;
    }
  }
}

// ---------- CLI & JUnit output ----------

function escapeXmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatDur(sec: number): string {
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

function resolveFlowList(inputs: string[]): { flows: string[]; continueOnFailure: boolean } {
  const flows: string[] = [];
  let continueOnFailure = true;

  for (const inp of inputs) {
    const abs = path.resolve(inp);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      const cfgPath = path.join(abs, "config.yaml");
      const yamls = fs
        .readdirSync(abs)
        .filter((f) => f.endsWith(".yaml") && f !== "config.yaml")
        .sort()
        .map((f) => path.join(abs, f));

      if (fs.existsSync(cfgPath)) {
        const cfg = Bun.YAML.parse(fs.readFileSync(cfgPath, "utf8")) as any;
        const order: string[] = cfg?.executionOrder?.flowsOrder ?? [];
        if (cfg?.executionOrder?.continueOnFailure === false) continueOnFailure = false;
        if (order.length > 0) {
          const byName = new Map<string, string>();
          for (const f of yamls) {
            const { header } = parseYamlFlow(f);
            const name = String(header.name ?? path.basename(f, ".yaml"));
            byName.set(name, f);
          }
          for (const name of order) {
            const matched = byName.get(name);
            if (matched) flows.push(matched);
            else console.error(`Warning: flow "${name}" in config.yaml not found`);
          }
          continue;
        }
      }
      flows.push(...yamls);
    } else {
      flows.push(abs);
    }
  }
  return { flows, continueOnFailure };
}

async function main() {
  const args = process.argv.slice(2);
  let device = process.env.ANDROID_SERIAL ?? "";
  let junitOut = "";
  let artifactsDir = "";
  let reuseServer = false;
  const env: Record<string, string> = {};
  const inputs: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if ((a === "--device" || a === "--udid") && args[i + 1]) device = args[++i];
    else if (a === "--output" && args[i + 1]) junitOut = args[++i];
    else if (a === "--test-output-dir" && args[i + 1]) artifactsDir = args[++i];
    else if (a === "--format" && args[i + 1]) i++; // junit
    else if (a === "--reuse-server") reuseServer = true;
    else if (a === "-e" && args[i + 1]) {
      const kv = args[++i];
      const eq = kv.indexOf("=");
      if (eq > 0) env[kv.slice(0, eq)] = kv.slice(eq + 1);
    } else if (!a.startsWith("-")) {
      inputs.push(a);
    }
  }

  if (!device) throw new Error("Missing --device <serial>");
  if (inputs.length === 0) throw new Error("No flow files or directories specified");

  const { flows, continueOnFailure } = resolveFlowList(inputs);
  const nowDate = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const batchStamp =
    `${nowDate.getFullYear()}-${pad(nowDate.getMonth() + 1)}-${pad(nowDate.getDate())}_` +
    `${pad(nowDate.getHours())}${pad(nowDate.getMinutes())}${pad(nowDate.getSeconds())}`;
  const batchDir = artifactsDir ? path.join(artifactsDir, batchStamp) : path.join("/tmp/fast-e2e-artifacts", batchStamp);
  fs.mkdirSync(batchDir, { recursive: true });

  const driver = new AndroidFastDriver(device);
  driver.appId = env.APP_ID ?? "";
  const results: Array<{ name: string; file: string; time: number; ok: boolean; error?: string }> = [];
  let anyFailed = false;

  try {
    await driver.connect(reuseServer);

    for (const flowFile of flows) {
      const { header, commands } = parseYamlFlow(flowFile);
      const flowName = String(header.name ?? path.basename(flowFile, ".yaml"));
      const flowEnv = { ...(header.env ?? {}), ...env };
      const flowDir = path.join(batchDir, flowName);
      fs.mkdirSync(flowDir, { recursive: true });

      const runner = new FlowRunner(driver, flowDir);
      const t0 = Date.now();
      let ok = true;
      let errMsg = "";

      try {
        await runner.runCommands(commands, path.dirname(flowFile), flowEnv, 0);
      } catch (e: any) {
        ok = false;
        errMsg = e?.message ? String(e.message) : String(e);
        anyFailed = true;
        // The failed screen, outside takeScreenshot/, and what the app shows on it as text (the
        // app's own nodes only: a system sheet lists the phone's contacts and accounts).
        try {
          await runner.keepScreen(`step-${String(runner.seq).padStart(3, "0")}-failure`);
        } catch {}
      } finally {
        if (Array.isArray(header.onFlowComplete)) {
          try {
            await runner.runCommands(header.onFlowComplete, path.dirname(flowFile), flowEnv, 0);
          } catch (ce: any) {
            console.error(`  onFlowComplete warning (${flowName}): ${ce?.message ?? ce}`);
          }
        }
        for (const write of await Promise.allSettled(runner.pendingWrites)) {
          if (write.status === "rejected") console.error(`  capture lost (${flowName}): ${write.reason}`);
        }
        fs.writeFileSync(path.join(flowDir, "commands.json"), JSON.stringify(runner.records));
      }

      const elapsed = (Date.now() - t0) / 1000;
      results.push({ name: flowName, file: flowFile, time: elapsed, ok, error: errMsg });
      if (ok) {
        console.log(`[Passed] ${flowName} (${formatDur(elapsed)})`);
      } else {
        console.log(`[Failed] ${flowName} (${formatDur(elapsed)}) (${errMsg})`);
        if (!continueOnFailure) break;
      }
    }
  } finally {
    driver.close();
    const spent = Object.entries(driver.spent).sort(([, a], [, b]) => b.ms - a.ms);
    console.log(`Time: ${spent.map(([kind, { times, ms }]) => `${kind} ${Math.round(ms / 1000)}s (${times})`).join(", ")}`);
    if (driver.blindLooks > 0) console.log(`The phone named no focused window ${driver.blindLooks} times out of ${driver.looks}`);
  }

  if (junitOut) {
    fs.mkdirSync(path.dirname(path.resolve(junitOut)), { recursive: true });
    const failures = results.filter((r) => !r.ok).length;
    const totalTime = results.reduce((a, r) => a + r.time, 0);
    const lines = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<testsuites>`,
      `  <testsuite name="Test Suite" tests="${results.length}" failures="${failures}" time="${totalTime.toFixed(1)}">`,
    ];
    for (const r of results) {
      const attrs = `id="${escapeXmlAttr(r.name)}" name="${escapeXmlAttr(r.name)}" file="${escapeXmlAttr(r.file)}" time="${r.time.toFixed(1)}" status="${r.ok ? "SUCCESS" : "ERROR"}"`;
      if (r.ok) {
        lines.push(`    <testcase ${attrs}/>`);
      } else {
        lines.push(`    <testcase ${attrs}>`);
        lines.push(`      <failure message="${escapeXmlAttr(r.error ?? "Failed")}">${escapeXmlAttr(r.error ?? "Failed")}</failure>`);
        lines.push(`    </testcase>`);
      }
    }
    lines.push(`  </testsuite>`, `</testsuites>`);
    fs.writeFileSync(junitOut, lines.join("\n") + "\n");
  }

  process.exit(anyFailed ? 1 : 0);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err?.stack ?? String(err));
    process.exit(2);
  });
}
