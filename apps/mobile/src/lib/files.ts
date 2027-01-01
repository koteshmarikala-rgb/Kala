import { File } from 'expo-file-system';

/** A file on the phone, in the shape the shared code expects. Its bytes are only read when it's sent. */
export async function fileAt(uri: string, type: string): Promise<Blob> {
  const f = new File(uri);
  return { type, size: f.size, arrayBuffer: () => f.arrayBuffer() } as unknown as Blob;
}
export const blobOf = (b: Uint8Array, type: string): Blob => ({ type, size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }) as unknown as Blob;
