import type { KalaApi } from '@kala/api-client/contract';
import type { DemoApi } from '@kala/api-client/demo';
import { previewApi } from './preview';

// In a browser the app is only a preview with sample people. The real website is apps/web.
export const SITE = 'https://kala-dusky.vercel.app';
const preview = previewApi();
export const demo: DemoApi | null = preview;
export const api: KalaApi = preview;
export const finishSignIn = async (_url: string): Promise<string | null> => null;
export const BUILD = 0;
export const newerVersion = async (): Promise<string | null> => null;
export { sampleFace } from './faces';
export { Guide } from './guide';
export { sampleEmail, samplePiece } from './preview';
