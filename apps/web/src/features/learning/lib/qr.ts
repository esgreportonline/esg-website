const EC_BLOCKS: readonly (readonly [number, number, number, number, number])[] = [
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
];

const ALIGNMENT: readonly (readonly number[])[] = [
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
];

const EXP = new Array<number>(512).fill(0);
const LOG = new Array<number>(256).fill(0);
{
  let value = 1;
  for (let index = 0; index < 255; index += 1) {
    EXP[index] = value;
    LOG[value] = index;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }
  for (let index = 255; index < 512; index += 1) {
    EXP[index] = EXP[index - 255] ?? 0;
  }
}

function multiply(left: number, right: number): number {
  if (left === 0 || right === 0) {
    return 0;
  }
  return EXP[(LOG[left] ?? 0) + (LOG[right] ?? 0)] ?? 0;
}

function generator(degree: number): number[] {
  let poly = [1];
  for (let index = 0; index < degree; index += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = EXP[index] ?? 0;
    poly.forEach((coefficient, position) => {
      next[position] = (next[position] ?? 0) ^ coefficient;
      next[position + 1] = (next[position + 1] ?? 0) ^ multiply(coefficient, root);
    });
    poly = next;
  }
  return poly;
}

function remainder(data: readonly number[], degree: number): number[] {
  const poly = generator(degree);
  const result = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ (result.shift() ?? 0);
    result.push(0);
    for (let index = 0; index < degree; index += 1) {
      result[index] = (result[index] ?? 0) ^ multiply(poly[index + 1] ?? 0, factor);
    }
  }
  return result;
}

function dataCapacity(version: number): number {
  const [, g1Blocks, g1Data, g2Blocks, g2Data] = EC_BLOCKS[version - 1] ?? [0, 0, 0, 0, 0];
  return g1Blocks * g1Data + g2Blocks * g2Data;
}

function bit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

class Matrix {
  readonly size: number;
  readonly modules: boolean[][];
  private readonly reserved: boolean[][];

  constructor(readonly version: number) {
    this.size = 17 + 4 * version;
    this.modules = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.reserved = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.drawFunctionPatterns();
  }

  private set(x: number, y: number, dark: boolean): void {
    const row = this.modules[y];
    const lock = this.reserved[y];
    if (row !== undefined && lock !== undefined) {
      row[x] = dark;
      lock[x] = true;
    }
  }

  private drawFunctionPatterns(): void {
    for (let index = 0; index < this.size; index += 1) {
      this.set(6, index, index % 2 === 0);
      this.set(index, 6, index % 2 === 0);
    }
    this.finder(3, 3);
    this.finder(this.size - 4, 3);
    this.finder(3, this.size - 4);
    const centers = ALIGNMENT[this.version - 1] ?? [];
    const last = centers.length - 1;
    centers.forEach((cx, i) => {
      centers.forEach((cy, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) {
          return;
        }
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            this.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      });
    });
    this.formatBits(0);
    this.versionBits();
  }

  private finder(x: number, y: number): void {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < this.size && yy >= 0 && yy < this.size) {
          this.set(xx, yy, distance !== 2 && distance !== 4);
        }
      }
    }
  }

  formatBits(mask: number): void {
    const data = mask;
    let rem = data;
    for (let index = 0; index < 10; index += 1) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let index = 0; index <= 5; index += 1) {
      this.set(8, index, bit(bits, index));
    }
    this.set(8, 7, bit(bits, 6));
    this.set(8, 8, bit(bits, 7));
    this.set(7, 8, bit(bits, 8));
    for (let index = 9; index < 15; index += 1) {
      this.set(14 - index, 8, bit(bits, index));
    }
    for (let index = 0; index < 8; index += 1) {
      this.set(this.size - 1 - index, 8, bit(bits, index));
    }
    for (let index = 8; index < 15; index += 1) {
      this.set(8, this.size - 15 + index, bit(bits, index));
    }
    this.set(8, this.size - 8, true);
  }

  private versionBits(): void {
    if (this.version < 7) {
      return;
    }
    let rem = this.version;
    for (let index = 0; index < 12; index += 1) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const bits = (this.version << 12) | rem;
    for (let index = 0; index < 18; index += 1) {
      const dark = bit(bits, index);
      const a = this.size - 11 + (index % 3);
      const b = Math.floor(index / 3);
      this.set(a, b, dark);
      this.set(b, a, dark);
    }
  }

  placeCodewords(codewords: readonly number[]): void {
    let position = 0;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) {
        right = 5;
      }
      for (let vertical = 0; vertical < this.size; vertical += 1) {
        for (let offset = 0; offset < 2; offset += 1) {
          const x = right - offset;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? this.size - 1 - vertical : vertical;
          if (!this.reserved[y]?.[x] && position < codewords.length * 8) {
            const row = this.modules[y];
            if (row !== undefined) {
              row[x] = bit(codewords[position >>> 3] ?? 0, 7 - (position & 7));
            }
            position += 1;
          }
        }
      }
    }
  }

  applyMask(mask: number): void {
    for (let y = 0; y < this.size; y += 1) {
      for (let x = 0; x < this.size; x += 1) {
        let invert: boolean;
        switch (mask) {
          case 0:
            invert = (x + y) % 2 === 0;
            break;
          case 1:
            invert = y % 2 === 0;
            break;
          case 2:
            invert = x % 3 === 0;
            break;
          case 3:
            invert = (x + y) % 3 === 0;
            break;
          case 4:
            invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
            break;
          case 5:
            invert = ((x * y) % 2) + ((x * y) % 3) === 0;
            break;
          case 6:
            invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
            break;
          default:
            invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        }
        const row = this.modules[y];
        if (!this.reserved[y]?.[x] && invert && row !== undefined) {
          row[x] = !row[x];
        }
      }
    }
  }

  penalty(): number {
    let score = 0;
    const lines: string[] = [];
    for (let y = 0; y < this.size; y += 1) {
      lines.push((this.modules[y] ?? []).map((dark) => (dark ? "1" : "0")).join(""));
    }
    for (let x = 0; x < this.size; x += 1) {
      lines.push(this.modules.map((row) => (row[x] ? "1" : "0")).join(""));
    }
    for (const line of lines) {
      let run = 1;
      for (let index = 1; index <= line.length; index += 1) {
        if (line[index] === line[index - 1]) {
          run += 1;
        } else {
          if (run >= 5) {
            score += 3 + (run - 5);
          }
          run = 1;
        }
      }
      for (const pattern of ["10111010000", "00001011101"]) {
        let from = line.indexOf(pattern);
        while (from >= 0) {
          score += 40;
          from = line.indexOf(pattern, from + 1);
        }
      }
    }
    for (let y = 0; y < this.size - 1; y += 1) {
      for (let x = 0; x < this.size - 1; x += 1) {
        const value = this.modules[y]?.[x];
        if (
          value === this.modules[y]?.[x + 1] &&
          value === this.modules[y + 1]?.[x] &&
          value === this.modules[y + 1]?.[x + 1]
        ) {
          score += 3;
        }
      }
    }
    const dark = this.modules.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
    const total = this.size * this.size;
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return score;
  }
}

