interface Index {
  offsets: number[];
  /** Where offset 1 points to. */
  base: number;
  offsetSize: number;
  end: number;
}

function readNumber(file: Uint8Array, at: number, size: number): number {
  let value = 0;
  for (let i = 0; i < size; i += 1) value = value * 256 + file[at + i];
  return value;
}

function writeNumber(
  file: Uint8Array,
  at: number,
  size: number,
  value: number
): void {
  for (let i = size - 1, left = value; i >= 0; i -= 1) {
    file[at + i] = left & 255;
    left = Math.floor(left / 256);
  }
}

function readIndex(file: Uint8Array, at: number): Index {
  const count = readNumber(file, at, 2);
  if (!count) return { offsets: [], base: at + 1, offsetSize: 0, end: at + 2 };
  const offsetSize = file[at + 2];
  const offsets = Array.from({ length: count + 1 }, (_, i) =>
    readNumber(file, at + 3 + i * offsetSize, offsetSize)
  );
  const base = at + 2 + (count + 1) * offsetSize;
  return { offsets, base, offsetSize, end: base + offsets[count] };
}

interface Operand {
  value: number;
  at: number;
  size: number;
}

/** Reads a dictionary, keeping where each last operand is stored. */
function readDict(file: Uint8Array, from: number, to: number) {
  const entries = new Map<number, Operand>();
  let last: Operand = { value: 0, at: from, size: 0 };
  let at = from;
  while (at < to) {
    const byte = file[at];
    if (byte <= 21) {
      const key = byte === 12 ? 1200 + file[at + 1] : byte;
      entries.set(key, last);
      at += byte === 12 ? 2 : 1;
      continue;
    }
    let size = 1;
    let value = byte - 139;
    if (byte === 28) {
      size = 3;
      value = (readNumber(file, at + 1, 2) << 16) >> 16;
    } else if (byte === 29) {
      size = 5;
      value = readNumber(file, at + 1, 4) | 0;
    } else if (byte === 30) {
      while ((file[at + size] & 15) !== 15 && at + size < to) size += 1;
      size += 1;
      value = NaN;
    } else if (byte >= 247 && byte <= 250) {
      size = 2;
      value = (byte - 247) * 256 + file[at + 1] + 108;
    } else if (byte >= 251 && byte <= 254) {
      size = 2;
      value = -(byte - 251) * 256 - file[at + 1] - 108;
    }
    last = { value, at, size };
    at += size;
  }
  return entries;
}

const CHARSET = 15;
const CHAR_STRINGS = 17;
const ROS = 1230;

/**
 * Rewrites a CFF font so that only the wanted characters keep an outline.
 * Returns null for a font it cannot read.
 */
export function pruneCff(
  source: Uint8Array,
  { cids }: { cids: Set<number> }
): Uint8Array | null {
  try {
    let file = source.slice();
    if (file[0] !== 1) return null;
    const names = readIndex(file, file[2]);
    const tops = readIndex(file, names.end);
    if (tops.offsets.length !== 2) return null;
    const top = readDict(file, tops.base + tops.offsets[0], tops.end);
    const charStringsAt = top.get(CHAR_STRINGS)?.value;
    if (!charStringsAt) return null;
    const chars = readIndex(file, charStringsAt);
    const count = chars.offsets.length - 1;
    if (count < 1 || chars.end > file.length) return null;

    const isCidFont = top.has(ROS);
    const charset = top.get(CHARSET);
    // Without character numbers of its own, a font is addressed by glyph.
    const numbers = Array.from({ length: count }, (_, gid) => gid);
    let ranges = 0;
    let format = -1;
    if (isCidFont) {
      if (!charset || charset.value <= 2) return null;
      let at = charset.value;
      format = file[at];
      at += 1;
      for (let gid = 1; gid < count; ) {
        const first = readNumber(file, at, 2);
        const left = format ? readNumber(file, at + 2, format) : 0;
        if (format > 2 || at > file.length) return null;
        for (let i = 0; i <= left && gid < count; i += 1, gid += 1)
          numbers[gid] = first + i;
        at += 2 + format;
        ranges += 1;
      }
    }
    const keep = numbers.map((cid, gid) => gid === 0 || cids.has(cid));

    // Outlines only get shorter, so they can move up within their place.
    const outlines = chars.offsets
      .slice(0, -1)
      .map((from, gid) =>
        keep[gid]
          ? file.slice(chars.base + from, chars.base + chars.offsets[gid + 1])
          : Uint8Array.of(14)
      );
    const total = outlines.reduce((sum, outline) => sum + outline.length, 0);
    if (total > chars.end - chars.base - 1) return null;
    file.fill(0, chars.base + 1, chars.end);
    let offset = 1;
    outlines.forEach((outline, gid) => {
      file.set(outline, chars.base + offset);
      offset += outline.length;
      writeNumber(
        file,
        charStringsAt + 3 + (gid + 1) * chars.offsetSize,
        chars.offsetSize,
        offset
      );
    });

    // One unbroken range says nothing about which characters were used.
    if (isCidFont && !(format > 0 && ranges === 1)) {
      let spare = 65535;
      const list = numbers.slice(1).map((cid, i) => {
        if (keep[i + 1]) return cid;
        while (cids.has(spare)) spare -= 1;
        spare -= 1;
        return spare + 1;
      });
      let at = charset!.value;
      if (format > 0) {
        // The plain list needs more room than ranges did: add it at the end.
        const { at: operand, size } = charset!;
        const fits = size === 5 || (size === 3 && file.length < 32768);
        if (!fits) return null;
        file.fill(0, at, at + 1 + ranges * (2 + format));
        at = file.length;
        const longer = new Uint8Array(at + 1 + list.length * 2);
        longer.set(file);
        file = longer;
        writeNumber(file, operand + 1, size - 1, at);
      }
      list.forEach((cid, i) => writeNumber(file, at + 1 + i * 2, 2, cid));
    }
    return file;
  } catch {
    return null;
  }
}
