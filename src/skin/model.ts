/**
 * A .task file is a zip, whose first entry header ("PK\x03\x04") may sit after a few bytes of padding
 * (Google's face_landmarker.task starts with two zero bytes). A server that answers a missing file
 * with its home page gives HTML instead.
 */
export function isTaskFile(b: Uint8Array): boolean {
  if (b.length < 1024) return false;
  for (let i = 0; i <= 64; i++) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x03 && b[i + 3] === 0x04) return true;
  return false;
}
