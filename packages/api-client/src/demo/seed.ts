import type { ConnectionReason, Discipline, Feeling, Role } from '@kala/types';
import { DAY, HOUR, indiaDay } from '@kala/business-logic';
import { TERMS_VERSION } from '@kala/schemas';
import { ART } from './art';
import type { Data } from './store';

/** Sample people and works. Everyone here is invented. */
type P = [id: string, name: string, role: Role, city: string, disciplines: Discipline[], interests: string[], bio: string, founding?: boolean];
const PEOPLE: P[] = [
  ['ananya', 'Ananya Rao', 'artist', 'Hyderabad', ['Photography', 'Digital art'], ['Street photography', 'Monochrome', 'Architecture', 'Old city', 'Monsoon', 'Portraits'], 'I photograph the old city early, before the shutters go up. Looking for painters who love the same streets.', true],
  ['imran', 'Imran Sheikh', 'artist', 'Hyderabad', ['Painting and drawing'], ['Architecture', 'Old city', 'Monochrome', 'Portraits', 'Oil painting', 'Everyday life'], 'Painter. Mostly evenings, mostly rooftops.', true],
  ['lakshmi', 'Lakshmi Devarakonda', 'artist', 'Warangal', ['Craft and design', 'Painting and drawing'], ['Rangoli', 'Cheriyal', 'Folk', 'Geometry', 'Colour', 'Textiles'], 'Learning Cheriyal from my aunt. Kolam on the doorstep every morning.', true],
  ['vikram', 'Vikram Iyer', 'artist', 'Hyderabad', ['Music'], ['Carnatic', 'Ambient', 'Monsoon', 'Storytelling', 'Folk'], 'Veena, field recordings, and long silences in between.', true],
  ['sara', 'Sara Fernandes', 'artist', 'Bengaluru', ['Illustration', 'Digital art'], ['Everyday life', 'Colour', 'Comics', 'Old city', 'Architecture', 'Typography'], 'Illustrator of small ordinary things. Open to cover art.'],
  ['ravi', 'రవి తేజ', 'learner', 'Hyderabad', ['Literature and poetry', 'Film and animation'], ['Telugu poetry', 'Storytelling', 'Short film', 'Animation', 'Monsoon'], 'చిన్న కవితలు, చిన్న సినిమాలు. Short poems, shorter films.'],
  ['meher', 'Meher Contractor', 'artist', 'Mumbai', ['Sculpture', 'Craft and design'], ['Ceramics', 'Colour', 'Nature', 'Everyday life', 'Abstract'], 'Stoneware from a shared kiln.'],
  ['kavya', 'Kavya Nair', 'artist', 'Hyderabad', ['Dance'], ['Kuchipudi', 'Contemporary dance', 'Carnatic', 'Storytelling', 'Colour'], 'Kuchipudi dancer. I collect anything that looks like it’s about to move.'],
  ['arjun', 'Arjun Mehta', 'enthusiast', 'Hyderabad', ['Photography', 'Painting and drawing'], ['Monochrome', 'Architecture', 'Street photography', 'Landscape', 'Old city'], 'I don’t make art. I keep very good lists of it.'],
  ['studio', 'Banyan Studio', 'organisation', 'Hyderabad', ['Painting and drawing', 'Photography'], ['Landscape', 'Nature', 'Watercolour', 'Portraits', 'Everyday life'], 'A shared studio with weekend open hours.'],
];

