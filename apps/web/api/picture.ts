import { ask, find, SITE } from './_shared.js';

/** A work's preview picture at an address that doesn't run out. It's checked again each time, so a work that's hidden stops showing within five minutes. */
export async function GET(request: Request) {
  const general = Response.redirect(`${SITE}/share.png`, 302), p = await find(new URL(request.url, SITE));
  if (!p?.picture) return general;
  try {
    const r = await ask(`/storage/v1/object/works/${p.picture.split('/').map(encodeURIComponent).join('/')}`);
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return general;
    return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type')!, 'cache-control': 'public, max-age=300, s-maxage=300', 'x-content-type-options': 'nosniff' } });
  } catch { return general; }
}
