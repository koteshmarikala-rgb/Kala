import { createDemoApi, memoryStore, seed, type Data, type DemoApi } from '@kala/api-client/demo';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import type { Place } from './backend';
import type { Prepared } from './media';

/** The preview's photos, put in the page by scripts/build-demo.mjs. Credits are in preview/CREDITS.md. */
const PHOTOS = ((globalThis as { KALA_PHOTOS?: Record<string, string> }).KALA_PHOTOS ?? {});
const SIZES: Record<string, [number, number]> = { dusk: [720, 405], monsoon: [720, 540], arches: [480, 720], veena: [530, 720], mask: [720, 568], chai: [720, 480], rocks: [720, 539], portrait: [720, 489], weave: [720, 720], dancer: [720, 540], pots: [720, 531], wires: [720, 480], tree: [720, 480], tabla: [720, 720], auto: [720, 540], lotus: [720, 540], film: [720, 540], kites: [720, 480], banyan: [720, 540], windows: [720, 540], mehndi: [720, 720], bus: [720, 477], jasmine: [540, 720], flowers: [720, 720], club: [720, 480], kolam: [720, 540] };
const VIDEOS: Record<string, { file: string; still: string }> = { 'kite-film': { file: 'kitefilm', still: 'kites' }, 'chai-loop': { file: 'slowclay', still: 'clay' }, strings: { file: 'strings', still: 'strings' } };
const HOUR = 3_600_000, MOODS = ['Calm', 'Tender', 'Joyful', 'Bold', 'Curious'] as const;
/** id: hours ago, mood, and a title or text where the photo needs its own. */
const SAMPLES: Record<string, [hours: number, mood: number, title?: string, about?: string]> = {
  dancer: [0.4, 2, 'Four friends, one beat', 'Friday practice, last run of the evening.'], poem: [0.8, 1], windows: [1.1, 4, 'Nine hundred windows', 'I counted some of them.'], mehndi: [1.5, 1, 'For my sister', 'Two hours, one cone, no mistakes she noticed.'],
  veena: [1.9, 0, 'Slow dawn'], 'chai-loop': [2.3, 0, 'Centre, then pull', 'Eight seconds of the only quiet hour in the studio.'], bus: [2.8, 2, 'Last seat, window side', 'Route 4, before the office crowd.'], night: [3.2, 0], portrait: [3.6, 3, 'Saturday at the main gate', 'Nobody planned the colours.'],
  kolam: [4, 4, 'One circle, all night', 'It started as a doodle in a lecture.'], jasmine: [4.5, 1, 'Jasmine season', 'Tied by my grandmother in the time it took me to find my keys.'], lane: [5, 0], auto: [5.4, 2, 'Meter not working'],
  monsoon: [26, 3, 'First rain, second umbrella', 'I waited for the red one.'], chai: [27, 0], weave: [28, 2], strings: [29, 0, 'Six strings, one breath', 'What the guitar does after you stop playing it.'], mask: [30, 4, 'Ganesha, in ink', 'Forty hours and one broken nib.'], tree: [31, 3, 'Show-off', 'He knew I had a camera.'],
  dusk: [50, 3, 'The hour the lamps come on', 'From a friend’s terrace, across the water.'], flowers: [51, 2, 'Blue ones don’t exist', 'My cousin said so. I painted them anyway.'], pots: [52, 0, 'Those that survived the kiln', 'There were more.'], 'kite-film': [53, 2], kites: [54, 2, 'Kites over the sand', 'The string was longer than the budget.'], banyan: [55, 0],
  tabla: [76, 3], wires: [77, 4], arches: [78, 0, 'Three doors in', 'I waited forty minutes for everyone to leave.'], rocks: [79, 0, 'Shore temple, early', 'Before the buses.'], film: [80, 2, 'A sky full of wind', 'Every kite here has a story about a lost kite.'],
};
const blob = (uri: string) => { const [head, body] = uri.split(',') as [string, string]; return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: head.slice(5).split(';')[0] }); };

