/* --------------------------------------------------------------------------
   Mini tool core: 码图生成器 (CODE_FORGE.EXE)
   Pure, DOM-free encoders for QR Code Model 2 (byte mode, versions 1–40,
   ECC L/M/Q/H) and five common linear barcode symbologies:
   Code 128, EAN-13, EAN-8, UPC-A and Code 39.

   No third-party code, no network. Both encoders return plain data so the UI,
   Canvas / SVG renderers and Node tests can share the same implementation.
   -------------------------------------------------------------------------- */

export class CodeForgeError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = 'CodeForgeError';
    this.code = code;
    this.detail = detail;
  }
}

/* ==========================================================================
   QR Code Model 2
   ========================================================================== */

export const QR_ECC_LEVELS = Object.freeze(['L', 'M', 'Q', 'H']);
export const QR_ECC_LABELS = Object.freeze({
  L: 'L · 7%',
  M: 'M · 15%',
  Q: 'Q · 25%',
  H: 'H · 30%'
});
export const QR_QUIET_ZONE = 4;

const QR_ECC_INDEX = Object.freeze({ L: 0, M: 1, Q: 2, H: 3 });
const QR_FORMAT_BITS = Object.freeze({ L: 1, M: 0, Q: 3, H: 2 });

// Indexed by version 1–40 (index 0 is a placeholder).
const QR_ECC_CODEWORDS_PER_BLOCK = Object.freeze([
  // L
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  // M
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  // Q
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  // H
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
]);

const QR_NUM_ERROR_CORRECTION_BLOCKS = Object.freeze([
  // L
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  // M
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  // Q
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  // H
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
]);

const QR_ALIGNMENT_POSITIONS = Object.freeze([
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
  [6, 28, 50, 72, 94],
  [6, 26, 50, 74, 98],
  [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106],
  [6, 32, 58, 84, 110],
  [6, 30, 58, 86, 114],
  [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126],
  [6, 26, 52, 78, 104, 130],
  [6, 30, 56, 82, 108, 134],
  [6, 34, 60, 86, 112, 138],
  [6, 30, 58, 86, 114, 142],
  [6, 34, 62, 90, 118, 146],
  [6, 30, 54, 78, 102, 126, 150],
  [6, 24, 50, 76, 102, 128, 154],
  [6, 28, 54, 80, 106, 132, 158],
  [6, 32, 58, 84, 110, 136, 162],
  [6, 26, 54, 82, 110, 138, 166],
  [6, 30, 58, 86, 114, 142, 170]
]);

function qrRawDataModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function qrDataCodewords(version, ecc) {
  const index = QR_ECC_INDEX[ecc];
  const raw = Math.floor(qrRawDataModules(version) / 8);
  return raw - QR_ECC_CODEWORDS_PER_BLOCK[index][version] * QR_NUM_ERROR_CORRECTION_BLOCKS[index][version];
}

function qrCharCountBits(version) {
  return version <= 9 ? 8 : 16;
}

export function getQRByteCapacity(version, ecc = 'M') {
  if (!Number.isInteger(version) || version < 1 || version > 40) {
    throw new CodeForgeError('QR_BAD_VERSION', '二维码版本需在 1–40 之间');
  }
  if (!QR_ECC_LEVELS.includes(ecc)) {
    throw new CodeForgeError('QR_BAD_ECC', '未知的二维码容错等级');
  }
  return Math.floor((qrDataCodewords(version, ecc) * 8 - 4 - qrCharCountBits(version)) / 8);
}

export function getQRMaxByteCapacity(ecc = 'M') {
  return getQRByteCapacity(40, ecc);
}

/* ---------- Reed–Solomon over GF(256), polynomial 0x11D ---------- */

const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
})();

function gfMultiply(a, b) {
  if (!a || !b) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function rsDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    if (factor) {
      for (let i = 0; i < divisor.length; i += 1) {
        result[i] ^= gfMultiply(divisor[i], factor);
      }
    }
  }
  return result;
}

/* ---------- Bit buffer & QR matrix ---------- */

