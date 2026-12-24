import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

// Produce real 800×600 PNGs, not SVG data URLs. Each label has a distinct
// deterministic colour so the existing gallery/thumbnail assertions remain meaningful.
export function qaPublicRasterFixture(label: string): string {
  const rgb = createHash('sha256').update(label).digest();
  const width = 800, height = 600;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = 48 + rgb[0] % 160;
    row[2 + x * 3] = 48 + rgb[1] % 160;
    row[3 + x * 3] = 48 + rgb[2] % 160;
  }
  const raw = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y++) row.copy(raw, y * row.length);
  function chunk(type: string, data: Buffer): Buffer {
    const bytes = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const b of bytes) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const header = Buffer.alloc(4), checksum = Buffer.alloc(4);
    header.writeUInt32BE(data.length); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([header, bytes, checksum]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  const image = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return 'data:image/png;base64,' + image.toString('base64');
}
