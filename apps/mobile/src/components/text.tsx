import { Text, type TextProps } from 'react-native';
import { C, F } from '../theme';

interface Props extends TextProps { size?: number; w?: 400 | 500 | 600 | 700; /** Set in the title typeface. */ head?: boolean; color?: string; center?: boolean }
/** Telugu, Hindi and the other Indian scripts stack marks above and below the letters, which a phone cuts off in lines made for English. */
const TALL = /[\u0900-\u0dff]/;
const tall = (words: unknown): boolean => (typeof words === 'string' ? TALL.test(words) : Array.isArray(words) && words.some(tall));
/** All text in the app. The sizes are 13, 15, 18, 21, 27 and 34, and nothing in between. Follows the phone's text size, up to a point where layouts still hold. */
export const T = ({ size = 15, w = 400, head, color = C.ink, center, style, ...p }: Props) => (
  <Text maxFontSizeMultiplier={1.6} {...p} style={[{ fontFamily: F[head ? 'head' : w], fontSize: size, lineHeight: Math.round(size * (head ? 1.22 : size > 20 ? 1.15 : 1.42)), color }, size > 20 && !head && { letterSpacing: -0.02 * size }, center && { textAlign: 'center' }, style, tall(p.children) && { lineHeight: Math.round(size * 1.65), letterSpacing: 0 }]} />
);
export const Heading = ({ size = 21, ...p }: Props) => <T accessibilityRole="header" head size={size} {...p} />;
/** Words inside a sentence that open something. */
export const Go = ({ style, ...p }: Props) => <T accessibilityRole="link" color={C.main} w={500} {...p} style={[{ textDecorationLine: 'underline' }, style]} />;
