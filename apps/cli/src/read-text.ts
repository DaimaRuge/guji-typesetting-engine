import { readFileSync as fsReadFileSync } from "node:fs";

/**
 * Read a text file, auto-detecting UTF-8 / UTF-16 LE / UTF-16 BE by BOM.
 * EasyPage 示例文件常常是 UTF-16 LE (FF FE)，所以必须做检测，否则会出现乱码。
 */
export function readTextAuto(path: string): string {
  const buf = fsReadFileSync(path);
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString("utf16le");
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    // UTF-16 BE — swap byte pairs then decode as LE
    const swapped = Buffer.alloc(buf.length - 2);
    for (let i = 2; i < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1] ?? 0;
      swapped[i - 1] = buf[i] ?? 0;
    }
    return swapped.toString("utf16le");
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString("utf8");
  }
  // Heuristic: every second byte == 0 → UTF-16 LE without BOM
  if (buf.length > 8 && buf[1] === 0 && buf[3] === 0 && buf[5] === 0) {
    return buf.toString("utf16le");
  }
  return buf.toString("utf8");
}