type W = [art: string, owner: string, title: string, discipline: Discipline, tags: string[], days: number, about: string, more?: { tone?: string; body?: string; challenge?: string; theatre?: string; membersOnly?: boolean; clip?: [width: number, height: number]; picked?: boolean; interprets?: string }];
const WORKS: W[] = [
  ['dusk', 'imran', 'The hour the lamps come on', 'Painting and drawing', ['old city', 'architecture', 'oil painting'], 3, 'From a friend’s terrace. The sky was brighter than this. I kept turning it down.', { challenge: 'hyderabad' }],
  ['monsoon', 'ananya', 'First rain, second umbrella', 'Photography', ['street photography', 'monsoon', 'everyday life'], 2, 'Nobody in this lane was in a hurry except the water.', { challenge: 'hyderabad' }],
  ['kolam', 'lakshmi', 'Doorstep, Tuesday', 'Craft and design', ['rangoli', 'geometry', 'folk'], 5, 'Eighty-one dots or fewer. Drawn before 6, gone by 9.'],
  ['arches', 'ananya', 'Five arches and one visitor', 'Photography', ['monochrome', 'architecture', 'old city'], 11, 'I waited forty minutes for someone to walk into the light.', { theatre: 'musi', picked: true }],
  ['veena', 'vikram', 'Slow dawn (veena sketch)', 'Music', ['carnatic', 'ambient'], 4, 'An unhurried phrase I return to most mornings.', { tone: 'dawn', theatre: 'musi' }],
  ['mask', 'lakshmi', 'Uncle with opinions', 'Craft and design', ['cheriyal', 'folk', 'portraits'], 13, 'Tamarind paste, sawdust, natural colour. He looks like someone we all know.'],
  ['chai', 'sara', 'Two chai, one plan', 'Illustration', ['everyday life', 'colour'], 6, 'The plan was never discussed.', { challenge: 'colour', picked: true }],
  ['rocks', 'studio', 'Balanced, Deccan', 'Photography', ['landscape', 'nature'], 9, 'Older than every city that has grown around them.'],
  ['portrait', 'imran', 'Woman in a red dupatta', 'Painting and drawing', ['portraits', 'colour'], 20, 'Third attempt. She said the second one looked like her sister.'],
  ['weave', 'sara', 'Loom study 4', 'Digital art', ['geometry', 'textiles', 'colour'], 15, 'Quarter circles pretending to be thread.', { challenge: 'colour' }],
  ['dancer', 'kavya', 'Aramandi', 'Dance', ['kuchipudi', 'storytelling'], 2, 'A still from practice, drawn over by a friend. Everything starts from this stance.', { interprets: 'veena', theatre: 'musi' }],
  ['pots', 'meher', 'Three that survived the kiln', 'Sculpture', ['ceramics', 'everyday life'], 8, 'There were nine.', { challenge: 'colour' }],
  ['poem', 'ravi', 'Rain keeps no address', 'Literature and poetry', ['monsoon', 'typography', 'storytelling'], 1, 'వాన గురించి రాసినది. Written on a bus, finished on a balcony.', { interprets: 'monsoon', theatre: 'musi' }],
  ['wires', 'ananya', 'Parliament', 'Photography', ['monochrome', 'street photography'], 17, 'They were discussing me.'],
  ['tree', 'lakshmi', 'Tree with two peacocks', 'Craft and design', ['kalamkari', 'nature', 'folk'], 24, 'After an old hanging in my grandmother’s house.'],
  ['tabla', 'vikram', 'Rain on a tin roof', 'Music', ['monsoon', 'folk', 'ambient'], 10, 'Played along with the actual roof, then without it.', { tone: 'rain', interprets: 'monsoon', theatre: 'musi' }],
  ['auto', 'sara', 'Meter not working', 'Illustration', ['everyday life', 'old city'], 19, 'It has never been working.'],
  ['lotus', 'studio', 'Lotus tank, morning class', 'Painting and drawing', ['nature', 'watercolour'], 12, 'A demonstration piece from our Saturday session.', { theatre: 'saturday', membersOnly: true }],
  ['film', 'ravi', 'Kite, in three frames', 'Film and animation', ['animation', 'storytelling', 'short film'], 5, 'Storyboard for a one-minute film about a very long string.', { theatre: 'musi' }],
  ['kites', 'kavya', 'Sankranti from the terrace', 'Illustration', ['colour', 'everyday life'], 3, 'The two on the roof are my cousins. They lost.', { challenge: 'lectures', theatre: 'musi' }],
  ['banyan', 'studio', 'The one we’re named after', 'Photography', ['monochrome', 'nature', 'landscape'], 28, 'It was here first.'],
  ['windows', 'imran', 'Twelve windows, nobody home', 'Painting and drawing', ['architecture', 'old city', 'colour'], 26, 'Some of these are real. I’m not saying which.'],
  ['night', 'vikram', 'Last bus home', 'Music', ['ambient', 'storytelling'], 1, 'No cover for this one yet. If you draw, write to me.', { tone: 'night', interprets: 'dusk' }],
  ['lane', 'ravi', 'Before the shutters go up', 'Literature and poetry', ['old city', 'telugu poetry', 'everyday life'], 1.5, '', { challenge: 'hyderabad', body: 'ఇంకా తెరవని దుకాణం ముందు\nఒక పిల్లి, ఒక ఉదయం.\n\nIn front of the shop that isn’t open yet,\none cat, one morning.\n\nThe tea is ahead of both of them.' }],
  ['kite-film', 'ravi', 'A very long string', 'Film and animation', ['animation', 'short film', 'storytelling'], 0.8, 'The kite film, finished. The string was longer than the budget.', { clip: [640, 360], theatre: 'musi-film' }],
  ['chai-loop', 'sara', 'Almost boiling', 'Illustration', ['animation', 'everyday life'], 2.2, 'Ten seconds I have watched every morning of my life.', { clip: [640, 360] }],
  ['strings', 'vikram', 'Four strings, one breath', 'Music', ['carnatic', 'ambient'], 6.5, 'What the veena does after you stop playing it.', { clip: [360, 640] }],
];