class BitBuffer {
  constructor() {
    this.bits = [];
  }

  append(value, length) {
    for (let i = length - 1; i >= 0; i -= 1) {
      this.bits.push((value >>> i) & 1);
    }
  }

  get length() {
    return this.bits.length;
  }
}

function getBit(value, index) {
  return ((value >>> index) & 1) !== 0;
}

function qrFormatBits(ecc, mask) {
  const data = (QR_FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function qrVersionBits(version) {
  let rem = version;
  for (let i = 0; i < 12; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  return (version << 12) | rem;
}

function qrMask(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: throw new CodeForgeError('QR_BAD_MASK', '未知的二维码掩码');
  }
}

function qrPenalty(modules) {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: runs of five or more same-coloured modules.
  for (let y = 0; y < size; y += 1) {
    let run = 1;
    for (let x = 1; x < size; x += 1) {
      if (modules[y][x] === modules[y][x - 1]) {
        run += 1;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let x = 0; x < size; x += 1) {
    let run = 1;
    for (let y = 1; y < size; y += 1) {
      if (modules[y][x] === modules[y - 1][x]) {
        run += 1;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }

  // Rule 2: 2×2 blocks of the same colour.
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const value = modules[y][x];
      if (value === modules[y][x + 1] && value === modules[y + 1][x] && value === modules[y + 1][x + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns.
  const patternA = [true, false, true, true, true, false, true, false, false, false, false];
  const patternB = [false, false, false, false, true, false, true, true, true, false, true];
  const matchesPattern = (cells, start) => {
    let matchA = true;
    let matchB = true;
    for (let i = 0; i < 11; i += 1) {
      const value = cells[start + i];
      if (value !== patternA[i]) matchA = false;
      if (value !== patternB[i]) matchB = false;
      if (!matchA && !matchB) return 0;
    }
    return (matchA ? 1 : 0) + (matchB ? 1 : 0);
  };
  for (let y = 0; y < size; y += 1) {
    const row = modules[y];
    for (let x = 0; x <= size - 11; x += 1) penalty += 40 * matchesPattern(row, x);
  }
  for (let x = 0; x < size; x += 1) {
    const column = new Array(size);
    for (let y = 0; y < size; y += 1) column[y] = modules[y][x];
    for (let y = 0; y <= size - 11; y += 1) penalty += 40 * matchesPattern(column, y);
  }

  // Rule 4: dark/light balance.
  let dark = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) if (modules[y][x]) dark += 1;
  }
  const percent = (dark * 100) / (size * size);
  penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return penalty;
}

function drawFinder(modules, isFunction, cx, cy) {
  const size = modules.length;
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || x >= size || y < 0 || y >= size) continue;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      modules[y][x] = distance !== 2 && distance !== 4;
      isFunction[y][x] = true;
    }
  }
}

function drawAlignment(modules, isFunction, cx, cy) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      modules[y][x] = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
      isFunction[y][x] = true;
    }
  }
}

function setFunctionModule(modules, isFunction, x, y, dark) {
  modules[y][x] = dark;
  isFunction[y][x] = true;
}

function drawFormatBits(modules, isFunction, ecc, mask) {
  const size = modules.length;
  const bits = qrFormatBits(ecc, mask);
  for (let i = 0; i <= 5; i += 1) setFunctionModule(modules, isFunction, 8, i, getBit(bits, i));
  setFunctionModule(modules, isFunction, 8, 7, getBit(bits, 6));
  setFunctionModule(modules, isFunction, 8, 8, getBit(bits, 7));
  setFunctionModule(modules, isFunction, 7, 8, getBit(bits, 8));
  for (let i = 9; i < 15; i += 1) setFunctionModule(modules, isFunction, 14 - i, 8, getBit(bits, i));
  for (let i = 0; i < 8; i += 1) setFunctionModule(modules, isFunction, size - 1 - i, 8, getBit(bits, i));
  for (let i = 8; i < 15; i += 1) setFunctionModule(modules, isFunction, 8, size - 15 + i, getBit(bits, i));
  setFunctionModule(modules, isFunction, 8, size - 8, true);
}