/** What the artist would say about the photos that stand in for their work. */
const MEANINGS: Record<string, string> = {
  dusk: 'My father always came home at this minute. For me the city lights up because of him.', arches: 'Someone cut each of these by hand and never signed one. I wanted to look at them slowly, in return.',
  portrait: 'We’d all come from different towns, and this was the first morning we stopped being strangers.', dancer: 'We were exhausted, and nobody wanted to be the first to stop.', windows: 'I grew up behind one window. I like to think somebody was behind each of these.',
  mehndi: 'My sister was leaving the next day. Neither of us said it, so I drew slowly.', bus: 'I took this route for six years to see my grandmother.', flowers: 'Being told that something isn’t real is a very good reason to paint it.', jasmine: 'The smell of this is every wedding, and every goodbye, in my family.', kites: 'It’s about letting go of the string on purpose.',
  strings: 'I nearly sold this guitar last year. This is me saying sorry to it.', 'chai-loop': 'Centring clay is the only time my head goes quiet.',
};
/** Art answering art, in one theatre: a photograph, a poem, a song and a painting. */
const ANSWERS: Record<string, string> = { poem: 'monsoon', night: 'monsoon', flowers: 'monsoon', dancer: 'veena' };
/** The showcase, from the photograph to what others made of it. */
const ROOMS: [work: string, label: string][] = [['monsoon', 'Where it started. One red umbrella, and nobody else in a hurry.'], ['poem', 'Ravi saw the photograph on a bus, and finished this on a balcony.'], ['night', 'Turn the sound up. Vikram wrote it on the way home, in the same rain.'], ['flowers', 'Kavya kept only the colour.']];
const VIEWS: [work: string, by: string, hours: number, text: string][] = [['dancer', 'arjun', 0.3, 'Four people sharing one heartbeat.'], ['bus', 'kavya', 2, 'The seat everyone runs for, just for one second.'], ['kolam', 'vikram', 3, 'A song that comes back to where it began.'], ['mehndi', 'ananya', 1, 'A letter written on someone’s hand.']];

/** The preview's own data, for its walk-through. */
export const world: { d: Data | null } = { d: null };
/** Lets a sample person act, without changing who the viewer is. */
export function as(id: string, at = 0): DemoApi {
  const theirs = Object.create(world.d) as Data & Record<string, unknown>;
  theirs.me = id;
  return createDemoApi({ load: async () => theirs, save: async () => { for (const [k, v] of Object.entries(theirs)) if (k !== 'me') { Object.assign(world.d!, { [k]: v }); delete theirs[k]; } } }, () => Date.now() - at * HOUR);
}
const A_DAY = 24 * HOUR;
/** Moves everything a day back, so that it's tomorrow. */
export function sleep() {
  const back = (x: unknown): unknown => typeof x === 'string' ? (/^\d{4}-\d\d-\d\dT.*Z$/.test(x) ? new Date(Date.parse(x) - A_DAY).toISOString() : x) : Array.isArray(x) ? x.map(back) : x && typeof x === 'object' && !(x instanceof Blob) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, back(v)])) : x;
  const { files, ...rest } = world.d!;
  Object.assign(world.d!, back(rest), { files });
}

export function previewApi(): DemoApi {
  const store = memoryStore(), h264 = !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'), ago = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
  // Visitors see a full canvas on the welcome page.
  const api = createDemoApi({ ...store, load: async () => {
    const d = world.d = seed(Date.now()), like = d.works.find((w) => w.id === 'kites')!;
    for (const [id, ownerId, discipline, tags] of [['mehndi', 'lakshmi', 'Craft and design', ['mehndi', 'folk']], ['bus', 'sara', 'Photography', ['everyday life', 'street photography']], ['jasmine', 'ananya', 'Photography', ['everyday life', 'colour']], ['flowers', 'kavya', 'Painting and drawing', ['colour', 'nature']]] as const)
      d.works.push({ ...like, id, ownerId, discipline, tags: [...tags], challengeId: null, interpretsId: null });
    for (const w of d.works) {
      const s = SAMPLES[w.id], v = VIDEOS[w.id], size = SIZES[w.id];
      if (s) { w.createdAt = ago(s[0]); if (s[2]) w.title = s[2]; if (s[3]) w.description = s[3]; w.theatreId ??= 'musi'; }
      if (w.id === 'kite-film') w.theatreId = 'musi';
      if (['dusk', 'auto', 'windows', 'kites', 'chai'].includes(w.id)) w.discipline = 'Photography';
      if (MEANINGS[w.id]) w.meaning = MEANINGS[w.id];
      if (ANSWERS[w.id]) w.interpretsId = ANSWERS[w.id]!; else if (w.interpretsId) w.interpretsId = null;
      if (w.id === 'poem') { w.mediaKind = 'text'; w.media = w.thumb = null; w.body = 'వాన గుర్తు పెట్టుకోదు.\n\nRain keeps no address.\nIt reads each roof aloud\nand moves on.'; }
      if (v && PHOTOS[v.still]) { d.files[v.still] = blob(PHOTOS[v.still]!); d.files[`${v.file}-clip`] = blob(PHOTOS[`${v.file}.${h264 ? 'mp4' : 'webm'}`]!); w.thumb = `file:${v.still}`; w.media = `file:${v.file}-clip`; w.width = 640; w.height = 400; }
      else if (size && PHOTOS[w.id]) { d.files[w.id] = blob(PHOTOS[w.id]!); w.thumb = `file:${w.id}`; if (w.mediaKind === 'image') w.media = w.thumb; [w.width, w.height] = size; }
    }
    const show = d.showcases.find((s) => s.id === 'one-rain'); // The same story as the website's, told with the preview's photos.
    if (show) { show.rooms = ROOMS.map(([workId, label]) => ({ workId, label })); show.statement = 'It began with one photograph of a red umbrella. Then someone wrote to it, someone played to it, and someone painted the colour it left behind. Walk through in order.'; }
    d.items = [...d.items.filter((x) => x.collectionId !== 'c-onerain'), ...ROOMS.map(([workId], position) => ({ collectionId: 'c-onerain', workId, position, by: position % 2 ? 'ravi' : 'kavya', at: ago(20 - position) }))];
    d.members.push(...['imran', 'lakshmi', 'sara', 'meher'].map((a) => ({ a, b: 'musi', role: 'member' as const, at: ago(400) })));
    const said = d.comments.find((c) => c.id === 'm1'); if (said) said.body = 'The red umbrella is doing all the work. I’d love to paint this.';
    d.notifications = d.notifications.map((n) => ({ ...n, read: n.read || n.kind !== 'comment' }));
    for (const [work, by, at, text] of VIEWS) await as(by, at).shareView(work, text);
    return d;
  } });
  return { ...api, featured: async () => { const [f, works] = await Promise.all([api.featured(), api.discoverWorks({})]); return { ...f, works: [...works].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }; } };
}
let people = 0;
export const sampleEmail = () => `nila${++people > 1 ? people : ''}@example.com`;
export const samplePiece = PHOTOS.club ? (): Prepared => { const file = new File([blob(PHOTOS.club!)], 'stage.jpg', { type: 'image/jpeg' }); return { kind: 'image', name: 'stage.jpg', file, thumb: file, uri: PHOTOS.club!, width: SIZES.club![0], height: SIZES.club![1] } as Prepared; } : null;
export const moodOf = (id: string): string | null => { const s = SAMPLES[id]; return s ? MOODS[s[1]]! : null; };