const COLLECTIONS: [id: string, owner: string, title: string, about: string, works: string[], isPublic?: boolean, featured?: boolean, theatreId?: string][] = [
  ['c-onerain', 'kavya', 'One rain, many hands', 'Everything that came out of one wet afternoon on campus. Add yours.', ['monsoon', 'poem', 'tabla', 'dancer'], true, false, 'musi'],
  ['c-oldcity', 'arjun', 'Portraits of the old city', 'Ranked by how badly I want to be standing there.', ['dusk', 'arches', 'windows', 'monsoon', 'auto'], true, true],
  ['c-mono', 'arjun', 'Without colour', 'If it still works in grey, it works.', ['arches', 'wires', 'banyan'], true, true],
  ['c-rain', 'kavya', 'Things that sound like rain', 'Pictures, poems and actual sound.', ['poem', 'tabla', 'monsoon'], true, true],
  ['c-folk', 'lakshmi', 'Folk forms, still alive', 'Not a museum.', ['mask', 'tree', 'kolam', 'dancer'], true, true],
  ['c-ananya', 'ananya', 'Light through old walls', 'What I look at before going out to shoot.', ['dusk', 'windows', 'banyan'], true],
  ['c-imran', 'imran', 'Paint this next', 'Photographs I would like to steal the light from.', ['arches', 'monsoon', 'rocks'], true],
  ['c-sara', 'sara', 'Ordinary, excellent', '', ['pots', 'chai', 'kites', 'poem'], true],
  ['c-private', 'ananya', 'Ideas for the monsoon series', 'Private notes to self.', ['poem', 'tabla'], false],
];