function drawVersionBits(modules, isFunction, version) {
  if (version < 7) return;
  const size = modules.length;
  const bits = qrVersionBits(version);
  for (let i = 0; i < 18; i += 1) {
    const bit = getBit(bits, i);
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFunctionModule(modules, isFunction, a, b, bit);
    setFunctionModule(modules, isFunction, b, a, bit);
  }
}

function buildQRBase(version, ecc, codewords) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));

  drawFinder(modules, isFunction, 3, 3);
  drawFinder(modules, isFunction, size - 4, 3);
  drawFinder(modules, isFunction, 3, size - 4);

  const positions = QR_ALIGNMENT_POSITIONS[version];
  for (let i = 0; i < positions.length; i += 1) {
    for (let j = 0; j < positions.length; j += 1) {
      const overlapsFinder = (i === 0 && j === 0)
        || (i === 0 && j === positions.length - 1)
        || (i === positions.length - 1 && j === 0);
      if (!overlapsFinder) drawAlignment(modules, isFunction, positions[i], positions[j]);
    }
  }

  for (let i = 0; i < size; i += 1) {
    if (!isFunction[6][i]) {
      modules[6][i] = i % 2 === 0;
      isFunction[6][i] = true;
    }
    if (!isFunction[i][6]) {
      modules[i][6] = i % 2 === 0;
      isFunction[i][6] = true;
    }
  }

  // Reserve dummy format bits so data placement skips them; real bits are
  // written after choosing the mask.
  drawFormatBits(modules, isFunction, ecc, 0);
  drawVersionBits(modules, isFunction, version);

  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && bitIndex < totalBits) {
          modules[y][x] = getBit(codewords[bitIndex >>> 3], 7 - (bitIndex & 7));
          bitIndex += 1;
        }
      }
    }
  }
  return { size, modules, isFunction };
}

export function encodeQR(text, ecc = 'M') {
  const content = String(text ?? '');
  const normalizedEcc = String(ecc || 'M').toUpperCase();
  if (!QR_ECC_LEVELS.includes(normalizedEcc)) {
    throw new CodeForgeError('QR_BAD_ECC', '未知的二维码容错等级');
  }

  const bytes = new TextEncoder().encode(content);
  const needsEci = bytes.some((byte) => byte > 0x7f);
  const eciBits = needsEci ? 12 : 0;

  let version = 0;
  for (let v = 1; v <= 40; v += 1) {
    const capacityBits = qrDataCodewords(v, normalizedEcc) * 8;
    const neededBits = eciBits + 4 + qrCharCountBits(v) + bytes.length * 8;
    if (neededBits <= capacityBits) {
      version = v;
      break;
    }
  }
  if (!version) {
    throw new CodeForgeError(
      'QR_TOO_LONG',
      `内容超出二维码容量（${normalizedEcc} 容错下最多约 ${getQRMaxByteCapacity(normalizedEcc)} 字节）`,
      { ecc: normalizedEcc, bytes: bytes.length, maxBytes: getQRMaxByteCapacity(normalizedEcc) }
    );
  }

  const dataCodewords = qrDataCodewords(version, normalizedEcc);
  const buffer = new BitBuffer();
  if (needsEci) {
    buffer.append(0b0111, 4); // ECI mode indicator
    buffer.append(26, 8); // ECI assignment 26 = UTF-8
  }
  buffer.append(0b0100, 4); // Byte mode
  buffer.append(bytes.length, qrCharCountBits(version));
  for (const byte of bytes) buffer.append(byte, 8);

  const capacityBits = dataCodewords * 8;
  buffer.append(0, Math.min(4, capacityBits - buffer.length));
  while (buffer.length % 8 !== 0) buffer.append(0, 1);

  const data = new Uint8Array(dataCodewords);
  for (let i = 0; i < dataCodewords; i += 1) {
    let value = 0;
    for (let j = 0; j < 8; j += 1) value = (value << 1) | buffer.bits[i * 8 + j];
    data[i] = value;
  }
  let padByte = 0xec;
  for (let i = Math.ceil(buffer.length / 8); i < dataCodewords; i += 1) {
    data[i] = padByte;
    padByte = padByte === 0xec ? 0x11 : 0xec;
  }

  const eccIndex = QR_ECC_INDEX[normalizedEcc];
  const numBlocks = QR_NUM_ERROR_CORRECTION_BLOCKS[eccIndex][version];
  const blockEccLen = QR_ECC_CODEWORDS_PER_BLOCK[eccIndex][version];
  const rawCodewords = Math.floor(qrRawDataModules(version) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);
  const divisor = rsDivisor(blockEccLen);
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i += 1) {
    const dataLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
    const block = data.slice(offset, offset + dataLen);
    offset += dataLen;
    dataBlocks.push(block);
    eccBlocks.push(rsRemainder(block, divisor));
  }

  const codewords = new Uint8Array(rawCodewords);
  let cursor = 0;
  const maxDataLen = Math.max(...dataBlocks.map((block) => block.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) codewords[cursor++] = block[i];
    }
  }
  for (let i = 0; i < blockEccLen; i += 1) {
    for (const block of eccBlocks) codewords[cursor++] = block[i];
  }

  const { size, modules: baseModules, isFunction } = buildQRBase(version, normalizedEcc, codewords);
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row) => row.slice());
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!isFunction[y][x] && qrMask(mask, x, y)) candidate[y][x] = !candidate[y][x];
      }
    }
    drawFormatBits(candidate, isFunction.map((row) => row.slice()), normalizedEcc, mask);
    const penalty = qrPenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    kind: 'qr',
    content,
    version,
    ecc: normalizedEcc,
    mask: bestMask,
    size,
    modules: bestModules,
    quietZone: QR_QUIET_ZONE,
    byteLength: bytes.length,
    eci: needsEci ? 26 : null,
    penalty: bestPenalty
  };
}

