type CharMap = Map<number, number>;
interface Subtable {
  platform: number;
  encoding: number;
  map: CharMap;
}

/** The glyphs to keep, by number or by the codes a simple font uses. */
export type Wanted =
  | { gids: Set<number> }
  | {
      codes: Set<number>;
      unicode(code: number): number | undefined;
      symbolic: boolean;
    };

const view = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function readTables(file: Uint8Array): Map<string, Uint8Array> | null {
  const data = view(file);
  const version = data.getUint32(0);
  if (version !== 0x00010000 && version !== 0x74727565) return null;
  const tables = new Map<string, Uint8Array>();
  for (let i = 0; i < data.getUint16(4); i += 1) {
    const at = 12 + i * 16;
    const tag = String.fromCharCode(...file.subarray(at, at + 4));
    const offset = data.getUint32(at + 8);
    const length = data.getUint32(at + 12);
    // Subsets sometimes overstate the length of the last table.
    if (offset > file.length) return null;
    tables.set(tag, file.subarray(offset, offset + length));
  }
  return tables;
}

function readOffsets(tables: Map<string, Uint8Array>): number[] | null {
  const [head, maxp, loca] = ['head', 'maxp', 'loca'].map((t) => tables.get(t));
  if (!head || !maxp || !loca) return null;
  const long = view(head).getInt16(50) === 1;
  const count = view(maxp).getUint16(4) + 1;
  const data = view(loca);
  return Array.from({ length: count }, (_, i) =>
    long ? data.getUint32(i * 4) : data.getUint16(i * 2) * 2
  );
}

/** The size of every outline. Zero means the glyph is blank. */
export function readGlyphLengths(file: Uint8Array): number[] {
  const offsets = readOffsets(readTables(file)!)!;
  return offsets.slice(1).map((end, i) => end - offsets[i]);
}

function readCharMaps(table: Uint8Array): Subtable[] | null {
  const data = view(table);
  const subtables: Subtable[] = [];
  for (let i = 0; i < data.getUint16(2); i += 1) {
    const at = data.getUint32(4 + i * 8 + 4);
    const map: CharMap = new Map();
    const format = data.getUint16(at);
    if (format === 0) {
      for (let c = 0; c < 256; c += 1) map.set(c, data.getUint8(at + 6 + c));
    } else if (format === 4) {
      const segments = data.getUint16(at + 6) / 2;
      const ends = at + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const ranges = deltas + segments * 2;
      for (let s = 0; s < segments; s += 1) {
        const start = data.getUint16(starts + s * 2);
        const end = data.getUint16(ends + s * 2);
        const delta = data.getUint16(deltas + s * 2);
        const range = data.getUint16(ranges + s * 2);
        for (let c = start; c <= end && c < 0xffff; c += 1) {
          let gid = c;
          if (range) {
            const slot = ranges + s * 2 + range + (c - start) * 2;
            if (slot + 2 > table.length) continue;
            gid = data.getUint16(slot);
            if (!gid) continue;
          }
          map.set(c, (gid + delta) & 0xffff);
        }
      }
    } else if (format === 6) {
      const first = data.getUint16(at + 6);
      for (let k = 0; k < data.getUint16(at + 8); k += 1)
        map.set(first + k, data.getUint16(at + 10 + k * 2));
    } else if (format === 12) {
      for (let g = 0; g < data.getUint32(at + 12); g += 1) {
        const group = at + 16 + g * 12;
        const start = data.getUint32(group);
        const end = Math.min(data.getUint32(group + 4), start + 0xffff);
        for (let c = start; c <= end; c += 1)
          map.set(c, data.getUint32(group + 8) + c - start);
      }
    } else if (format !== 14) {
      return null;
    }
    subtables.push({
      platform: data.getUint16(4 + i * 8),
      encoding: data.getUint16(4 + i * 8 + 2),
      map,
    });
  }
  return subtables;
}

