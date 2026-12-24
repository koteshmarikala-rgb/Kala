import { File, Paths } from 'expo-file-system';

// Answers given while joining, so that closing the app halfway loses nothing.
const file = () => new File(Paths.document, 'joining.json');
export async function load<X>(who: string): Promise<X | null> {
  try { const d = JSON.parse(await file().text()) as { who: string; answers: X }; return d.who === who ? d.answers : null; } catch { return null; }
}
export function save(who: string, answers: object) { try { file().writeSync(JSON.stringify({ who, answers })); } catch { /* it only saves some retyping */ } }
export function clear() { try { file().delete(); } catch { /* already gone */ } }
