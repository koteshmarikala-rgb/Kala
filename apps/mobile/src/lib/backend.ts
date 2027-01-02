import type { ComponentType } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import type { KalaApi } from '@kala/api-client/contract';
import type { DemoApi } from '@kala/api-client/demo';
import type { Prepared } from './media';
import { createSupabaseApi } from '@kala/api-client/supabase';

/** KALA on the web. Shared links and the emailed sign-in link go through it. */
export const SITE = 'https://kala-dusky.vercel.app';
// The same public settings as the website. Row-level security in the database is what protects people's data.
const URL = 'https://cefingotsarptutvlamz.supabase.co', KEY = 'sb_publishable_Yc-F_Au8tp_B0Xbo4Ckcuw_u-RUifnB';

// The sign-in is kept in the iOS Keychain and Android Keystore. One entry there holds about 2,000 characters, so it's split up.
const PART = 1800;
const name = (key: string, i: number) => `${key.replace(/[^\w.-]/g, '_')}.${i}`;
const storage = {
  async getItem(key: string) {
    let all = '';
    for (let i = 0; ; i++) {
      const part = await SecureStore.getItemAsync(name(key, i));
      if (part === null) return all || null;
      all += part;
      if (part.length < PART) return all;
    }
  },
  async setItem(key: string, value: string) {
    // Always ends with a part shorter than PART, which is how reading knows where to stop.
    for (let i = 0; i * PART <= value.length; i++) await SecureStore.setItemAsync(name(key, i), value.slice(i * PART, (i + 1) * PART));
  },
  async removeItem(key: string) {
    for (let i = 0; ; i++) {
      if ((await SecureStore.getItemAsync(name(key, i))) === null) return;
      await SecureStore.deleteItemAsync(name(key, i));
    }
  },
};

const client = createClient(URL, KEY, { auth: { storage, flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
AppState.addEventListener('change', (s) => { if (s === 'active') client.auth.startAutoRefresh(); else client.auth.stopAutoRefresh(); });

export const demo: DemoApi | null = null;
/** The emailed link, and Google, open a page on the website that hands over to this app. Only this phone holds the other half of the code. */
export const api: KalaApi = createSupabaseApi(URL, KEY, { siteUrl: `${SITE}/open-app.html`, client, readFile: (f) => f.arrayBuffer(), platform: Platform.OS === 'ios' ? 'ios' : 'android', openUrl: async (url) => { await Linking.openURL(url); } });

let used = '';
/** Finishes signing in when the emailed link opens the app. Returns what went wrong, or null. */
export async function finishSignIn(url: string): Promise<string | null> {
  const q = new URLSearchParams(url.split('?')[1]?.split('#')[0] ?? ''), code = q.get('code');
  if (q.get('error_code') || q.get('error')) return q.get('error_code') === 'otp_expired' ? 'That link has expired or was already used. Send yourself a new one.' : 'That sign-in link didn’t work. Send yourself a new one.';
  if (!code || code === used) return null;
  used = code;
  const { error } = await client.auth.exchangeCodeForSession(code);
  return error ? 'That link didn’t work here. Ask for a new one in this app, and open it on this phone.' : null;
}
/** The test version from GitHub, which can't update itself. A build for the app stores has no number, so it never asks. */
export const BUILD = Number(process.env.EXPO_PUBLIC_BUILD) || 0, FILES = 'https://github.com/koteshmarikala-rgb/kala/releases/download/app-test';
/** Where to get a newer test version, or null when this is the newest. */
export async function newerVersion(): Promise<string | null> {
  if (!BUILD || Platform.OS !== 'android') return null;
  try { const r = await fetch(`${FILES}/version.txt`); return r.ok && Number((await r.text()).trim()) > BUILD ? `${FILES}/kala.apk` : null; } catch { return null; }
}
/** Only the preview has sample people to draw. */
export const sampleFace = (_username: string): string | null => null;

/** The preview's walk-through, its sample photo and its sample address. The real app has none. */
export const Guide: ComponentType | null = null;
export const samplePiece: (() => Prepared) | null = null;
export const sampleEmail = (): string => '';
