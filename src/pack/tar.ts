/**
 * Minimal POSIX ustar writer with PAX headers for long paths — enough to ship a project folder.
 * Entries carry no owner (uid/gid 0, empty names): the server unpacks as the account's own user.
 */
const BLOCK = 512;

function octal(value: number, width: number): string {
  return value.toString(8).padStart(width - 1, '0') + '\0';
}

function writeString(buf: Buffer, offset: number, width: number, value: string): void {
  buf.write(value, offset, Math.min(Buffer.byteLength(value), width), 'utf8');
}

function header(name: string, size: number, type: '0' | '2' | '5' | 'x', mode: number, mtime: number, linkname = '', prefix = ''): Buffer {
  const h = Buffer.alloc(BLOCK, 0);
  writeString(h, 0, 100, name);
  writeString(h, 100, 8, octal(mode, 8));
  writeString(h, 108, 8, octal(0, 8));
  writeString(h, 116, 8, octal(0, 8));
  writeString(h, 124, 12, octal(size, 12));
  writeString(h, 136, 12, octal(Math.floor(mtime), 12));
  h.fill(0x20, 148, 156); // checksum placeholder = spaces
  writeString(h, 156, 1, type);
  writeString(h, 157, 100, linkname);
  writeString(h, 257, 6, 'ustar\0');
  writeString(h, 263, 2, '00');
  writeString(h, 345, 155, prefix);
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += h[i];
  writeString(h, 148, 8, sum.toString(8).padStart(6, '0') + '\0 ');
  return h;
}

function pad(size: number): Buffer {
  const rest = size % BLOCK;
  return rest === 0 ? Buffer.alloc(0) : Buffer.alloc(BLOCK - rest, 0);
}

function paxRecord(key: string, value: string): string {
  const body = ` ${key}=${value}\n`;
  let len = Buffer.byteLength(body) + 1;
  while (String(len).length + Buffer.byteLength(body) !== len) len = String(len).length + Buffer.byteLength(body);
  return `${len}${body}`;
}

/** Split into ustar prefix/name when possible; otherwise null (a PAX header is needed). */
function splitName(path: string): { name: string; prefix: string } | null {
  if (Buffer.byteLength(path) <= 100) return { name: path, prefix: '' };
  for (let i = path.length - 1; i > 0; i--) {
    if (path[i] !== '/') continue;
    const prefix = path.slice(0, i), name = path.slice(i + 1);
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100 && name) return { name, prefix };
  }
  return null;
}

export class TarWriter {
  private readonly chunks: Buffer[] = [];
  private bytes = 0;

  get size(): number {
    return this.bytes;
  }

  private push(b: Buffer): void {
    this.chunks.push(b);
    this.bytes += b.length;
  }

  private entry(path: string, type: '0' | '2' | '5', mode: number, mtime: number, data?: Buffer, linkname = ''): void {
    const split = splitName(path);
    const needsPax = !split || Buffer.byteLength(linkname) > 100;
    if (needsPax) {
      let pax = '';
      if (!split) pax += paxRecord('path', path);
      if (Buffer.byteLength(linkname) > 100) pax += paxRecord('linkpath', linkname);
      const paxBuf = Buffer.from(pax, 'utf8');
      this.push(header('PaxHeader', paxBuf.length, 'x', 0o644, mtime));
      this.push(paxBuf);
      this.push(pad(paxBuf.length));
    }
    const n = split || { name: path.slice(-100), prefix: '' };
    const size = data ? data.length : 0;
    this.push(header(n.name, size, type, mode, mtime, Buffer.byteLength(linkname) > 100 ? '' : linkname, n.prefix));
    if (data && data.length) {
      this.push(data);
      this.push(pad(data.length));
    }
  }

  addFile(path: string, data: Buffer, mode = 0o644, mtime = Date.now() / 1000): void {
    this.entry(path, '0', mode, mtime, data);
  }

  addDir(path: string, mtime = Date.now() / 1000): void {
    this.entry(path.endsWith('/') ? path : path + '/', '5', 0o755, mtime);
  }

  addSymlink(path: string, target: string, mtime = Date.now() / 1000): void {
    this.entry(path, '2', 0o777, mtime, undefined, target);
  }

  finish(): Buffer {
    this.push(Buffer.alloc(BLOCK * 2, 0));
    return Buffer.concat(this.chunks, this.bytes);
  }
}
