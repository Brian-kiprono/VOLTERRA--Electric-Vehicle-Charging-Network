import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) {
    c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createVolterraPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? size * 0.2 : size * 0.1;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // Filter type 0
    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      // Background #0B0F12
      let r = 11;
      let g = 15;
      let b = 18;
      const a = 255;

      // Subtle inner card #101418
      const inBox = x >= pad && x <= size - pad && y >= pad && y <= size - pad;
      if (inBox) {
        r = 16;
        g = 20;
        b = 24;
      }

      // Stylized geometric V + electric bolt in #B6F36B and #F5F7F4
      const nx = (x - cx) / (size * 0.34);
      const ny = (y - cy) / (size * 0.34);

      const leftArm = ny >= -0.7 && ny <= 0.75 && Math.abs(nx + 0.36 - (ny + 0.7) * 0.24) < 0.14;
      const rightArm = ny >= -0.7 && ny <= 0.75 && Math.abs(nx - 0.36 + (ny + 0.7) * 0.24) < 0.14;
      const boltUpper = ny >= -0.82 && ny <= 0.05 && Math.abs(nx - (-ny * 0.18)) < 0.12;
      const boltLower = ny >= -0.05 && ny <= 0.65 && Math.abs(nx - 0.08 + ny * 0.18) < 0.11;

      if (boltUpper || boltLower) {
        r = 182;
        g = 243;
        b = 107; // #B6F36B
      } else if (leftArm || rightArm) {
        r = 245;
        g = 247;
        b = 244; // #F5F7F4
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), createVolterraPng(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), createVolterraPng(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), createVolterraPng(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), createVolterraPng(180, false));
console.log('Generated VOLTERRA PNG icons in public/.');
