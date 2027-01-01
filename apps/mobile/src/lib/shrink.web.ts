/** The preview sends nothing anywhere, so it plays the original. */
export const shrink = async (uri: string, _targetBytes: number, _longest: number, _onProgress?: (part: number) => void): Promise<string> => uri;
