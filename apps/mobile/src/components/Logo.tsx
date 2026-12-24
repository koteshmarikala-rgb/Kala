import type { ReactElement } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/** The KALA logo: each letter is a small stage of its own. Its colours are fixed. Keep in step with the website's Logo.tsx. */
const TILES: ReactElement[] = [
  // K, the performer
  <>
    <Rect width="100" height="100" fill="#e5432d"/>
    <Rect x="15" y="13" width="21" height="74" fill="#fff3df"/>
    <Path d="M40 50L66 13H87C87 35 74 50 54 50Z" fill="#fff3df"/>
    <Path d="M40 50H54C74 50 87 65 87 87H66Z" fill="#f6b022"/>
  </>,
  // A, the spotlight
  <>
    <Rect width="100" height="100" fill="#231b52"/>
    <Path d="M41 13H59L90 87H10Z" fill="#f6b022"/>
    <Path d="M36 87V69a14 14 0 0 1 28 0V87Z" fill="#231b52"/>
    <Circle cx="50" cy="66" r="5.5" fill="#fff3df"/>
    <Path d="M42.5 87C42.5 77 45 73.5 50 73.5S57.5 77 57.5 87Z" fill="#fff3df"/>
  </>,
  // L, sound
  <>
    <Rect width="100" height="100" fill="#f6b022"/>
    <Path d="M15 13H37V65H87V87H15Z" fill="#231b52"/>
    <G fill="none" stroke="#e5432d" strokeWidth="8">
    <Path d="M41 45A16 16 0 0 1 57 61"/>
    <Path d="M41 30A31 31 0 0 1 72 61"/>
    <Path d="M41 15A46 46 0 0 1 87 61"/>
    </G>
  </>,
  // A, the audience
  <>
    <Rect width="100" height="100" fill="#0b7f7a"/>
    <Path d="M13 87V50a37 37 0 0 1 74 0V87H65V70H35V87Z" fill="#fff3df"/>
    <Path d="M24 48C34 33 66 33 76 48 66 62 34 62 24 48Z" fill="#231b52"/>
    <Circle cx="50" cy="47.5" r="8.5" fill="#f6b022"/>
  </>,
];

/** One letter of the logo as a picture: 0 the performer, 1 the spotlight, 2 sound, 3 the audience. */
export const Tile = ({ letter, size }: { letter: 0 | 1 | 2 | 3; size: number }) => <Svg accessible={false} viewBox="0 0 100 100" width={size} height={size}>{TILES[letter]}</Svg>;

/** The name in a row, or as a square of four where space is short. */
export const Logo = ({ square = false, height }: { square?: boolean; height: number }) => (
  <Svg accessible accessibilityLabel="KALA" viewBox={square ? '0 0 200 200' : '0 0 400 100'} height={height} width={square ? height : height * 4}>
    {TILES.map((tile, i) => <G key={i} transform={square ? `translate(${(i % 2) * 100} ${i > 1 ? 100 : 0})` : `translate(${i * 100} 0)`}>{tile}</G>)}
  </Svg>
);
