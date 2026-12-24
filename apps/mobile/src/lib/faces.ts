/** Drawn faces for the preview's sample people, so that no real person's photo is used. */
type Hair = 'long' | 'short' | 'bun' | 'curly' | 'wavy' | 'grey';
const FACES: Record<string, [back: string, skin: string, hair: Hair, top: string, more?: 'beard' | 'glasses' | 'bindi']> = {
  ananya: ['#f3c89b', '#b9794f', 'long', '#0b7f7a', 'bindi'], imran: ['#bcd6d2', '#a8683f', 'short', '#231b52', 'beard'], kavya: ['#f4b9a7', '#8f5836', 'bun', '#c93a2b', 'bindi'],
  vikram: ['#d9d3ef', '#9c6240', 'short', '#e5432d', 'glasses'], sara: ['#f7dc9a', '#d29a6e', 'curly', '#315b4c'], lakshmi: ['#f1d2dd', '#8f5836', 'bun', '#0b7f7a', 'glasses'], meher: ['#cfe0f1', '#c08a63', 'curly', '#7a4a6d', 'glasses'], arjun: ['#ffd8b8', '#a0623c', 'wavy', '#2f5a78', 'beard'],
  ravi: ['#c6dfb9', '#87512f', 'short', '#f6b022'],
};
const SPARE: (typeof FACES)[string][] = [['#cfe0f1', '#a96b45', 'grey', '#7a4a6d', 'glasses'], ['#f1d2dd', '#bd8157', 'wavy', '#2f5a78'], ['#e3e3c4', '#8a5533', 'short', '#a4502f', 'glasses'], ['#ffd8b8', '#a0623c', 'long', '#231b52'], ['#cde8e2', '#7d4a2b', 'curly', '#f6b022', 'beard']];

const hairs: Record<Hair, [behind: string, front: string]> = {
  long: ['<path d="M27 48c0-22 10-33 23-33s23 11 23 33v34H27z"/>', '<path d="M31 46c0-15 7-24 19-24s19 9 19 24c-7-3-14-9-18-16-4 8-12 13-20 16z"/>'],
  short: ['', '<path d="M30 45c-3-19 7-29 21-29 13 0 22 9 19 29l-4-10c-9 1-20-1-26-5-4 3-7 8-10 15z"/>'],
  bun: ['<circle cx="50" cy="13" r="9"/>', '<path d="M30 46c-1-18 7-27 20-27s21 9 20 27c-4-9-10-15-20-16-10 1-16 7-20 16z"/>'],
  curly: ['<g><circle cx="31" cy="42" r="11"/><circle cx="69" cy="42" r="11"/><circle cx="33" cy="56" r="10"/><circle cx="67" cy="56" r="10"/></g>', '<g><circle cx="36" cy="28" r="10"/><circle cx="50" cy="23" r="11"/><circle cx="64" cy="28" r="10"/></g>'],
  wavy: ['<path d="M28 44c0-20 9-29 22-29s22 9 22 29c0 8 3 12 1 18H27c-2-6 1-10 1-18z"/>', '<path d="M31 45c-1-14 7-23 19-23s20 9 19 23c-5-4-9-8-11-14-7 6-17 8-22 7-2 2-4 4-5 7z"/>'],
  grey: ['', '<path d="M30 46c-4-19 6-29 20-29s24 10 20 29l-4-9c-3-6-9-8-16-8s-13 2-16 8z"/>'],
};
const made = new Map<string, string>();
export function sampleFace(username: string): string {
  let uri = made.get(username);
  if (!uri) {
    const [back, skin, hair, top, more] = FACES[username] ?? SPARE[[...username].reduce((n, c) => n + c.charCodeAt(0), 0) % SPARE.length]!, tone = hair === 'grey' ? '#a9a49c' : '#241a17', [behind, front] = hairs[hair];
    uri = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><rect width="100" height="100" fill="${back}"/><g fill="${tone}">${behind}</g><path d="M14 100c2-19 16-25 36-25s34 6 36 25z" fill="${top}"/><path d="M42 62h16v14c-4 7-12 7-16 0z" fill="${skin}"/><path d="M42 68c5 4 11 4 16 0v4c-5 4-11 4-16 0z" opacity=".18"/><path d="M31 45c0-14 8-22 19-22s19 8 19 22c0 15-9 26-19 26S31 60 31 45z" fill="${skin}"/>${more === 'beard' ? `<path d="M31 47c1 17 9 26 19 26s18-9 19-26c-2 7-6 9-10 9H41c-4 0-8-2-10-9z" fill="${tone}"/>` : ''}<g fill="${tone}">${front}</g><g fill="#241a17"><ellipse cx="42.500" cy="47" rx="2" ry="2.600"/><ellipse cx="57.500" cy="47" rx="2" ry="2.600"/></g><path d="M38.500 41.500q4-2.500 8 0M53.500 41.500q4-2.500 8 0" fill="none" stroke="#241a17" stroke-width="1.700" stroke-linecap="round"/><path d="M43 58q7 7 14 0z" fill="#fff"/>${more === 'glasses' ? '<g fill="none" stroke="#241a17" stroke-width="1.600"><circle cx="42.500" cy="47" r="6.500"/><circle cx="57.500" cy="47" r="6.500"/><path d="M49 47h2"/></g>' : ''}${more === 'bindi' ? '<circle cx="50" cy="38" r="1.700" fill="#c93a2b"/>' : ''}</svg>`)}`;
    made.set(username, uri);
  }
  return uri;
}
