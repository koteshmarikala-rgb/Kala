import { describe, expect, it } from 'vitest';
import { checkFile, collectionSimilarity, diversify, groupNotifications, scoreArtist, type Taste } from './index';

const MB = 1024 * 1024;
const taste = (id: string, interests: string[], collected: string[] = []): Taste => ({
  profile: { id, city: 'Hyderabad', interests, disciplines: ['Photography'] },
  collected: new Map(collected.map((w, i) => [w, i])), tags: new Set(['monochrome']), engagedTags: new Set(),
});

describe('upload limits', () => {
  it('refuses a 70-second video and an oversized image, with the reason', () => {
    expect(() => checkFile({ type: 'video/mp4', size: MB }, 70)).toThrow(/70 seconds/);
    expect(() => checkFile({ type: 'image/jpeg', size: 20 * MB })).toThrow(/20 MB.*15 MB/);
    expect(() => checkFile({ type: 'application/pdf', size: 1 })).toThrow(/accepts/);
    expect(checkFile({ type: 'video/mp4', size: MB }, 60)).toBe('video');
  });
});

describe('ranking', () => {
  it('counts agreement at the top of a collection more than at the bottom', () => {
    const mine = new Map([['a', 0], ['b', 1], ['c', 2]]);
    expect(collectionSimilarity(mine, new Map([['a', 0], ['x', 1], ['y', 2]]))).toBeGreaterThan(collectionSimilarity(mine, new Map([['x', 0], ['y', 1], ['c', 2]])));
  });
  it('gives reasons, strongest first, and stays within 0 to 100', () => {
    const r = scoreArtist(taste('me', ['Ink', 'Folk'], ['a', 'b']), taste('you', ['Ink', 'Folk'], ['a', 'b']), new Set(), true);
    expect(r.reasons[0]).toMatch(/2 works in common|Also loves/);
    expect(r.score).toBeGreaterThan(50);
    expect(r.score).toBeLessThanOrEqual(100);
  });
  it('never shows more than three of one art form in a row when there is a choice', () => {
    const out = diversify<'Music' | 'Dance'>(['Music', 'Music', 'Music', 'Music', 'Music', 'Dance'], (d) => d);
    expect(out).toEqual(['Music', 'Music', 'Music', 'Dance', 'Music', 'Music']);
  });
});

it('groups likes on one work but keeps comments separate', () => {
  const n = (id: string, kind: 'like' | 'comment') => ({ id, userId: 'u', kind, actorId: id, workId: 'w', text: null, createdAt: `2026-12-01T10:00:0${id}Z`, read: false });
  expect(groupNotifications([n('1', 'like'), n('2', 'like'), n('3', 'comment'), n('4', 'comment')]).map((g) => g.length)).toEqual([1, 1, 2]);
});