export const samplePlaces: Place[] = [
  { id: 'oat', name: 'Open-air theatre', x: 0.76, y: 0.38, size: 88, works: ['dancer', 'kites', 'kite-film'], title: 'Dance Club practice', when: 'Friday at 5 pm', theatre: 'musi-dance' },
  { id: 'music', name: 'Music room', x: 0.38, y: 0.4, size: 66, works: ['strings', 'veena', 'night'], title: 'Open mic', when: 'Friday at 6 pm' },
  { id: 'gate', name: 'Main gate', x: 0.4, y: 0.64, size: 74, works: ['portrait', 'bus', 'auto', 'jasmine'], title: '4 works made here', when: 'New today' },
  { id: 'library', name: 'Library steps', x: 0.79, y: 0.61, size: 62, works: ['kolam', 'poem', 'lane'], title: 'Between two lectures', when: '3 days left', challenge: 'lectures' },
  { id: 'clay', name: 'Clay studio', x: 0.14, y: 0.52, size: 60, works: ['chai-loop', 'pots'], title: 'Beginners’ hour', when: 'Saturday at 11 am' },
];
/** A drawn map of the sample campus. */
export const SampleMap = () => (
  <Svg width="100%" height="100%" viewBox="0 0 382 848" preserveAspectRatio="none">
    <Rect width={382} height={848} fill="#1a1538" /><Path d="M-10 262C70 250 120 298 190 286S320 214 400 232V170C320 150 270 214 190 224S60 176-10 190Z" fill="#23477a" />
    {([['M-10 470C90 450 170 480 240 470S350 430 400 440', 17], ['M214 0C220 230 196 330 206 470S236 640 226 860', 14], ['M70 300C84 380 74 460 96 620S80 760 84 860', 9], ['M206 380C270 372 330 372 400 356', 9], ['M96 600C150 596 190 604 228 600S340 610 400 590', 9]] as const).map(([d, w]) => <Path key={d} d={d} stroke="#3a3268" strokeWidth={w} fill="none" />)}
    {[[40, 330, 15], [62, 342, 12], [30, 352, 11], [300, 420, 14], [322, 432, 11], [286, 440, 10], [200, 250, 10], [216, 240, 12], [120, 580, 11], [104, 592, 14], [330, 590, 13], [312, 578, 10]].map(([x, y, r]) => <Circle key={`${x}`} cx={x} cy={y} r={r} fill="#1f5a50" />)}
    {['100,392 178,386 182,440 106,446', '112,318 186,316 184,362 116,368', '240,300 330,292 334,346 242,352', '250,494 336,486 344,548 256,560', '112,494 194,500 190,566 114,560', '10,398 62,392 66,440 12,446', '8,494 78,488 84,584 14,590', '110,630 208,630 212,700 116,704', '250,630 372,628 372,700 252,706'].map((p) => <Polygon key={p} points={p} fill="#2a2350" />)}
  </Svg>
);
