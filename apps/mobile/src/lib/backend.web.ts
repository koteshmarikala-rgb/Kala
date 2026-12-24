import type { KalaApi } from '@kala/api-client/contract';
import { createDemoApi, memoryStore, type DemoApi } from '@kala/api-client/demo';

// In a browser the app is only a preview with sample people. The real website is apps/web.
export const SITE = 'https://kala-dusky.vercel.app';
export const demo: DemoApi | null = createDemoApi(memoryStore());
export const api: KalaApi = demo;
export const finishSignIn = async (_url: string): Promise<string | null> => null;
export { sampleFace } from './faces';
