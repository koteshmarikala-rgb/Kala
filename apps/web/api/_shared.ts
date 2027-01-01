// What a shared link shows in WhatsApp, Instagram and the like. Asked with the public key, so it can only ever be what a signed-out visitor may see.
export const SITE = 'https://kala-dusky.vercel.app';
const BASE = process.env.VITE_SUPABASE_URL ?? '', KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const KINDS = ['work', 'theatre', 'collection', 'challenge'];
const AI: Record<string, string> = { none: 'Made without AI.', helped: 'Made with AI help.', made: 'Made by AI.' };

export interface Preview { title: string; by?: string; about?: string; ai?: string | null; picture?: string | null }
export const ask = (path: string, init: RequestInit = {}) => fetch(BASE + path, { ...init, headers: { apikey: KEY, 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000) });

export async function find(url: URL): Promise<Preview | null> {
  const kind = url.searchParams.get('kind') ?? '', target = url.searchParams.get('id') ?? '';
  if (!KINDS.includes(kind) || !/^[0-9a-f-]{36}$/i.test(target)) return null;
  try { const r = await ask('/rest/v1/rpc/link_preview', { method: 'POST', body: JSON.stringify({ kind, target }) }); return r.ok ? await r.json() : null; } catch { return null; }
}

const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\s+/g, ' ').trim();
/** A small page for readers that only want a title and a picture. */
export function page(p: Preview | null, path: string, pictureAt: string) {
  const title = safe(p ? `${p.title}${p.by ? `, by ${p.by}` : ''}` : 'KALA, a theatre for creativity');
  const about = safe(p ? [p.ai ? AI[p.ai] : '', p.about || 'See it on KALA.'].filter(Boolean).join(' ') : 'A shared stage for communities to create, take part, collaborate or simply enjoy the show.');
  const picture = safe(p?.picture ? pictureAt : `${SITE}/share.png`), link = safe(SITE + path);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="description" content="${about}"><meta property="og:site_name" content="KALA"><meta property="og:type" content="website"><meta property="og:url" content="${link}"><meta property="og:title" content="${title}"><meta property="og:description" content="${about}"><meta property="og:image" content="${picture}"><meta name="twitter:card" content="summary_large_image"></head><body><h1>${title}</h1><p>${about}</p><p><a href="${link}">Open it on KALA</a></p></body></html>`;
}
