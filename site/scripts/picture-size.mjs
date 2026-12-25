/** The sides of a picture in pixels, read from its first bytes. Only the formats the docs use: one
 *  of another kind fails the build, and its format is added here. */
export function pictureSize(bytes, name) {
  if (bytes.toString('latin1', 1, 4) === 'PNG') return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes.toString('latin1', 0, 3) === 'GIF') return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  throw new Error(`${name}: the size of a picture of this format is not read (scripts/picture-size.mjs)`);
}
