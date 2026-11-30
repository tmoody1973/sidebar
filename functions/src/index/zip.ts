// Minimal zip reader over the archive's central directory (methods 0 = stored, 8 = deflate). No ZIP64.

import { inflateRawSync } from "node:zlib";

export interface ZipFile { name: string; text(): string }

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX32 = 0xffffffff;

export function* readZip(buffer: Uint8Array): Iterable<ZipFile> {
  const buf = Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip archive: no end-of-central-directory record");
  if ((eocd >= 20 && buf.readUInt32LE(eocd - 20) === ZIP64_LOCATOR) || buf.readUInt16LE(eocd + 10) === 0xffff
    || buf.readUInt32LE(eocd + 16) === MAX32) {
    throw new Error("unsupported zip: ZIP64 archives are not supported");
  }
  let pos = buf.readUInt32LE(eocd + 16);
  for (let n = buf.readUInt16LE(eocd + 10); n > 0; n--) {
    if (buf.readUInt32LE(pos) !== CENTRAL) throw new Error("corrupt zip: bad central directory entry");
    const method = buf.readUInt16LE(pos + 10);
    const compressed = buf.readUInt32LE(pos + 20);
    const size = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const local = buf.readUInt32LE(pos + 42);
    const name = buf.toString("utf8", pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;
    if (compressed === MAX32 || size === MAX32 || local === MAX32) throw new Error(`unsupported zip: ZIP64 entry ${name}`);
    if (method !== 0 && method !== 8) throw new Error(`unsupported zip: compression method ${method} in ${name} (only stored and deflate)`);
    yield {
      name,
      text() {
        if (buf.readUInt32LE(local) !== LOCAL) throw new Error(`corrupt zip: bad local header for ${name}`);
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const data = buf.subarray(start, start + compressed);
        return (method === 0 ? data : inflateRawSync(data)).toString("utf8");
      },
    };
  }
}