/* ==========================================================================
   Linear barcodes
   ========================================================================== */

export const BARCODE_FORMATS = Object.freeze([
  {
    id: 'code128',
    label: 'Code 128',
    shortLabel: '128',
    desc: '通用 ASCII 条码，纯数字自动用 Code C 压缩',
    placeholder: '输入字母、数字或符号，例如 LOOSECK-2026'
  },
  {
    id: 'ean13',
    label: 'EAN-13',
    shortLabel: 'EAN13',
    desc: '12 位数字自动补校验位，或输入完整的 13 位',
    placeholder: '例如 690123456789'
  },
  {
    id: 'ean8',
    label: 'EAN-8',
    shortLabel: 'EAN8',
    desc: '7 位数字自动补校验位，或输入完整的 8 位',
    placeholder: '例如 9638507'
  },
  {
    id: 'upca',
    label: 'UPC-A',
    shortLabel: 'UPC',
    desc: '11 位数字自动补校验位，或输入完整的 12 位',
    placeholder: '例如 03600029145'
  },
  {
    id: 'code39',
    label: 'Code 39',
    shortLabel: '39',
    desc: '大写字母、数字与 - . 空格 $ / + %',
    placeholder: '例如 LOOSE-CK 39'
  }
]);

export function getBarcodeFormat(id) {
  return BARCODE_FORMATS.find((item) => item.id === id) || null;
}

function digitsOnly(value) {
  return String(value ?? '').trim();
}

function ensureDigits(value, label) {
  if (!/^\d+$/.test(value)) {
    throw new CodeForgeError('BARCODE_NON_DIGITS', `${label} 只能输入数字`);
  }
}

export function computeCheckDigit(format, dataDigits) {
  const data = String(dataDigits ?? '');
  const weights = format === 'ean13'
    ? [1, 3]
    : format === 'upca'
      ? [3, 1]
      : format === 'ean8'
        ? [3, 1]
        : null;
  if (!weights) throw new CodeForgeError('BARCODE_BAD_FORMAT', '该制式不需要单独计算校验位');
  ensureDigits(data, getBarcodeFormat(format)?.label || '条码');
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) {
    sum += Number(data[i]) * weights[i % 2];
  }
  return String((10 - (sum % 10)) % 10);
}

