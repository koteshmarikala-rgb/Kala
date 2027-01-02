import { File, Paths } from 'expo-file-system';

/** Small things this phone remembers, by name. */
export const readKept = async (name: string): Promise<string | null> => { try { return await new File(Paths.document, name).text(); } catch { return null; } };
export function writeKept(name: string, text: string) { try { new File(Paths.document, name).writeSync(text); } catch { /* it's asked again next time */ } }
