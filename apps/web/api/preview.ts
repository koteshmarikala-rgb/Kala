import { find, page, SITE } from './_shared.js';

const AT: Record<string, string> = { work: 'w', theatre: 'theatres', collection: 'c', challenge: 'challenges' };
export async function GET(request: Request) {
  const url = new URL(request.url, SITE), kind = url.searchParams.get('kind') ?? '', id = url.searchParams.get('id') ?? '', p = await find(url);
  return new Response(page(p, p ? `/${AT[kind]}/${id}` : '/', `${SITE}/api/picture?kind=${kind}&id=${id}`), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=300' } });
}
