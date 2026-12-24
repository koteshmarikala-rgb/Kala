export async function fileAt(uri: string, type: string): Promise<Blob> {
  const b = await (await fetch(uri)).blob();
  return b.type === type ? b : b.slice(0, b.size, type);
}