/* ---------- Code 128 ---------- */

// Standard Code 128 patterns, values 0–106 (last entry is the 13-module stop).
const CODE128_PATTERNS = Object.freeze([
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100',
  '10011001000', '10011000100', '10001100100', '11001001000', '11001000100', '11000100100',
  '10110011100', '10011011100', '10011001110', '10111001100', '10011101100', '10011100110',
  '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110',
  '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000', '10001000110',
  '10110001000', '10001101000', '10001100010', '11010001000', '11000101000', '11000100010',
  '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110',
  '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110',
  '11101011000', '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100', '10010110000',
  '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000',
  '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010',
  '11000010100', '10001111010', '10100111100', '10010111100', '10010011110', '10111100100',
  '10011110100', '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000',
  '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110',
  '11110101110', '11010000100', '11010010000', '11010011100', '1100011101011'
]);

function encodeCode128(text) {
  const value = String(text ?? '');
  if (!value) throw new CodeForgeError('BARCODE_EMPTY', '请输入条码内容');
  if (value.length > 80) throw new CodeForgeError('BARCODE_TOO_LONG', 'Code 128 内容请控制在 80 个字符以内');
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new CodeForgeError('BARCODE_BAD_CHAR', 'Code 128 仅支持常见可打印 ASCII 字符');
    }
  }

  const symbols = [];
  const isDigits = /^\d+$/.test(value);
  if (isDigits && value.length % 2 === 0) {
    symbols.push(105); // Start C
    for (let i = 0; i < value.length; i += 2) symbols.push(Number(value.slice(i, i + 2)));
  } else if (isDigits && value.length >= 5) {
    symbols.push(104); // Start B: first digit in B
    symbols.push(value.charCodeAt(0) - 32);
    symbols.push(99); // Switch to C
    for (let i = 1; i < value.length; i += 2) symbols.push(Number(value.slice(i, i + 2)));
  } else {
    symbols.push(104); // Start B
    for (let i = 0; i < value.length; i += 1) symbols.push(value.charCodeAt(i) - 32);
  }

  let checksum = symbols[0];
  for (let i = 1; i < symbols.length; i += 1) checksum += i * symbols[i];
  checksum %= 103;
  const sequence = [...symbols, checksum, 106];

  let bits = '';
  for (const symbol of sequence) bits += CODE128_PATTERNS[symbol];
  return {
    modules: Array.from(bits, (char) => char === '1'),
    text: value,
    humanReadable: value,
    checksum,
    symbolCount: symbols.length,
    quietLeft: 10,
    quietRight: 10,
    guardRanges: [],
    checkDigitAdded: false
  };
}

/* ---------- EAN-13 / EAN-8 / UPC-A ---------- */

const EAN_L = Object.freeze([
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011'
]);
const EAN_G = Object.freeze([
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111'
]);
const EAN_R = Object.freeze([
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100'
]);
const EAN13_PARITY = Object.freeze([
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'
]);

function prepareRetailDigits(symbology, raw) {
  const label = getBarcodeFormat(symbology)?.label || '条码';
  const value = digitsOnly(raw);
  if (!value) throw new CodeForgeError('BARCODE_EMPTY', '请输入条码内容');
  ensureDigits(value, label);
  const spec = symbology === 'ean13'
    ? { dataLen: 12, totalLen: 13 }
    : symbology === 'ean8'
      ? { dataLen: 7, totalLen: 8 }
      : { dataLen: 11, totalLen: 12 };
  if (value.length === spec.dataLen) {
    const check = computeCheckDigit(symbology, value);
    return { digits: value + check, checkDigitAdded: true, checkDigit: check };
  }
  if (value.length === spec.totalLen) {
    const data = value.slice(0, spec.dataLen);
    const expected = computeCheckDigit(symbology, data);
    const actual = value[spec.dataLen];
    if (actual !== expected) {
      throw new CodeForgeError(
        'BARCODE_CHECK_DIGIT',
        `${label} 校验位不正确：末位应为 ${expected}（当前 ${actual}）`,
        { expected, actual }
      );
    }
    return { digits: value, checkDigitAdded: false, checkDigit: actual };
  }
  throw new CodeForgeError(
    'BARCODE_LENGTH',
    `${label} 需要 ${spec.dataLen} 位数字（自动补校验位），或完整 ${spec.totalLen} 位`
  );
}

