#!/usr/bin/env bun
/**
 * Fast Android E2E runner for Maestro YAML flows.
 *
 * Talks directly to Maestro's on-device gRPC instrumentation server (dev.mobile.maestro.test)
 * over HTTP/2 + ADB, eliminating Maestro CLI's ~3.5s per-tap settle loops, 7s conditional
 * notVisible timeouts, and 35s JVM startup overhead while preserving full Maestro YAML
 * semantics, JUnit XML, commands.json (for video chapters & masking), and screenshots.
 */
import http2 from "node:http2";
import fs from "node:fs";
import path from "node:path";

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

// ---------- ADB & gRPC Driver ----------

class AndroidFastDriver {
  serial: string;
  port: number;
  client: http2.ClientHttp2Session | null = null;
  instProc: ReturnType<typeof Bun.spawn> | null = null;
  ownsServer = false;
  width = 1080;
  height = 2400;
  defaultIme = "";
  maestroImeEnabled = false;
  private cachedHierarchy: { nodes: UiNode[]; at: number } | null = null;
  private shellProc: ReturnType<typeof Bun.spawn> | null = null;
  private shellReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private shellBuf = "";
  private shellSeq = 0;

  invalidateCache(): void {
    this.cachedHierarchy = null;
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

  async adbShellAsync(cmd: string): Promise<string> {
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

  async viewHierarchy(maxCacheMs = 0): Promise<UiNode[]> {
    // Validated across consecutive read-only steps; immediately invalidated by every mutating
    // action and by polled transitions (extendedWaitUntil/scrollUntilVisible).
    if (maxCacheMs > 0 && this.cachedHierarchy && Date.now() - this.cachedHierarchy.at < maxCacheMs) {
      return this.cachedHierarchy.nodes;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await this.grpcCall("viewHierarchy", new Uint8Array(), 10000);
        const f = decodeProtoFields(res);
        const raw = f.get(1)?.[0];
        const xml = Buffer.isBuffer(raw) ? raw.toString("utf8") : "";
        const nodes = parseHierarchy(xml);
        this.cachedHierarchy = { nodes, at: Date.now() };
        return nodes;
      } catch (e) {
        if (attempt === 2) throw e;
        await this.ensureConnected();
        await Bun.sleep(100);
      }
    }
    return [];
  }

  async tap(x: number, y: number): Promise<void> {
    this.invalidateCache();
    const rx = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    const ry = Math.max(0, Math.min(this.height - 1, Math.round(y)));
    await this.grpcCall("tap", Buffer.concat([encodeInt(1, rx), encodeInt(2, ry)]));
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

  async screenshot(): Promise<Buffer> {
    const res = await this.grpcCall("screenshot", new Uint8Array(), 10000);
    const f = decodeProtoFields(res);
    const bytes = f.get(1)?.[0];
    if (Buffer.isBuffer(bytes) && bytes.length > 100) return bytes;
    const raw = Bun.spawnSync(["adb", "-s", this.serial, "exec-out", "screencap", "-p"], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
    });
    return Buffer.from(raw.stdout);
  }

  async inputText(text: string): Promise<void> {
    this.invalidateCache();
    // Short printable ASCII goes directly via gRPC inputText (keeps Gboard visible, e.g. 76-sheet-keyboard)
    const isShortAscii = text.length <= 10 && /^[\x20-\x7e]+$/.test(text);
    if (isShortAscii) {
      await this.grpcCall("inputText", encodeString(1, text), 15000);
      return;
    }
    // Non-ASCII or long text: commit atomically via Maestro's Unicode IME receiver (~300ms vs 3-5s)
    if (!this.maestroImeEnabled) {
      await this.adbShellAsync("ime enable dev.mobile.maestro/.input.MaestroInputMethodService >/dev/null 2>&1");
      this.maestroImeEnabled = true;
    }
    const prev = (await this.adbShellAsync("settings get secure default_input_method")) || this.defaultIme;
    await this.adbShellAsync("ime set dev.mobile.maestro/.input.MaestroInputMethodService >/dev/null 2>&1");
    await Bun.sleep(100);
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
      const nodes = await this.viewHierarchy(0);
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
    const nodes = await this.driver.viewHierarchy(1200);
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
    initialCacheMs = 1200,
  ): Promise<{ ok: boolean; node: UiNode | null; waited: boolean }> {
    const deadline = Date.now() + timeoutMs;
    let first = true;
    while (true) {
      const nodes = await this.driver.viewHierarchy(first ? initialCacheMs : 0);
      const wasFirst = first;
      first = false;
      const node = pickNode(nodes, sel, this.driver.width, this.driver.height);
      if (wantVisible ? node !== null : node === null) {
        return { ok: true, node, waited: !wasFirst };
      }
      if (Date.now() >= deadline) {
        return { ok: false, node, waited: true };
      }
      await Bun.sleep(60);
    }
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

          if (hasOnlyPoint) {
            // Raw coordinate taps have no selector to wait for; let any preceding menu or
            // form expansion animation finish laying out the target at these coordinates.
            await Bun.sleep(280);
            const [x, y] = parsePercentPoint(sel.point!, this.driver.width, this.driver.height);
            await this.driver.tap(x, y);
            await Bun.sleep(60);
          } else {
            const timeout = sel.optional ? 1000 : 17000;
            // Reuse static cache (invalidated by every mutating command and polled transition)
            const { ok, node, waited } = await this.waitForSelector(sel, true, timeout, 1500);
            if (!ok || !node) {
              if (sel.optional) {
                this.record(this.toVideoMaskCommand(name, arg), "SKIPPED", ts, depth);
                return;
              }
              throw new Error(`Element not found: ${this.formatSelectorForLog(sel)}`);
            }
            // If the element just appeared during polling (e.g. sheet/activity entrance), give it
            // a brief settle and re-read bounds so the tap lands on its resting position.
            let target = node;
            if (waited) {
              await Bun.sleep(100);
              const freshNodes = await this.driver.viewHierarchy(0);
              const fresh = pickNode(freshNodes, sel, this.driver.width, this.driver.height);
              if (fresh) target = fresh;
            }
            // If Android's floating clipboard overlay (after Share > Copy) covers a bottom button
            // like "Continuer avec Google", wait for it to fade before tapping.
            if (target.bounds.y2 > this.driver.height * 0.82) {
              const checkNodes = await this.driver.viewHierarchy(1500);
              const clipOverlay = checkNodes.find(
                (n) =>
                  n.resourceId.includes("clipboard") &&
                  isVisibleNode(n, this.driver.width, this.driver.height),
              );
              if (clipOverlay) {
                const clipDeadline = Date.now() + 4500;
                while (Date.now() < clipDeadline) {
                  await Bun.sleep(250);
                  const ns = await this.driver.viewHierarchy(0);
                  if (!ns.some((n) => n.resourceId.includes("clipboard"))) break;
                }
              }
            }
            let x = target.bounds.cx;
            let y = target.bounds.cy;
            if (sel.point) {
              [x, y] = parsePercentPoint(sel.point, target.bounds.w, target.bounds.h, target.bounds.x1, target.bounds.y1);
            }
            await this.driver.tap(x, y);
            // Android's share-sheet Copy action writes the clipboard asynchronously before closing
            const postWait = sel.id?.includes("intentresolver:id/copy") ? 450 : 120;
            await Bun.sleep(postWait);
          }
          this.record(this.toVideoMaskCommand(name, arg), "COMPLETED", ts, depth);
          break;
        }

        case "longPressOn": {
          const sel = normalizeSelector(arg);
          const { ok, node } = await this.waitForSelector(sel, true, 8000);
          if (!ok || !node) throw new Error(`Element not found for longPressOn: ${this.formatSelectorForLog(sel)}`);
          await this.driver.longPress(node.bounds.cx, node.bounds.cy);
          await Bun.sleep(150);
          this.record({ longPressOn: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "assertVisible": {
          const sel = normalizeSelector(arg);
          const { ok } = await this.waitForSelector(sel, true, 5000);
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
          const { ok } = await this.waitForSelector(sel, false, 3000);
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
          const { ok, waited } = await this.waitForSelector(target, wantVisible, timeout);
          if (!ok) {
            if (arg.optional) {
              this.record({ extendedWaitUntil: arg }, "SKIPPED", ts, depth);
              return;
            }
            throw new Error(
              `Assertion is false: ${this.formatSelectorForLog(target)} is ${wantVisible ? "visible" : "not visible"}`,
            );
          }
          // If the target just appeared mid-transition, let the page finish settling and force fresh bounds next
          if (waited) {
            await Bun.sleep(100);
            this.driver.invalidateCache();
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
          let first = true;
          let scrolled = false;
          let prevFoundCy: number | null = null;

          while (true) {
            const nodes = await this.driver.viewHierarchy(first ? 800 : 0);
            first = false;
            const found = pickNode(nodes, element, W, H);
            const inSafeBand = found && found.bounds.cy >= H * 0.08 && found.bounds.cy <= H * 0.84;
            if (found && inSafeBand) {
              if (centerElement && (found.bounds.cy > H * 0.74 || found.bounds.cy < H * 0.16)) {
                const dy = found.bounds.cy > H * 0.74 ? -Math.round(H * 0.24) : Math.round(H * 0.24);
                await this.driver.swipe(W * 0.5, H * 0.5, W * 0.5, H * 0.5 + dy, 300);
                scrolled = true;
              }
              break;
            }
            // End-of-scroll detection: if the element is already visible and a swipe did not
            // move it (e.g. bottom of a form), stop immediately instead of spinning until timeout.
            if (found && prevFoundCy !== null && Math.abs(found.bounds.cy - prevFoundCy) < 12) {
              break;
            }
            prevFoundCy = found ? found.bounds.cy : null;
            if (Date.now() >= deadline) {
              if (found) break;
              throw new Error(`Element not found after scrolling ${dir}: ${this.formatSelectorForLog(element)}`);
            }
            scrolled = true;
            // Controlled 310ms swipe: keeps tall fields (e.g. RÉSUMÉ..PUBLICATION) in view without fling
            if (dir === "DOWN") await this.driver.swipe(W * 0.5, H * 0.72, W * 0.5, H * 0.34, 310);
            else if (dir === "UP") await this.driver.swipe(W * 0.5, H * 0.30, W * 0.5, H * 0.68, 310);
            else if (dir === "RIGHT") await this.driver.swipe(W * 0.82, H * 0.5, W * 0.18, H * 0.5, 300);
            else if (dir === "LEFT") await this.driver.swipe(W * 0.18, H * 0.5, W * 0.82, H * 0.5, 300);
            await Bun.sleep(120);
          }
          if (scrolled) {
            // Ensure list momentum fully stopped and next tap reads resting coordinates
            await Bun.sleep(150);
            this.driver.invalidateCache();
          }
          this.record({ scrollUntilVisible: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "scroll": {
          const W = this.driver.width;
          const H = this.driver.height;
          await this.driver.swipe(W * 0.5, H * 0.76, W * 0.5, H * 0.24, 240);
          await Bun.sleep(150);
          this.record({ scroll: true }, "COMPLETED", ts, depth);
          break;
        }

        case "swipe": {
          const W = this.driver.width;
          const H = this.driver.height;
          const dur = Number(arg.duration ?? 250);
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
          await Bun.sleep(120);
          this.record({ swipe: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "back": {
          await this.driver.back();
          await Bun.sleep(280);
          this.record({ back: true }, "COMPLETED", ts, depth);
          break;
        }

        case "inputText": {
          await this.driver.inputText(String(arg));
          await Bun.sleep(100);
          this.record({ inputText: arg }, "COMPLETED", ts, depth);
          break;
        }

        case "eraseText": {
          const count = Number(arg ?? 50);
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
          const requested = Number(arg?.timeout ?? 1500);
          // Navigation transitions (<=3000ms, e.g. tab/home) only need a brief settle;
          // screenshot captures (5000ms, shot.yaml) get extra time for cover fade-in.
          await Bun.sleep(requested >= 4500 ? 420 : 200);
          this.driver.invalidateCache();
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
          const png = await this.driver.screenshot();
          this.pendingWrites.push(
            fs.promises.mkdir(path.dirname(outPath), { recursive: true }).then(() => fs.promises.writeFile(outPath, png)),
          );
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
        // Capture failure screenshot outside takeScreenshot/
        try {
          const failDir = path.join(flowDir, "screenshots");
          fs.mkdirSync(failDir, { recursive: true });
          const png = await driver.screenshot();
          fs.writeFileSync(path.join(failDir, `step-${String(runner.seq).padStart(3, "0")}-failure.png`), png);
        } catch {}
      } finally {
        if (Array.isArray(header.onFlowComplete)) {
          try {
            await runner.runCommands(header.onFlowComplete, path.dirname(flowFile), flowEnv, 0);
          } catch (ce: any) {
            console.error(`  onFlowComplete warning (${flowName}): ${ce?.message ?? ce}`);
          }
        }
        await Promise.all(runner.pendingWrites);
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
