export async function fileAt(uri: string, type: string): Promise<Blob> {
  const b = await (await fetch(uri)).blob();
  return b.type === type ? b : b.slice(0, b.size, type);
}
export const blobOf = (b: Uint8Array, type: string): Blob => new Blob([b as BlobPart], { type });