function writeCharMaps(subtables: Subtable[]): Uint8Array {
  const u16 = (value: number) => [(value >> 8) & 255, value & 255];
  const u32 = (value: number) => [...u16(value >>> 16), ...u16(value)];
  const bodies = subtables.map(({ platform, map }) => {
    const entries = [...map].filter(([c]) => c < 0xffff);
    if (platform === 1 && entries.every(([c, g]) => c < 256 && g < 256))
      return [
        ...u16(0),
        ...u16(262),
        ...u16(0),
        ...Array.from({ length: 256 }, (_, c) => map.get(c) ?? 0),
      ];
    // One segment per character that does not continue the previous one.
    const segments: { start: number; end: number; delta: number }[] = [];
    for (const [c, gid] of entries.sort((a, b) => a[0] - b[0])) {
      const last = segments[segments.length - 1];
      const delta = (gid - c) & 0xffff;
      if (last?.end === c - 1 && last.delta === delta) last.end = c;
      else segments.push({ start: c, end: c, delta });
    }
    segments.push({ start: 0xffff, end: 0xffff, delta: 1 });
    const count = segments.length;
    const power = 2 ** Math.floor(Math.log2(count));
    return [
      ...u16(4),
      ...u16(16 + count * 8),
      ...u16(0),
      ...u16(count * 2),
      ...u16(power * 2),
      ...u16(Math.log2(power)),
      ...u16((count - power) * 2),
      ...segments.flatMap(({ end }) => u16(end)),
      ...u16(0),
      ...segments.flatMap(({ start }) => u16(start)),
      ...segments.flatMap(({ delta }) => u16(delta)),
      ...segments.flatMap(() => u16(0)),
    ];
  });
  let offset = 4 + subtables.length * 8;
  const directory = subtables.flatMap(({ platform, encoding }, i) => {
    const entry = [...u16(platform), ...u16(encoding), ...u32(offset)];
    offset += bodies[i].length;
    return entry;
  });
  return Uint8Array.from([
    ...u16(0),
    ...u16(subtables.length),
    ...directory,
    ...bodies.flat(),
  ]);
}

/** Adds the glyphs that composite glyphs are built from. */
function withComponents(
  gids: Set<number>,
  glyf: Uint8Array,
  offsets: number[]
): Set<number> {
  const all = new Set<number>();
  const queue = [0, ...gids];
  const data = view(glyf);
  while (queue.length) {
    const gid = queue.pop()!;
    if (all.has(gid) || gid >= offsets.length - 1) continue;
    all.add(gid);
    let at = offsets[gid];
    if (offsets[gid + 1] - at < 12 || data.getInt16(at) >= 0) continue;
    at += 10;
    for (let more = true; more; ) {
      const flags = data.getUint16(at);
      queue.push(data.getUint16(at + 2));
      at += 4 + (flags & 1 ? 4 : 2);
      if (flags & 8) at += 2;
      else if (flags & 0x40) at += 4;
      else if (flags & 0x80) at += 8;
      more = Boolean(flags & 0x20);
    }
  }
  return all;
}

function writeFont(tables: Map<string, Uint8Array>): Uint8Array {
  const tags = [...tables.keys()].sort();
  const header = 12 + tags.length * 16;
  const padded = (length: number) => Math.ceil(length / 4) * 4;
  const size = tags.reduce(
    (sum, tag) => sum + padded(tables.get(tag)!.length),
    header
  );
  const file = new Uint8Array(size);
  const data = view(file);
  const sum = (from: number, length: number) => {
    let total = 0;
    for (let i = from; i < from + length; i += 4)
      total = (total + data.getUint32(i)) >>> 0;
    return total;
  };
  const power = 2 ** Math.floor(Math.log2(tags.length));
  data.setUint32(0, 0x00010000);
  data.setUint16(4, tags.length);
  data.setUint16(6, power * 16);
  data.setUint16(8, Math.log2(power));
  data.setUint16(10, (tags.length - power) * 16);
  let offset = header;
  let headAt = 0;
  tags.forEach((tag, i) => {
    const table = tables.get(tag)!;
    file.set(table, offset);
    if (tag === 'head') {
      headAt = offset;
      data.setUint32(offset + 8, 0);
    }
    const at = 12 + i * 16;
    for (let k = 0; k < 4; k += 1) file[at + k] = tag.charCodeAt(k);
    data.setUint32(at + 4, sum(offset, padded(table.length)));
    data.setUint32(at + 8, offset);
    data.setUint32(at + 12, table.length);
    offset += padded(table.length);
  });
  data.setUint32(headAt + 8, (0xb1b0afba - sum(0, size)) >>> 0);
  return file;
}