function bitsFromDigits(bits) {
  return Array.from(bits, (char) => char === '1');
}

function encodeEAN13(raw) {
  const { digits, checkDigitAdded, checkDigit } = prepareRetailDigits('ean13', raw);
  const parity = EAN13_PARITY[Number(digits[0])];
  let bits = '101';
  for (let i = 0; i < 6; i += 1) {
    const digit = Number(digits[1 + i]);
    bits += parity[i] === 'L' ? EAN_L[digit] : EAN_G[digit];
  }
  bits += '01010';
  for (let i = 0; i < 6; i += 1) bits += EAN_R[Number(digits[7 + i])];
  bits += '101';
  return {
    modules: bitsFromDigits(bits),
    text: digits,
    humanReadable: digits,
    checksum: Number(checkDigit),
    checkDigitAdded,
    quietLeft: 11,
    quietRight: 7,
    guardRanges: [[0, 3], [45, 50], [92, 95]],
    textGroups: [digits.slice(0, 1), digits.slice(1, 7), digits.slice(7, 13)],
    symbologyLabel: 'EAN-13'
  };
}

function encodeEAN8(raw) {
  const { digits, checkDigitAdded, checkDigit } = prepareRetailDigits('ean8', raw);
  let bits = '101';
  for (let i = 0; i < 4; i += 1) bits += EAN_L[Number(digits[i])];
  bits += '01010';
  for (let i = 0; i < 4; i += 1) bits += EAN_R[Number(digits[4 + i])];
  bits += '101';
  return {
    modules: bitsFromDigits(bits),
    text: digits,
    humanReadable: digits,
    checksum: Number(checkDigit),
    checkDigitAdded,
    quietLeft: 7,
    quietRight: 7,
    guardRanges: [[0, 3], [31, 36], [64, 67]],
    textGroups: [digits.slice(0, 4), digits.slice(4, 8)],
    symbologyLabel: 'EAN-8'
  };
}

function encodeUPCA(raw) {
  const { digits, checkDigitAdded, checkDigit } = prepareRetailDigits('upca', raw);
  let bits = '101';
  for (let i = 0; i < 6; i += 1) bits += EAN_L[Number(digits[i])];
  bits += '01010';
  for (let i = 0; i < 6; i += 1) bits += EAN_R[Number(digits[6 + i])];
  bits += '101';
  return {
    modules: bitsFromDigits(bits),
    text: digits,
    humanReadable: digits,
    checksum: Number(checkDigit),
    checkDigitAdded,
    quietLeft: 9,
    quietRight: 9,
    guardRanges: [[0, 3], [45, 50], [92, 95]],
    textGroups: [digits.slice(0, 1), digits.slice(1, 6), digits.slice(6, 11), digits.slice(11, 12)],
    symbologyLabel: 'UPC-A'
  };
}

/* ---------- Code 39 ---------- */

// 9 elements per character, alternating bar/space, starting with a bar.
const CODE39_PATTERNS = Object.freeze({
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw', 'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn',
  'F': 'nnwnwwnnn', 'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
  'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww', 'O': 'wnnnwnnwn',
  'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
  'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn',
  'Z': 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn'
});

