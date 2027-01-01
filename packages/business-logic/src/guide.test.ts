import { expect, it } from 'vitest';
import { guideNow, guideProgress, type GuideFacts } from './guide';

const none: GuideFacts = { mine: [], others: [], felt: [], said: [], waiting: [], replied: false, inTheatre: false, metSomeone: false };
const others = [{ id: 'b', by: 'lata' }, { id: 'a', by: 'imran' }];
const titles = (r: ReturnType<typeof guideNow>) => r.steps.map((s) => s.step);

it('leaves out what nobody can do yet in an empty KALA', () => {
  expect(guideNow(['audience'], guideProgress(none))).toEqual({ steps: [{ step: 'theatre', done: false }], current: 'theatre' });
  const artist = guideNow(['performer'], guideProgress(none));
  expect(titles(artist)).toEqual(['share', 'mean', 'theatre']);
  expect(artist.current).toBe('share');
});

it('takes a viewer through, one step at a time', () => {
  const at = (f: Partial<GuideFacts>) => guideNow(['audience'], guideProgress({ ...none, others, ...f })).current;
  expect(at({})).toBe('feel');
  expect(at({ felt: ['a'] })).toBe('say');
  expect(at({ felt: ['a'], said: ['a'] })).toBe('theatre');
  expect(at({ said: ['a'] })).toBe('theatre'); // Words are an answer too.
  expect(at({ felt: ['a'], said: ['a'], inTheatre: true })).toBe('meet');
  expect(at({ felt: ['a'], said: ['a'], inTheatre: true, metSomeone: true })).toBe(null);
  expect(guideProgress({ ...none, others, felt: ['a'] }).at).toMatchObject({ say: 'a', feel: 'b', meet: 'imran' });
});

it('gives someone who is both the artist’s steps, and a reply only when somebody waits', () => {
  const f = { ...none, others, mine: [{ id: 'm', hasMeaning: true }], felt: ['a'], inTheatre: true };
  expect(guideNow(['audience', 'performer'], guideProgress(f)).current).toBe(null);
  const waiting = guideNow(['audience', 'performer'], guideProgress({ ...f, waiting: ['m'] }));
  expect([waiting.current, waiting.steps.length]).toEqual(['reply', 5]);
});

it('passes over what someone left for later, and doesn’t ask for a meaning before there is a work', () => {
  expect(guideNow(['performer'], guideProgress({ ...none, others }), ['share']).current).toBe('feel');
});