const KEPT_TABLES = ['cvt ', 'fpgm', 'prep', 'head', 'hhea', 'maxp'];

/**
 * Rewrites a font so that only the wanted glyphs have an outline, a width and
 * a character. Returns null for a font it cannot read.
 */
export function pruneTrueType(
  file: Uint8Array,
  wanted: Wanted
): Uint8Array | null {
  try {
    const tables = readTables(file);
    const offsets = tables && readOffsets(tables);
    const glyf = tables?.get('glyf');
    if (!tables || !offsets || !glyf) return null;

    let gids: Set<number>;
    let subtables: Subtable[] = [];
    if ('gids' in wanted) gids = wanted.gids;
    else {
      const found = tables.has('cmap') && readCharMaps(tables.get('cmap')!);
      if (!found) return null;
      subtables = found;
      gids = new Set();
      for (const code of wanted.codes) {
        // Viewers differ in which table they consult, so keep every candidate.
        const keys = [0, 0xf000, 0xf100, 0xf200].map((base) => base + code);
        const unicode = wanted.unicode(code);
        if (unicode !== undefined) keys.push(unicode);
        for (const { map } of subtables)
          for (const key of keys) {
            const gid = map.get(key);
            if (gid) gids.add(gid);
          }
      }
    }
    gids = withComponents(gids, glyf, offsets);

    const count = offsets.length - 1;
    const long = view(tables.get('head')!).getInt16(50) === 1;
    const loca = new Uint8Array((count + 1) * (long ? 4 : 2));
    const locaData = view(loca);
    const outlines: Uint8Array[] = [];
    let end = 0;
    for (let gid = 0; gid <= count; gid += 1) {
      if (long) locaData.setUint32(gid * 4, end);
      else locaData.setUint16(gid * 2, end / 2);
      if (gid === count || !gids.has(gid)) continue;
      const outline = glyf.subarray(offsets[gid], offsets[gid + 1]);
      outlines.push(outline);
      end += outline.length + (outline.length % 2);
    }
    const newGlyf = new Uint8Array(end);
    let at = 0;
    for (const outline of outlines) {
      newGlyf.set(outline, at);
      at += outline.length + (outline.length % 2);
    }

    const result = new Map<string, Uint8Array>();
    for (const tag of KEPT_TABLES) {
      const table = tables.get(tag);
      if (table) result.set(tag, table.slice());
    }
    result.set('loca', loca);
    result.set('glyf', newGlyf);

    const hhea = tables.get('hhea');
    const hmtx = tables.get('hmtx')?.slice();
    if (!hhea || !hmtx) return null;
    const full = view(hhea).getUint16(34);
    for (let gid = 0; gid < count; gid += 1) {
      if (gids.has(gid)) continue;
      const from = gid < full ? gid * 4 : full * 4 + (gid - full) * 2;
      hmtx.fill(0, from, from + (gid < full ? 4 : 2));
    }
    result.set('hmtx', hmtx);

    if (subtables.length) {
      for (const { map } of subtables)
        for (const [key, gid] of map)
          if (!gids.has(gid) || !gid) map.delete(key);
      result.set('cmap', writeCharMaps(subtables));
    }
    if (tables.has('post')) {
      // Version 3 carries no glyph names.
      const post = new Uint8Array(32);
      post.set(tables.get('post')!.subarray(0, 32));
      view(post).setUint32(0, 0x00030000);
      result.set('post', post);
    }
    return writeFont(result);
  } catch {
    return null;
  }
}
