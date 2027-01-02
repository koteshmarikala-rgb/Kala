import { Platform, type ViewStyle } from 'react-native';

/** The phone app's colours: a dark house with the lights on the work. The website has its own, in packages/design-tokens. */
export const C = {
  canvas: '#120e24', surface: '#211b3d', soft: '#2d2652', line: '#352e58', edge: '#564d85', ink: '#ffffff', muted: '#bdb6d6', deep: '#e4def2',
  /** The main button. Words on it are `night`. */
  main: '#f6b022', night: '#17122e', coral: '#ff6b52', terracotta: '#d0331f', teal: '#0b7f7a', danger: '#ff8f7c',
};
/** A quilt's plain colours, and the colour of the words on them. */
export const TILES = [['#0b7f7a', '#fff'], ['#5b3a86', '#fff'], ['#f6b022', '#17122e'], ['#d0331f', '#fff'], ['#2c4a8a', '#fff']] as const;
/** A theatre keeps one of the colours. */
export const tintOf = (id: string) => TILES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TILES.length]!;
/** Android picks a weight by the font's own name, so each weight is a family. */
export const F = { 400: 'Manrope_400Regular', 500: 'Manrope_500Medium', 600: 'Manrope_600SemiBold', 700: 'Manrope_700Bold', head: 'TiroTelugu_400Regular' } as const;
export const hang: ViewStyle = Platform.OS === 'android' ? { elevation: 3 } : { boxShadow: '0 10px 24px -8px rgba(0,0,0,0.6)' };
