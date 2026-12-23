/** Short plucked-string sketches for the sample music, synthesised on first play. */
const RATE = 22050;
const SA = 146.83; // D3
const TUNES: Record<string, { beat: number; notes: number[] }> = {
  // Semitones above Sa; -99 is a rest.
  dawn: { beat: 0.42, notes: [0, 4, 6, 7, 11, 12, -99, 11, 7, 6, 4, 6, 7, -99, 4, 1, 0, -99, 0, 7, 12, 16, 13, 12, 11, 7, 6, 4, 1, 0] },
  rain: { beat: 0.3, notes: [0, 2, 5, 7, 9, 10, 9, 7, -99, 5, 7, 5, 2, 0, -99, 2, 5, 7, 12, 14, 12, 10, 9, 7, 5, 7, 5, 2, 3, 2, 0] },
  night: { beat: 0.55, notes: [0, 3, 7, 10, 12, -99, 10, 8, 7, -99, 3, 5, 3, 2, 0, -99, 7, 12, 15, 14, 12, 10, 7, 3, 0] },
};

function pluck(out: Float32Array, at: number, freq: number, gain: number, seconds: number) {
  const n = Math.round(RATE / freq), ring = new Float32Array(n);
  let s = Math.round(freq * 1000);
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; ring[i] = (s / 2147483647) * 2 - 1; }
  const len = Math.min(out.length - at, Math.round(seconds * RATE));
  for (let i = 0, k = 0; i < len; i++, k = (k + 1) % n) {
    const v = ring[k]!;
    ring[k] = 0.498 * (v + ring[(k + 1) % n]!);
    out[at + i]! += v * gain * Math.min(1, (len - i) / 800);
  }
}

export function toneUrl(name: string): string {
  const { beat, notes } = TUNES[name] ?? TUNES.dawn!;
  const pcm = new Float32Array(Math.ceil((notes.length * beat + 2.5) * RATE));
  notes.forEach((s, i) => { if (s > -99) pluck(pcm, Math.round(i * beat * RATE), SA * 2 ** (s / 12), 0.42, 2.4); });
  // A drone underneath: Pa, Sa, Sa, low Sa.
  for (let t = 0, i = 0; t < pcm.length / RATE - 2; t += beat * 2, i++) pluck(pcm, Math.round(t * RATE), [SA * 0.75, SA, SA, SA / 2][i % 4]!, 0.16, 3);

  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (o: number, t: string) => [...t].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32000, true));
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }));
}
