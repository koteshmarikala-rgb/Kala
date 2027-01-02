import type { ReactElement } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/** The KALA logo: each letter is a small stage of its own. Its colours are fixed. Keep in step with the website's Logo.tsx. */
const TILES: ReactElement[] = [
  // K, the performer. Alone, it's the app's icon.
  <>
    <Rect width="100" height="100" rx="20" fill="#e5432d"/>
    <Rect x="18" y="17" width="19" height="66" fill="#fff3df"/>
    <Path d="M41 50L63 17H83C83 37 72 50 54 50Z" fill="#fff3df"/>
    <Path d="M41 50H54C72 50 83 63 83 83H63Z" fill="#f6b022"/>
  </>,
  // A, the spotlight
  <>
    <Rect width="100" height="100" rx="20" fill="#3a2a78"/>
    <Path d="M42 17H58L85 83H15Z" fill="#f6b022"/>
    <Path d="M37 83.5V69a13 13 0 0 1 26 0V83.5Z" fill="#3a2a78"/>
  </>,
  // L, sound
  <>
    <Rect width="100" height="100" rx="20" fill="#f6b022"/>
    <Path d="M18 17H38V64H83V83H18Z" fill="#1b1440"/>
    <Path d="M45 17A39 39 0 0 1 83 56H45Z" fill="#e5432d"/>
  </>,
  // A, the audience
  <>
    <Rect width="100" height="100" rx="20" fill="#0b7f7a"/>
    <Path d="M17 83V50a33 33 0 0 1 66 0V83H64V69H36V83Z" fill="#fff3df"/>
    <Path d="M27 50C37 36 63 36 73 50 63 64 37 64 27 50Z" fill="#1b1440"/>
    <Circle cx="50" cy="50" r="7" fill="#f6b022"/>
  </>,
];

/** One letter of the logo as a picture: 0 the performer, 1 the spotlight, 2 sound, 3 the audience. */
export const Tile = ({ letter, size }: { letter: 0 | 1 | 2 | 3; size: number }) => <Svg accessible={false} viewBox="0 0 100 100" width={size} height={size}>{TILES[letter]}</Svg>;

/** The name in a row, or as a square of four where space is short. Each tile stands 108 from the last, so 8 apart. */
export const Logo = ({ square = false, height }: { square?: boolean; height: number }) => (
  <Svg accessible accessibilityLabel="KALA" viewBox={square ? '0 0 208 208' : '0 0 424 100'} height={height} width={square ? height : height * 4.24}>
    {TILES.map((tile, i) => <G key={i} transform={square ? `translate(${(i % 2) * 108} ${i > 1 ? 108 : 0})` : `translate(${i * 108} 0)`}>{tile}</G>)}
  </Svg>
);