function encodeCode39(raw) {
  const original = String(raw ?? '').trim();
  if (!original) throw new CodeForgeError('BARCODE_EMPTY', '请输入条码内容');
  const value = original.toUpperCase();
  const allowed = /^[0-9A-Z\-. $/+%]+$/;
  if (!allowed.test(value)) {
    throw new CodeForgeError('BARCODE_BAD_CHAR', 'Code 39 仅支持大写字母、数字与 - . 空格 $ / + %');
  }
  if (value.length > 40) throw new CodeForgeError('BARCODE_TOO_LONG', 'Code 39 内容请控制在 40 个字符以内');
  const chars = `*${value}*`;
  // Explicit element-width builder (narrow = 1 module, wide = 3 modules).
  const out = [];
  for (let i = 0; i < chars.length; i += 1) {
    const pattern = CODE39_PATTERNS[chars[i]];
    for (let j = 0; j < pattern.length; j += 1) {
      const width = pattern[j] === 'w' ? 3 : 1;
      const isBar = j % 2 === 0;
      for (let k = 0; k < width; k += 1) out.push(isBar ? 1 : 0);
    }
    if (i < chars.length - 1) out.push(0); // 1-module inter-character gap
  }
  return {
    modules: out.map((valueBit) => valueBit === 1),
    text: value,
    humanReadable: value,
    checksum: null,
    checkDigitAdded: false,
    quietLeft: 10,
    quietRight: 10,
    guardRanges: [],
    inputTransformed: value !== original
  };
}

export function encodeBarcode(symbology, rawText) {
  const id = String(symbology || '').toLowerCase();
  if (!getBarcodeFormat(id)) {
    throw new CodeForgeError('BARCODE_BAD_FORMAT', '未知的条形码制式');
  }
  const text = String(rawText ?? '');
  if (!text.trim()) throw new CodeForgeError('BARCODE_EMPTY', '请输入条码内容');
  let result;
  if (id === 'code128') result = encodeCode128(text);
  else if (id === 'ean13') result = encodeEAN13(text);
  else if (id === 'ean8') result = encodeEAN8(text);
  else if (id === 'upca') result = encodeUPCA(text);
  else result = encodeCode39(text);
  return {
    kind: 'barcode',
    symbology: id,
    label: getBarcodeFormat(id).label,
    moduleCount: result.modules.length,
    quietLeft: result.quietLeft,
    quietRight: result.quietRight,
    guardRanges: result.guardRanges || [],
    textGroups: result.textGroups || null,
    ...result
  };
}

/* ---------- Wi-Fi & vCard payload builders ---------- */

export function escapeWifiField(value) {
  return String(value ?? '').replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload({ ssid = '', password = '', encryption = 'WPA', hidden = false } = {}) {
  const name = String(ssid ?? '');
  if (!name) throw new CodeForgeError('WIFI_NO_SSID', '请输入 Wi-Fi 网络名称（SSID）');
  const type = ['WPA', 'WEP', 'nopass'].includes(encryption) ? encryption : 'WPA';
  if (type !== 'nopass' && !String(password ?? '')) {
    throw new CodeForgeError('WIFI_NO_PASSWORD', '请输入 Wi-Fi 密码，或将加密方式改为「无密码」');
  }
  let payload = `WIFI:T:${type};S:${escapeWifiField(name)};`;
  if (type !== 'nopass') payload += `P:${escapeWifiField(password)};`;
  if (hidden) payload += 'H:true;';
  payload += ';';
  return payload;
}

export function escapeVCardValue(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function buildVCardPayload({ name = '', phone = '', org = '', email = '' } = {}) {
  const fullName = String(name ?? '').trim();
  if (!fullName) throw new CodeForgeError('VCARD_NO_NAME', '请输入姓名');
  const phoneValue = String(phone ?? '').trim();
  const orgValue = String(org ?? '').trim();
  const emailValue = String(email ?? '').trim();
  if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
    throw new CodeForgeError('VCARD_BAD_EMAIL', '邮箱格式看起来不正确');
  }
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardValue(fullName)}`,
    `N:${escapeVCardValue(fullName)};;;;`
  ];
  if (phoneValue) lines.push(`TEL;TYPE=CELL:${escapeVCardValue(phoneValue)}`);
  if (orgValue) lines.push(`ORG:${escapeVCardValue(orgValue)}`);
  if (emailValue) lines.push(`EMAIL:${escapeVCardValue(emailValue)}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}