function encodeBytes(bytes: readonly number[], version: number): number[] {
  const capacity = dataCapacity(version);
  const bits: number[] = [];
  const push = (value: number, length: number): void => {
    for (let index = length - 1; index >= 0; index -= 1) {
      bits.push((value >>> index) & 1);
    }
  };
  push(0b0100, 4);
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) {
    push(byte, 8);
  }
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  const data: number[] = [];
  for (let index = 0; index < bits.length; index += 8) {
    data.push(bits.slice(index, index + 8).reduce((sum, value) => (sum << 1) | value, 0));
  }
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) {
    data.push(pad);
  }
  return data;
}

function interleave(data: readonly number[], version: number): number[] {
  const [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = EC_BLOCKS[version - 1] ?? [0, 0, 0, 0, 0];
  const blocks: number[][] = [];
  let offset = 0;
  for (let index = 0; index < g1Blocks + g2Blocks; index += 1) {
    const length = index < g1Blocks ? g1Data : g2Data;
    blocks.push(data.slice(offset, offset + length));
    offset += length;
  }
  const checks = blocks.map((block) => remainder(block, ecPerBlock));
  const result: number[] = [];
  const longest = Math.max(g1Data, g2Data);
  for (let column = 0; column < longest; column += 1) {
    for (const block of blocks) {
      const value = block[column];
      if (value !== undefined) {
        result.push(value);
      }
    }
  }
  for (let column = 0; column < ecPerBlock; column += 1) {
    for (const check of checks) {
      result.push(check[column] ?? 0);
    }
  }
  return result;
}

export function encodeQr(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 1;
  while (version <= EC_BLOCKS.length) {
    const headerBits = 4 + (version >= 10 ? 16 : 8);
    if (headerBits + bytes.length * 8 <= dataCapacity(version) * 8) {
      break;
    }
    version += 1;
  }
  if (version > EC_BLOCKS.length) {
    throw new Error("Văn bản quá dài cho mã QR");
  }
  const codewords = interleave(encodeBytes(bytes, version), version);
  const matrix = new Matrix(version);
  matrix.placeCodewords(codewords);
  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    matrix.applyMask(mask);
    matrix.formatBits(mask);
    const score = matrix.penalty();
    matrix.applyMask(mask);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
  }
  matrix.applyMask(bestMask);
  matrix.formatBits(bestMask);
  return matrix.modules;
}

export function qrPath(modules: readonly (readonly boolean[])[]): string {
  const parts: string[] = [];
  modules.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      let end = x;
      while (end < row.length && row[end]) {
        end += 1;
      }
      parts.push(`M${x} ${y}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  return parts.join("");
}
