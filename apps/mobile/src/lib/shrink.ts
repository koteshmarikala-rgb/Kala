import { requireNativeModule } from 'expo';

interface KalaVideo { shrink(uri: string, targetBytes: number, longest: number): Promise<string>; addListener(event: 'progress', f: (e: { part: number }) => void): { remove(): void } }

/** Makes a smaller MP4 on the phone itself, so that the original never leaves it. The code is in modules/kala-video. */
export async function shrink(uri: string, targetBytes: number, longest: number, onProgress?: (part: number) => void): Promise<string> {
  const native = requireNativeModule<KalaVideo>('KalaVideo'), sub = native.addListener('progress', (e) => onProgress?.(e.part));
  try { return await native.shrink(uri, targetBytes, longest); } finally { sub.remove(); }
}
