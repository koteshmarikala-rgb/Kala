import { Platform, type ViewStyle } from 'react-native';

/** The phone app's colours: violet, with bold blocks of the logo's colours on it. The website has its own, in packages/design-tokens. */
export const C = {
  canvas: '#2e1f6b', surface: '#46348f', soft: '#5842a8', line: '#57449f', edge: '#8a76d6', ink: '#ffffff', muted: '#d5ccf3', deep: '#ece7ff',
  /** The main button. Words on it are `night`. */
  main: '#f6b022', night: '#17122e', coral: '#ff6b52', terracotta: '#d0331f', teal: '#0b7f7a', danger: '#ff8f7c',
};
/** The colours of blocks. `ink` is for words on `back`, `soft` for quieter ones, and the shapes in a block are `a` and `b`. */
export const HUES = {
  red: { back: '#d0331f', ink: '#ffffff', soft: '#ffe3d6', a: '#f6b022', b: '#a92513' },
  gold: { back: '#f6b022', ink: '#17122e', soft: '#463200', a: '#ff8f3f', b: '#ffc54d' },
  teal: { back: '#08716c', ink: '#ffffff', soft: '#d9fff8', a: '#f6b022', b: '#0c918a' },
  plum: { back: '#5b3a9e', ink: '#ffffff', soft: '#ece2ff', a: '#b79bff', b: '#7350bd' },
  pink: { back: '#ff8fb8', ink: '#17122e', soft: '#4a1630', a: '#d0331f', b: '#ffb3cf' },
  blue: { back: '#1f3f94', ink: '#ffffff', soft: '#dfe9ff', a: '#8fb8ff', b: '#3157b8' },
  violet: { back: '#2e1f6b', ink: '#ffffff', soft: '#ece7ff', a: '#e5432d', b: '#46348f' },
  cream: { back: '#fff3df', ink: '#17122e', soft: '#5b5279', a: '#f6b022', b: '#ffe2b3' },
} as const;
export type Hue = keyof typeof HUES;
/** A quilt's plain colours, and the colour of the words on them. */
export const TILES = [['#0b7f7a', '#fff'], ['#5b3a86', '#fff'], ['#f6b022', '#17122e'], ['#d0331f', '#fff'], ['#2c4a8a', '#fff']] as const;
/** A theatre keeps one of the colours. */
export const tintOf = (id: string) => TILES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TILES.length]!;
/** Android picks a weight by the font's own name, so each weight is a family. */
export const F = { 400: 'Manrope_400Regular', 500: 'Manrope_500Medium', 600: 'Manrope_600SemiBold', 700: 'Manrope_700Bold', head: 'TiroTelugu_400Regular' } as const;
export const hang: ViewStyle = Platform.OS === 'android' ? { elevation: 3 } : { boxShadow: '0 10px 24px -8px rgba(0,0,0,0.6)' };
