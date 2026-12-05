/**
 * 纯 TypeScript 零依赖 ISO/IEC 18004 标准 QR Code 编码器（Byte Mode · 纠错等级 M · Version 1–7）
 * 产出的矩阵可被微信 / iOS / Android 原生相机直接扫描打开。
 */

export interface QrMatrix {
  version: number;
  size: number;
  /** true 表示深色模块，false 表示浅色模块 */
  modules: boolean[][];
}

interface VersionSpecM {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignment: number[];
}

/** ISO/IEC 18004 Error Correction Level M (15% 容错) 参数表（Version 1–7） */
const VERSION_SPECS_M: VersionSpecM[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: 1, alignment: [] },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignment: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignment: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignment: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: 2, alignment: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: 4, alignment: [6, 34] },
  { version: 7, size: 45, dataCodewords: 124, ecPerBlock: 18, blocks: 4, alignment: [6, 22, 38] },
];

// GF(256) 乘法与幂表（本原多项式 x^8 + x^4 + x^3 + x^2 + 1 = 0x11D）
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function encodeUtf8(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function selectVersionM(byteLen: number): VersionSpecM {
  // Byte mode overhead: 4 bits mode + 8 bits length = 12 bits; plus 4-bit terminator = 2 bytes max overhead
  const needed = byteLen + 2;
  for (const spec of VERSION_SPECS_M) {
    if (spec.dataCodewords >= needed) return spec;
  }
  return VERSION_SPECS_M[VERSION_SPECS_M.length - 1];
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpecM): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  const maxBytes = Math.min(bytes.length, spec.dataCodewords - 2);
  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for Versions 1–9)
  pushBits(maxBytes, 8);
  for (let i = 0; i < maxBytes; i++) {
    pushBits(bytes[i], 8);
  }

  const totalDataBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zero bits)
  const termLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(spec.dataCodewords);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    out[i] = b;
  }
  // Pad codewords alternating 0xEC and 0x11
  const padBytes = [0xec, 0x11];
  for (let i = byteCount; i < spec.dataCodewords; i++) {
    out[i] = padBytes[(i - byteCount) % 2];
  }
  return out;
}

function interleaveBlocks(data: Uint8Array, spec: VersionSpecM): Uint8Array {
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
  }

  const result: number[] = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) result.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) result.push(ecBlocks[b][i]);
  }
  return new Uint8Array(result);
}

function computeFormatBitsM(mask: number): number {
  // EC Level M = 00
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionInfoBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function maskPredicate(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function computePenalty(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: runs of 5+ same-color modules in rows and columns
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        run++;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === modules[r - 1][c]) {
        run++;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like patterns 1:1:3:1:1 with 4 light modules on either side
  const isFinderLike = (line: boolean[], i: number) =>
    (line[i] &&
      !line[i + 1] &&
      line[i + 2] &&
      line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      !line[i + 7] &&
      !line[i + 8] &&
      !line[i + 9] &&
      !line[i + 10]) ||
    (!line[i] &&
      !line[i + 1] &&
      !line[i + 2] &&
      !line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      line[i + 7] &&
      line[i + 8] &&
      !line[i + 9] &&
      line[i + 10]);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 11; c++) {
      if (isFinderLike(modules[r], c)) penalty += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    const col = modules.map((row) => row[c]);
    for (let r = 0; r <= n - 11; r++) {
      if (isFinderLike(col, r)) penalty += 40;
    }
  }

  // Rule 4: dark module balance around 50%
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (modules[r][c]) dark++;
  }
  const pct = (dark * 100) / (n * n);
  const diff = Math.floor(Math.abs(pct - 50) / 5);
  penalty += diff * 10;

  return penalty;
}

function buildMatrixWithMask(spec: VersionSpecM, codewords: Uint8Array, mask: number): boolean[][] {
  const n = spec.size;
  const modules: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFunc: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  // 1. Finder patterns (3 corners) + 1-module white separator
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inCore));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // 2. Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // 3. Alignment patterns (Version >= 2)
  const centers = spec.alignment;
  for (const cr of centers) {
    for (const cc of centers) {
      // Skip corners occupied by finder patterns
      if ((cr <= 8 && cc <= 8) || (cr <= 8 && cc >= n - 9) || (cr >= n - 9 && cc <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // 4. Reserve format information areas & dark module
  const fmt = computeFormatBitsM(mask);
  const fmtBit = (idx: number) => Boolean((fmt >>> idx) & 1);
  // Top-left horizontal (bits 14..8)
  for (let i = 0; i <= 5; i++) setFunc(8, i, fmtBit(14 - i));
  setFunc(8, 7, fmtBit(8));
  setFunc(8, 8, fmtBit(7));
  setFunc(7, 8, fmtBit(6));
  for (let i = 0; i <= 5; i++) setFunc(5 - i, 8, fmtBit(5 - i));
  // Bottom-left vertical (bits 14..8) & Dark module
  for (let i = 0; i <= 6; i++) setFunc(n - 1 - i, 8, fmtBit(14 - i));
  setFunc(n - 8, 8, true); // Mandatory dark module
  // Top-right horizontal (bits 7..0)
  for (let i = 0; i <= 7; i++) setFunc(8, n - 8 + i, fmtBit(7 - i));

  // 5. Version information (Version >= 7)
  if (spec.version >= 7) {
    const vBits = computeVersionInfoBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >>> i) & 1);
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      setFunc(r, c, bit);
      setFunc(c, r, bit);
    }
  }

  // 6. Place data + EC bits in standard zigzag order
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // Skip vertical timing column
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >>> 3];
          dark = Boolean((byte >>> (7 - (bitIdx & 7))) & 1);
          bitIdx++;
        }
        if (maskPredicate(mask, r, c)) dark = !dark;
        modules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  return modules;
}

/** 生成标准可扫描 QR Code 矩阵（纠错等级 M） */
export function generateQrMatrix(text: string): QrMatrix {
  const bytes = encodeUtf8(text);
  const spec = selectVersionM(bytes.length);
  const data = buildDataCodewords(bytes, spec);
  const codewords = interleaveBlocks(data, spec);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules: boolean[][] | null = null;

  for (let mask = 0; mask < 8; mask++) {
    const mat = buildMatrixWithMask(spec, codewords, mask);
    const penalty = computePenalty(mat);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = mat;
    }
  }

  void bestMask;
  return {
    version: spec.version,
    size: spec.size,
    modules: bestModules!,
  };
}