const LIKES: Record<string, string> = {
  dusk: 'ananya arjun sara kavya', monsoon: 'imran arjun ravi vikram kavya', kolam: 'sara meher arjun', arches: 'imran arjun studio', veena: 'kavya ravi', mask: 'kavya sara arjun',
  chai: 'ravi meher arjun', portrait: 'ananya arjun', dancer: 'vikram lakshmi ananya', poem: 'kavya sara vikram', wires: 'arjun', kites: 'ravi lakshmi', film: 'sara', pots: 'sara studio arjun', night: 'ananya', windows: 'ananya arjun',
};
/** How some of those people felt. */
const FELT: Record<string, string> = {
  dusk: 'arjun:calm sara:create kavya:moved', monsoon: 'imran:create arjun:moved ravi:moved vikram:smile', kolam: 'sara:calm meher:create', arches: 'imran:think arjun:moved studio:calm', veena: 'kavya:create ravi:calm',
  chai: 'ravi:smile meher:smile arjun:smile', dancer: 'vikram:moved lakshmi:create', poem: 'kavya:moved sara:moved', kites: 'ravi:smile lakshmi:smile', portrait: 'arjun:moved', mask: 'sara:smile',
};
/** Places at Musi University, and the works that belong there. */
const PLACES: [id: string, name: string, x: number, y: number, works: string][] = [
  ['oat', 'Open-air theatre', 0.76, 0.38, 'dancer kites'], ['music', 'Music room', 0.38, 0.4, 'veena tabla'], ['gate', 'Main gate', 0.4, 0.64, 'arches'],
  ['library', 'Library steps', 0.79, 0.61, 'poem'], ['clay', 'Clay studio', 0.14, 0.52, 'pots'], ['hostel', 'Hostel terrace', 0.55, 0.78, 'film'],
];
/** What the work means to the artist. People read it after they've said what they saw. */
const MEANINGS: Record<string, string> = {
  dusk: 'It’s about my father coming home. He was never late, so this was the minute the house changed.',
  monsoon: 'I was thinking about how strangers become careful with each other when it rains. The second umbrella isn’t mine, and I never saw whose it was.',
  arches: 'The visitor is my grandmother. She used to sell flowers at the gate and had never once walked in.',
  kolam: 'Something you make knowing it will be walked on. I find that restful.',
  veena: 'I made it for a friend who couldn’t sleep.',
  chai: 'My sister and I opened a shop. This was the meeting.',
  poem: 'It’s about my grandfather, who forgot our names before he forgot the rain.',
  portrait: 'She’s my first teacher. I wanted her to look the way she does just before she corrects you.',
  pots: 'I nearly stopped making pots that week.',
};
const FOLLOWS = 'ananya>arjun ananya>vikram imran>ananya arjun>ananya arjun>imran kavya>vikram kavya>lakshmi sara>imran sara>meher ravi>ananya vikram>kavya lakshmi>kavya studio>ananya meher>sara';
const COMMENTS: [id: string, work: string, by: string, hours: number, text: string, parent?: string][] = [
  ['m1', 'monsoon', 'imran', 30, 'The yellow umbrella is doing all the work. I’d love to paint this.'],
  ['m2', 'monsoon', 'ananya', 28, 'Please do. I have six more from the same lane.', 'm1'],
  ['m3', 'monsoon', 'ravi', 9, 'ఈ వాన వాసన వస్తోంది. I can smell this rain.'],
  ['m4', 'dusk', 'ananya', 40, 'You turned the sky down and the windows up. That’s why it feels like seven o’clock.'],
  ['m5', 'poem', 'kavya', 12, 'I read this one out loud before practice.'],
  ['m6', 'dancer', 'vikram', 20, 'I have a piece in this tempo, if you want to try it.'],
  ['m7', 'chai', 'arjun', 60, 'The plan was discussed. It was a bad plan.'],
];
const VIEWS: [id: string, work: string, by: string, hours: number, text: string][] = [
  ['v1', 'monsoon', 'kavya', 26, 'Someone waiting for a person who’s late, and forgiving them already.'],
  ['v2', 'monsoon', 'arjun', 16, 'A city that gets quieter when it should get louder.'],
  ['v3', 'arches', 'imran', 70, 'A person made small by something they built.'],
  ['v4', 'dusk', 'kavya', 33, 'The minute before everyone is called in for dinner.'],
  ['v5', 'dusk', 'arjun', 21, 'A house pretending to be asleep.'],
  ['v6', 'poem', 'sara', 10, 'An old love letter that got wet.'],
];
const CONNECTIONS: [string, string, ConnectionReason, string, 'pending' | 'accepted', number][] = [
  ['ananya', 'arjun', 'I like your work', '', 'accepted', 20],
  ['vikram', 'kavya', 'I want to collaborate', 'Shall we try the slow piece together?', 'accepted', 14],
  ['arjun', 'imran', 'I like your work', '', 'accepted', 12],
  ['imran', 'ananya', 'I want to collaborate', 'I like your street work. Would you collaborate on a city series? You shoot, I paint, we show them side by side.', 'pending', 1],
  ['ravi', 'ananya', 'I want to collaborate', '', 'accepted', 9],
  ['ananya', 'kavya', 'I like your work', '', 'accepted', 6],
  ['sara', 'ananya', 'I would like feedback', 'I’m drawing arches this month and yours are better than mine.', 'pending', 2],
];
const MESSAGES: [from: string, to: string, hours: number, text: string][] = [
  ['ravi', 'ananya', 52, 'Your rain photograph turned into a poem. I hope that’s all right.'],
  ['ananya', 'ravi', 50, 'More than all right. I read it on the same lane where I took the picture.'],
  ['ravi', 'ananya', 26, 'Then let’s do one on purpose. You choose the street, I’ll bring four lines.'],
  ['ravi', 'ananya', 1.5, 'Saturday, 6 am, near the clock tower? The tea stall opens at 5.30.'],
  ['arjun', 'ananya', 74, 'I moved “Five arches” to the top of my list. Just so you know.'],
  ['ananya', 'arjun', 73, 'Above the bus photo? Bold.'],
  ['arjun', 'ananya', 20, 'I stand by it. Are you putting more from that morning up?'],
  ['vikram', 'kavya', 30, 'Slow version is ready. It breathes more now.'],
  ['kavya', 'vikram', 28, 'Perfect. I’ll try the opening with it tomorrow.'],
];

