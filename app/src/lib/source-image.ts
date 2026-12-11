export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const isSourceImagePath = (path: string) => /\.(jpe?g|png)$/i.test(path);

export async function imageMime(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if ([137,80,78,71,13,10,26,10].every((byte, i) => byte === bytes[i])) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  return null;
}