export function seed(now: number): Data {
  const ago = (ms: number) => new Date(now - ms).toISOString();
  /** The next such weekday, 0 for Sunday, at least half a day from now. */
  const next = (weekday: number, hour: number) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    while (d.getDay() !== weekday || d.getTime() < now + 12 * HOUR) d.setDate(d.getDate() + 1);
    return d.toISOString();
  };
  const profile = (id: string, displayName: string, more: Partial<Data['profiles'][number]>): Data['profiles'][number] => ({
    id, email: `${id}@example.com`, username: id, displayName, role: 'artist', bio: '', city: '', showCity: true, showTheatres: false, link: '', disciplines: [], interests: [], avatar: null,
    isFounding: false, isAdmin: false, onboarded: true, termsAcceptedAt: ago(30 * DAY), termsVersion: TERMS_VERSION, mutedNotifications: [], createdAt: ago(30 * DAY), ...more,
  });
  const works: Data['works'] = WORKS.map(([art, ownerId, title, discipline, tags, days, description, more = {}]) => {
    const { tone, clip, body = '', challenge = null, theatre = null, membersOnly = false, picked = false, interprets = null } = more;
    const a = ART[art];
    return {
      id: art, ownerId, title, description, discipline, tags, mediaKind: body ? 'text' : clip ? 'video' : tone ? 'audio' : 'image', body, challengeId: challenge, theatreId: theatre, membersOnly, picked, interpretsId: interprets, width: clip?.[0] ?? a?.w ?? 800, height: clip?.[1] ?? a?.h ?? 800, noAiTraining: true, meaning: MEANINGS[art], placeId: theatre === 'musi' ? PLACES.find((p) => p[4].split(' ').includes(art))?.[0] : undefined, wantsFeedback: ['monsoon', 'weave', 'film', 'lane', 'dusk'].includes(art),
      ai: art === 'arches' ? 'helped' : 'none', ownershipConfirmed: true, hidden: false, createdAt: ago(days * DAY - 3 * HOUR), media: body ? null : clip ? `clip:${art}` : tone ? `tone:${tone}` : `art:${art}`, thumb: clip ? `poster:${art}` : a ? `art:${art}` : null,
    };
  });
  const owner = (id: string) => works.find((w) => w.id === id)!.ownerId;
  const note = (n: number, kind: Data['notifications'][number]['kind'], actorId: string, hours: number, workId: string | null = null, text: string | null = null) =>
    ({ id: `n${n}`, userId: 'ananya', kind, actorId, workId, text, createdAt: ago(hours * HOUR), read: hours > 40 });
  const joinedDaysAgo = (i: number) => 40 - 4 * i;
  return {
    me: null,
    profiles: [
      ...PEOPLE.map(([id, name, role, city, disciplines, interests, bio, isFounding = false], i) => profile(id, name, { role, city, disciplines, interests, bio, isFounding, showTheatres: ['ananya', 'kavya', 'arjun', 'ravi'].includes(id), ...(['ananya', 'kavya'].includes(id) && { stageRoles: ['performer' as const, 'audience' as const] }), termsAcceptedAt: ago(joinedDaysAgo(i) * DAY) })),
      profile('kala_team', 'KALA team', { role: 'organisation', isAdmin: true, bio: 'Curation and moderation.', disciplines: ['Painting and drawing'] }),
      profile('asha', 'Asha from KALA', { isAdmin: true, bio: 'Looks again when someone asks.', disciplines: ['Literature and poetry'] }),
    ],
    works,
    challenges: [
      { id: 'hyderabad', title: 'Hyderabad through your eyes', brief: 'One city, thousands of perspectives. Show us the Hyderabad only you know: a lane, a sound, a face, a line of a poem. Any art form.', disciplines: [], startsAt: ago(3 * DAY), endsAt: ago(-4 * DAY), theatreId: null, openToAll: false, minutes: 10, needs: 'A phone camera is enough', featured: true, exampleId: 'monsoon' },
      { id: 'colour', title: 'One colour, five interpretations', brief: 'Pick a single colour and let it run the whole piece.', disciplines: [], startsAt: ago(16 * DAY), endsAt: ago(3.5 * DAY), theatreId: null, openToAll: false, minutes: 60, needs: 'Whatever is on your desk' },
      { id: 'sound', title: 'What does your city sound like?', brief: 'Record it, play it, or draw it so we can hear it.', disciplines: ['Music', 'Film and animation'], startsAt: ago(-5 * DAY), endsAt: ago(-12 * DAY), theatreId: null, openToAll: false, minutes: 30, needs: 'Your phone’s recorder' },
      { id: 'beat', title: 'One beat, one minute', brief: 'A table, a tiffin box, your own hands. Record a minute of rhythm.', disciplines: ['Music', 'Dance'], startsAt: ago(1 * DAY), endsAt: ago(-8 * DAY), theatreId: 'drums', openToAll: true, minutes: 30, needs: 'Your phone and something to tap' },
      { id: 'letter', title: 'A letter to your street', brief: 'Write to the place you walk through every day. Any language.', disciplines: ['Literature and poetry'], startsAt: ago(2 * DAY), endsAt: ago(-6 * DAY), theatreId: null, openToAll: false, minutes: 60, needs: 'A few quiet lines' },
      { id: 'lectures', title: 'Between two lectures', brief: 'Ten minutes, whatever is in your bag. Show us the campus when nobody is teaching.', disciplines: [], startsAt: ago(4 * DAY), endsAt: ago(-3 * DAY), theatreId: 'musi', openToAll: true, minutes: 10, needs: 'Whatever is in your bag' },
    ],
    theatres: [
      { id: 'musi', name: 'Musi University', kind: 'university', about: 'Everyone on campus, on stage or in the audience. Any department, any year.', city: 'Hyderabad', visibility: 'public', needsInvite: false, hidden: false, inviteCode: 'musi-demo', createdAt: ago(40 * DAY) },
      { id: 'saturday', name: 'Banyan Saturday sketchers', kind: 'arts', about: 'We meet at the lotus tank at 7. Work in progress stays between us.', city: 'Hyderabad', visibility: 'members', needsInvite: true, hidden: false, inviteCode: 'lotus-demo', createdAt: ago(38 * DAY) },
      { id: 'drums', name: 'Lakeside Drum Club', kind: 'group', about: 'Hand drums by the lake on Sunday mornings. Spare drums for anyone who turns up without one.', city: 'Hyderabad', visibility: 'public', needsInvite: false, hidden: false, inviteCode: 'drums-demo', createdAt: ago(2 * DAY) },
      { id: 'musi-film', name: 'Film Club', kind: 'group', about: 'We make one short film a month, on phones. First-timers hold the camera.', city: 'Hyderabad', visibility: 'public', needsInvite: false, hidden: false, inviteCode: 'film-demo', createdAt: ago(30 * DAY), partOf: 'musi' },
      { id: 'musi-dance', name: 'Dance Club', kind: 'group', about: 'Every style, every Friday. Half of us come to watch.', city: 'Hyderabad', visibility: 'public', needsInvite: false, hidden: false, inviteCode: 'dance-demo', createdAt: ago(25 * DAY), partOf: 'musi' },
    ],
    votes: 'arjun>weave ananya>weave meher>weave ravi>chai lakshmi>chai kavya>monsoon arjun>monsoon vikram>dusk sara>lane'.split(' ').map((x, i) => { const [a, b] = x.split('>') as [string, string]; return { a, b, challengeId: i < 5 ? 'colour' : 'hyderabad', at: ago(i < 5 ? 5 * DAY : (i - 4) * HOUR) }; }),
    members: 'kavya>musi>director ananya>musi>member ravi>musi>member arjun>musi>member vikram>musi>member studio>saturday>director imran>saturday>member vikram>drums>director studio>drums>member ravi>musi-film>director arjun>musi-film>member kavya>musi-dance>director ananya>musi-dance>member vikram>musi-dance>member'.split(' ')
      .map((x, i) => { const [a, b, role] = x.split('>') as [string, string, 'member' | 'director']; return { a, b, role, at: ago(b === 'drums' ? (8 - i) * HOUR + 2 * DAY : (20 - 4 * i) * DAY > DAY ? (20 - 4 * i) * DAY : (i + 1) * DAY) }; }),
    collections: COLLECTIONS.map(([id, ownerId, title, description, , isPublic = true, featured = false, theatreId = null], i) => ({ id, ownerId, title, description, theatreId, isPublic, featured, createdAt: ago((4 + i) * DAY) })),
    places: PLACES.map(([id, name, x, y]) => ({ id, theatreId: 'musi', name, x, y })),
    // The dancer was photographed by Kavya and drawn over by Lakshmi.
    makers: [{ a: 'lakshmi', b: 'dancer', at: ago(2 * DAY), accepted: true }, { a: 'ananya', b: 'film', at: ago(3 * HOUR), accepted: false }],
    showcases: [{
      id: 'one-rain', theatreId: 'musi', title: 'One rain, many hands', opensAt: ago(1 * DAY), closesAt: ago(-13 * DAY),
      statement: 'It began with one photograph of a wet lane. Then someone wrote to it, someone played to it, and someone danced. Walk through in order.',
      rooms: [{ workId: 'monsoon', label: 'Where it started. A lane near the old city, a little after four.' }, { workId: 'poem', label: 'Ravi saw the photograph on a bus and finished this on a balcony.' }, { workId: 'tabla', label: 'Turn the sound up. The first ten seconds are the real roof.' }, { workId: 'dancer', label: 'Kavya’s stance, Lakshmi’s line.' }],
    }],
    items: COLLECTIONS.flatMap(([collectionId, owner, , , ids, , , theatre], c) => ids.map((workId, position) => ({ by: theatre && position % 2 ? 'ravi' : owner, collectionId, workId, position, at: ago((c + position + 0.5) * DAY) }))),
    likes: Object.entries(LIKES).flatMap(([b, who]) => who.split(' ').map((a, i) => ({ a, b, at: ago((i * 1.6 + 0.4) * DAY), feeling: FELT[b]?.split(' ').find((f) => f.startsWith(`${a}:`))?.split(':')[1] as Feeling | undefined }))),
    follows: FOLLOWS.split(' ').map((x, i) => { const [a, b] = x.split('>') as [string, string]; return { a, b, at: ago((i + 1) * DAY) }; }),
    spotlight: 'ananya>arches ananya>monsoon ananya>dancer arjun>arches arjun>dusk arjun>veena kavya>dancer ravi>poem ravi>monsoon'.split(' ').map((x, i) => { const [a, b] = x.split('>') as [string, string]; return { a, b, at: ago((20 - i) * HOUR) }; }),
    blocks: [], dismissed: [],
    comments: [...COMMENTS.map(([id, workId, authorId, hours, body, parentId = null]) => ({ id, workId, authorId, body, parentId, createdAt: ago(hours * HOUR) })),
      ...VIEWS.map(([id, workId, authorId, hours, body]) => ({ id, workId, authorId, body, parentId: null, createdAt: ago(hours * HOUR), isView: true }))],
    connections: CONNECTIONS.map(([from, to, reason, text, status, days], i) => ({ id: `k${i}`, from, to, reason, note: text, status, createdAt: ago(days * DAY), respondedAt: status === 'accepted' ? ago(days * DAY - HOUR) : null })),
    messages: MESSAGES.map(([from, to, hours, body], i) => ({ id: `s${i}`, from, to, body, createdAt: ago(hours * HOUR), read: hours > 20 })),
    notifications: [
      note(1, 'comment', 'ravi', 9, 'monsoon', COMMENTS[2]![4]),
      note(2, 'connection_request', 'imran', 24, null, CONNECTIONS[3]![3]),
      note(3, 'like', 'arjun', 10, 'monsoon', 'moved'), note(4, 'like', 'imran', 10.1, 'monsoon', 'create'), note(5, 'like', 'kavya', 10.2, 'monsoon'),
      note(10, 'comment', 'arjun', 16, 'monsoon', VIEWS[1]![4]),
      note(11, 'maker_request', 'ravi', 3, 'film'), note(12, 'showcase', 'kavya', 23, 'monsoon', 'One rain, many hands'),
      note(6, 'follow', 'studio', 30), note(7, 'follow', 'ravi', 30.1),
      note(8, 'collect', 'imran', 50, 'arches'), note(9, 'interpretation', 'ravi', 21, 'poem', 'First rain, second umbrella'),
    ],
    reports: [
      { id: 'r1', reporterId: 'meher', targetType: 'work', targetId: 'weave', ownerId: owner('weave'), reason: 'ai_undisclosed', note: 'Is this generated? It isn’t labelled.', createdAt: ago(80 * HOUR), status: 'open', resolvedBy: null, resolvedAt: null },
      { id: 'r2', reporterId: 'arjun', targetType: 'work', targetId: 'auto', ownerId: owner('auto'), reason: 'stolen', note: 'I think I’ve seen this on a poster. Please check.', createdAt: ago(6 * HOUR), status: 'open', resolvedBy: null, resolvedAt: null },
    ],
    hideAtOnce: true, choices: [], suspensions: [], actions: [], appeals: [], removed: [], use: {},
    complaints: [{ id: 'k1', number: 1001, kind: 'copyright', name: 'Sunil Verma', email: 'sunil@example.com', link: '', details: 'One of the posters on KALA uses a photograph I took in 2019. I’d like my name on it, or for it to come down.', createdAt: ago(20 * HOUR), answeredAt: null, answer: '' }],
    events: [
      { id: 'e1', theatreId: 'musi-dance', by: 'kavya', title: 'Friday dance, any style', about: 'Come to move or come to watch. No experience needed.', place: 'Open-air theatre, Musi University', startsAt: next(5, 17), calledOff: false },
      { id: 'e2', theatreId: 'drums', by: 'vikram', title: 'Drums at sunrise', about: 'Spare drums for anyone who comes without one.', place: 'Lakeside steps, near the boat house', startsAt: next(0, 7), calledOff: false },
      { id: 'e3', theatreId: 'musi-film', by: 'ravi', title: 'First cut night', about: 'We watch this month’s film together and say what we saw.', place: 'Room 12, Arts block', startsAt: next(3, 18), calledOff: false },
      { id: 'e4', theatreId: 'musi', by: 'kavya', title: 'Poems under the banyan', about: 'Bring a poem in any language, yours or not.', place: 'The banyan by the main gate', startsAt: next(6, 16), calledOff: false },
    ],
    goers: 'ananya>e1 vikram>e1 arjun>e1 studio>e2 ravi>e2 arjun>e3 ravi>e4 vikram>e4'.split(' ').map((x) => { const [a, b] = x.split('>') as [string, string]; return { a, b, at: ago(5 * HOUR) }; }),
    updates: [
      { id: 'u1', theatreId: 'musi', authorId: 'kavya', kind: 'update', body: 'The dance club meets this Friday at 5 in the open-air theatre. Come to move or come to watch, no experience needed.', link: '', createdAt: ago(5 * HOUR) },
      { id: 'u2', theatreId: null, authorId: 'kala_team', kind: 'update', body: 'You can now answer any work with one of your own. Look for “Interpret this” under a photo, a song or a poem.', link: '', createdAt: ago(2 * DAY) },
      { id: 'u3', theatreId: 'musi', authorId: 'kavya', kind: 'update', body: 'Thank you to everyone who came to the kite evening. The pictures are on stage now.', link: '', createdAt: ago(4 * DAY) },
      { id: 'n1', theatreId: null, authorId: 'kala_team', kind: 'news', body: 'Sample headline: a city museum stays open late for night sketching', link: 'https://example.com/night-sketching', createdAt: ago(9 * HOUR) },
      { id: 'n2', theatreId: null, authorId: 'kala_team', kind: 'news', body: 'Sample headline: young weavers bring an old pattern back', link: 'https://example.org/weavers', createdAt: ago(30 * HOUR) },
      { id: 'n3', theatreId: null, authorId: 'kala_team', kind: 'news', body: 'Sample headline: student short film picked for a festival', link: 'https://example.net/short-film', createdAt: ago(3 * DAY) },
    ],
    // Most people come back; every fourth one doesn't.
    visits: Object.fromEntries(PEOPLE.map(([id], i) => [id, (i % 4 === 3 ? [0] : [0, 2, 5, 11, 19, 26, 33, 38]).filter((d) => d <= joinedDaysAgo(i)).map((d) => indiaDay(now - (joinedDaysAgo(i) - d) * DAY))])),
    arrivals: Object.fromEntries(PEOPLE.map(([id], i) => [id, i % 3 === 1 ? 'theatre' : i === 5 ? 'work' : 'direct'])),
    files: {},
  };
}
